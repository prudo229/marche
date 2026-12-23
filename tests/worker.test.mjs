import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { generateKeyPairSync } from 'node:crypto';
import worker from '../worker/index.js';
import { requireUser, resetKeyCache } from '../worker/auth.js';
import { createDoc, decodeFields, encodeFields, getDoc, query, resetToken } from '../worker/firestore.js';
import { signJwt } from '../worker/jwt.js';

const pair = () => {
  const k = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return { pem: k.privateKey.export({ type: 'pkcs8', format: 'pem' }), jwk: k.publicKey.export({ format: 'jwk' }) };
};
const google = pair(), pirate = pair(), service = pair();
const P = 'marche-4e224';
const env = { FIREBASE_PROJECT_ID: P, FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ project_id: P, client_email: 'a@b', private_key: service.pem, private_key_id: 'x' }), ASSETS: { fetch: () => new Response('site') } };
const s = () => Math.floor(Date.now() / 1000);
const claims = (o) => ({ aud: P, iss: `https://securetoken.google.com/${P}`, sub: 'u1', email: 'a@b.c', email_verified: true, iat: s() - 5, auth_time: s() - 5, exp: s() + 3600, ...o });
const req = (t) => new Request('https://x/api/moi', { headers: t ? { Authorization: `Bearer ${t}` } : {} });

const real = globalThis.fetch;
let calls, firestore;
beforeEach(() => {
  resetKeyCache(); resetToken(); calls = []; firestore = () => new Response('[]');
  globalThis.fetch = async (url, init) => {
    calls.push(String(url));
    if (String(url).includes('/jwk/')) return Response.json({ keys: [{ ...google.jwk, kid: 'k1' }] }, { headers: { 'Cache-Control': 'max-age=3600' } });
    if (String(url).includes('oauth2')) return Response.json({ access_token: 'T', expires_in: 3600 });
    return firestore(String(url), init);
  };
});
afterEach(() => { globalThis.fetch = real; });

test('jeton valide accepté, clés Google lues une seule fois', async () => {
  const t = await signJwt(claims(), google.pem, 'k1');
  assert.equal((await requireUser(req(t), env)).uid, 'u1');
  await requireUser(req(t), env);
  assert.equal(calls.length, 1);
});
test('jetons refusés', async () => {
  const bad = {
    absent: '', illisible: 'a.b.c',
    pirate: await signJwt(claims(), pirate.pem, 'k1'),
    cleInconnue: await signJwt(claims(), pirate.pem, 'k9'),
    expire: await signJwt(claims({ exp: s() - 1 }), google.pem, 'k1'),
    autreProjet: await signJwt(claims({ aud: 'autre' }), google.pem, 'k1'),
    sansUid: await signJwt(claims({ sub: '' }), google.pem, 'k1'),
    sansSignature: `${btoa('{"alg":"none"}')}.${btoa(JSON.stringify(claims()))}.AA`.replace(/=/g, ''),
  };
  for (const [n, t] of Object.entries(bad)) await assert.rejects(requireUser(req(t), env), { status: 401 }, n);
});
test('contenu modifié après signature refusé', async () => {
  const [h, , g] = (await signJwt(claims(), google.pem, 'k1')).split('.');
  const p = btoa(JSON.stringify(claims({ sub: 'admin' }))).replace(/=/g, '');
  await assert.rejects(requireUser(req(`${h}.${p}.${g}`), env), { status: 401 });
});
test('conversion Firestore aller-retour', () => {
  const o = { a: 'x', n: 3, d: 1.5, b: false, z: null, t: new Date(1e12), l: [1, { k: 'v' }], m: { deep: [] } };
  assert.deepEqual(decodeFields(encodeFields(o)), o);
});
test('getDoc absent, createDoc sert de verrou', async () => {
  firestore = (u, i) => new Response('{}', { status: i.method === 'POST' ? 409 : 404 });
  assert.equal(await getDoc(env, 'users/u 1'), null);
  assert.equal(await createDoc(env, 'sentReminders', 'a_b', {}), false);
  firestore = () => new Response('{}');
  assert.equal(await createDoc(env, 'sentReminders', 'a_b', {}), true);
});
test('query lit les documents et ignore les lignes vides', async () => {
  firestore = () => Response.json([{ readTime: 'x' }, { document: { name: 'p/markets/m1', fields: { name: { stringValue: 'Comè' } } } }]);
  assert.deepEqual(await query(env, 'markets', { where: [['followedMarkets', 'ARRAY_CONTAINS', 'm1']] }), [{ id: 'm1', name: 'Comè' }]);
});
test('état du serveur et erreurs sans détail technique', async () => {
  const get = async (p, e = env) => { const r = await worker.fetch(new Request('https://x' + p), e); return [r.status, await r.json()]; };
  firestore = () => new Response('{}', { status: 404 });
  assert.deepEqual(await get('/api/etat', { ...env, FIREBASE_SERVICE_ACCOUNT: '' }), [200, { serveur: 'ok', base: 'à configurer', rappels: 'à configurer', notifications: 'à configurer', emails: 'à configurer' }]);
  assert.deepEqual(await get('/api/etat'), [200, { serveur: 'ok', base: 'ok', rappels: 'en attente du premier passage', notifications: 'à configurer', emails: 'à configurer' }]);
  assert.equal((await get('/api/inconnu'))[0], 404);
  assert.equal((await get('/api/moi'))[0], 401);
  assert.equal(await (await worker.fetch(new Request('https://x/faq'), env)).text(), 'site');
});

test("notification d'essai : seulement au compte connecté", async () => {
  const e2 = { ...env, ONESIGNAL_APP_ID: 'app', ONESIGNAL_API_KEY: 'k', SITE_URL: 'https://x' };
  const send = (t) => worker.fetch(new Request('https://x/api/notification-essai', { method: 'POST', headers: t ? { Authorization: `Bearer ${t}` } : {} }), e2);
  const t = await signJwt(claims(), google.pem, 'k1');
  let body, answer = { id: 'n1' }, status = 200;
  firestore = (_u, init) => { body = JSON.parse(init.body); return Response.json(answer, { status }); };
  assert.equal((await send()).status, 401);
  assert.equal(body, undefined);
  assert.equal((await send(t)).status, 200);
  assert.deepEqual(body.include_aliases, { external_id: ['u1'] });
  answer = { id: '', errors: ['All included players are not subscribed'] };
  assert.equal((await send(t)).status, 409);
  status = 403;
  assert.equal((await send(t)).status, 500);
});
