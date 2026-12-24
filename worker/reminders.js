import { alertMessage, DEFAULT_MARKET_ALERTS, tidy } from '../src/lib/alerts.js';
import { beninInstant, formatDate, isDaily, upcomingDates } from '../src/lib/dates.js';
import { SEED_MARKETS } from '../src/lib/seed.js';
import { TRIAL_MS } from '../src/lib/trial.js';
import { callsMade, withBudget } from './budget.js';
import { createMany, deleteMany, getDoc, query, setDoc } from './firestore.js';
import { mailDocs } from './mail.js';
import { pushReady, sendPush } from './onesignal.js';

// Rappels automatiques, lancés toutes les 5 minutes par Cloudflare.
//
// Le temps est découpé en tranches de 5 minutes. Le serveur retient la dernière tranche entièrement traitée :
//  - après une panne, il reprend là où il s'était arrêté ;
//  - en cas de nouvel essai, chaque message garde la même clé, donc personne ne le reçoit deux fois ;
//  - quand il y a trop de messages pour un seul passage, les plus pressés partent d'abord, la suite cinq minutes après.
export const SLOT = 5 * 60000;
const MAX_CATCH_UP = 6 * 3600000; // au-delà, un rappel n'a plus d'intérêt
const DAY = 86400000;
const STATE = 'serverPrivate/reminders';
const MAX_CALLS = 30; // appels extérieurs réservés aux rappels ; le reste sert aux paiements et aux e-mails du même passage
const MAX_DOCS = 1000; // cloches et e-mails préparés en un passage
const FIELDS = ['subscription', 'createdAt', 'notificationPrefs', 'disabled', 'email', 'firstName'];

const DEFAULT_EXPIRY_REMINDERS = [
  { key: '3j', minutesBefore: 4320, enabled: true },
  { key: '1j', minutesBefore: 1440, enabled: true },
  { key: '2h', minutesBefore: 120, enabled: true },
];
/** Ordre d'envoi des e-mails de marché : le plus pressé d'abord, puis ceux qui n'ont pas les notifications sur leur téléphone. */
const mailRank = (minutes) => (u) => `${minutes < 720 ? 2 : minutes <= 1440 ? 3 : 4}${u.notificationPrefs?.phone ? 'b' : 'a'}`;
const ms = (d) => (d instanceof Date ? d.getTime() : 0);
const trialEnd = (u) => ms(u.createdAt) + TRIAL_MS;
const isActive = (u, now) => ms(u.subscription?.accessUntil) > now || (ms(u.createdAt) > 0 && trialEnd(u) > now);
const delay = (min) => (min >= 1440 && min % 1440 === 0 ? `dans ${min / 1440} jour${min > 1440 ? 's' : ''}` : min >= 60 && min % 60 === 0 ? `dans ${min / 60} heure${min > 60 ? 's' : ''}` : `dans ${min} minutes`);

/** Alertes de marché dont l'heure d'envoi tombe dans ]from, to]. */
export function dueMarketAlerts(markets, alerts, from, to) {
  const due = [];
  const longest = Math.max(0, ...alerts.map((a) => a.minutesBefore));
  for (const m of markets) {
    // Un marché ouvert tous les jours enverrait plusieurs messages par jour : pas d'alerte.
    if (m.hidden || isDaily(m)) continue;
    const time = (/\d{1,2}:\d{2}/.exec(String(m.hours || ''))?.[0] || '06:00').padStart(5, '0');
    const horizonDays = Math.ceil(longest / 1440) + 3;
    for (const d of upcomingDates(m, { from: from - DAY, count: horizonDays + 1, horizonDays })) {
      const opening = beninInstant(d.date, time);
      for (const a of alerts) {
        const at = opening - a.minutesBefore * 60000;
        // Un rappel « dans une heure » n'est plus juste s'il part avec trop de retard.
        const tooLate = to - at > Math.max(20 * 60000, (a.minutesBefore * 60000) / 4);
        if (at > from && at <= to && !tooLate) due.push({ market: m, date: d, alert: a, time });
      }
    }
  }
  return due;
}

