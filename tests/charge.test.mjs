import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, test } from 'node:test';
import { beninInstant } from '../src/lib/dates.js';
import { decode, decodeFields, encode, encodeFields, resetToken } from '../worker/firestore.js';
import worker from '../worker/index.js';
import { runReminders } from '../worker/reminders.js';
import { setConnector } from '../worker/smtp.js';
import { matches } from './recherche.mjs';

// Journées chargées : le passage complet (rappels, paiements, e-mails, ménage) doit rester sous la limite
// du forfait gratuit de Cloudflare, sans perdre ni doubler un message.
const P = 'marche-4e224', SUPER = '1FB9HiQH4CaWFyIwyyYJQShr4fd2', LIMIT = 50;
const pem = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
const env = {
  FIREBASE_PROJECT_ID: P, SITE_URL: 'https://s', ONESIGNAL_APP_ID: 'app', ONESIGNAL_API_KEY: 'k', GMAIL_USER: 'a@gmail.com', GMAIL_APP_PASSWORD: 'x',
  BATHOS_SECRET_KEY: 'k', BATHOS_WEBHOOK_SECRET: 's', FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ project_id: P, client_email: 'a@b', private_key: pem }),
};
const at = beninInstant, SLOT = 300000, DAY = 86400000;
const enc = new TextEncoder(), dec = new TextDecoder();
let docs, pushes, mails, calls, accounts, now;
const real = { fetch: globalThis.fetch, now: Date.now };

/** Gmail simulé, en mémoire. */
function gmail() {
  calls++;
  let out, buf = '', data = false, to = '';
  const say = (l) => out.enqueue(enc.encode(`${l}\r\n`));
  return {
    readable: new ReadableStream({ start(c) { out = c; say('220 ok'); } }),
    writable: new WritableStream({ write(chunk) {
      buf += dec.decode(chunk);
      for (;;) {
        const end = buf.indexOf(data ? '\r\n.\r\n' : '\r\n');
        if (end < 0) return;
        const line = buf.slice(0, end);
        buf = buf.slice(end + (data ? 5 : 2));
        if (data) { data = false; mails.push({ to, raw: line }); say('250 ok'); } else if (line === 'DATA') { data = true; say('354 go'); } else {
          if (line.startsWith('RCPT')) to = /<(.*)>/.exec(line)[1];
          say(line.startsWith('AUTH') ? '235 ok' : '250 ok');
        }
      }
    } }),
    close() {},
  };
}

beforeEach(() => {
  resetToken(); docs = {}; pushes = []; mails = []; calls = 0; accounts = {}; now = null;
  Date.now = () => now ?? real.now();
  setConnector(async () => gmail());
  globalThis.fetch = async (url, init = {}) => {
    if (++calls > LIMIT) throw new Error('Too many subrequests.');
    url = decodeURIComponent(String(url));
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : null;
    if (url.includes('oauth2')) return Response.json({ access_token: 'T', expires_in: 3600 });
    if (url.includes('onesignal')) { if (init.method === 'POST') pushes.push(body); return Response.json({ id: 'x' }); }
    if (url.includes('bathospay')) { const ref = url.split('/').pop(); return Response.json({ status: 'completed', amount: 200, currency: 'XOF', reference: ref }); }
    if (url.includes('identitytoolkit')) return Response.json({ users: [SUPER, ...Object.keys(accounts)].filter((u) => body.localId.includes(u)).map((localId) => ({ localId })) });
    const path = url.split('/documents')[1], short = (n) => n.split('/documents/')[1];
    const out = (p) => ({ name: `x/documents/${p}`, fields: encodeFields(docs[p]), updateTime: '1' });
    const inside = (col) => Object.keys(docs).filter((p) => p.startsWith(`${col}/`) && p.split('/').length === col.split('/').length + 1).sort();
    if (path === ':runQuery') {
      const q = body.structuredQuery;
      return Response.json(inside(q.from[0].collectionId).filter((p) => matches(q.where, docs[p])).slice(0, q.limit).map((p) => ({ document: out(p) })));
    }
    if (path === ':batchWrite' || path === ':commit') {
      const results = body.writes.map((w) => {
        if (w.delete) { delete docs[short(w.delete)]; return {}; }
        const p = short(w.update.name);
        if (w.currentDocument?.exists === false && docs[p]) return { code: 6 };
        docs[p] = { ...(w.updateMask ? docs[p] : {}), ...decodeFields(w.update.fields) };
        return { transformResults: (w.updateTransforms || []).map((t) => encode(docs[p][t.fieldPath] = (docs[p][t.fieldPath] || 0) + decode(t.increment))) };
      });
      return Response.json(path === ':commit' ? { writeResults: results } : { status: results });
    }
    const [p, q] = path.slice(1).split('?');
    if (init.method === 'PATCH') { docs[p] = decodeFields(body.fields); return Response.json({}); }
    if (q) return Response.json({ documents: inside(p).map(out) });
    return docs[p] ? Response.json(out(p)) : new Response('{}', { status: 404 });
  };
});
afterEach(() => { globalThis.fetch = real.fetch; Date.now = real.now; });

const market = (i, o = {}) => ({ name: `Marché ${i}`, locality: 'Lokossa', hours: '06:00', recurrence: { type: 'interval', everyDays: 4, anchor: '2027-01-15' }, dates: [], ...o });
const client = (i, followedMarkets) => ({ createdAt: new Date(at('2027-01-01', '12:00')), email: `c${i}@x.co`, firstName: 'Awa', followedMarkets });
/** Lance les passages successifs, comme Cloudflare, et renvoie le plus grand nombre d'appels d'un passage. */
async function passes(from, count) {
  let max = 0;
  for (let i = 0; i < count; i++) {
    now = from + i * SLOT + 2000; calls = 0;
    await worker.scheduled({ scheduledTime: from + i * SLOT }, env);
    max = Math.max(max, calls);
  }
  return max;
}
const bells = () => Object.keys(docs).filter((p) => p.includes('/notifications/'));

