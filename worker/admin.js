import { existing, identity, limit, readJson, SUPER_ADMIN_UID } from './accounts.js';
import { requireUser } from './auth.js';
import { inviteEmail } from './emails.js';
import { createDoc, deleteMany, getDoc, listDocs, setDoc } from './firestore.js';
import { ApiError } from './http.js';
import { mailReady, sendNow } from './mail.js';
import { deleteUser as deletePushUser, pushReady } from './onesignal.js';
import { isEmail } from './smtp.js';

/** Réservé aux administrateurs. `fresh` : le mot de passe doit avoir été saisi il y a moins de 10 minutes. */
async function requireAdmin(req, env, { fresh = false } = {}) {
  const user = await requireUser(req, env);
  if (user.uid !== SUPER_ADMIN_UID && !(await getDoc(env, `admins/${user.uid}`))) throw new ApiError(403, 'permission-denied', 'Réservé aux administrateurs.');
  if (fresh && Date.now() / 1000 - user.authTime > 600) throw new ApiError(401, 'recent-login', 'Par sécurité, saisissez de nouveau votre mot de passe.');
  return user;
}

/** Un administrateur crée un compte administrateur. La personne choisit elle-même son mot de passe grâce à l'e-mail reçu. */
export async function createAdmin(req, env) {
  const by = await requireAdmin(req, env, { fresh: true });
  if (!mailReady(env)) throw new ApiError(503, 'unavailable', "L'envoi des e-mails n'est pas en service.");
  const d = await readJson(req);
  const name = String(d.name || '').trim().replace(/\s+/g, ' ');
  const email = String(d.email || '').trim().toLowerCase();
  if (!/^[\p{L}' .-]{3,80}$/u.test(name)) throw new ApiError(400, 'invalid-argument', 'Nom : lettres uniquement, 3 caractères minimum.');
  if (!isEmail(email)) throw new ApiError(400, 'invalid-argument', 'Adresse e-mail invalide.');
  await limit(env, `admin:${by.uid}`, 10, Date.now());
  let user;
  try { user = await existing(env, email); } catch (e) {
    if (e.code === 'already-exists') throw new ApiError(409, 'already-exists', "Cette adresse a déjà un compte. Un administrateur doit utiliser une adresse différente de son compte client.");
    throw e;
  }
  const secret = [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, '0')).join(''); // jamais communiqué
  const account = { password: `Aa1${secret}`, displayName: name };
  const uid = user ? user.localId : (await identity(env, '', { email, ...account })).localId;
  if (user) await identity(env, ':update', { localId: uid, ...account });
  await createDoc(env, 'admins', uid, { email, name, grantedBy: by.uid, grantedByEmail: by.email, grantedAt: new Date() });
  try {
    const { oobLink } = await identity(env, ':sendOobCode', { requestType: 'PASSWORD_RESET', email, returnOobLink: true });
    await sendNow(env, email, inviteEmail(name, by.email, new URL(oobLink).searchParams.get('oobCode')));
    return { ok: true, sent: true };
  } catch (e) {
    console.error('Invitation administrateur :', e.message);
    return { ok: true, sent: false };
  }
}

// ---------- comptes supprimés dans Firebase Authentication ----------
const HOUR = 3600000;
const STATE = 'serverPrivate/cleanup';
const PAGES = 3; // environ 300 profils contrôlés par passage
const MAX_REMOVED = 3; // jusqu'à onze appels par compte effacé (voir budget.js) ; la suite est traitée au passage suivant

/** Parmi ces identifiants, ceux qui n'ont plus de compte de connexion. */
async function missing(env, uids) {
  if (!uids.length) return [];
  const { users = [] } = await identity(env, ':lookup', { localId: [...new Set([SUPER_ADMIN_UID, ...uids])] });
  const alive = new Set(users.map((u) => u.localId));
  // Témoin : l'administrateur principal existe toujours. S'il manque, la réponse n'est pas fiable et rien n'est effacé.
  if (!alive.has(SUPER_ADMIN_UID)) throw new Error('réponse de Firebase incomplète : aucun effacement');
  return uids.filter((u) => !alive.has(u));
}

/** Efface les données d'un compte supprimé. Les paiements sont conservés : ce sont des pièces comptables. */
async function erase(env, uid) {
  if (pushReady(env)) await deletePushUser(env, uid);
  for (const sub of ['notifications', 'shoppingList', 'notepad', 'pushSubs']) {
    const { docs, next } = await listDocs(env, `users/${uid}/${sub}`, { pageSize: 300, field: 'createdAt' });
    if (docs.length) await deleteMany(env, docs.map((d) => `users/${uid}/${sub}/${d.id}`));
    if (next) return false; // beaucoup de données : la fiche est gardée, on continue au prochain passage
  }
  await deleteMany(env, [`users/${uid}`]); // en dernier : une panne avant cette ligne sera reprise
  return true;
}

/** Une fois par heure (minute 35, à l'écart des rappels envoyés aux heures rondes). */
export async function cleanDeletedAccounts(env, { max = MAX_REMOVED, now = Date.now() } = {}) {
  const state = (await getDoc(env, STATE)) || {};
  let pageToken = state.pageToken || '';
  let removed = 0, full = false;
  for (let i = 0; i < PAGES && !full; i++) {
    const page = await listDocs(env, 'users', { pageSize: 99, pageToken, field: 'createdAt' }).catch((e) => { if (pageToken) return { docs: [], next: '' }; throw e; });
    // Un profil tout récent peut précéder de peu son compte : on lui laisse une heure.
    const uids = page.docs.filter((d) => !(d.createdAt instanceof Date) || now - d.createdAt.getTime() > HOUR).map((d) => d.id);
    const gone = await missing(env, uids);
    for (const uid of gone) {
      if (removed >= max) { full = true; break; }
      if ((await missing(env, [uid])).length && uid !== SUPER_ADMIN_UID) { await erase(env, uid); removed++; }
    }
    if (full) break; // même page au prochain passage
    pageToken = page.next;
    if (!pageToken) break;
  }
  if (removed < max) {
    const admins = (await listDocs(env, 'admins', { field: 'email' })).docs.map((d) => d.id);
    const gone = await missing(env, admins);
    if (gone.length) await deleteMany(env, gone.map((u) => `admins/${u}`));
  }
  if (removed || pageToken !== (state.pageToken || '')) await setDoc(env, STATE, { pageToken, at: new Date(now), removed });
  return { removed, more: full || Boolean(pageToken) };
}

/** Tableau de bord : retire les comptes supprimés avant de compter les clients. */
export async function syncAccounts(req, env) {
  const { uid } = await requireAdmin(req, env);
  await limit(env, `comptes:${uid}`, 300, Date.now());
  return cleanDeletedAccounts(env);
}