export async function runReminders(env, now = Date.now()) {
  if (!env.calls) env = withBudget(env);
  const to = Math.floor(now / SLOT) * SLOT;
  const state = await getDoc(env, STATE);
  const from = Math.max(ms(state?.doneUntil) || to - SLOT, to - MAX_CATCH_UP);
  if (from >= to) return { sent: 0, errors: [], left: 0 };

  const settings = (await getDoc(env, 'settings/notifications')) || {};
  const allowed = settings.channels || {};
  const wants = (u, k) => allowed[k] !== false && u.notificationPrefs?.[k] !== false;
  const errors = [];
  // Une panne sur un message n'empêche pas les autres ; il sera réessayé au passage suivant.
  const attempt = async (label, fn) => {
    try { return await fn(); } catch (e) { errors.push(`${label} : ${e.message}`); return undefined; }
  };
  const messages = [];

  // 1) Jours de marché, pour les abonnés qui suivent le marché.
  const valid = (r) => r.enabled && r.minutesBefore > 0;
  const alerts = (settings.marketAlerts || DEFAULT_MARKET_ALERTS).filter(valid);
  await attempt('marchés', async () => {
    const stored = await query(env, 'markets');
    const due = dueMarketAlerts(stored.length ? stored : SEED_MARKETS, alerts, from, to).sort((a, b) => a.alert.minutesBefore - b.alert.minutesBefore);
    // Une seule recherche pour tous les marchés concernés (30 au plus par recherche).
    const ids = [...new Set(due.map((d) => d.market.id))];
    const followers = new Map();
    for (let i = 0; i < ids.length; i += 30) {
      for (const u of await query(env, 'users', { where: [['followedMarkets', 'ARRAY_CONTAINS_ANY', ids.slice(i, i + 30)]], select: [...FIELDS, 'followedMarkets'] })) followers.set(u.id, u);
    }
    for (const { market, date, alert, time } of due) {
      messages.push({
        users: [...followers.values()].filter((u) => {
          const p = u.notificationPrefs || {};
          return u.followedMarkets.includes(market.id) && !u.disabled && isActive(u, now) && p.marketReminders !== false && (!Array.isArray(p.alerts) || p.alerts.includes(alert.key));
        }),
        key: `${market.id}_${date.date}_${alert.key}`,
        title: `🧺 ${tidy(market.name)}`,
        body: alertMessage(alert, { name: market.name, locality: market.locality, date: formatDate(date.date), time }),
        path: `/marches/${encodeURIComponent(market.id)}`,
        type: 'market',
        ttl: Math.min(6 * 3600, alert.minutesBefore * 60), // jamais « dans une heure » après l'ouverture
        // Chaque rappel part aussi par e-mail ; passé les trois quarts du délai, il n'est plus envoyé.
        mail: { rank: mailRank(alert.minutesBefore), ttl: alert.minutesBefore * 45000, label: 'Voir le marché' },
      });
    }
  });

  // 2) Messages liés à une date propre à chaque utilisateur (abonnement, mois gratuit).
  //    Ils sont regroupés par tranche de 5 minutes : la liste d'une tranche passée ne change plus.
  //    `shift` : écart entre la date du client et l'envoi. Une seule recherche pour tous les messages d'une même date.
  const personal = (field, list) => attempt(field, async () => {
    if (!list.length) return;
    const found = await query(env, 'users', {
      any: list.map(({ shift }) => [[field, 'GREATER_THAN', new Date(from + shift)], [field, 'LESS_THAN_OR_EQUAL', new Date(to + shift)]]),
      select: FIELDS,
    });
    for (const { key, shift, keep, title, body } of list) {
      const slots = new Map();
      for (const u of found) {
        const at = ms(field.split('.').reduce((o, k) => o?.[k], u)) - shift;
        if (at <= from || at > to || u.disabled || !keep(u)) continue;
        const slot = Math.ceil(at / SLOT);
        slots.set(slot, [...(slots.get(slot) || []), u]);
      }
      for (const [slot, users] of slots) {
        messages.push({ users, key: `${key}_${slot}`, title, body, type: 'expiry', path: '/compte/abonnement', mail: { rank: () => 1, ttl: (/2h$/.test(key) ? 1.5 : 12) * 3600000, label: 'Voir mon abonnement' } });
      }
    }
  });

  await personal('subscription.expiresAt', (settings.expiryReminders || DEFAULT_EXPIRY_REMINDERS).filter(valid).map((r) => ({
    key: `exp-${r.key}`, shift: r.minutesBefore * 60000, keep: (u) => u.notificationPrefs?.expiryReminders !== false,
    title: `⏳ Votre abonnement expire ${delay(r.minutesBefore)}`,
    body: "Pour continuer à recevoir vos rappels, ouvrez Mon espace › Abonnement et choisissez une formule. La nouvelle période s'ajoute à la date actuelle : vous ne perdez aucun jour.",
  })));
  const notPaid = (u) => ms(u.subscription?.accessUntil) <= trialEnd(u);
  await personal('createdAt', [
    ...[['essai-3j', 4320, 'dans 3 jours'], ['essai-1j', 1440, 'demain']].map(([key, min, when]) => ({
      key, shift: min * 60000 - TRIAL_MS, keep: notPaid,
      title: `🎁 Votre mois gratuit se termine ${when}`,
      body: 'Pour garder vos rappels de marché et votre bloc-notes, choisissez une formule dans Mon espace › Abonnement. La période payée commence à la fin de votre mois gratuit.',
    })),
    {
      key: 'essai-fin', shift: -TRIAL_MS, keep: notPaid,
      title: 'Votre mois gratuit est terminé',
      body: "Merci d'avoir essayé MarketDay ! Abonnez-vous pour réactiver les rappels et le bloc-notes.",
    },
  ]);
  await personal('subscription.accessUntil', [{
    key: 'expire', shift: 0, keep: () => true,
    title: 'Votre abonnement a expiré',
    body: 'Les rappels et le bloc-notes sont suspendus. Renouvelez pour les réactiver immédiatement.',
  }]);

  // 3) Envoi. Chaque étape réussie est notée : après une panne, seules les étapes manquantes sont refaites.
  const done = new Set(state?.done || []);
  let sent = 0, left = 0;
  // Les notifications d'abord : ce sont les plus pressées, et un seul appel sert tous les clients d'un message.
  for (const { users, key, title, body, path, ttl } of messages) {
    const phone = users.filter((u) => wants(u, 'push'));
    if (!phone.length || !pushReady(env) || done.has(`tel_${key}`)) continue;
    if (callsMade(env) >= MAX_CALLS) { left++; continue; }
    await attempt(key, async () => {
      await sendPush(env, { key, uids: phone.map((u) => u.id), title, body, path, ttl });
      done.add(`tel_${key}`);
    });
  }
  // Puis les cloches et les e-mails, en écritures groupées.
  const documents = ({ users, key, title, body, path, type, mail }) => [
    ...users.filter((u) => wants(u, 'inapp')).map((u) => ({ path: `users/${u.id}/notifications/${key}`, fields: { title, body, type, path, read: false, createdAt: new Date(now) } })),
    ...users.filter((u) => u.email && wants(u, 'email')).flatMap((u) => mailDocs(env, mail.rank(u), [{
      id: `${key}_${u.id}`, to: u.email,
      content: { title, paragraphs: [`Bonjour ${u.firstName || ''}`.trim() + ',', body], cta: { label: mail.label, path }, after: ['Pour ne plus recevoir ces e-mails : Mon espace › Notifications.'] },
    }], mail.ttl, now)),
  ];
  const docs = [], group = [];
  for (const m of messages) {
    if (!m.users.length || done.has(m.key)) continue;
    const d = docs.length < MAX_DOCS ? documents(m) : null;
    if (!d || (group.length && docs.length + d.length > MAX_DOCS)) { left++; continue; }
    docs.push(...d);
    group.push(m);
  }
  await attempt('cloches et e-mails', async () => {
    if (docs.length) await createMany(env, docs);
    for (const m of group) { done.add(m.key); sent += m.users.length; }
  });

  // 4) Une fois par heure, à l'écart des heures rondes : ménage des codes et compteurs périmés.
  if (to % 3600000 === 20 * 60000) {
    for (const [col, field] of [['rateLimits', 'until'], ['pendingSignups', 'expiresAt']]) {
      const old = await query(env, col, { where: [[field, 'LESS_THAN_OR_EQUAL', new Date(now)]], limit: 200 }).catch(() => []);
      if (old.length) await deleteMany(env, old.map((d) => `${col}/${d.id}`)).catch(() => {});
    }
  }

  const complete = !errors.length && !left;
  await setDoc(env, STATE, { doneUntil: new Date(complete ? to : from), lastRun: new Date(now), done: complete ? [] : [...done], errors: errors.slice(0, 10) });
  if (errors.length) console.error('Rappels en échec :', errors.join(' | '));
  if (left) console.log(`Rappels : ${left} message(s) reporté(s) au passage suivant`);
  return { sent, errors, left };
}
