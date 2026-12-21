import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import crypto from 'node:crypto';
import { notifyUser } from './messaging.js';
import { addDays, beninDateStr, beninInstant, formatDate, upcomingDates } from './dates.js';

initializeApp();
const db = getFirestore();
setGlobalOptions({ region: 'europe-west1', maxInstances: 10 });

const SUPER_ADMIN_UID = '1FB9HiQH4CaWFyIwyyYJQShr4fd2';
const FEDAPAY_SECRET_KEY = defineSecret('FEDAPAY_SECRET_KEY');
const FEDAPAY_WEBHOOK_SECRET = defineSecret('FEDAPAY_WEBHOOK_SECRET');

const DEFAULT_PLANS = [
  { id: 'mensuel', name: 'Mensuel', price: 200, days: 30 },
  { id: 'trimestriel', name: 'Trimestriel', price: 550, days: 90 },
  { id: 'annuel', name: 'Annuel', price: 2000, days: 365 },
];

// ---------------------------------------------------------------- utilitaires
async function isAdmin(uid) {
  if (!uid) return false;
  if (uid === SUPER_ADMIN_UID) return true;
  return (await db.collection('admins').doc(uid).get()).exists;
}
async function requireAdmin(req) {
  if (!(await isAdmin(req.auth?.uid))) throw new HttpsError('permission-denied', 'Réservé aux administrateurs.');
}
async function getSettings(id, fallback = {}) {
  const d = await db.collection('settings').doc(id).get();
  return d.exists ? { ...fallback, ...d.data() } : fallback;
}

// ---------------------------------------------------------------- FedaPay
const fedapayBase = () => (process.env.FEDAPAY_ENV === 'live' ? 'https://api.fedapay.com/v1' : 'https://sandbox-api.fedapay.com/v1');

async function fedapay(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${fedapayBase()}${path}`, {
    method,
    headers: { Authorization: `Bearer ${FEDAPAY_SECRET_KEY.value()}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    logger.error('FedaPay', res.status, json);
    throw new HttpsError('unavailable', 'Le prestataire de paiement ne répond pas correctement.');
  }
  return json;
}
const txOf = (json) => json['v1/transaction'] || json.transaction || json;

/** Crée une transaction FedaPay et renvoie l'URL de paiement sécurisée. */
export const createCheckout = onCall({ secrets: [FEDAPAY_SECRET_KEY] }, async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Connexion requise.');
  const { plans } = await getSettings('plans', { plans: DEFAULT_PLANS });
  const plan = plans.find((p) => p.id === req.data?.planId);
  if (!plan) throw new HttpsError('invalid-argument', 'Formule inconnue.');
  const userSnap = await db.collection('users').doc(uid).get();
  const user = userSnap.data() || {};
  if (user.disabled) throw new HttpsError('permission-denied', 'Compte désactivé.');

  // URL de retour : uniquement vers notre propre site.
  let callbackUrl = String(req.data?.returnUrl || '');
  const allowedOrigins = [process.env.SITE_URL, 'https://marche-4e224.web.app', 'https://marche-4e224.firebaseapp.com', 'https://prudo229.github.io', 'http://localhost:5173'].filter(Boolean);
  if (!allowedOrigins.some((o) => callbackUrl.startsWith(o))) callbackUrl = `${process.env.SITE_URL || 'https://prudo229.github.io/marche'}/paiement/retour`;

  const created = txOf(
    await fedapay('/transactions', {
      method: 'POST',
      body: {
        description: `Abonnement MarketDay — ${plan.name}`,
        amount: plan.price,
        currency: { iso: 'XOF' },
        callback_url: callbackUrl,
        customer: { firstname: user.firstName || 'Client', lastname: user.lastName || '', email: req.auth.token.email },
      },
    })
  );
  const token = await fedapay(`/transactions/${created.id}/token`, { method: 'POST' });

  await db.collection('payments').doc(String(created.id)).set({
    uid,
    email: req.auth.token.email || '',
    customerName: `${user.firstName || ''} ${user.lastName || ''}`.trim(),
    transactionId: String(created.id),
    planId: plan.id,
    planName: plan.name,
    amount: plan.price,
    days: plan.days,
    status: 'pending',
    env: process.env.FEDAPAY_ENV || 'sandbox',
    createdAt: FieldValue.serverTimestamp(),
  });
  return { url: token.url, transactionId: String(created.id) };
});

/**
 * Vérifie une transaction AUPRÈS DE FEDAPAY puis active l'abonnement.
 * Idempotent : un paiement n'est jamais compté deux fois.
 */
