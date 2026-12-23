import { ApiError } from './http.js';
import { decodeJwt, verifyRs256 } from './jwt.js';

// Vérifie la connexion Firebase d'un utilisateur à partir du jeton envoyé par le site.
const JWK_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let cache = { keys: [], until: 0 };

async function publicKey(kid, now) {
  let key = cache.until > now && cache.keys.find((k) => k.kid === kid);
  if (key) return key;
  // Clé inconnue : on relit la liste, au plus une fois par minute, pour ne pas pouvoir être saturé de faux jetons.
  if (cache.until > now && now - cache.at < 60000) return null;
  const res = await fetch(JWK_URL);
  if (!res.ok) throw new ApiError(503, 'unavailable', 'Vérification de la connexion impossible. Réessayez dans un instant.');
  const age = Number(/max-age=(\d+)/.exec(res.headers.get('Cache-Control') || '')?.[1] || 3600);
  cache = { keys: (await res.json()).keys || [], until: now + age * 1000, at: now };
  return cache.keys.find((k) => k.kid === kid) || null;
}
export const resetKeyCache = () => { cache = { keys: [], until: 0 }; };

export async function requireUser(request, env, now = Date.now()) {
  const denied = () => new ApiError(401, 'unauthenticated', 'Connexion requise.');
  const token = /^Bearer (.+)$/.exec(request.headers.get('Authorization') || '')?.[1];
  if (!token) throw denied();
  let jwt;
  try { jwt = decodeJwt(token); } catch { throw denied(); }
  const { header, payload: p } = jwt;
  const sec = now / 1000;
  const claimsOk =
    header.alg === 'RS256' && p.aud === env.FIREBASE_PROJECT_ID && p.iss === `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}` &&
    typeof p.sub === 'string' && p.sub && p.sub.length <= 128 && p.exp > sec && p.iat <= sec + 60 && p.auth_time <= sec + 60;
  if (!claimsOk) throw denied();
  const key = await publicKey(header.kid, now);
  if (!key || !(await verifyRs256(key, jwt.signature, jwt.data))) throw denied();
  return { uid: p.sub, email: p.email || '', emailVerified: p.email_verified === true, authTime: p.auth_time || 0 };
}
