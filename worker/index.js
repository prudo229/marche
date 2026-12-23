import { confirmCode, requestCode, requestReset } from './accounts.js';
import { requireUser } from './auth.js';
import { getDoc } from './firestore.js';
import { ApiError, json } from './http.js';
import { flushMail, mailReady } from './mail.js';
import { pushReady, sendPush } from './onesignal.js';
import { runReminders } from './reminders.js';

// Serveur MarketDay sur Cloudflare. Le site lui-même est servi directement depuis dist.
let etat = { until: 0 }; // réponse gardée une minute : cette adresse publique ne doit pas épuiser le quota de la base

const routes = {
  // État du serveur, sans rien révéler de confidentiel.
  'GET /api/etat': async (_req, env) => {
    if (etat.until > Date.now()) return json(etat.data);
    const data = { serveur: 'ok', base: 'à configurer', rappels: 'à configurer', notifications: pushReady(env) ? 'ok' : 'à configurer', emails: mailReady(env) ? 'ok' : 'à configurer' };
    if (env.FIREBASE_SERVICE_ACCOUNT) {
      try {
        const last = await getDoc(env, 'serverPrivate/reminders');
        data.base = 'ok';
        if (mailReady(env)) {
          const mail = await getDoc(env, 'serverPrivate/mail');
          data.emails = !mail ? 'en attente du premier envoi' : mail.error ? 'erreur' : 'ok';
        }
        data.rappels = !last ? 'en attente du premier passage' : Date.now() - last.lastRun > 20 * 60000 ? 'arrêtés' : last.errors.length ? 'erreur, nouvel essai automatique' : 'ok';
      } catch (e) {
        console.error('État de la base :', e.message);
        data.base = 'erreur';
      }
      etat = { data, until: Date.now() + 60000 };
    }
    return json(data);
  },

  // Réglages publics utiles au site.
  'GET /api/config': async (_req, env) => json({ oneSignalAppId: env.ONESIGNAL_APP_ID || null }),

  // Permet au site de vérifier que la connexion Firebase est bien reconnue par le serveur.
  'GET /api/moi': async (req, env) => {
    const { uid, emailVerified } = await requireUser(req, env);
    return json({ uid, emailVerified });
  },

  'POST /api/inscription/code': async (req, env) => json(await requestCode(req, env)),
  'POST /api/inscription/confirmer': async (req, env) => json(await confirmCode(req, env)),
  'POST /api/mot-de-passe': async (req, env) => json(await requestReset(req, env)),

  // Essai : une notification envoyée uniquement au compte connecté, une par minute au plus (même clé = ignorée par OneSignal).
  'POST /api/notification-essai': async (req, env) => {
    const { uid } = await requireUser(req, env);
    if (!pushReady(env)) throw new ApiError(503, 'unavailable', "Le service de notification n'est pas encore en service.");
    const reached = await sendPush(env, {
      key: `essai:${uid}:${Math.floor(Date.now() / 60000)}`, uids: [uid], path: '/', ttl: 600,
      title: 'MarketDay', body: 'Essai réussi : vos rappels de marché arriveront ici.',
    });
    if (!reached) throw new ApiError(409, 'no-device', "Ce téléphone n'est pas encore enregistré. Attendez quelques secondes, puis réessayez.");
    return json({ envoye: true });
  },
};

export default {
  // Toutes les 5 minutes (voir wrangler.jsonc).
  async scheduled(_event, env) {
    if (!env.FIREBASE_SERVICE_ACCOUNT) return console.log('Rappels : clé Firebase à configurer');
    const { sent, errors } = await runReminders(env);
    if (sent || errors.length) console.log(`Rappels : ${sent} destinataire(s), ${errors.length} erreur(s)`);
    // Après l'enregistrement des rappels : un envoi d'e-mails lent ou en panne ne les bloque jamais.
    const mails = await flushMail(env).catch((e) => console.error('E-mails :', e.message));
    if (mails) console.log(`E-mails : ${mails} envoyé(s)`);
  },

  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      const handler = routes[`${request.method} ${pathname}`];
      if (!handler) throw new ApiError(404, 'not-found', 'Adresse inconnue.');
      return await handler(request, env);
    } catch (e) {
      if (e instanceof ApiError) return json({ code: e.code, message: e.message }, e.status);
      console.error(pathname, e.message);
      return json({ code: 'internal', message: 'Le serveur a rencontré un problème. Réessayez dans un instant.' }, 500);
    }
  },
};