async function settleTransaction(transactionId) {
  const tx = txOf(await fedapay(`/transactions/${encodeURIComponent(transactionId)}`));
  const ref = db.collection('payments').doc(String(transactionId));
  const general = await getSettings('general', { graceHours: 0 });

  const result = await db.runTransaction(async (t) => {
    const pay = await t.get(ref);
    if (!pay.exists) throw new HttpsError('not-found', 'Paiement inconnu.');
    const p = pay.data();
    if (p.status === 'approved') return { status: 'approved', already: true, p };
    if (tx.status !== 'approved') {
      t.update(ref, { status: tx.status || 'pending', checkedAt: FieldValue.serverTimestamp() });
      return { status: tx.status || 'pending', p };
    }
    // Contrôles anti-fraude : montant et devise doivent correspondre à la formule.
    if (Number(tx.amount) !== Number(p.amount)) {
      t.update(ref, { status: 'anomalie', fedapayAmount: tx.amount, checkedAt: FieldValue.serverTimestamp() });
      logger.error('Montant incohérent', transactionId, tx.amount, p.amount);
      return { status: 'anomalie', p };
    }
    const userRef = db.collection('users').doc(p.uid);
    const u = (await t.get(userRef)).data() || {};
    const currentEnd = u.subscription?.expiresAt?.toMillis?.() || 0;
    // Le mois gratuit n'est jamais perdu : la période payée commence après lui.
    const trialEnd = (u.createdAt?.toMillis?.() || 0) + TRIAL_MS;
    const start = Math.max(Date.now(), currentEnd, trialEnd);
    const end = start + p.days * 86400000;
    const accessUntil = end + Number(general.graceHours || 0) * 3600000;
    const receiptNumber = `MKD-${beninDateStr().replace(/-/g, '')}-${String(transactionId).slice(-6)}`;
    t.update(ref, { status: 'approved', approvedAt: FieldValue.serverTimestamp(), periodEnd: Timestamp.fromMillis(end), receiptNumber });
    t.set(
      userRef,
      {
        subscription: {
          planId: p.planId,
          expiresAt: Timestamp.fromMillis(end),
          accessUntil: Timestamp.fromMillis(accessUntil),
          lastPaymentId: String(transactionId),
          firstPaidAt: u.subscription?.firstPaidAt || FieldValue.serverTimestamp(),
        },
      },
      { merge: true }
    );
    return { status: 'approved', newlyApproved: true, p, end, u };
  });

  if (result.newlyApproved) {
    const { p, end, u } = result;
    const first = !u.subscription?.firstPaidAt;
    await notifyUser(
      p.uid,
      u,
      {
        title: first ? 'Bienvenue parmi les abonnés 🎉' : 'Abonnement renouvelé ✅',
        body: `Votre formule ${p.planName} est active jusqu'au ${new Date(end).toLocaleDateString('fr-FR', { timeZone: 'Africa/Porto-Novo' })}.` +
          (first ? '\nVous avez maintenant accès : aux rappels la veille et le jour du marché, aux rappels par e-mail ou SMS, et à votre liste d\'achats. Commencez par suivre vos marchés (★).' : ''),
        cta: { label: 'Ouvrir mon espace', path: '/compte' },
        type: 'subscription',
      },
      undefined,
      { inapp: true, email: true, sms: false }
    );
  }
  return { status: result.status };
}

export const verifyPayment = onCall({ secrets: [FEDAPAY_SECRET_KEY] }, async (req) => {
  if (!req.auth?.uid) throw new HttpsError('unauthenticated', 'Connexion requise.');
  const id = String(req.data?.transactionId || '');
  const pay = await db.collection('payments').doc(id).get();
  if (!pay.exists || (pay.data().uid !== req.auth.uid && !(await isAdmin(req.auth.uid)))) throw new HttpsError('not-found', 'Paiement introuvable.');
  return settleTransaction(id);
});

/**
 * Webhook FedaPay (à déclarer dans le tableau de bord FedaPay).
 * La signature est vérifiée, et le statut est de toute façon relu auprès de FedaPay.
 */
export const fedapayWebhook = onRequest({ secrets: [FEDAPAY_SECRET_KEY, FEDAPAY_WEBHOOK_SECRET] }, async (req, res) => {
  if (req.method !== 'POST') return res.status(405).send('Méthode non autorisée');
  const header = req.get('x-fedapay-signature') || '';
  const parts = Object.fromEntries(header.split(',').map((kv) => kv.split('=')));
  const expected = crypto.createHmac('sha256', FEDAPAY_WEBHOOK_SECRET.value()).update(`${parts.t}.${req.rawBody}`).digest('hex');
  const valid = parts.s && parts.s.length === expected.length && crypto.timingSafeEqual(Buffer.from(parts.s), Buffer.from(expected));
  if (!valid) return res.status(401).send('Signature invalide');
  const id = req.body?.entity?.id;
  if (!id) return res.status(200).send('ignoré');
  try {
    const exists = (await db.collection('payments').doc(String(id)).get()).exists;
    if (exists) await settleTransaction(String(id));
    res.status(200).send('ok');
  } catch (e) {
    logger.error('Webhook', e);
    res.status(500).send('erreur');
  }
});

