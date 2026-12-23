// Notifications sur le téléphone (OneSignal), même application fermée.
// Le script OneSignal n'est chargé que si l'utilisateur active les notifications.
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const pushPermission = () => (pushSupported() ? Notification.permission : 'unsupported');

const FLAG = 'jdm-push'; // « ce téléphone a activé les notifications »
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
const enabledHere = () => pushPermission() === 'granted' && localStorage.getItem(FLAG) === '1';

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
}

/** Après connexion : rattache ce téléphone au compte connecté. */
export async function refreshPush(uid) {
  if (enabledHere()) await (await load()).login(uid);
}

/** À la déconnexion : ce téléphone ne reçoit plus les messages du compte. */
export async function detachPush() {
  if (enabledHere()) await (await load()).logout();
}
export async function disablePush() {
  await (await load()).User.PushSubscription.optOut();
  localStorage.removeItem(FLAG);
}

/** Demande au serveur d'envoyer une notification d'essai à ce compte. */
export async function testPush(user) {
  const OneSignal = await load();
  await OneSignal.login(user.uid);
  const res = await fetch('/api/notification-essai', { method: 'POST', headers: { Authorization: `Bearer ${await user.getIdToken()}` } });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || "L'essai n'a pas pu partir. Réessayez dans un instant.");
}
