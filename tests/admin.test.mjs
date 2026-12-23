import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, test } from 'node:test';
import worker from '../worker/index.js';
import { cleanDeletedAccounts } from '../worker/admin.js';
import { resetKeyCache } from '../worker/auth.js';
import { decodeFields, encode, encodeFields, resetToken } from '../worker/firestore.js';
import { signJwt } from '../worker/jwt.js';
import { setConnector } from '../worker/smtp.js';

const P = 'marche-4e224', SUPER = '1FB9HiQH4CaWFyIwyyYJQShr4fd2', OLD = new Date(Date.now() - 9 * 86400000);
const k = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = k.privateKey.export({ type: 'pkcs8', format: 'pem' });
const env = { FIREBASE_PROJECT_ID: P, SITE_URL: 'https://s', ONESIGNAL_APP_ID: 'app', ONESIGNAL_API_KEY: 'k', GMAIL_USER: 'a@gmail.com', GMAIL_APP_PASSWORD: 'x', FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ project_id: P, client_email: 'a@b', private_key: pem }) };
const jwt = (uid, ago = 5) => { const s = Math.floor(Date.now() / 1000); return signJwt({ aud: P, iss: `https://securetoken.google.com/${P}`, sub: uid, email: `${uid}@x.co`, email_verified: true, iat: s - 5, auth_time: s - ago, exp: s + 3600 }, pem, 'k1'); };
let docs, accounts, push, lookupDown;
const real = globalThis.fetch;
beforeEach(() => {
  resetToken(); resetKeyCache(); docs = {}; accounts = { chefP: { localId: SUPER, email: 'super@x.co' } }; push = []; lookupDown = false;
  setConnector(async () => { throw new Error('pas de réseau'); });
  globalThis.fetch = async (url, init = {}) => {
    url = decodeURIComponent(String(url));
    if (url.includes('/jwk/')) return Response.json({ keys: [{ ...k.publicKey.export({ format: 'jwk' }), kid: 'k1' }] });
    if (url.includes('oauth2')) return Response.json({ access_token: 'T', expires_in: 3600 });
    if (url.includes('onesignal')) { assert.equal(init.method, 'DELETE'); push.push(url.split('/').pop()); return new Response('{}', { status: 404 }); }
    const body = init.body && JSON.parse(init.body);
    if (url.includes('identitytoolkit')) {
      const a = url.split('/accounts')[1];
      if (a === ':lookup') return lookupDown ? new Response('{}', { status: 500 }) : Response.json({ users: Object.values(accounts).filter((x) => (body.localId || []).includes(x.localId) || (body.email || []).includes(x.email)) });
      if (a === ':sendOobCode') return Response.json({ oobLink: 'https://x/?oobCode=Z' });
      accounts.neuf = { localId: 'neuf', ...body }; return Response.json({ localId: 'neuf' });
    }
    const path = url.split('/documents')[1], short = (n) => n.split('/documents/')[1];
    if (path === ':commit') { const [w] = body.writes, p = short(w.update.name); docs[p] = { ...docs[p], n: (docs[p]?.n || 0) + 1 }; return Response.json({ writeResults: [{ transformResults: [encode(docs[p].n)] }] }); }
    if (path === ':batchWrite') { for (const w of body.writes) delete docs[short(w.delete)]; return Response.json({ status: [] }); }
    const [p, q] = path.slice(1).split('?');
    if (init.method === 'POST') { docs[`${p}/${q.split('=')[1]}`] = decodeFields(body.fields); return Response.json({}); }
    if (init.method === 'PATCH') { docs[p] = decodeFields(body.fields); return Response.json({}); }
    if (q) { const s = new URLSearchParams(q), all = Object.keys(docs).filter((x) => x.startsWith(`${p}/`) && x.split('/').length === p.split('/').length + 1).sort(), from = Number(s.get('pageToken') || 0), n = Number(s.get('pageSize')); return Response.json({ documents: all.slice(from, from + n).map((x) => ({ name: `z/${x}`, fields: encodeFields(docs[x]) })), nextPageToken: from + n < all.length ? String(from + n) : undefined }); }
    return docs[p] ? Response.json({ name: `z/${p}`, fields: encodeFields(docs[p]) }) : new Response('{}', { status: 404 });
  };
});
afterEach(() => { globalThis.fetch = real; });
const add = (id, alive = true, o = {}) => { docs[`users/${id}`] = { createdAt: OLD, ...o }; if (alive) accounts[id] = { localId: id, email: `${id}@x.co` }; };
const create = async (uid, body, ago) => { const r = await worker.fetch(new Request('https://s/api/admin/creer', { method: 'POST', body: JSON.stringify(body), headers: uid ? { Authorization: `Bearer ${await jwt(uid, ago)}` } : {} }), env); return { http: r.status, ...(await r.json()) }; };
const who = { name: 'Koffi Mensah', email: 'koffi@x.co' };

