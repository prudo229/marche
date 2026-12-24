import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { generateKeyPairSync } from 'node:crypto';
import { alertMessage } from '../src/lib/alerts.js';
import { beninInstant } from '../src/lib/dates.js';
import { decodeFields, encodeFields, resetToken } from '../worker/firestore.js';
import { stableUuid } from '../worker/onesignal.js';
import { runReminders } from '../worker/reminders.js';
import { matches } from './recherche.mjs';

const P = 'marche-4e224';
const pem = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
const env = { FIREBASE_PROJECT_ID: P, SITE_URL: 'https://s', ONESIGNAL_APP_ID: 'app', ONESIGNAL_API_KEY: 'cle', FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ project_id: P, client_email: 'a@b', private_key: pem }) };
const at = (d, t) => beninInstant(d, t);
const DAY = 86400000;

// Petite base Firestore simulée.
let docs, pushes, onesignal, subrequests;
const real = globalThis.fetch;
beforeEach(() => {
  resetToken(); docs = {}; pushes = []; subrequests = 0;
  onesignal = () => Response.json({ id: 'x' });
  globalThis.fetch = async (url, init = {}) => {
    subrequests++;
    url = decodeURIComponent(String(url));
    if (url.includes('oauth2')) return Response.json({ access_token: 'T', expires_in: 3600 });
    const body = init.body && JSON.parse(init.body);
    if (url.includes('onesignal')) { const r = onesignal(); if (r.ok) pushes.push(body); return r; }
    const path = url.split('/documents')[1];
    const out = (p) => ({ name: `x/${p}`, fields: encodeFields(docs[p]) });
    if (path === ':runQuery') {
      const q = body.structuredQuery;
      const col = q.from[0].collectionId;
      return Response.json(Object.keys(docs).filter((p) => p.split('/').length === 2 && p.startsWith(col + '/') && matches(q.where, docs[p])).map((p) => ({ document: out(p) })));
    }
    if (path === ':batchWrite') {
      return Response.json({ status: body.writes.map((w) => { const p = w.update.name.split('/documents/')[1]; if (docs[p]) return { code: 6 }; docs[p] = decodeFields(w.update.fields); return {}; }) });
    }
    const p = path.slice(1);
    if (init.method === 'PATCH') { docs[p] = decodeFields(body.fields); return Response.json({}); }
    return docs[p] ? Response.json(out(p)) : new Response('{}', { status: 404 });
  };
});
afterEach(() => { globalThis.fetch = real; });

const market = (o = {}) => ({ name: 'Marché de Lokossa', locality: 'Lokossa', hours: '08:00', recurrence: { type: 'interval', everyDays: 4, anchor: '2027-01-15' }, dates: [], ...o });
const user = (o = {}) => ({ createdAt: new Date(at('2027-01-01', '12:00')), followedMarkets: ['lok'], ...o });
const done = (t) => { docs['serverPrivate/reminders'] = { doneUntil: new Date(t), errors: [] }; };

test('les trois rappels du cahier des charges, à la bonne heure', async () => {
  docs['markets/lok'] = market(); docs['users/a'] = user();
  for (const [d, h, txt] of [
    ['2027-01-12', '08:00', 'Bonjour ! Le marché de Lokossa aura lieu dans trois jours, le Vendredi 15 janvier 2027 à 08 h. Préparez-vous !'],
    ['2027-01-14', '08:00', 'Rappel : le marché de Lokossa aura lieu demain à 08 h.'],
    ['2027-01-15', '07:00', 'Attention ! Le marché de Lokossa commence dans une heure.'],
  ]) {
    pushes = [];
    done(at(d, h) - 5 * 60000);
    await runReminders(env, at(d, h) - 1000);
    assert.equal(pushes.length, 0, 'rien avant l\'heure');
    await runReminders(env, at(d, h) + 20000);
    assert.equal(pushes.length, 1, d);
    assert.ok(pushes[0].contents.fr.startsWith(txt), pushes[0].contents.fr);
    assert.deepEqual(pushes[0].include_aliases.external_id, ['a']);
    assert.equal(pushes[0].url, 'https://s/marches/lok');
    assert.equal(pushes[0].priority, 10);
    assert.equal(pushes[0].ttl, h === '07:00' ? 3600 : 21600);
  }
});

