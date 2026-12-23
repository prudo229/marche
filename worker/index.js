import { requireUser } from './auth.js';
import { query } from './firestore.js';
import { ApiError, json } from './http.js';

// Serveur MarketDay sur Cloudflare. Le site lui-même est servi directement depuis dist.
const routes = {
  // État du serveur, sans rien révéler de confidentiel.
  'GET /api/etat': async (_req, env) => {
    let base = 'à configurer';
    if (env.FIREBASE_SERVICE_ACCOUNT) {
      try {
        await query(env, 'markets', { limit: 1 });
        base = 'ok';
      } catch (e) {
        console.error('État de la base :', e.message);
        base = 'erreur';
      }
    }
    return json({ serveur: 'ok', base });
  },

  // Permet au site de vérifier que la connexion Firebase est bien reconnue par le serveur.
  'GET /api/moi': async (req, env) => {
    const { uid, emailVerified } = await requireUser(req, env);
    return json({ uid, emailVerified });
  },
};

export default {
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
