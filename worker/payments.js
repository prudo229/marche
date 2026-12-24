import { DEFAULT_PLANS } from '../src/lib/seed.js';
import { beninDateStr, formatDate } from '../src/lib/dates.js';
import { TRIAL_MS } from '../src/lib/trial.js';
import { limit, readJson, sameText } from './accounts.js';
import { requireUser } from './auth.js';
import { ask, callsMade } from './budget.js';
import { receiptEmail } from './emails.js';
import { commit, createDoc, createMany, getDoc, query, updateDoc } from './firestore.js';
import { ApiError } from './http.js';
import { queueMail } from './mail.js';
import { pushReady, sendPush } from './onesignal.js';

// Paiements par BATHOS Pay. Un abonnement n'est activé que si BATHOS, interrogé directement par ce serveur,
// confirme que l'argent est passé, avec le bon montant et la bonne référence.
const API = 'https://bathospay.com/api/v1';
const DAY = 86400000;
const GIVE_UP = 2 * DAY;
const PER_RUN = 3;
export const paymentsReady = (env) => Boolean(env.BATHOS_SECRET_KEY && env.BATHOS_WEBHOOK_SECRET);
const ms = (d) => (d instanceof Date ? d.getTime() : 0);
const unavailable = () => new ApiError(503, 'unavailable', "Le paiement en ligne n'est pas encore disponible. Réessayez un peu plus tard.");

