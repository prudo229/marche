import { ask } from './budget.js';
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
  const res = await ask(env, aud, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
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
const toDoc = (d) => Object.defineProperty({ id: decodeURIComponent(d.name.split('/').pop()), ...decodeFields(d.fields) }, 'updateTime', { value: d.updateTime }); // non énumérable : version du document, pour commit()

async function call(env, path, { method = 'GET', body, accept = [] } = {}) {
  const res = await ask(env, `https://firestore.googleapis.com/v1/${root(env)}${path}`, {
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

/**
 * Recherche : where = [[champ, opérateur, valeur], …], toutes vraies ; opérateurs Firestore (EQUAL, ARRAY_CONTAINS_ANY, GREATER_THAN…).
 * any = [where, where…] : l'une ou l'autre de ces listes de conditions.
 */
export async function query(env, collection, { where, any, limit, select } = {}) {
  const all = (list) => ({ compositeFilter: { op: 'AND', filters: list.map(([fieldPath, op, value]) => ({ fieldFilter: { field: { fieldPath }, op, value: encode(value) } })) } });
  const filter = any?.length > 1 ? { compositeFilter: { op: 'OR', filters: any.map(all) } } : any?.length ? all(any[0]) : where?.length ? all(where) : undefined;
  const { data } = await call(env, ':runQuery', {
    method: 'POST',
    body: { structuredQuery: { from: [{ collectionId: collection }], select: select && { fields: select.map((fieldPath) => ({ fieldPath })) }, where: filter, limit } },
  });
  return data.filter((r) => r.document).map((r) => toDoc(r.document));
}

/** Écrit (remplace) un document entier. */
export async function setDoc(env, path, fields) {
  await call(env, seg(path), { method: 'PATCH', body: { fields: encodeFields(fields) } });
}

/** Crée plusieurs documents, 500 par appel. Ceux qui existent déjà sont laissés intacts. */
export async function createMany(env, docs) {
  for (let i = 0; i < docs.length; i += 500) {
    const writes = docs.slice(i, i + 500).map(({ path, fields }) => ({ update: { name: `${root(env)}/${path}`, fields: encodeFields(fields) }, currentDocument: { exists: false } }));
    const { data } = await call(env, ':batchWrite', { method: 'POST', body: { writes } });
    const failed = (data.status || []).find((x) => x.code && x.code !== 6 && x.code !== 9); // 6 et 9 : existe déjà
    if (failed) throw new Error(`Firestore batchWrite ${failed.code}`);
  }
}

/** Supprime plusieurs documents (500 au plus). */
export async function deleteMany(env, paths) {
  await call(env, ':batchWrite', { method: 'POST', body: { writes: paths.map((p) => ({ delete: `${root(env)}/${p}` })) } });
}

/** Ajoute `by` à un compteur, sans conflit entre deux demandes simultanées, et renvoie le nouveau total. Crée le document au besoin. */
export async function increment(env, path, field, by, extra = {}) {
  const { data } = await call(env, ':commit', { method: 'POST', body: { writes: [{
    update: { name: `${root(env)}/${path}`, fields: encodeFields(extra) },
    updateMask: { fieldPaths: Object.keys(extra) },
    updateTransforms: [{ fieldPath: field, increment: encode(by) }],
  }] } });
  return decode(data.writeResults[0].transformResults[0]);
}

/**
 * Modifie les champs indiqués de plusieurs documents, tous ensemble ou aucun.
 * `updateTime` : le document doit être resté tel qu'il a été lu. Renvoie false si l'un d'eux a changé entre-temps.
 */
export async function commit(env, writes) {
  const { status, data } = await call(env, ':commit', { method: 'POST', accept: [400, 409], body: { writes: writes.map(({ path, fields, updateTime }) => ({
    update: { name: `${root(env)}/${path}`, fields: encodeFields(fields) },
    updateMask: { fieldPaths: Object.keys(fields) },
    currentDocument: updateTime ? { updateTime } : { exists: true },
  })) } });
  if (status === 200) return true;
  if (status === 409 || data?.error?.status === 'FAILED_PRECONDITION') return false;
  throw new Error(`Firestore commit ${status}`);
}
export async function updateDoc(env, path, fields) {
  if (!(await commit(env, [{ path, fields }]))) throw new Error('Firestore : document absent');
}

/** Lit une page d'une collection. Renvoie les documents et `next`, à fournir pour la page suivante. */
export async function listDocs(env, collection, { pageSize = 100, pageToken, field } = {}) {
  const q = new URLSearchParams({ pageSize: String(pageSize), ...(pageToken ? { pageToken } : {}), ...(field ? { 'mask.fieldPaths': field } : {}) });
  const { data } = await call(env, `${seg(collection)}?${q}`);
  return { docs: (data.documents || []).map(toDoc), next: data.nextPageToken || '' };
}
