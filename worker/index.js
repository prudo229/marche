import { confirmCode, requestCode, requestReset } from './accounts.js';
import { cleanDeletedAccounts, createAdmin, syncAccounts } from './admin.js';
import { callsMade, withBudget } from './budget.js';
import { getDoc } from './firestore.js';
import { ApiError, json } from './http.js';
import { flushMail, mailReady } from './mail.js';
import { bathosWebhook, checkPayment, createPayment, paymentsReady, recheckPayments } from './payments.js';
import { pushReady } from './onesignal.js';
import { runReminders } from './reminders.js';
import { publicPage } from './seo.js';

// Serveur MarketDay sur Cloudflare. Le site lui-même est servi directement depuis dist.
let etat = { until: 0 }; // réponse gardée une minute : cette adresse publique ne doit pas épuiser le quota de la base

const routes = {
  // État du serveur, sans rien révéler de confidentiel.
  'GET /api/etat': async (_req, env) => {
    if (etat.until > Date.now()) return json(etat.data);
    const data = { serveur: 'ok', base: 'à configurer', rappels: 'à configurer', notifications: pushReady(env) ? 'ok' : 'à configurer', emails: mailReady(env) ? 'ok' : 'à configurer', paiements: paymentsReady(env) ? 'ok' : 'à configurer' };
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

  'POST /api/inscription/code': async (req, env) => json(await requestCode(req, env)),
  'POST /api/inscription/confirmer': async (req, env) => json(await confirmCode(req, env)),
  'POST /api/admin/creer': async (req, env) => json(await createAdmin(req, env)),
  'POST /api/admin/comptes': async (req, env) => json(await syncAccounts(req, env)),
  'POST /api/paiement/creer': async (req, env) => json(await createPayment(req, env)),
  'POST /api/paiement/verifier': async (req, env) => json(await checkPayment(req, env)),
  'POST /api/paiement/bathos': async (req, env) => json(await bathosWebhook(req, env)), // appelé par BATHOS Pay
  'POST /api/mot-de-passe': async (req, env) => json(await requestReset(req, env)),
};

export default {
  // Toutes les 5 minutes (voir wrangler.jsonc).
  async scheduled(event, env) {
    if (!env.FIREBASE_SERVICE_ACCOUNT) return console.log('Rappels : clé Firebase à configurer');
    const run = withBudget(env);
    const { sent, errors } = await runReminders(run);
    if (sent || errors.length) console.log(`Rappels : ${sent} destinataire(s), ${errors.length} erreur(s)`);
    await recheckPayments(run).catch((e) => console.error('Paiements :', e.message));
    // Après l'enregistrement des rappels : un envoi d'e-mails lent ou en panne ne les bloque jamais.
    // S'il ne reste pas assez d'appels, les e-mails partent au passage suivant.
    const mails = callsMade(run) <= 42 ? await flushMail(run).catch((e) => console.error('E-mails :', e.message)) : 0;
    if (mails) console.log(`E-mails : ${mails} envoyé(s)`);
    if (new Date(event.scheduledTime).getUTCMinutes() === 35 && callsMade(run) <= 24) {
      const r = await cleanDeletedAccounts(run, { max: 1 }).catch((e) => console.error('Comptes supprimés :', e.message));
      if (r?.removed) console.log(`Comptes supprimés : ${r.removed} effacé(s)`);
    }
  },

  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith('/api/')) {
      return publicPage(request, env).catch((e) => { console.error(pathname, e.message); return env.ASSETS.fetch(request); });
    }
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
