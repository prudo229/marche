import assert from 'node:assert/strict';
import net from 'node:net';
import { Readable, Writable } from 'node:stream';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { generateKeyPairSync } from 'node:crypto';
import worker from '../worker/index.js';
import { beninInstant } from '../src/lib/dates.js';
import { decode, decodeFields, encode, encodeFields, resetToken } from '../worker/firestore.js';
import { flushMail, queueMail, sendNow } from '../worker/mail.js';
import { runReminders } from '../worker/reminders.js';
import { encodeHeader, isEmail, setConnector } from '../worker/smtp.js';

const P = 'marche-4e224';
const pem = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
const env = { FIREBASE_PROJECT_ID: P, SITE_URL: 'https://s', GMAIL_USER: 'md@gmail.com', GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop', FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ project_id: P, client_email: 'a@b', private_key: pem }) };
const DAY = 86400000;

// ---------- faux serveur Gmail, sur une vraie connexion réseau ----------
let inbox, badPassword, refuse, server;
const unb64 = (s) => Buffer.from(s, 'base64').toString();
const header = (raw, k) => new RegExp(`^${k}: ((?:.*)(?:\\r\\n .*)*)`, 'm').exec(raw)?.[1].replace(/\r\n /g, '').replace(/=\?UTF-8\?B\?(.*?)\?=/g, (_, x) => unb64(x));
const partOf = (raw, type) => unb64(new RegExp(`Content-Type: ${type}; charset=utf-8\\r\\nContent-Transfer-Encoding: base64\\r\\n\\r\\n([A-Za-z0-9+/=\\r\\n]+)`).exec(raw)[1]);
before(async () => {
  server = net.createServer((c) => {
    let buf = '', data = false, to;
    c.on('error', () => {});
    c.write('220 smtp.gmail.com prêt\r\n');
    c.on('data', (d) => {
      buf += d;
      for (;;) {
        const end = buf.indexOf(data ? '\r\n.\r\n' : '\r\n');
        if (end < 0) return;
        const line = buf.slice(0, end);
        buf = buf.slice(end + (data ? 5 : 2));
        if (data) { data = false; inbox.push({ to, raw: line, subject: header(line, 'Subject'), replyTo: header(line, 'Reply-To'), text: partOf(line, 'text/plain'), html: partOf(line, 'text/html') }); c.write('250 OK\r\n'); }
        else if (line.startsWith('EHLO')) { c.write('250-smtp.gmail.com\r\n250-SIZE 1\r\n'); setTimeout(() => c.write('250 AUTH PLAIN\r\n'), 5); }
        else if (line.startsWith('AUTH')) c.write(!badPassword && unb64(line.split(' ')[2]) === '\0md@gmail.com\0abcdefghijklmnop' ? '235 ok\r\n' : '535-5.7.8 refusé\r\n535 5.7.8 x\r\n');
        else if (line.startsWith('RCPT')) { to = /<(.*)>/.exec(line)[1]; c.write(refuse === to ? '550 5.1.1 inconnu\r\n' : '250 ok\r\n'); }
        else if (line === 'DATA') { data = true; c.write('354 go\r\n'); }
        else if (line === 'QUIT') c.end('221 bye\r\n');
        else c.write('250 ok\r\n');
      }
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  setConnector(async () => { const s = net.connect(server.address().port, '127.0.0.1'); return { readable: Readable.toWeb(s), writable: Writable.toWeb(s), close: () => s.destroy() }; });
});
after(() => server.close());

// ---------- fausse base et faux comptes ----------
let docs, accounts, calls;
const real = globalThis.fetch;
const cmp = { GREATER_THAN: (a, b) => a > b, LESS_THAN_OR_EQUAL: (a, b) => a <= b, ARRAY_CONTAINS: (a, b) => a?.includes(b) };
beforeEach(() => {
  resetToken(); docs = {}; accounts = {}; inbox = []; badPassword = false; refuse = null; calls = 0;
  globalThis.fetch = async (url, init = {}) => {
    calls++;
    url = decodeURIComponent(String(url));
    if (url.includes('oauth2')) return Response.json({ access_token: 'T', expires_in: 3600 });
    const body = init.body && JSON.parse(init.body);
    if (url.includes('identitytoolkit')) {
      const action = url.split('/accounts')[1];
      if (action === ':lookup') return Response.json({ users: Object.values(accounts).filter((a) => a.email === body.email[0]) });
      if (action === ':sendOobCode') return Response.json({ oobLink: 'https://x/__/auth/action?mode=resetPassword&oobCode=SECRET-1' });
      if (action === ':update') { Object.assign(accounts[body.localId], body); return Response.json({}); }
      accounts.new1 = { localId: 'new1', ...body };
      return Response.json({ localId: 'new1' });
    }
    const path = url.split('/documents')[1];
    const short = (n) => n.split('/documents/')[1];
    const out = (p) => ({ name: `x/${p}`, fields: encodeFields(docs[p]) });
    if (path === ':runQuery') {
      const q = body.structuredQuery, col = q.from[0].collectionId;
      const where = (q.where?.compositeFilter.filters || []).map(({ fieldFilter: f }) => [f.field.fieldPath, f.op, decode(f.value)]);
      return Response.json(Object.keys(docs).sort().filter((p) => p.split('/').length === 2 && p.startsWith(`${col}/`)).filter((p) => where.every(([k, op, v]) => { const x = k.split('.').reduce((o, i) => o?.[i], docs[p]); return x !== undefined && cmp[op](x, v); })).slice(0, q.limit).map((p) => ({ document: out(p) })));
    }
    if (path === ':commit') {
      const [w] = body.writes, p = short(w.update.name), [t] = w.updateTransforms;
      docs[p] = { ...docs[p], ...decodeFields(w.update.fields), [t.fieldPath]: (docs[p]?.[t.fieldPath] || 0) + decode(t.increment) };
      return Response.json({ writeResults: [{ transformResults: [encode(docs[p][t.fieldPath])] }] });
    }
    if (path === ':batchWrite') {
      return Response.json({ status: body.writes.map((w) => {
        if (w.delete) { delete docs[short(w.delete)]; return {}; }
        const p = short(w.update.name);
        if (docs[p]) return { code: 6 };
        docs[p] = decodeFields(w.update.fields); return {};
      }) });
    }
    if (init.method === 'POST') { const [c, id] = path.slice(1).split('?documentId='); if (docs[`${c}/${id}`]) return new Response('{}', { status: 409 }); docs[`${c}/${id}`] = decodeFields(body.fields); return Response.json({}); }
    const p = path.slice(1);
    if (init.method === 'PATCH') { docs[p] = decodeFields(body.fields); return Response.json({}); }
    return docs[p] ? Response.json(out(p)) : new Response('{}', { status: 404 });
  };
});
afterEach(() => { globalThis.fetch = real; });

const post = async (path, body, e = env) => { const r = await worker.fetch(new Request(`https://s/api/${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'CF-Connecting-IP': '1.2.3.4' } }), e); return { status: r.status, ...(await r.json()) }; };
const awa = { firstName: 'Awa', lastName: "N'Dah", email: 'Awa@Example.com', password: 'secret123' };
const codeIn = (m) => /\b\d{6}\b/.exec(m.text)[0];

test('adresses et en-têtes', () => {
  for (const ok of ['a@b.co', 'x.y+z@mail.example.bj']) assert.ok(isEmail(ok), ok);
  for (const no of ['', 'a@b', 'a b@c.d', 'a@b.c\r\nBcc: z@z.z', '<a@b.co>', 'a@b.co,c@d.co', null]) assert.ok(!isEmail(no), String(no));
  assert.ok(encodeHeader('⏳ Votre abonnement expire bientôt, pensez à le renouveler dès maintenant').split('\r\n ').every((l) => l.length <= 75));
  assert.ok(!encodeHeader('a\r\nBcc: x@y.z').includes('Bcc'));
});

test('inscription complète : code reçu, compte créé, bienvenue envoyée', async () => {
  assert.equal((await post('inscription/code', awa)).seconds, 120);
  assert.equal(inbox[0].to, 'awa@example.com');
  assert.equal(inbox[0].replyTo, '<pionniermodeste@gmail.com>');
  assert.match(inbox[0].subject, /^\d{6} : votre code MarketDay$/);
  assert.match(inbox[0].html, /Bonjour Awa/);
  assert.ok(!JSON.stringify(docs).includes(codeIn(inbox[0])), 'le code ne doit pas être lisible dans la base');
  assert.deepEqual(accounts, {});
  assert.equal((await post('inscription/confirmer', { ...awa, code: codeIn(inbox[0]) })).ok, true);
  assert.equal(accounts.new1.emailVerified, true);
  assert.equal(docs['users/new1'].email, 'awa@example.com');
  assert.ok(docs['users/new1'].createdAt instanceof Date);
  assert.equal('password' in docs['users/new1'], false);
  await flushMail(env); await flushMail(env);
  assert.equal(inbox.length, 2);
  assert.equal(inbox[1].subject, 'Bienvenue sur MarketDay');
  assert.equal((await post('inscription/code', awa)).code, 'already-exists');
});

test('code faux : 5 essais au plus, puis tout est à refaire', async () => {
  await post('inscription/code', awa);
  const good = codeIn(inbox[0]), bad = good === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await post('inscription/confirmer', { ...awa, code: bad })).code, 'wrong-code');
  assert.equal((await post('inscription/confirmer', { ...awa, code: good })).code, 'deadline-exceeded');
  assert.deepEqual(accounts, {});
});

test('code périmé, données invalides, trop de demandes', async () => {
  await post('inscription/code', awa);
  const k = Object.keys(docs).find((x) => x.startsWith('pendingSignups/'));
  docs[k].expiresAt = new Date(Date.now() - 1000);
  assert.equal((await post('inscription/confirmer', { ...awa, code: codeIn(inbox[0]) })).code, 'deadline-exceeded');
  assert.equal((await post('inscription/code', { ...awa, email: 'x' })).code, 'invalid-argument');
  assert.equal((await post('inscription/code', { ...awa, firstName: '<b>' })).code, 'invalid-argument');
  for (let i = 0; i < 4; i++) await post('inscription/code', awa);
  assert.equal((await post('inscription/code', awa)).status, 429);
});

test('mot de passe oublié : même réponse que le compte existe ou non', async () => {
  accounts.u = { localId: 'u', email: 'awa@example.com', displayName: 'Awa Dah' };
  const a = await post('mot-de-passe', { email: 'awa@example.com' });
  const b = await post('mot-de-passe', { email: 'inconnu@example.com' });
  assert.deepEqual(a, b);
  assert.equal(inbox.length, 1);
  assert.match(inbox[0].text, /https:\/\/s\/nouveau-mot-de-passe#code=SECRET-1/);
});

test('sans Gmail ou en panne : le site est prévenu et utilise la solution de secours', async () => {
  assert.equal((await post('inscription/code', awa, { ...env, GMAIL_APP_PASSWORD: '' })).code, 'unavailable');
  badPassword = true;
  assert.equal((await post('inscription/code', awa)).code, 'unavailable');
  assert.equal(docs['serverPrivate/mail'].error, 'Gmail connexion 535');
  assert.ok(!Object.keys(docs).some((k) => k.startsWith('pendingSignups/')));
});

test('file d\'attente : ordre, doublon, adresse refusée, périmé, panne', async () => {
  const now = Date.now(), c = (t) => ({ title: t, paragraphs: ['é'.repeat(300)] });
  await queueMail(env, 2, [{ id: 'r', to: 'r@x.co', content: c('rappel') }, { id: 'non', to: 'non@x.co', content: c('refusé') }], DAY, now);
  await queueMail(env, 2, [{ id: 'r', to: 'r@x.co', content: c('rappel') }], DAY, now);
  await queueMail(env, 1, [{ id: 'f', to: 'f@x.co', content: c('fin') }], DAY, now);
  await queueMail(env, 2, [{ id: 'vieux', to: 'v@x.co', content: c('vieux') }], -1, now);
  badPassword = true;
  await assert.rejects(flushMail(env, now));
  assert.equal(inbox.length, 0);
  assert.equal(Object.keys(docs).filter((k) => k.startsWith('mailQueue/')).length, 3);
  badPassword = false; refuse = 'non@x.co';
  assert.equal(await flushMail(env, now), 2);
  assert.deepEqual(inbox.map((m) => m.to), ['f@x.co', 'r@x.co']);
  assert.ok(inbox[0].text.includes('é'.repeat(300)));
  assert.equal(Object.keys(docs).filter((k) => k.startsWith('mailQueue/')).length, 0);
});

test('quota : les rappels s\'arrêtent avant les codes', async () => {
  const now = Date.UTC(2027, 0, 15, 12);
  docs['serverPrivate/mail-2027-01-15'] = { n: 200 };
  docs['serverPrivate/mail-2027-01-14'] = { n: 300 }; // la moitié est encore dans les 24 dernières heures
  await queueMail(env, 2, [{ id: 'r', to: 'r@x.co', content: { title: 'r' } }], DAY, now);
  assert.equal(await flushMail(env, now), 0);
  await sendNow(env, 'a@x.co', { title: 'code' }, now);
  assert.equal(inbox.length, 1);
  docs['serverPrivate/mail-2027-01-15'].n = 400;
  await assert.rejects(sendNow(env, 'a@x.co', { title: 'code' }, now), /Quota/);
});

test('rappels par e-mail : les trois, comme sur le téléphone, et ceux sans notifications d\'abord', async () => {
  const at = (d, t) => beninInstant(d, t);
  docs['markets/lok'] = { name: 'Marché de Lokossa', locality: 'Lokossa', hours: '08:00', recurrence: { type: 'none' }, dates: [{ date: '2027-01-15', verified: true }] };
  const u = (o) => ({ createdAt: new Date(at('2027-01-01', '12:00')), followedMarkets: ['lok'], firstName: 'Awa', ...o });
  docs['users/a'] = u({ email: 'a@x.co', notificationPrefs: { email: true } });
  docs['users/tel'] = u({ email: 'tel@x.co', notificationPrefs: { email: true, phone: true } });
  docs['users/non'] = u({ email: 'non@x.co', notificationPrefs: { email: false } });
  docs['messages/m1'] = { createdAt: new Date(at('2027-01-13', '10:02')), subject: 'Bonjour', message: 'Une question', email: 'c@x.co', name: 'C' };
  docs['serverPrivate/reminders'] = { doneUntil: new Date(at('2027-01-12', '07:00')), errors: [] };
  let max = 0;
  for (let t = at('2027-01-12', '07:05'); t <= at('2027-01-15', '09:00'); t += 300000) { calls = 0; await runReminders(env, t); max = Math.max(max, calls); await flushMail(env, t); }
  assert.deepEqual(inbox.map((m) => m.to), ['a@x.co', 'tel@x.co', 'pionniermodeste@gmail.com', 'a@x.co', 'tel@x.co', 'a@x.co', 'tel@x.co']);
  assert.equal(inbox[2].replyTo, '<c@x.co>');
  assert.match(inbox[0].text, /dans trois jours/);
  assert.match(inbox[3].text, /Rappel : le marché de Lokossa aura lieu demain à 08 h\./);
  assert.match(inbox[5].text, /commence dans une heure/);
  assert.match(inbox[3].text, /https:\/\/s\/marches\/lok/);
  assert.ok(max < 40, `appels par passage : ${max}`);
});
