import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import * as functionsV1 from 'firebase-functions/v1';
import { setGlobalOptions } from 'firebase-functions/v2';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import crypto from 'node:crypto';
import { CONTACT_EMAIL, SMTP_URL, getVapid, notifyUser, sendEmail, siteUrl } from './messaging.js';
import { codeEmail, resetEmail, subscriptionEmail, welcomeEmail } from './emails.js';
import { SEED_MARKETS } from './markets.js';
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
  const allowedOrigins = [siteUrl(), 'https://marketday-benin.prudencegohoungo7.workers.dev', 'https://marche-4e224.web.app', 'https://marche-4e224.firebaseapp.com', 'https://prudo229.github.io'].map((o) => new URL(o).origin);
  if (!URL.canParse(callbackUrl) || !allowedOrigins.includes(new URL(callbackUrl).origin)) callbackUrl = `${siteUrl()}/paiement/retour`;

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
    return { status: 'approved', newlyApproved: true, p, start, end, u, receiptNumber };
  });

  if (result.newlyApproved) {
    const { p, start, end, u, receiptNumber } = result;
    const first = !u.subscription?.firstPaidAt;
    const day = (ms) => formatDate(beninDateStr(ms), { withWeekday: false });
    await notifyUser(
      p.uid,
      { ...u, email: u.email || p.email },
      {
        title: first ? 'Votre abonnement est activé 🎉' : 'Votre abonnement est renouvelé ✅',
        body: `Votre formule ${p.planName} est valable jusqu'au ${day(end)}.`,
        cta: { label: 'Ouvrir mon espace', path: '/compte' },
        type: 'subscription',
        email: subscriptionEmail(u, { first, planName: p.planName, amount: p.amount, receipt: receiptNumber, start: day(start), end: day(end) }),
      },
      {},
      { always: true }
    );
  }
  return { status: result.status };
}

