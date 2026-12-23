import { signJwt } from './jwt.js';

// Accès serveur à Firestore par son API REST, avec la clé de service Firebase.
const SCOPES = 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit';
let token = { value: '', until: 0 };
export const resetToken = () => { token = { value: '', until: 0 }; };

function serviceAccount(env) {
  if (!env.FIREBASE_SERVICE_ACCOUNT) throw new Error('FIREBASE_SERVICE_ACCOUNT absent');
  let sa;
  try { sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT); } catch { throw new Error('FIREBASE_SERVICE_ACCOUNT illisible'); }
  if (!sa.client_email || !sa.private_key) throw new Error('FIREBASE_SERVICE_ACCOUNT incomplet');
  if (sa.project_id !== env.FIREBASE_PROJECT_ID) throw new Error('FIREBASE_SERVICE_ACCOUNT : mauvais projet');
  return sa;
}

export async function accessToken(env, now = Date.now()) {
  if (token.until > now) return token.value;
  const sa = serviceAccount(env);
  const iat = Math.floor(now / 1000);
  const aud = 'https://oauth2.googleapis.com/token';
  const assertion = await signJwt({ iss: sa.client_email, scope: SCOPES, aud, iat, exp: iat + 3600 }, sa.private_key, sa.private_key_id);
  const res = await fetch(aud, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
  if (!res.ok) throw new Error(`Connexion Google refusée (${res.status})`);
  const d = await res.json();
  token = { value: d.access_token, until: now + (d.expires_in - 300) * 1000 };
  return token.value;
}

// ---------- conversion JavaScript <-> Firestore ----------
export function encode(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encode) } };
  return { mapValue: { fields: encodeFields(v) } };
}
export const encodeFields = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, encode(v)]));
export function decode(v) {
  if ('integerValue' in v) return Number(v.integerValue);
  if ('timestampValue' in v) return new Date(v.timestampValue);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
  if ('mapValue' in v) return decodeFields(v.mapValue.fields);
  if ('nullValue' in v) return null;
  return Object.values(v)[0];
}
export const decodeFields = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, decode(v)]));

// ---------- opérations ----------
const root = (env) => `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
const toDoc = (d) => ({ id: decodeURIComponent(d.name.split('/').pop()), ...decodeFields(d.fields) });

async function call(env, path, { method = 'GET', body, accept = [] } = {}) {
  const res = await fetch(`https://firestore.googleapis.com/v1/${root(env)}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await accessToken(env)}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!res.ok && !accept.includes(res.status)) throw new Error(`Firestore ${method} ${res.status}`);
  return { status: res.status, data: await res.json().catch(() => null) };
}
const seg = (path) => '/' + path.split('/').map(encodeURIComponent).join('/');

/** Lit un document ; null s'il n'existe pas. */
export async function getDoc(env, path) {
  const { status, data } = await call(env, seg(path), { accept: [404] });
  return status === 404 ? null : toDoc(data);
}

/** Crée un document ; false s'il existait déjà. Sert de verrou : une seule exécution peut réussir. */
export async function createDoc(env, collection, id, fields) {
  const { status } = await call(env, `${seg(collection)}?documentId=${encodeURIComponent(id)}`, { method: 'POST', body: { fields: encodeFields(fields) }, accept: [409] });
  return status !== 409;
}

/** Recherche : where = [[champ, opérateur, valeur], …] ; opérateurs Firestore (EQUAL, ARRAY_CONTAINS, GREATER_THAN…). */
export async function query(env, collection, { where = [], limit } = {}) {
  const filters = where.map(([fieldPath, op, value]) => ({ fieldFilter: { field: { fieldPath }, op, value: encode(value) } }));
  const { data } = await call(env, ':runQuery', {
    method: 'POST',
    body: { structuredQuery: { from: [{ collectionId: collection }], where: filters.length ? { compositeFilter: { op: 'AND', filters } } : undefined, limit } },
  });
  return data.filter((r) => r.document).map((r) => toDoc(r.document));
}