test('un mois complet : jamais de doublon, et les marchés suivants sont bien annoncés', async () => {
  docs['markets/lok'] = market(); docs['users/a'] = user({ subscription: { accessUntil: new Date(at('2027-12-01', '00:00')), expiresAt: new Date(at('2027-12-01', '00:00')) } });
  done(at('2027-01-10', '00:00'));
  for (let t = at('2027-01-10', '00:05'); t < at('2027-02-07', '00:00'); t += 5 * 60000) await runReminders(env, t + 3000);
  const keys = pushes.map((p) => p.idempotency_key);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(pushes.length, 21); // 28 jours, un marché tous les 4 jours, 3 rappels chacun
});

test('seuls les abonnés concernés sont prévenus', async () => {
  docs['markets/lok'] = market();
  const old = new Date(at('2026-01-01', '12:00'));
  docs['users/essai'] = user();
  docs['users/paye'] = user({ createdAt: old, subscription: { accessUntil: new Date(at('2027-03-01', '00:00')) } });
  docs['users/expire'] = user({ createdAt: old, subscription: { accessUntil: new Date(at('2027-01-02', '00:00')) } });
  docs['users/bloque'] = user({ disabled: true });
  docs['users/autre'] = user({ followedMarkets: ['x'] });
  docs['users/sansj1'] = user({ notificationPrefs: { alerts: ['3j', '1h'] } });
  docs['users/sanspush'] = user({ notificationPrefs: { push: false } });
  done(at('2027-01-14', '07:55'));
  await runReminders(env, at('2027-01-14', '08:00'));
  assert.deepEqual(pushes[0].include_aliases.external_id.sort(), ['essai', 'paye']);
  const bells = Object.keys(docs).filter((p) => p.includes('/notifications/')).map((p) => p.split('/')[1]).sort();
  assert.deepEqual(bells, ['essai', 'paye', 'sanspush']);
});

test('panne : rattrapage ensuite, même clé, sans doublon', async () => {
  docs['markets/lok'] = market(); docs['users/a'] = user();
  done(at('2027-01-14', '07:55'));
  onesignal = () => new Response('', { status: 503 });
  assert.equal((await runReminders(env, at('2027-01-14', '08:00'))).errors.length, 1);
  assert.equal(docs['serverPrivate/reminders'].doneUntil.getTime(), at('2027-01-14', '07:55'));
  onesignal = () => Response.json({ id: 'x' });
  await runReminders(env, at('2027-01-14', '08:05'));
  await runReminders(env, at('2027-01-14', '08:10'));
  assert.equal(pushes.length, 1);
  assert.equal(Object.keys(docs).filter((p) => p.includes('/notifications/')).length, 1);
});

test('après une longue coupure : J-1 rattrapé, H-1 trop tardif abandonné', async () => {
  docs['markets/lok'] = market(); docs['users/a'] = user();
  done(at('2027-01-14', '06:00'));
  await runReminders(env, at('2027-01-14', '11:00'));
  assert.equal(pushes.length, 1);
  pushes = []; done(at('2027-01-15', '05:00'));
  await runReminders(env, at('2027-01-15', '07:45'));
  assert.equal(pushes.length, 0);
});

test('un message en panne ne fait pas renvoyer les autres', async () => {
  docs['markets/lok'] = market(); docs['markets/com'] = market({ name: 'Marché de Comè' });
  docs['users/a'] = user({ followedMarkets: ['lok', 'com'] });
  done(at('2027-01-14', '07:55'));
  let n = 0;
  onesignal = () => (n++ ? Response.json({ id: 'x' }) : new Response('', { status: 500 }));
  await runReminders(env, at('2027-01-14', '08:00'));
  await runReminders(env, at('2027-01-14', '08:05'));
  assert.equal(n, 3);
  assert.equal(pushes.length, 2);
});