test('quarante marchés le même jour : tout part, une seule fois, sans dépasser la limite', async () => {
  const ids = Array.from({ length: 40 }, (_, i) => `m${i}`);
  ids.forEach((id, i) => { docs[`markets/${id}`] = market(i); });
  for (let i = 0; i < 60; i++) { docs[`users/u${i}`] = client(i, ids); accounts[`u${i}`] = {}; }
  for (let i = 0; i < 5; i++) docs[`payments/MKD-${i}`] = { uid: `u${i}`, planId: 'mensuel', planName: 'Mensuel', amount: 200, days: 30, status: 'pending', token: `MKD-${i}`, createdAt: new Date(at('2027-01-14', '05:00')), nextCheckAt: new Date(at('2027-01-14', '05:30')) };
  docs['serverPrivate/reminders'] = { doneUntil: new Date(at('2027-01-14', '05:55')), errors: [] };
  const max = await passes(at('2027-01-14', '06:00'), 12);
  console.log('appels au plus par passage :', max);
  assert.ok(max <= LIMIT, `${max} appels`);
  assert.equal(pushes.filter((p) => /demain/.test(p.contents.fr)).length, 40);
  assert.equal(new Set(pushes.map((p) => p.idempotency_key)).size, pushes.length, 'aucune notification en double');
  assert.equal(bells().filter((p) => !p.includes('paiement')).length, 40 * 60);
  assert.equal(docs['serverPrivate/reminders'].doneUntil.getTime(), at('2027-01-14', '06:55'));
  assert.equal(new Set(mails.map((m) => `${m.to}|${/Subject: (.*(?:\r\n .*)*)/.exec(m.raw)[1]}`)).size, mails.length, 'aucun e-mail en double');
  for (let i = 0; i < 5; i++) assert.equal(docs[`payments/MKD-${i}`].status, 'approved');
});

test('les rappels « dans une heure » passent avant les autres', async () => {
  // Demain : 60 marchés ; dans une heure : 3 autres. Les 3 plus pressés partent au premier passage.
  for (let i = 0; i < 60; i++) docs[`markets/d${i}`] = market(i, { recurrence: { type: 'interval', everyDays: 4, anchor: '2027-01-16' } });
  for (let i = 0; i < 3; i++) docs[`markets/h${i}`] = market(`pressé ${i}`, { hours: '07:00' });
  docs['users/a'] = client('a', [...Array.from({ length: 60 }, (_, i) => `d${i}`), 'h0', 'h1', 'h2']);
  docs['serverPrivate/reminders'] = { doneUntil: new Date(at('2027-01-15', '05:55')), errors: [] };
  now = at('2027-01-15', '06:00') + 1000; calls = 0;
  const first = await runReminders(env, now);
  assert.equal(pushes.filter((p) => /commence dans une heure/.test(p.contents.fr)).length, 3);
  assert.ok(first.left > 0 && !first.errors.length, JSON.stringify(first));
  await passes(at('2027-01-15', '06:05'), 4);
  assert.equal(pushes.length, 63);
  assert.equal(bells().length, 63);
});

test('minute 35 : effacement d\'un compte supprimé, dans la même limite', async () => {
  docs['markets/m0'] = market(0);
  docs['users/parti'] = { ...client('p', ['m0']), createdAt: new Date(at('2027-01-01', '12:00')) };
  docs['users/reste'] = client('r', ['m0']); accounts.reste = {};
  for (const sub of ['notifications', 'shoppingList', 'notepad', 'pushSubs']) docs[`users/parti/${sub}/x`] = { createdAt: new Date(at('2027-01-02', '12:00')) };
  docs['serverPrivate/reminders'] = { doneUntil: new Date(at('2027-01-10', '09:30')), errors: [] };
  const max = await passes(at('2027-01-10', '09:35'), 1);
  console.log('appels à la minute 35 :', max);
  assert.ok(max <= LIMIT);
  assert.deepEqual(Object.keys(docs).filter((p) => p.startsWith('users/')), ['users/reste']);
});

test('une panne au milieu d\'une journée chargée ne perd rien', async () => {
  const ids = Array.from({ length: 10 }, (_, i) => `m${i}`);
  ids.forEach((id, i) => { docs[`markets/${id}`] = market(i); });
  for (let i = 0; i < 20; i++) docs[`users/u${i}`] = client(i, ids);
  docs['serverPrivate/reminders'] = { doneUntil: new Date(at('2027-01-14', '05:55')), errors: [] };
  const base = globalThis.fetch;
  let writes = 0;
  globalThis.fetch = async (url, init) => { if (String(url).includes(':batchWrite') && ++writes === 1) { calls++; return new Response('{}', { status: 503 }); } return base(url, init); };
  const r = await runReminders(env, (now = at('2027-01-14', '06:00') + 1000));
  assert.equal(r.errors.length, 1);
  assert.equal(bells().length, 0);
  await passes(at('2027-01-14', '06:05'), 3);
  assert.equal(pushes.length, 10, 'les notifications déjà parties ne sont pas renvoyées');
  assert.equal(bells().length, 200);
  assert.ok(now - at('2027-01-14', '06:00') < DAY);
});
