import assert from 'node:assert/strict';
import { createHmac, generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, test } from 'node:test';
import worker from '../worker/index.js';
import { resetKeyCache } from '../worker/auth.js';
import { decode, decodeFields, encode, encodeFields, resetToken } from '../worker/firestore.js';
import { signJwt } from '../worker/jwt.js';
import { recheckPayments, settle } from '../worker/payments.js';

const P = 'marche-4e224', DAY = 86400000;
const k = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = k.privateKey.export({ type: 'pkcs8', format: 'pem' });
const env = { FIREBASE_PROJECT_ID: P, SITE_URL: 'https://s', BATHOS_SECRET_KEY: 'bth', BATHOS_WEBHOOK_SECRET: 'whs', GMAIL_USER: 'a@gmail.com', GMAIL_APP_PASSWORD: 'x', FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ project_id: P, client_email: 'a@b', private_key: pem }) };
const jwt = (uid) => { const s = Math.floor(Date.now() / 1000); return signJwt({ aud: P, iss: `https://securetoken.google.com/${P}`, sub: uid, email: `${uid}@x.co`, email_verified: true, iat: s - 5, auth_time: s - 5, exp: s + 3600 }, pem, 'k1'); };

let docs, ver, clock, tx, created, down, before;
const real = globalThis.fetch;
const put = (p, f) => { docs[p] = f; ver[p] = new Date(1e12 + ++clock).toISOString(); };
beforeEach(() => {
  resetToken(); resetKeyCache(); docs = {}; ver = {}; clock = 0; tx = {}; created = null; down = false; before = null;
  globalThis.fetch = async (url, init = {}) => {
    url = decodeURIComponent(String(url));
    if (url.includes('/jwk/')) return Response.json({ keys: [{ ...k.publicKey.export({ format: 'jwk' }), kid: 'k1' }] });
    if (url.includes('oauth2')) return Response.json({ access_token: 'T', expires_in: 3600 });
    const body = init.body && JSON.parse(init.body);
    if (url.startsWith('https://bathospay.com/api/v1')) {
      if (down) return new Response('panne', { status: 500 });
      assert.equal(init.headers.Authorization, 'Bearer bth');
      if (url.endsWith('/checkout/create')) { created = body; tx = { status: 'pending', reference: body.reference, amount: body.amount, currency: 'XOF', transaction_id: 'TXN-1', operator: 'mtn' }; return Response.json({ status: 'success', checkout_url: 'https://bathospay.com/checkout.html?token=tok1', token: 'tok1', reference: body.reference }, { status: 201 }); }
      assert.ok(url.endsWith('/payments/tok1'));
      return Response.json(tx);
    }
    const path = url.split('/documents')[1], short = (n) => n.split('/documents/')[1];
    const out = (p) => ({ name: `x/${p}`, fields: encodeFields(docs[p]), updateTime: ver[p] });
    if (path === ':runQuery') {
      const q = body.structuredQuery, f = q.where.compositeFilter.filters[0].fieldFilter;
      return Response.json(Object.keys(docs).filter((p) => p.startsWith(`${q.from[0].collectionId}/`) && docs[p][f.field.fieldPath] instanceof Date && docs[p][f.field.fieldPath] <= decode(f.value)).slice(0, q.limit).map((p) => ({ document: out(p) })));
    }
    if (path === ':commit') {
      if (body.writes[0].updateTransforms) { const [w] = body.writes, p = short(w.update.name), t = w.updateTransforms[0]; put(p, { ...docs[p], ...decodeFields(w.update.fields), n: (docs[p]?.n || 0) + 1 }); return Response.json({ writeResults: [{ transformResults: [encode(docs[p][t.fieldPath])] }] }); }
      if (before) { const f = before; before = null; await f(body); }
      for (const w of body.writes) { const p = short(w.update.name), c = w.currentDocument; if (!docs[p] || (c.updateTime && c.updateTime !== ver[p])) return Response.json({ error: { status: 'FAILED_PRECONDITION' } }, { status: 400 }); }
      for (const w of body.writes) { const p = short(w.update.name), v = decodeFields(w.update.fields); put(p, { ...docs[p], ...Object.fromEntries(w.updateMask.fieldPaths.map((x) => [x, v[x]])) }); }
      return Response.json({});
    }
    if (path === ':batchWrite') return Response.json({ status: body.writes.map((w) => { const p = short(w.update.name); if (docs[p]) return { code: 6 }; put(p, decodeFields(w.update.fields)); return {}; }) });
    if (init.method === 'POST') { const [c, id] = path.slice(1).split('?documentId='); put(`${c}/${id}`, decodeFields(body.fields)); return Response.json({}); }
    return docs[path.slice(1)] ? Response.json(out(path.slice(1))) : new Response('{}', { status: 404 });
  };
  put('users/u1', { firstName: 'Awa', lastName: 'Dah', email: 'u1@x.co', createdAt: new Date(Date.now() - 60 * DAY) });
});
afterEach(() => { globalThis.fetch = real; });