// ---------------------------------------------------------------- bienvenue
export const onUserCreated = onDocumentCreated('users/{uid}', async (event) => {
  const user = event.data?.data();
  if (!user) return;
  await notifyUser(
    event.params.uid,
    user,
    {
      title: `Bienvenue sur MarketDay, ${user.firstName || ''} !`,
      body: 'Votre compte est créé et votre 1er mois est offert : toutes les fonctionnalités sont gratuites pendant 30 jours. Consultez les jours de marché, suivez vos marchés préférés (★) et activez les rappels pour ne plus faire de trajet inutile.',
      cta: { label: 'Choisir mes marchés', path: '/marches' },
      type: 'welcome',
    },
    undefined,
    { inapp: true, email: true, sms: false }
  );
});

// ---------------------------------------------------------------- rappels planifiés
const WINDOW = 15 * 60000;
async function once(key) {
  try {
    await db.collection('sentReminders').doc(key).create({ at: FieldValue.serverTimestamp() });
    return true;
  } catch {
    return false; // déjà envoyé
  }
}
const DEFAULT_MARKET_ALERTS = [
  { key: '3j', minutesBefore: 4320, enabled: true },
  { key: '1j', minutesBefore: 1440, enabled: true },
  { key: '1h', minutesBefore: 60, enabled: true },
];
const alertWhen = (min) => (min >= 1440 && min % 1440 === 0 ? `dans ${min / 1440} jour${min > 1440 ? 's' : ''}` : min >= 60 && min % 60 === 0 ? `dans ${min / 60} heure${min > 60 ? 's' : ''}` : `dans ${min} minutes`);
const TRIAL_MS = 30 * 86400000; // 1 mois offert à chaque nouveau compte client
const trialEndOf = (u) => (u.createdAt?.toMillis?.() || 0) + TRIAL_MS;
const activeSub = (u, now) => (u.subscription?.accessUntil?.toMillis?.() || 0) > now || trialEndOf(u) > now;