test('date annulée, marché quotidien ou masqué : aucun rappel', async () => {
  docs['markets/lok'] = market({ dates: [{ date: '2027-01-15', cancelled: true }] });
  docs['markets/dan'] = market({ recurrence: { type: 'interval', everyDays: 1, anchor: '2027-01-15' } });
  docs['markets/cac'] = market({ hidden: true });
  docs['users/a'] = user({ followedMarkets: ['lok', 'dan', 'cac'] });
  done(at('2027-01-14', '07:55'));
  await runReminders(env, at('2027-01-14', '08:00'));
  assert.equal(pushes.length, 0);
});

test('fin du mois gratuit et de l\'abonnement', async () => {
  const c = at('2027-01-01', '09:02');
  docs['users/a'] = user({ createdAt: new Date(c), followedMarkets: [] });
  docs['users/p'] = user({ createdAt: new Date(c), followedMarkets: [], subscription: { accessUntil: new Date(c + 60 * DAY), expiresAt: new Date(c + 60 * DAY) } });
  done(c + 26 * DAY - 2 * 60000);
  for (let t = c + 26 * DAY - 2 * 60000; t < c + 62 * DAY; t += 5 * 60000) await runReminders(env, t + 3 * 60000);
  const got = pushes.map((p) => `${p.include_aliases.external_id}:${p.headings.fr}`);
  assert.deepEqual(got, [
    'a:🎁 Votre mois gratuit se termine dans 3 jours', 'a:🎁 Votre mois gratuit se termine demain', 'a:Votre mois gratuit est terminé',
    'p:⏳ Votre abonnement expire dans 3 jours', 'p:⏳ Votre abonnement expire dans 1 jour', 'p:⏳ Votre abonnement expire dans 2 heures', 'p:Votre abonnement a expiré',
  ]);
});

test('peu d\'appels par passage (limite gratuite : 50)', async () => {
  for (let i = 0; i < 9; i++) docs[`markets/m${i}`] = market();
  for (let i = 0; i < 1000; i++) docs[`users/u${i}`] = user({ followedMarkets: Array.from({ length: 9 }, (_, k) => `m${k}`) });
  done(at('2027-01-14', '07:55')); subrequests = 0;
  await runReminders(env, at('2027-01-14', '08:00'));
  console.log('appels :', subrequests);
  assert.equal(pushes.length, 9);
  assert.ok(subrequests <= 50);
});

test('le message dit toujours dans quelle ville, sans la répéter', () => {
  const say = (name, locality, message) => alertMessage({ minutesBefore: 1440, message }, { name, locality, date: 'd', time: '06:00' });
  assert.equal(say('Marché des légumes ', 'Lokossa'), 'Rappel : le marché des légumes (Lokossa) aura lieu demain à 06 h.');
  assert.equal(say("Marché  Nestor d'Almeida", 'Lokossa'), "Rappel : le marché Nestor d'Almeida (Lokossa) aura lieu demain à 06 h.");
  assert.equal(say('Marché de Comè', 'Comè'), 'Rappel : le marché de Comè aura lieu demain à 06 h.');
  assert.equal(say('Marché de Malanhoui – Paou Glo-Djigbé', 'Glo-Djigbé (Abomey-Calavi)'), 'Rappel : le marché de Malanhoui – Paou Glo-Djigbé aura lieu demain à 06 h.');
  assert.equal(say('Marché des légumes', 'Lokossa', 'Demain à {lieu} : {marche}'), 'Demain à Lokossa : le marché des légumes');
});
test('message personnalisé et clé stable', async () => {
  assert.equal(alertMessage({ minutesBefore: 1440, message: 'à {lieu}, {quand} : {marche} ({inconnu})' }, { name: 'Dantokpa', locality: 'Cotonou', date: 'd', time: '06:30' }), 'À Cotonou, demain : le marché Dantokpa ({inconnu})');
  assert.equal(await stableUuid('a'), await stableUuid('a'));
  assert.match(await stableUuid('a'), /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
