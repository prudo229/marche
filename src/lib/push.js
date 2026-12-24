import { updateUser } from './store';

// Notifications sur le téléphone (OneSignal), même application fermée.
// Le script OneSignal n'est chargé que si l'utilisateur active les notifications.
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const pushPermission = () => (pushSupported() ? Notification.permission : 'unsupported');

const FLAG = 'jdm-push'; // présent si ce téléphone a activé les notifications ; contient l'identifiant du compte une fois le serveur informé
const NOT_READY = "Le service de notification n'est pas encore en service. Réessayez plus tard.";
const SLOW = 'Le service de notification ne répond pas. Vérifiez votre connexion, puis réessayez.';
let ready;

/** Charge et démarre OneSignal, une seule fois par page (un second démarrage serait refusé). */
function start() {
  ready ||= (async () => {
    const res = await fetch('/api/config').catch(() => { throw new Error(SLOW); });
    const appId = res.ok && res.headers.get('Content-Type')?.includes('json') ? (await res.json()).oneSignalAppId : null;
    if (!appId) throw new Error(NOT_READY);
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
      s.async = true;
      s.onload = resolve;
      s.onerror = () => { s.remove(); reject(new Error(SLOW)); };
      document.head.append(s);
    });
    return new Promise((resolve, reject) => {
      window.OneSignalDeferred.push(async (OneSignal) => {
        try {
          await OneSignal.init({
            appId,
            // Dossier séparé : le fichier sw.js du site (mode hors ligne) garde sa place.
            serviceWorkerPath: 'push/onesignal/OneSignalSDKWorker.js',
            serviceWorkerParam: { scope: '/push/onesignal/' },
            welcomeNotification: { disable: true },
          });
          resolve(OneSignal);
        } catch (e) {
          console.error('OneSignal', e);
          reject(new Error(SLOW));
        }
      });
    });
  })().catch((e) => { ready = undefined; throw e; });
  return ready;
}
/** Attend 25 secondes au plus. Le démarrage continue ensuite : un nouvel essai en profite au lieu de tout recommencer. */
function load() {
  let t;
  const late = new Promise((_, no) => { t = setTimeout(() => no(new Error(SLOW)), 25000); });
  return Promise.race([start(), late]).finally(() => clearTimeout(t));
}
/** Prépare le service pendant que le client lit le message : l'activation est ensuite plus rapide. */
export const preparePush = () => { if (pushSupported()) start().catch(() => {}); };

// Message « Autoriser les notifications » : reproposé 2 jours après « Plus tard », 30 jours après une désactivation volontaire.
const ASK = 'jdm-push-ask';
export const canAsk = () => Number(localStorage.getItem(ASK) || 0) < Date.now();
export const askLater = (days = 2) => localStorage.setItem(ASK, String(Date.now() + days * 86400000));

export const enabledHere = () => pushPermission() === 'granted' && !!localStorage.getItem(FLAG);

/** Note sur la fiche du client si son téléphone reçoit les notifications : ceux qui ne les ont pas reçoivent leurs e-mails en premier. */
async function tellServer(uid, phone) {
  await updateUser(uid, { 'notificationPrefs.phone': phone }).then(() => { if (phone) localStorage.setItem(FLAG, uid); }).catch(() => {});
}

/** Les notifications sont-elles actives sur ce téléphone ? */
export async function currentSub() {
  return enabledHere();
}

async function attach(uid) {
  const OneSignal = await load();
  await OneSignal.login(uid);
  await OneSignal.User.PushSubscription.optIn();
  tellServer(uid, true); // sans attendre : hors connexion, l'écriture reste en file
}

export async function enablePush(uid, onAllowed = () => {}) {
  if (!pushSupported()) throw new Error("Ce navigateur ne gère pas les notifications. Sur iPhone, installez d'abord l'application sur l'écran d'accueil.");
  // Demandé en premier : le navigateur exige que la question suive directement le clic.
  const answer = await Notification.requestPermission();
  if (answer === 'denied') throw new Error('Notifications bloquées. Autorisez-les dans les réglages du navigateur pour ce site.');
  if (answer !== 'granted') throw new Error("Vous n'avez pas encore répondu à la demande du téléphone. Réessayez, puis touchez « Autoriser ».");
  // Noté dès l'accord : si la connexion lâche ensuite, l'activation se termine toute seule à la prochaine ouverture.
  localStorage.setItem(FLAG, '1');
  onAllowed();
  await attach(uid);
  window.dispatchEvent(new Event('push-change'));
  confirmHere();
}

/** Une vraie notification dès l'activation : le client voit tout de suite si son téléphone les affiche. */
async function confirmHere() {
  try {
    const sw = await navigator.serviceWorker.ready;
    await sw.showNotification('🔔 Notifications activées', {
      body: 'Vos rappels de marché arriveront ici, même application fermée.',
      icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', tag: 'activation', data: { path: '/compte/notifications' },
    });
  } catch { /* simple confirmation */ }
}

/** Après connexion : rattache ce téléphone au compte connecté, et termine une activation interrompue. */
export async function refreshPush(uid) {
  const flag = localStorage.getItem(FLAG);
  if (!flag) return;
  if (!enabledHere()) { // autorisation retirée dans les réglages du navigateur
    localStorage.removeItem(FLAG);
    return tellServer(uid, false);
  }
  if (flag !== uid) return attach(uid);
  await (await load()).login(uid);
}

/** À la déconnexion : ce téléphone ne reçoit plus les messages du compte. */
export async function detachPush(uid) {
  if (!enabledHere()) return;
  localStorage.setItem(FLAG, '1');
  tellServer(uid, false);
  await (await load()).logout();
}
export async function disablePush(uid) {
  await (await load()).User.PushSubscription.optOut();
  localStorage.removeItem(FLAG);
  askLater(30);
  tellServer(uid, false);
}