const post = async (path, body, { uid, headers = {} } = {}) => { const r = await worker.fetch(new Request(`https://s/api/paiement/${path}`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { ...headers, ...(uid ? { Authorization: `Bearer ${await jwt(uid)}` } : {}) } }), env); return { http: r.status, ...(await r.json()) }; };
const hook = (o, secret = 'whs') => { const raw = JSON.stringify(o); return post('bathos', raw, { headers: { 'X-Bathos-Signature': createHmac('sha256', secret).update(raw).digest('hex') } }); };
const buy = async (planId = 'mensuel') => (await post('creer', { planId, amount: 1, price: 1 }, { uid: 'u1' })).ref;
const sub = () => docs['users/u1'].subscription;
const days = (d) => Math.round((d - Date.now()) / DAY);

test('création : prix de notre base, jamais celui du navigateur', async () => {
  const r = await post('creer', { planId: 'mensuel', amount: 1 }, { uid: 'u1' });
  assert.equal(r.url, 'https://bathospay.com/checkout.html?token=tok1');
  assert.equal(created.amount, 200);
  assert.equal(created.return_url, `https://s/paiement/retour?ref=${r.ref}`);
  assert.equal(docs[`payments/${r.ref}`].status, 'pending');
  assert.equal(sub(), undefined);
  assert.equal((await post('creer', { planId: 'mensuel' })).http, 401);
  assert.equal((await post('creer', { planId: 'x' }, { uid: 'u1' })).code, 'invalid-argument');
  assert.equal((await post('creer', { planId: 'mensuel' }, { uid: 'inconnu' })).http, 403);
});
test('avis signé et paiement confirmé : abonnement, reçu, une seule fois', async () => {
  const ref = await buy();
  tx.status = 'completed';
  const o = { event: 'payment.completed', data: { reference: ref, status: 'completed' } };
  assert.equal((await hook(o)).ok, true);
  assert.equal(days(sub().accessUntil), 30);
  const end = sub().expiresAt;
  await hook(o); await settle(env, ref);
  assert.deepEqual(sub().expiresAt, end);
  assert.equal(docs[`payments/${ref}`].transactionId, 'TXN-1');
  assert.ok(docs[`mailQueue/0_recu_${ref}`]);
  assert.equal(docs['users/u1'].firstName, 'Awa');
});
test('fausse signature, ou avis signé alors que l\'argent n\'est pas passé : rien ne s\'active', async () => {
  const ref = await buy();
  const o = { event: 'payment.completed', data: { reference: ref, status: 'completed' } };
  assert.equal((await hook(o, 'pirate')).http, 401);
  assert.equal((await post('bathos', o)).http, 401);
  assert.equal((await hook(o)).ok, true);
  assert.equal(sub(), undefined);
});
test('montant, devise ou référence différents : à vérifier, pas d\'abonnement', async () => {
  for (const bad of [{ amount: 100 }, { currency: 'XAF' }, { reference: 'AUTRE' }]) {
    const ref = await buy();
    Object.assign(tx, { status: 'completed' }, bad);
    assert.equal(await settle(env, ref), 'anomalie');
    assert.equal(sub(), undefined);
  }
});
test('page de retour : seulement son propre paiement', async () => {
  const ref = await buy();
  put('users/u2', { createdAt: new Date() });
  assert.equal((await post('verifier', { ref }, { uid: 'u2' })).http, 404);
  assert.equal((await post('verifier', { ref }, { uid: 'u1' })).status, 'pending');
  tx.status = 'completed';
  assert.equal((await post('verifier', { ref }, { uid: 'u1' })).status, 'approved');
});
test('avis perdu : vérification automatique ; refus puis réussite ; abandon après deux jours', async () => {
  const ref = await buy();
  const now = Date.now();
  tx.status = 'failed';
  await recheckPayments(env, now + 6 * 60000);
  assert.equal(docs[`payments/${ref}`].status, 'declined');
  down = true;
  await recheckPayments(env, now + 12 * 60000);
  assert.equal(docs[`payments/${ref}`].status, 'declined');
  down = false; tx.status = 'completed';
  await recheckPayments(env, now + 30 * 60000);
  assert.equal(docs[`payments/${ref}`].status, 'approved');
  const ref2 = await buy();
  await recheckPayments(env, now + 3 * DAY);
  assert.equal(docs[`payments/${ref2}`].status, 'canceled');
  assert.equal(docs[`payments/${ref2}`].nextCheckAt, null);
});
test('deux vérifications au même instant : une seule période ajoutée', async () => {
  const ref = await buy();
  tx.status = 'completed';
  before = () => settle(env, ref);
  assert.equal(await settle(env, ref), 'approved');
  assert.equal(days(sub().expiresAt), 30);
});
test('mois gratuit et jours déjà payés conservés', async () => {
  docs['users/u1'].createdAt = new Date(Date.now() - 10 * DAY);
  docs['settings/plans'] = { plans: [{ id: 'mensuel', name: 'Mensuel', price: 200, days: 30 }, { id: 'trimestriel', name: 'Trimestriel', price: 550, days: 90 }] };
  let ref = await buy(); tx.status = 'completed'; await settle(env, ref);
  assert.equal(days(sub().expiresAt), 50);
  ref = await buy('trimestriel'); tx.status = 'completed'; await settle(env, ref);
  assert.equal(days(sub().expiresAt), 140);
});
test('BATHOS en panne : message clair, aucun abonnement', async () => {
  down = true;
  assert.equal((await post('creer', { planId: 'mensuel' }, { uid: 'u1' })).code, 'unavailable');
});
