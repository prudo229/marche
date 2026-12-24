import { DEFAULT_PREFS } from '../src/lib/contact.js';
import { ask } from './budget.js';
import { codeEmail, resetEmail, welcomeEmail } from './emails.js';
import { accessToken, createDoc, createMany, deleteMany, getDoc, increment, setDoc } from './firestore.js';
import { ApiError } from './http.js';
import { mailReady, queueMail, sendNow } from './mail.js';
import { isEmail } from './smtp.js';

// Inscription avec code et mot de passe oublié.
export const SUPER_ADMIN_UID = '1FB9HiQH4CaWFyIwyyYJQShr4fd2';
const CODE_TTL = 2 * 60000; // le compte n'existe pas tant que le code n'est pas saisi
const MAX_TRIES = 5;
const HOUR = 3600000;

const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
export const sameText = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
function randomCode() {
  const max = 4294000000; // multiple de 1 000 000 : tous les codes ont la même probabilité
  for (;;) { const [n] = crypto.getRandomValues(new Uint32Array(1)); if (n < max) return String(n % 1000000).padStart(6, '0'); }
}
const invalid = (m) => new ApiError(400, 'invalid-argument', m);
const unavailable = (m) => new ApiError(503, 'unavailable', m);

export async function identity(env, action, body) {
  const res = await ask(env, `https://identitytoolkit.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/accounts${action}`, {
    method: 'POST', headers: { Authorization: `Bearer ${await accessToken(env)}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Comptes Firebase ${res.status} ${String(data.error?.message || '').split(' ')[0]}`);
  return data;
}
const findUser = async (env, email) => (await identity(env, ':lookup', { email: [email] })).users?.[0] || null;

/** Au plus `max` demandes par heure et par clé. */
export async function limit(env, key, max, now) {
  const slot = Math.floor(now / HOUR);
  const n = await increment(env, `rateLimits/${await sha(`${key}|${slot}`)}`, 'n', 1, { until: new Date((slot + 1) * HOUR) });
  if (n > max) throw new ApiError(429, 'resource-exhausted', 'Trop de demandes. Réessayez dans une heure.');
}
const ipOf = (req) => req.headers.get('CF-Connecting-IP') || 'inconnue';

export async function readJson(req) {
  if (Number(req.headers.get('Content-Length') || 0) > 5000) throw invalid('Demande trop longue.');
  const d = await req.json().catch(() => null);
  if (!d || typeof d !== 'object') throw invalid('Demande illisible.');
  return d;
}
function readPerson(d) {
  const clean = (v) => String(v || '').trim();
  const f = { firstName: clean(d.firstName), lastName: clean(d.lastName), email: clean(d.email).toLowerCase() };
  const ok = (n) => /^[\p{L}' -]{2,60}$/u.test(n);
  if (!ok(f.firstName) || !ok(f.lastName)) throw invalid('Prénom et nom : lettres uniquement, 2 caractères minimum.');
  if (!isEmail(f.email)) throw invalid('Adresse e-mail invalide.');
  return f;
}

/** Compte déjà lié à cet e-mail. Un essai resté sans confirmation (ni profil, ni rôle) peut être repris. */
export async function existing(env, email) {
  const user = await findUser(env, email);
  if (!user) return null;
  const taken = user.emailVerified || user.localId === SUPER_ADMIN_UID || (await getDoc(env, `users/${user.localId}`)) || (await getDoc(env, `admins/${user.localId}`));
  if (taken) throw new ApiError(409, 'already-exists', 'Un compte existe déjà avec cet e-mail. Connectez-vous.');
  return user;
}

export async function requestCode(req, env) {
  if (!mailReady(env)) throw unavailable("L'envoi des codes n'est pas encore en service.");
  const f = readPerson(await readJson(req));
  const now = Date.now();
  await limit(env, `ip:${ipOf(req)}`, 30, now);
  await limit(env, `code:${f.email}`, 5, now);
  await existing(env, f.email);
  const code = randomCode();
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  try { await sendNow(env, f.email, codeEmail(f.firstName, code)); } catch (e) {
    console.error('Code de confirmation :', e.message);
    throw unavailable("Le code n'a pas pu être envoyé.");
  }
  // Le délai démarre une fois l'e-mail remis à Gmail.
  await setDoc(env, `pendingSignups/${await sha(f.email)}`, { hash: await sha(salt + code), salt, tries: 0, expiresAt: new Date(Date.now() + CODE_TTL) });
  return { seconds: CODE_TTL / 1000 };
}

export async function confirmCode(req, env) {
  const d = await readJson(req);
  const f = readPerson(d);
  const password = String(d.password || '');
  if (password.length < 8 || password.length > 200 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) throw invalid('Mot de passe : 8 caractères minimum, avec une lettre et un chiffre.');
  const now = Date.now();
  await limit(env, `essai-ip:${ipOf(req)}`, 100, now);
  const path = `pendingSignups/${await sha(f.email)}`;
  const expired = new ApiError(410, 'deadline-exceeded', 'Le délai de 2 minutes est dépassé. Recommencez la création du compte.');
  const p = await getDoc(env, path);
  if (!(p?.expiresAt?.getTime() >= now)) throw expired;
  // Compté avant la comparaison : des essais simultanés ne donnent pas plus de 5 chances.
  if ((await increment(env, path, 'tries', 1)) > MAX_TRIES) throw expired;
  if (!sameText(await sha(p.salt + String(d.code || '').replace(/\D/g, '')), p.hash)) throw new ApiError(403, 'wrong-code', 'Code incorrect. Vérifiez les 6 chiffres reçus par e-mail.');

  const user = await existing(env, f.email);
  const account = { password, displayName: `${f.firstName} ${f.lastName}`, emailVerified: true };
  const uid = user ? user.localId : (await identity(env, '', { email: f.email, ...account })).localId;
  if (user) await identity(env, ':update', { localId: uid, ...account });
  await createDoc(env, 'users', uid, { ...f, followedMarkets: [], notificationPrefs: DEFAULT_PREFS, onboarded: false, createdAt: new Date() });
  // Le compte est créé : une panne ci-dessous ne doit pas le faire croire raté.
  await Promise.allSettled([
    deleteMany(env, [path]),
    queueMail(env, 1, [{ id: `bienvenue_${uid}`, to: f.email, content: welcomeEmail(f.firstName) }]),
    createMany(env, [{ path: `users/${uid}/notifications/bienvenue`, fields: {
      title: `Bienvenue sur MarketDay, ${f.firstName} !`, body: 'Ton premier mois est offert. Suis tes marchés (★) pour être prévenu avant leur ouverture.',
      type: 'welcome', path: '/marches', read: false, createdAt: new Date(),
    } }]),
  ]);
  return { ok: true };
}

export async function requestReset(req, env) {
  if (!mailReady(env)) throw unavailable("L'envoi des e-mails n'est pas encore en service.");
  const email = String((await readJson(req)).email || '').trim().toLowerCase();
  if (!isEmail(email)) throw invalid('Adresse e-mail invalide.');
  const now = Date.now();
  await limit(env, `reset-ip:${ipOf(req)}`, 20, now);
  await limit(env, `reset:${email}`, 4, now);
  const user = await findUser(env, email);
  if (!user || user.disabled) return { ok: true }; // même réponse : on ne révèle pas si un compte existe
  try {
    const { oobLink } = await identity(env, ':sendOobCode', { requestType: 'PASSWORD_RESET', email, returnOobLink: true });
    await sendNow(env, email, resetEmail(user.displayName?.split(' ')[0], new URL(oobLink).searchParams.get('oobCode')));
  } catch (e) {
    console.error('Mot de passe oublié :', e.message);
    throw unavailable("L'e-mail n'a pas pu être envoyé.");
  }
  return { ok: true };
}
