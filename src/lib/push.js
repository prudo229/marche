import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../firebase';

// Notifications sur le téléphone, même application fermée.
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const pushPermission = () => (pushSupported() ? Notification.permission : 'unsupported');

const toBytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const idOf = async (endpoint) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)))].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function currentSub() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg?.pushManager.getSubscription() ?? null;
}

async function save(uid, sub) {
  const { endpoint, keys } = sub.toJSON();
  await setDoc(doc(db, 'users', uid, 'pushSubs', await idOf(endpoint)), { endpoint, p256dh: keys.p256dh, auth: keys.auth, createdAt: serverTimestamp() });
}

export async function enablePush(uid) {
  if (!pushSupported()) throw new Error("Ce navigateur ne gère pas les notifications. Sur iPhone, installez d'abord l'application sur l'écran d'accueil.");
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications refusées. Autorisez-les dans les réglages du navigateur pour ce site.');
  const reg = await navigator.serviceWorker.ready;
  let key;
  try {
    key = (await httpsCallable(functions, 'getPushKey')()).data.key;
  } catch {
    throw new Error("Le service de notification n'est pas encore en service. Réessayez plus tard.");
  }
  const options = { userVisibleOnly: true, applicationServerKey: toBytes(key) };
  let sub;
  try {
    sub = await reg.pushManager.subscribe(options);
  } catch (e) {
    const old = await reg.pushManager.getSubscription();
    if (!old) throw e;
    await old.unsubscribe(); // ancienne clé
    sub = await reg.pushManager.subscribe(options);
  }
  await save(uid, sub);
}

/** Après connexion : rattache ce téléphone au compte connecté. */
export async function refreshPush(uid) {
  const sub = await currentSub();
  if (sub && pushPermission() === 'granted') await save(uid, sub);
}

/** À la déconnexion ou sur demande : ce téléphone ne reçoit plus les messages du compte. */
export async function detachPush(uid) {
  const sub = await currentSub();
  if (sub) await deleteDoc(doc(db, 'users', uid, 'pushSubs', await idOf(sub.endpoint)));
}
export async function disablePush(uid) {
  await detachPush(uid);
  await (await currentSub())?.unsubscribe();
}
