import { alertMessage, DEFAULT_MARKET_ALERTS } from '../src/lib/alerts.js';
import { beninInstant, formatDate, upcomingDates } from '../src/lib/dates.js';
import { SEED_MARKETS } from '../src/lib/seed.js';
import { TRIAL_MS } from '../src/lib/trial.js';
import { SUPPORT_EMAIL } from '../src/lib/contact.js';
import { supportEmail } from './emails.js';
import { createMany, deleteMany, getDoc, query, setDoc } from './firestore.js';
import { mailReady, queueMail } from './mail.js';
import { pushReady, sendPush } from './onesignal.js';

// Rappels automatiques, lancés toutes les 5 minutes par Cloudflare.
//
// Le temps est découpé en tranches de 5 minutes. Le serveur retient la dernière tranche entièrement traitée :
//  - après une panne, il reprend là où il s'était arrêté ;
//  - en cas de nouvel essai, chaque message garde la même clé, donc personne ne le reçoit deux fois.
export const SLOT = 5 * 60000;
const MAX_CATCH_UP = 6 * 3600000; // au-delà, un rappel n'a plus d'intérêt
const DAY = 86400000;
const STATE = 'serverPrivate/reminders';
const FIELDS = ['subscription', 'createdAt', 'notificationPrefs', 'disabled', 'email', 'firstName'];

