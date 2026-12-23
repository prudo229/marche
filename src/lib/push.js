import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';

// Notifications sur le téléphone (OneSignal), même application fermée.
// Le script OneSignal n'est chargé que si l'utilisateur active les notifications.
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const pushPermission = () => (pushSupported() ? Notification.permission : 'unsupported');

const FLAG = 'jdm-push'; // présent si ce téléphone a activé les notifications ; contient l'identifiant du compte une fois le serveur informé
const NOT_READY = "Le service de notification n'est pas encore en service. Réessayez plus tard.";
let ready;

function load() {
  ready ||= (async () => {
    const res = await fetch('/api/config');
    const appId = res.ok && res.headers.get('Content-Type')?.includes('json') ? (await res.json()).oneSignalAppId : null;
    if (!appId) throw new Error(NOT_READY);
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    return await new Promise((resolve, reject) => {
      const fail = () => reject(new Error('Le service de notification ne répond pas. Vérifiez votre connexion, puis réessayez.'));
      const timer = setTimeout(fail, 20000);
      window.OneSignalDeferred.push(async (OneSignal) => {
        try {
          await OneSignal.init({
            appId,
            // Dossier séparé : le fichier sw.js du site (mode hors ligne) garde sa place.
            serviceWorkerPath: 'push/onesignal/OneSignalSDKWorker.js',
            serviceWorkerParam: { scope: '/push/onesignal/' },
            welcomeNotification: { disable: true },
          });
          clearTimeout(timer);
          resolve(OneSignal);
        } catch (e) {
          console.error('OneSignal', e);
          fail();
        }
      });
      const s = document.createElement('script');
      s.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
      s.async = true;
      s.onerror = fail;
      document.head.append(s);
    });
  })().catch((e) => { ready = undefined; throw e; });
  return ready;
}

// Message « Autoriser les notifications » : reproposé 2 jours après « Plus tard », 30 jours après une désactivation volontaire.
const ASK = 'jdm-push-ask';
export const canAsk = () => Number(localStorage.getItem(ASK) || 0) < Date.now();
export const askLater = (days = 2) => localStorage.setItem(ASK, String(Date.now() + days * 86400000));

export const enabledHere = () => pushPermission() === 'granted' && !!localStorage.getItem(FLAG);

/** Le serveur n'envoie pas en plus un e-mail à ceux qui reçoivent déjà les notifications. */
async function tellServer(uid, phone) {
  await updateDoc(doc(db, 'users', uid), { 'notificationPrefs.phone': phone }).then(() => { if (phone) localStorage.setItem(FLAG, uid); }).catch(() => {});
}

/** Les notifications sont-elles actives sur ce téléphone ? */
export async function currentSub() {
  return enabledHere();
}

export async function enablePush(uid) {
  if (!pushSupported()) throw new Error("Ce navigateur ne gère pas les notifications. Sur iPhone, installez d'abord l'application sur l'écran d'accueil.");
  // Demandé en premier : le navigateur exige que la question suive directement le clic.
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications refusées. Autorisez-les dans les réglages du navigateur pour ce site.');
  const OneSignal = await load();
  await OneSignal.login(uid);
  await OneSignal.User.PushSubscription.optIn();
  localStorage.setItem(FLAG, '1');
  window.dispatchEvent(new Event('push-change'));
  await tellServer(uid, true);
}

/** Après connexion : rattache ce téléphone au compte connecté. */
export async function refreshPush(uid) {
  const flag = localStorage.getItem(FLAG);
  if (!flag) return;
  if (!enabledHere()) { // autorisation retirée dans les réglages du navigateur
    localStorage.removeItem(FLAG);
    return tellServer(uid, false);
  }
  await (await load()).login(uid);
  if (flag !== uid) await tellServer(uid, true);
}

/** À la déconnexion : ce téléphone ne reçoit plus les messages du compte. */
export async function detachPush(uid) {
  if (!enabledHere()) return;
  localStorage.setItem(FLAG, '1');
  await tellServer(uid, false);
  await (await load()).logout();
}
export async function disablePush(uid) {
  await (await load()).User.PushSubscription.optOut();
  localStorage.removeItem(FLAG);
  askLater(30);
  await tellServer(uid, false);
}