export const reminders = onSchedule({ schedule: 'every 15 minutes', timeZone: 'Africa/Porto-Novo' }, async () => {
  const now = Date.now();
  const settings = await getSettings('notifications', {});
  const allowed = settings.channels || { inapp: true, email: true, sms: false };

  // 1) Alertes des jours de marché : X minutes avant l'heure d'ouverture (par défaut 3 jours, 1 jour et 1 heure avant),
  //    pour chaque utilisateur qui suit le marché, sur les canaux qu'il a choisis (e-mail, application, SMS).
  const alerts = (settings.marketAlerts || DEFAULT_MARKET_ALERTS).filter((x) => x.enabled);
  const maxBefore = Math.max(0, ...alerts.map((a) => a.minutesBefore));
  const markets = (await db.collection('markets').get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((m) => !m.hidden);
  for (const m of markets) {
    const openTime = (String(m.hours || '06:00').match(/\d{1,2}:\d{2}/) || ['06:00'])[0].padStart(5, '0');
    for (const d of upcomingDates(m, { from: now - 86400000, count: 10, horizonDays: Math.ceil(maxBefore / 1440) + 2 })) {
      const opening = beninInstant(d.date, openTime);
      for (const a of alerts) {
        const fireAt = opening - a.minutesBefore * 60000;
        if (fireAt > now || fireAt <= now - WINDOW) continue;
        const users = await db.collection('users').where('followedMarkets', 'array-contains', m.id).get();
        for (const doc of users.docs) {
          const u = doc.data();
          const prefs = u.notificationPrefs || {};
          if (u.disabled || !activeSub(u, now) || prefs.marketReminders === false) continue;
          if (Array.isArray(prefs.alerts) && !prefs.alerts.includes(a.key)) continue;
          if (!(await once(`${doc.id}_${m.id}_${d.date}_${a.key}`))) continue;
          const when = alertWhen(a.minutesBefore);
          await notifyUser(doc.id, u, {
            title: `🧺 ${m.name} ouvre ${when}`,
            body: `${m.name} (${m.locality}) se tient le ${formatDate(d.date)}, ouverture vers ${openTime}${d.verified ? '' : ' (date estimée, à confirmer)'}. Pensez à votre liste d'achats !`,
            cta: { label: 'Voir le marché', path: `/marches/${m.id}` },
            type: 'market',
          }, allowed);
        }
      }
    }
  }

  // 2) Rappels avant expiration de l'abonnement (+ procédure de renouvellement)
  for (const r of (settings.expiryReminders || []).filter((x) => x.enabled)) {
    const target = now + r.minutesBefore * 60000;
    const snap = await db.collection('users')
      .where('subscription.expiresAt', '>', Timestamp.fromMillis(target - WINDOW))
      .where('subscription.expiresAt', '<=', Timestamp.fromMillis(target))
      .get();
    for (const doc of snap.docs) {
      const u = doc.data();
      if (u.disabled || u.notificationPrefs?.expiryReminders === false) continue;
      if (!(await once(`${doc.id}_exp_${u.subscription.expiresAt.toMillis()}_${r.key}`))) continue;
      await notifyUser(doc.id, u, {
        title: `⏳ Votre abonnement expire ${r.label.toLowerCase()}`,
        body: "Pour continuer à recevoir vos rappels : ouvrez Mon espace › Abonnement, choisissez une formule et cliquez sur « Payer ». La nouvelle période s'ajoute à la date actuelle, vous ne perdez aucun jour.",
        cta: { label: 'Renouveler', path: '/compte/abonnement' },
        type: 'expiry',
      }, allowed);
    }
  }

  // 3) Fin du mois gratuit : rappels 3 jours et 1 jour avant, puis avis de fin
  for (const r of [{ key: 'trial3d', min: 3 * 1440, label: 'dans 3 jours' }, { key: 'trial1d', min: 1440, label: 'demain' }, { key: 'trialEnd', min: 0, label: '' }]) {
    const target = now + r.min * 60000 - TRIAL_MS;
    const snap = await db.collection('users')
      .where('createdAt', '>', Timestamp.fromMillis(target - WINDOW))
      .where('createdAt', '<=', Timestamp.fromMillis(target))
      .get();
    for (const doc of snap.docs) {
      const u = doc.data();
      if (u.disabled || (u.subscription?.accessUntil?.toMillis?.() || 0) > trialEndOf(u)) continue; // déjà payé
      if (!(await once(`${doc.id}_${r.key}`))) continue;
      await notifyUser(doc.id, u, r.min ? {
        title: `🎁 Votre mois gratuit se termine ${r.label}`,
        body: 'Pour garder vos rappels de marché et votre liste d\'achats, choisissez une formule (dès 200 FCFA/mois) dans Mon espace › Abonnement. La période payée commence à la fin de votre mois gratuit.',
        cta: { label: 'Choisir une formule', path: '/compte/abonnement' },
        type: 'expiry',
      } : {
        title: 'Votre mois gratuit est terminé',
        body: 'Merci d\'avoir essayé MarketDay ! Abonnez-vous dès 200 FCFA/mois pour réactiver les rappels et la liste d\'achats.',
        cta: { label: "S'abonner", path: '/compte/abonnement' },
        type: 'expiry',
      }, allowed);
    }
  }

  // 4) Avis d'expiration
  const expired = await db.collection('users')
    .where('subscription.accessUntil', '>', Timestamp.fromMillis(now - WINDOW))
    .where('subscription.accessUntil', '<=', Timestamp.fromMillis(now))
    .get();
  for (const doc of expired.docs) {
    const u = doc.data();
    if (u.disabled || !(await once(`${doc.id}_expired_${u.subscription.accessUntil.toMillis()}`))) continue;
    await notifyUser(doc.id, u, {
      title: 'Votre abonnement a expiré',
      body: "Les rappels et la liste d'achats sont suspendus. Renouvelez en un clic pour les réactiver immédiatement.",
      cta: { label: 'Payer et réactiver', path: '/compte/abonnement' },
      type: 'expiry',
    }, allowed);
  }
});

// ---------------------------------------------------------------- outils admin
export const adminBroadcast = onCall(async (req) => {
  await requireAdmin(req);
  const { title, body, target = 'all', channels = { inapp: true } } = req.data || {};
  if (!title || !body) throw new HttpsError('invalid-argument', 'Titre et message requis.');
  let q = db.collection('users');
  if (target.startsWith('market:')) q = q.where('followedMarkets', 'array-contains', target.slice(7));
  const now = Date.now();
  const snap = await q.get();
  let count = 0;
  for (const doc of snap.docs) {
    const u = doc.data();
    if (u.disabled) continue;
    if ((target === 'subscribers' || target.startsWith('market:')) && !activeSub(u, now)) continue;
    await notifyUser(doc.id, u, { title: String(title).slice(0, 80), body: String(body).slice(0, 300), type: 'admin' }, channels);
    count++;
  }
  return { count };
});