const DEFAULT_EXPIRY_REMINDERS = [
  { key: '3j', minutesBefore: 4320, enabled: true },
  { key: '1j', minutesBefore: 1440, enabled: true },
  { key: '2h', minutesBefore: 120, enabled: true },
];
/** Gmail limite les envois : un seul e-mail par marché, celui le plus proche de la veille (jamais « dans une heure », lu trop tard). */
const emailAlert = (alerts) => alerts.filter((a) => a.minutesBefore >= 720).sort((a, b) => Math.abs(a.minutesBefore - 1440) - Math.abs(b.minutesBefore - 1440))[0]?.key;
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
    if (m.hidden || (m.recurrence?.type === 'interval' && m.recurrence.everyDays === 1)) continue;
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
  const to = Math.floor(now / SLOT) * SLOT;
  const state = await getDoc(env, STATE);
  const from = Math.max(ms(state?.doneUntil) || to - SLOT, to - MAX_CATCH_UP);
  if (from >= to) return { sent: 0, errors: [] };

  const settings = (await getDoc(env, 'settings/notifications')) || {};
  const allowed = settings.channels || {};
  const errors = [];
  let sent = 0;
  // Une panne sur un message n'empêche pas les autres ; il sera réessayé au passage suivant.
  const attempt = async (label, fn) => {
    try { await fn(); } catch (e) { errors.push(`${label} : ${e.message}`); }
  };

  // Messages déjà partis lors d'un passage incomplet : inutile de les refaire.
  const done = new Set(state?.done || []);
  const notify = async (users, { key, title, body, path, type, mail, ttl }) => {
    if (done.has(key)) return;
    const wants = (u, k) => allowed[k] !== false && u.notificationPrefs?.[k] !== false;
    const bell = users.filter((u) => wants(u, 'inapp'));
    const phone = users.filter((u) => wants(u, 'push'));
    if (bell.length) await createMany(env, bell.map((u) => ({ path: `users/${u.id}/notifications/${key}`, fields: { title, body, type, path, read: false, createdAt: new Date(now) } })));
    if (phone.length && pushReady(env)) await sendPush(env, { key, uids: phone.map((u) => u.id), title, body, path, ttl });
    const byMail = mail ? users.filter((u) => u.email && wants(u, 'email') && mail.to(u)) : [];
    // En cas d'affluence, ceux qui n'ont pas les notifications sur leur téléphone passent en premier.
    const rank = (u) => mail.rank + (mail.rank === 2 && u.notificationPrefs?.phone ? 1 : 0);
    for (const r of new Set(byMail.map(rank))) {
      await queueMail(env, r, byMail.filter((u) => rank(u) === r).map((u) => ({ id: `${key}_${u.id}`, to: u.email, content: { title, paragraphs: [`Bonjour ${u.firstName || ''}`.trim() + ',', body], cta: { label: mail.label, path }, after: ['Pour ne plus recevoir ces e-mails : Mon espace › Notifications.'] } })), mail.ttl, now);
    }
    done.add(key);
    sent += users.length;
  };

  // 1) Jours de marché, pour les abonnés qui suivent le marché.
  const alerts = (settings.marketAlerts || DEFAULT_MARKET_ALERTS).filter((a) => a.enabled);
  await attempt('marchés', async () => {
    const stored = await query(env, 'markets');
    for (const { market, date, alert, time } of dueMarketAlerts(stored.length ? stored : SEED_MARKETS, alerts, from, to)) {
      await attempt(`${market.id} ${date.date} ${alert.key}`, async () => {
        const followers = await query(env, 'users', { where: [['followedMarkets', 'ARRAY_CONTAINS', market.id]], select: FIELDS });
        const users = followers.filter((u) => {
          const p = u.notificationPrefs || {};
          return !u.disabled && isActive(u, now) && p.marketReminders !== false && (!Array.isArray(p.alerts) || p.alerts.includes(alert.key));
        });
        await notify(users, {
          key: `${market.id}_${date.date}_${alert.key}`,
          title: `🧺 ${market.name}`,
          body: alertMessage(alert, { name: market.name, locality: market.locality, date: formatDate(date.date), time }),
          path: `/marches/${encodeURIComponent(market.id)}`,
          type: 'market',
          ttl: Math.min(6 * 3600, alert.minutesBefore * 60), // jamais « dans une heure » après l'ouverture
          // Par e-mail : la veille, à tous ceux qui l'ont gardé, car un téléphone peut bloquer une notification.
          mail: alert.key === emailAlert(alerts) && { rank: 2, ttl: alert.minutesBefore * 45000, label: 'Voir le marché', to: () => true },
        });
      });
    }
  });

  // 2) Messages liés à une date propre à chaque utilisateur (abonnement, mois gratuit).
  //    Ils sont regroupés par tranche de 5 minutes : la liste d'une tranche passée ne change plus.
  const personal = (label, field, shift, keep, message) =>
    attempt(label, async () => {
      const users = await query(env, 'users', {
        where: [[field, 'GREATER_THAN', new Date(from + shift)], [field, 'LESS_THAN_OR_EQUAL', new Date(to + shift)]],
        select: FIELDS,
      });
      const slots = new Map();
      for (const u of users) {
        if (u.disabled || !keep(u)) continue;
        const at = ms(field.split('.').reduce((o, k) => o?.[k], u));
        const slot = Math.ceil((at - shift) / SLOT);
        slots.set(slot, [...(slots.get(slot) || []), u]);
      }
      for (const [slot, list] of slots) await notify(list, { ...message, key: `${label}_${slot}`, type: 'expiry', path: '/compte/abonnement', mail: !/2h$/.test(label) && { rank: 1, ttl: 12 * 3600000, label: 'Voir mon abonnement', to: () => true } });
    });

  for (const r of (settings.expiryReminders || DEFAULT_EXPIRY_REMINDERS).filter((x) => x.enabled)) {
    await personal(`exp-${r.key}`, 'subscription.expiresAt', r.minutesBefore * 60000, (u) => u.notificationPrefs?.expiryReminders !== false, {
      title: `⏳ Votre abonnement expire ${delay(r.minutesBefore)}`,
      body: "Pour continuer à recevoir vos rappels, ouvrez Mon espace › Abonnement et choisissez une formule. La nouvelle période s'ajoute à la date actuelle : vous ne perdez aucun jour.",
    });
  }
  const notPaid = (u) => ms(u.subscription?.accessUntil) <= trialEnd(u);
  for (const [key, min, when] of [['essai-3j', 4320, 'dans 3 jours'], ['essai-1j', 1440, 'demain']]) {
    await personal(key, 'createdAt', min * 60000 - TRIAL_MS, notPaid, {
      title: `🎁 Votre mois gratuit se termine ${when}`,
      body: 'Pour garder vos rappels de marché et votre bloc-notes, choisissez une formule dans Mon espace › Abonnement. La période payée commence à la fin de votre mois gratuit.',
    });
  }
  await personal('essai-fin', 'createdAt', -TRIAL_MS, notPaid, {
    title: 'Votre mois gratuit est terminé',
    body: "Merci d'avoir essayé MarketDay ! Abonnez-vous pour réactiver les rappels et le bloc-notes.",
  });
  await personal('expire', 'subscription.accessUntil', 0, () => true, {
    title: 'Votre abonnement a expiré',
    body: 'Les rappels et le bloc-notes sont suspendus. Renouvelez pour les réactiver immédiatement.',
  });

  // 3) Messages écrits au service client : transmis par e-mail à l'équipe.
  if (mailReady(env)) {
    await attempt('service client', async () => {
      const list = await query(env, 'messages', { where: [['createdAt', 'GREATER_THAN', new Date(from)], ['createdAt', 'LESS_THAN_OR_EQUAL', new Date(to)]], limit: 20 });
      const fresh = list.filter((m) => !done.has(`msg_${m.id}`));
      if (!fresh.length) return;
      const to_ = (await getDoc(env, 'settings/general'))?.supportEmail || SUPPORT_EMAIL;
      await queueMail(env, 0, fresh.map((m) => ({ id: `msg_${m.id}`, to: to_, replyTo: m.email, content: supportEmail(m) })), 3 * DAY, now);
      fresh.forEach((m) => done.add(`msg_${m.id}`));
    });
  }

  // 4) Une fois par heure : ménage des codes et compteurs périmés.
  if (to % 3600000 === 0) {
    for (const [col, field] of [['rateLimits', 'until'], ['pendingSignups', 'expiresAt']]) {
      const old = await query(env, col, { where: [[field, 'LESS_THAN_OR_EQUAL', new Date(now)]], limit: 200 }).catch(() => []);
      if (old.length) await deleteMany(env, old.map((d) => `${col}/${d.id}`)).catch(() => {});
    }
  }

  await setDoc(env, STATE, { doneUntil: new Date(errors.length ? from : to), lastRun: new Date(now), done: errors.length ? [...done] : [], errors: errors.slice(0, 10) });
  if (errors.length) console.error('Rappels en échec :', errors.join(' | '));
  return { sent, errors };
}