export const verifyPayment = onCall({ secrets: [FEDAPAY_SECRET_KEY, SMTP_URL] }, async (req) => {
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
export const fedapayWebhook = onRequest({ secrets: [FEDAPAY_SECRET_KEY, FEDAPAY_WEBHOOK_SECRET, SMTP_URL] }, async (req, res) => {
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

// ---------------------------------------------------------------- inscription avec code
// Le compte n'existe pas tant que le code reçu par e-mail n'est pas saisi (2 minutes maximum).
const CODE_TTL = 2 * 60000;
const MAX_TRIES = 5;
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const DEFAULT_PREFS = { inapp: true, push: true, email: true, marketReminders: true, expiryReminders: true };

function readSignup(data) {
  const clean = (v) => String(v || '').trim();
  const f = { firstName: clean(data?.firstName), lastName: clean(data?.lastName), email: clean(data?.email).toLowerCase(), password: String(data?.password || '') };
  const nameOk = (n) => /^[\p{L}' -]{2,60}$/u.test(n);
  if (!nameOk(f.firstName) || !nameOk(f.lastName)) throw new HttpsError('invalid-argument', 'Prénom et nom : lettres uniquement, 2 caractères minimum.');
  if (f.email.length > 200 || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(f.email)) throw new HttpsError('invalid-argument', 'Adresse e-mail invalide.');
  if (f.password.length < 8 || f.password.length > 200 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) throw new HttpsError('invalid-argument', 'Mot de passe : 8 caractères minimum, avec une lettre et un chiffre.');
  return f;
}

/** Compte existant pour cet e-mail. Un essai resté sans confirmation (ni profil, ni rôle) peut être repris. */
async function existingAccount(email) {
  const user = await getAuth().getUserByEmail(email).catch((e) => {
    if (e.code === 'auth/user-not-found') return null;
    throw e;
  });
  if (!user) return { user: null, blocked: false };
  const profile = await db.collection('users').doc(user.uid).get();
  return { user, blocked: user.emailVerified || profile.exists || (await isAdmin(user.uid)) };
}

async function hit(key, max, windowMs) {
  const ref = db.collection('rateLimits').doc(sha(key));
  return db.runTransaction(async (t) => {
    const d = (await t.get(ref)).data();
    const now = Date.now();
    const fresh = !d || d.until <= now;
    if (!fresh && d.n >= max) return false;
    t.set(ref, { n: fresh ? 1 : d.n + 1, until: fresh ? now + windowMs : d.until });
    return true;
  });
}

export const requestSignupCode = onCall({ secrets: [SMTP_URL] }, async (req) => {
  const f = readSignup(req.data);
  if ((await existingAccount(f.email)).blocked) throw new HttpsError('already-exists', 'Un compte existe déjà avec cet e-mail. Connectez-vous.');
  if (!(await hit(`mail:${f.email}`, 5, 3600000)) || !(await hit(`ip:${req.rawRequest?.ip || 'inconnue'}`, 30, 3600000))) {
    throw new HttpsError('resource-exhausted', 'Trop de codes demandés. Réessayez dans une heure.');
  }
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const salt = crypto.randomBytes(16).toString('hex');
  const ref = db.collection('pendingSignups').doc(sha(f.email));
  const { subject, ...content } = codeEmail(f.firstName, code);
  try {
    await sendEmail(f.email, subject, content);
  } catch (e) {
    logger.error('Code de confirmation', e.message);
    throw new HttpsError('unavailable', "Le code n'a pas pu être envoyé.");
  }
  // Le délai démarre une fois l'e-mail remis au serveur d'envoi.
  await ref.set({ hash: sha(salt + code), salt, tries: 0, expiresAt: Timestamp.fromMillis(Date.now() + CODE_TTL) });
  return { seconds: CODE_TTL / 1000 };
});

export const confirmSignup = onCall(async (req) => {
  const f = readSignup(req.data);
  const code = String(req.data?.code || '').replace(/\D/g, '');
  const ref = db.collection('pendingSignups').doc(sha(f.email));
  const verdict = await db.runTransaction(async (t) => {
    const d = (await t.get(ref)).data();
    if (!d || d.expiresAt.toMillis() < Date.now() || d.tries >= MAX_TRIES) {
      if (d) t.delete(ref);
      return 'expired';
    }
    if (!crypto.timingSafeEqual(Buffer.from(sha(d.salt + code)), Buffer.from(d.hash))) {
      t.update(ref, { tries: d.tries + 1 });
      return 'wrong';
    }
    t.delete(ref);
    return 'ok';
  });
  if (verdict === 'expired') throw new HttpsError('deadline-exceeded', 'Le délai de 2 minutes est dépassé. Recommencez la création du compte.');
  if (verdict === 'wrong') throw new HttpsError('permission-denied', 'Code incorrect. Vérifiez les 6 chiffres reçus par e-mail.');

  const { user, blocked } = await existingAccount(f.email);
  if (blocked) throw new HttpsError('already-exists', 'Un compte existe déjà avec cet e-mail. Connectez-vous.');
  const auth = { password: f.password, displayName: `${f.firstName} ${f.lastName}`, emailVerified: true };
  const { uid } = user ? await getAuth().updateUser(user.uid, auth) : await getAuth().createUser({ email: f.email, ...auth });
  await db.collection('users').doc(uid).set({
    firstName: f.firstName, lastName: f.lastName, email: f.email, followedMarkets: [],
    notificationPrefs: DEFAULT_PREFS, onboarded: false, createdAt: FieldValue.serverTimestamp(),
  });
  return { ok: true };
});

// ---------------------------------------------------------------- mot de passe oublié
export const requestPasswordReset = onCall({ secrets: [SMTP_URL] }, async (req) => {
  const email = String(req.data?.email || '').trim().toLowerCase();
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpsError('invalid-argument', 'Adresse e-mail invalide.');
  if (!(await hit(`reset:${email}`, 4, 3600000)) || !(await hit(`reset-ip:${req.rawRequest?.ip || 'inconnue'}`, 20, 3600000))) {
    throw new HttpsError('resource-exhausted', 'Trop de demandes. Réessayez dans une heure.');
  }
  const user = await getAuth().getUserByEmail(email).catch((e) => {
    if (e.code === 'auth/user-not-found') return null;
    throw e;
  });
  if (!user || user.disabled) return { ok: true }; // même réponse : on ne révèle pas si un compte existe
  try {
    const link = await getAuth().generatePasswordResetLink(email);
    await sendEmail(email, 'Votre nouveau mot de passe MarketDay', resetEmail(user.displayName?.split(' ')[0], new URL(link).searchParams.get('oobCode')));
  } catch (e) {
    logger.error('Mot de passe oublié', e.message);
    throw new HttpsError('unavailable', "L'e-mail n'a pas pu être envoyé.");
  }
  return { ok: true };
});

// ---------------------------------------------------------------- bienvenue
export const onUserCreated = onDocumentCreated({ document: 'users/{uid}', secrets: [SMTP_URL] }, async (event) => {
  const user = event.data?.data();
  if (!user) return;
  await notifyUser(
    event.params.uid,
    user,
    {
      title: `Bienvenue sur MarketDay, ${user.firstName || ''} !`,
      body: 'Votre compte est confirmé et votre premier mois est offert. Suivez vos marchés (★) pour être prévenu automatiquement avant leur ouverture.',
      cta: { label: 'Choisir mes marchés', path: '/marches' },
      type: 'welcome',
      email: welcomeEmail(user),
    },
    {},
    { always: true }
  );
});

// ---------------------------------------------------------------- service client
export const onMessageCreated = onDocumentCreated({ document: 'messages/{id}', secrets: [SMTP_URL] }, async (event) => {
  const m = event.data?.data();
  if (!m) return;
  const general = await getSettings('general', {});
  await sendEmail(general.supportEmail || CONTACT_EMAIL, `Message client : ${String(m.subject || '').slice(0, 80)}`, {
    title: 'Nouveau message client',
    paragraphs: [m.message],
    rows: [['Nom', m.name || ''], ['E-mail', m.email || ''], ['Type', m.kind || '']],
    cta: { label: 'Ouvrir la messagerie', path: '/admin/messages' },
  }, { replyTo: m.email });
});

// ---------------------------------------------------------------- comptes supprimés
// Un compte supprimé dans Firebase Authentication disparaît aussi du site (profil et données).
// Les paiements sont conservés : ce sont des pièces comptables.
export const onAccountDeleted = functionsV1.region('europe-west1').auth.user().onDelete((user) =>
  db.recursiveDelete(db.collection('users').doc(user.uid))
);

async function removeOrphanProfiles() {
  const refs = await db.collection('users').listDocuments();
  let removed = 0;
  for (let i = 0; i < refs.length; i += 100) {
    const batch = refs.slice(i, i + 100);
    const { users } = await getAuth().getUsers(batch.map((r) => ({ uid: r.id })));
    const alive = new Set(users.map((u) => u.uid));
    for (const ref of batch) {
      if (alive.has(ref.id)) continue;
      await db.recursiveDelete(ref);
      removed++;
    }
  }
  return removed;
}
/** Appelé par le tableau de bord : retire les profils dont le compte a été supprimé dans Firebase. */
export const syncAccounts = onCall(async (req) => {
  await requireAdmin(req);
  return { removed: await removeOrphanProfiles() };
});

/** Clé publique nécessaire à un téléphone pour s'abonner aux notifications. */
export const getPushKey = onCall(async (req) => {
  if (!req.auth?.uid) throw new HttpsError('unauthenticated', 'Connexion requise.');
  return { key: (await getVapid()).publicKey };
});

// ---------------------------------------------------------------- rappels planifiés
// Passage toutes les 5 minutes ; la fenêtre plus large rattrape un passage manqué, `once` évite les doublons.
const WINDOW = 20 * 60000;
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
const DEFAULT_EXPIRY_REMINDERS = [
  { key: '3j', label: '3 jours avant', minutesBefore: 4320, enabled: true },
  { key: '1j', label: '1 jour avant', minutesBefore: 1440, enabled: true },
  { key: '2h', label: '2 heures avant', minutesBefore: 120, enabled: true },
];
const alertWhen = (min) => (min >= 1440 && min % 1440 === 0 ? `dans ${min / 1440} jour${min > 1440 ? 's' : ''}` : min >= 60 && min % 60 === 0 ? `dans ${min / 60} heure${min > 60 ? 's' : ''}` : `dans ${min} minutes`);
const TRIAL_MS = 30 * 86400000; // 1 mois offert à chaque nouveau compte client
const trialEndOf = (u) => (u.createdAt?.toMillis?.() || 0) + TRIAL_MS;
const activeSub = (u, now) => (u.subscription?.accessUntil?.toMillis?.() || 0) > now || trialEndOf(u) > now;

export const reminders = onSchedule({ schedule: 'every 5 minutes', timeZone: 'Africa/Porto-Novo', secrets: [SMTP_URL], timeoutSeconds: 300 }, () => runReminders(Date.now()));

export async function runReminders(now) {
  const settings = await getSettings('notifications', {});
  const allowed = settings.channels || {};

  // 1) Alertes des jours de marché : X minutes avant l'heure d'ouverture (par défaut 3 jours, 1 jour et 1 heure avant),
  //    pour chaque utilisateur qui suit le marché, sur les canaux qu'il a choisis (téléphone, e-mail, application).
  const alerts = (settings.marketAlerts || DEFAULT_MARKET_ALERTS).filter((x) => x.enabled);
  const maxBefore = Math.max(0, ...alerts.map((a) => a.minutesBefore));
  const stored = (await db.collection('markets').get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  // Comme le site, on utilise les marchés du cahier des charges tant que la base est vide.
  const markets = (stored.length ? stored : SEED_MARKETS).filter((m) => !m.hidden);
  for (const m of markets) {
    // Un marché ouvert tous les jours ne déclenche pas d'alerte : ce serait plusieurs messages par jour.
    if (m.recurrence?.type === 'interval' && m.recurrence.everyDays === 1) continue;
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
            body: `${m.name} (${m.locality}) se tient le ${formatDate(d.date)}, ouverture vers ${openTime}${d.verified ? '' : ' (date estimée, à confirmer)'}. Pensez à préparer votre bloc-notes d'achats.`,
            cta: { label: 'Voir le marché', path: `/marches/${m.id}` },
            type: 'market',
          }, allowed);
        }
      }
    }
  }

  // 2) Rappels avant expiration de l'abonnement (+ procédure de renouvellement)
  for (const r of (settings.expiryReminders || DEFAULT_EXPIRY_REMINDERS).filter((x) => x.enabled)) {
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
        title: `⏳ Votre abonnement expire ${alertWhen(r.minutesBefore)}`,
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
        body: 'Pour garder vos rappels de marché et votre bloc-notes, choisissez une formule (dès 200 FCFA/mois) dans Mon espace › Abonnement. La période payée commence à la fin de votre mois gratuit.',
        cta: { label: 'Choisir une formule', path: '/compte/abonnement' },
        type: 'expiry',
      } : {
        title: 'Votre mois gratuit est terminé',
        body: 'Merci d\'avoir essayé MarketDay ! Abonnez-vous dès 200 FCFA/mois pour réactiver les rappels et le bloc-notes.',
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
      body: "Les rappels et le bloc-notes sont suspendus. Renouvelez en un clic pour les réactiver immédiatement.",
      cta: { label: 'Payer et réactiver', path: '/compte/abonnement' },
      type: 'expiry',
    }, allowed);
  }
}