test('création d\'administrateur : refusée aux clients et aux visiteurs', async () => {
  add('client');
  assert.equal((await create(null, who)).http, 401);
  assert.equal((await create('client', who)).http, 403);
  assert.deepEqual(Object.keys(docs).filter((x) => x.startsWith('admins/')), []);
  assert.equal(accounts.neuf, undefined);
});
test('création par un administrateur, avec mot de passe confirmé récemment', async () => {
  docs['admins/chef'] = { email: 'chef@x.co' };
  assert.equal((await create('chef', who, 3600)).code, 'recent-login');
  const r = await create('chef', who);
  assert.deepEqual([r.ok, r.sent], [true, false]); // e-mail en panne ici : le compte existe quand même
  assert.equal(docs['admins/neuf'].grantedByEmail, 'chef@x.co');
  assert.equal(docs['users/neuf'], undefined);
  assert.equal((await create(SUPER, { ...who, email: 'autre@x.co' })).ok, true);
  add('client');
  assert.equal((await create('chef', { ...who, email: 'client@x.co' })).code, 'already-exists');
});
test('comptes supprimés : données effacées, paiements et autres comptes intacts', async () => {
  add('vivant'); add('parti', false); add('recent', false, { createdAt: new Date() });
  Object.assign(docs, { 'users/parti/notifications/a': { x: 1 }, 'users/parti/shoppingList/b': { x: 1 }, 'users/parti/notepad/main': { x: 1 }, 'users/vivant/notifications/a': { x: 1 }, 'payments/p': { uid: 'parti' }, 'admins/chef': { email: 'c' }, 'admins/ancien': { email: 'd' } });
  accounts.chef = { localId: 'chef' };
  assert.deepEqual(await cleanDeletedAccounts(env), { removed: 1, more: false });
  assert.deepEqual(Object.keys(docs).filter((x) => !x.startsWith('serverPrivate')).sort(), ['admins/chef', 'payments/p', 'users/recent', 'users/vivant', 'users/vivant/notifications/a']);
  assert.deepEqual(push, ['parti']);
});
test('Firebase en panne ou réponse anormale : rien n\'est effacé', async () => {
  for (let i = 0; i < 20; i++) add(`c${i}`, false);
  delete accounts.chefP;
  await assert.rejects(cleanDeletedAccounts(env), /aucun effacement/);
  lookupDown = true;
  await assert.rejects(cleanDeletedAccounts(env));
  assert.equal(Object.keys(docs).length, 20);
});
test('beaucoup de comptes : tout est traité en plusieurs passages', async () => {
  for (let i = 0; i < 450; i++) add(`c${String(i).padStart(3, '0')}`, i % 90 !== 0);
  let total = 0;
  for (let i = 0; i < 6; i++) total += (await cleanDeletedAccounts(env)).removed;
  assert.equal(total, 5);
  assert.equal(Object.keys(docs).filter((x) => x.startsWith('users/')).length, 445);
});

test('tableau de bord : compte exact même si presque tous les comptes ont été supprimés', async () => {
  const sync = async (uid) => { const r = await worker.fetch(new Request('https://s/api/admin/comptes', { method: 'POST', body: '{}', headers: { Authorization: `Bearer ${await jwt(uid)}` } }), env); return { http: r.status, ...(await r.json()) }; };
  add('reste');
  for (let i = 0; i < 14; i++) add(`p${i}`, false);
  assert.equal((await sync('reste')).http, 403);
  let n = 0, r;
  do { r = await sync(SUPER); n++; } while (r.more);
  assert.deepEqual(Object.keys(docs).filter((x) => x.startsWith('users/')), ['users/reste']);
  assert.ok(n <= 6);
});