async function bathos(env, path, { method = 'GET', body, key } = {}) {
  const res = await ask(env, API + path, {
    method, redirect: 'manual', signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${env.BATHOS_SECRET_KEY}`, 'Content-Type': 'application/json', Accept: 'application/json', ...(key ? { 'X-Idempotency-Key': key } : {}) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw Object.assign(new Error(`BATHOS ${method} ${res.status} ${String(data?.code || '').slice(0, 40)}`), { status: res.status });
  return data;
}

/** Crée le paiement et renvoie l'adresse de la page BATHOS. Le prix vient toujours de notre base. */
export async function createPayment(req, env) {
  const { uid, email } = await requireUser(req, env);
  if (!paymentsReady(env)) throw unavailable();
  const { planId } = await readJson(req);
  const now = Date.now();
  await limit(env, `payer:${uid}`, 15, now);
  const [settings, user] = await Promise.all([getDoc(env, 'settings/plans'), getDoc(env, `users/${uid}`)]);
  if (!user || user.disabled) throw new ApiError(403, 'permission-denied', 'Ce compte ne peut pas payer.');
  const plan = (settings?.plans || DEFAULT_PLANS).find((p) => p.id === planId);
  if (!plan || !Number.isInteger(plan.price) || plan.price < 1 || !(plan.days > 0)) throw new ApiError(400, 'invalid-argument', 'Formule inconnue.');

  const key = crypto.randomUUID();
  const ref = `MKD-${key.replace(/-/g, '').slice(0, 20).toUpperCase()}`;
  const name = `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Client';
  // Enregistré avant l'appel : aucun paiement ne peut exister chez BATHOS sans trace chez nous.
  await createDoc(env, 'payments', ref, {
    uid, email, customerName: name, planId: plan.id, planName: plan.name, amount: plan.price, days: plan.days,
    provider: 'bathos', status: 'pending', createdAt: new Date(now), nextCheckAt: new Date(now + 5 * 60000),
  });
  let url;
  try {
    const d = await bathos(env, '/checkout/create', { method: 'POST', key, body: {
      amount: plan.price, currency: 'XOF', reference: ref, description: `Abonnement MarketDay ${plan.name}`, merchant_name: 'MarketDay',
      customer: { name, email }, return_url: `${env.SITE_URL}/paiement/retour?ref=${ref}`, cancel_url: `${env.SITE_URL}/tarifs`,
    } });
    url = new URL(d.checkout_url);
    if (url.protocol !== 'https:' || !/(^|\.)bathospay\.com$/.test(url.hostname) || !d.token) throw new Error('BATHOS : réponse inattendue');
    await updateDoc(env, `payments/${ref}`, { token: String(d.token) });
  } catch (e) {
    console.error('Paiement :', e.message);
    throw unavailable();
  }
  return { url: url.href, ref };
}

const STATUS = { completed: 'approved', failed: 'declined', canceled: 'canceled', cancelled: 'canceled', expired: 'canceled', refunded: 'refunded' };

/** Interroge BATHOS puis, si l'argent est passé, active l'abonnement. Un paiement n'est jamais compté deux fois. */
export async function settle(env, ref, now = Date.now()) {
  const first = await getDoc(env, `payments/${ref}`);
  if (!first) return null;
  if (first.status === 'approved' || first.status === 'anomalie') return first.status;
  const raw = await bathos(env, `/payments/${encodeURIComponent(first.token || ref)}`).catch((e) => { if (e.status === 404) return { status: 'pending' }; throw e; });
  const tx = raw.data?.status ? raw.data : raw;
  let status = STATUS[String(tx.status).toLowerCase()] || 'pending';
  if (status === 'approved' && (Number(tx.amount) !== first.amount || tx.currency !== 'XOF' || tx.reference !== ref)) {
    status = 'anomalie';
    console.error('Paiement incohérent', ref);
  }
  if (status !== 'approved') {
    const age = now - ms(first.createdAt);
    if (status === 'pending' && age > GIVE_UP) status = 'canceled';
    // Un premier essai refusé peut être suivi d'un essai réussi : on continue à vérifier pendant deux jours.
    const again = age < GIVE_UP && status !== 'anomalie' && status !== 'refunded';
    await commit(env, [{ path: `payments/${ref}`, fields: { status, nextCheckAt: again ? new Date(now + Math.max(5 * 60000, age / 2)) : null }, updateTime: first.updateTime }]);
    return status;
  }

  const graceHours = Number((await getDoc(env, 'settings/general'))?.graceHours) || 0;
  for (let i = 0; i < 4; i++) {
    const [p, u] = await Promise.all([getDoc(env, `payments/${ref}`), getDoc(env, `users/${first.uid}`)]);
    if (p.status === 'approved') return 'approved'; // une autre vérification simultanée l'a déjà activé
    if (!u) throw new Error(`Paiement ${ref} : client introuvable`);
    // Ni les jours déjà payés ni le mois gratuit ne sont perdus : la période commence après eux.
    const start = Math.max(now, ms(u.subscription?.expiresAt), ms(u.createdAt) + TRIAL_MS);
    const end = start + p.days * DAY;
    const receiptNumber = `MKD-${beninDateStr(now).replace(/-/g, '')}-${ref.slice(-6)}`;
    const saved = await commit(env, [
      { path: `payments/${ref}`, updateTime: p.updateTime, fields: { status: 'approved', approvedAt: new Date(now), periodEnd: new Date(end), receiptNumber, transactionId: String(tx.transaction_id || ref), operator: String(tx.operator || ''), nextCheckAt: null } },
      { path: `users/${p.uid}`, updateTime: u.updateTime, fields: { subscription: { planId: p.planId, expiresAt: new Date(end), accessUntil: new Date(end + graceHours * 3600000), lastPaymentId: ref, firstPaidAt: u.subscription?.firstPaidAt || new Date(now) } } },
    ]);
    if (saved) {
      await thank(env, ref, p, u, { start, end, receiptNumber }, now);
      return 'approved';
    }
  }
  throw new Error(`Paiement ${ref} : base occupée`);
}

/** Reçu et messages. L'abonnement est déjà actif : une panne ici ne doit rien annuler. */
async function thank(env, ref, p, u, { start, end, receiptNumber }, now) {
  const day = (t) => formatDate(beninDateStr(t), { withWeekday: false });
  const first = !u.subscription?.firstPaidAt;
  const title = first ? 'Votre abonnement est activé 🎉' : 'Votre abonnement est renouvelé ✅';
  const body = `Votre formule ${p.planName} est valable jusqu'au ${day(end)}.`;
  const r = await Promise.allSettled([
    createMany(env, [{ path: `users/${p.uid}/notifications/paiement_${ref}`, fields: { title, body, type: 'subscription', path: '/compte/paiements', read: false, createdAt: new Date(now) } }]),
    queueMail(env, 0, [{ id: `recu_${ref}`, to: u.email || p.email, content: receiptEmail(u.firstName, { first, planName: p.planName, amount: p.amount, receipt: receiptNumber, start: day(start), end: day(end) }) }], 3 * DAY, now),
    pushReady(env) ? sendPush(env, { key: `paiement_${ref}`, uids: [p.uid], title, body, path: '/compte/paiements' }) : null,
  ]);
  for (const x of r) if (x.status === 'rejected') console.error('Reçu :', x.reason?.message);
}

/** Page de retour : le client demande où en est SON paiement. */
export async function checkPayment(req, env) {
  const { uid } = await requireUser(req, env);
  if (!paymentsReady(env)) throw unavailable();
  const ref = String((await readJson(req)).ref || '');
  if (!/^MKD-[0-9A-F]{20}$/.test(ref) || (await getDoc(env, `payments/${ref}`))?.uid !== uid) throw new ApiError(404, 'unknown-payment', 'Paiement introuvable.');
  await limit(env, `verifier:${uid}`, 120, Date.now());
  try { return { status: await settle(env, ref) }; } catch (e) {
    console.error('Vérification :', e.message);
    return { status: 'pending' }; // nouvel essai automatique au prochain passage
  }
}

/** Avis envoyé par BATHOS. La signature est contrôlée, puis le paiement est relu chez BATHOS. */
export async function bathosWebhook(req, env) {
  if (!paymentsReady(env)) throw unavailable();
  const raw = await req.text();
  if (raw.length > 50000) throw new ApiError(413, 'too-large', 'Message trop long.');
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(env.BATHOS_WEBHOOK_SECRET.trim()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const good = [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(raw)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const given = (req.headers.get('X-Bathos-Signature') || '').trim().toLowerCase().replace(/^sha256=/, '');
  if (!sameText(good, given)) throw new ApiError(401, 'bad-signature', 'Signature invalide.');
  let ref;
  try { ref = String(JSON.parse(raw).data?.reference || ''); } catch { ref = ''; }
  // Une panne renvoie une erreur 500 : BATHOS peut réessayer, et notre vérification automatique prend le relais.
  if (/^MKD-[0-9A-F]{20}$/.test(ref)) await settle(env, ref);
  return { ok: true };
}

/** Paiements restés en attente : revérifiés automatiquement, de plus en plus espacés, pendant deux jours. */
export async function recheckPayments(env, now = Date.now()) {
  if (!paymentsReady(env)) return;
  for (const p of await query(env, 'payments', { where: [['nextCheckAt', 'LESS_THAN_OR_EQUAL', new Date(now)]], limit: PER_RUN })) {
    if (callsMade(env) > 32) return; // une vérification demande jusqu'à neuf appels : la suite au prochain passage
    try { await settle(env, p.id, now); } catch (e) {
      console.error('Vérification', p.id, e.message);
      await updateDoc(env, `payments/${p.id}`, { nextCheckAt: new Date(now + 15 * 60000) }).catch(() => {});
    }
  }
}
