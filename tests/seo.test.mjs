import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';
import worker from '../worker/index.js';
import { encodeFields, resetToken } from '../worker/firestore.js';
import { resetMarkets } from '../worker/seo.js';

const pem = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
const shell = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const env = {
  FIREBASE_PROJECT_ID: 'p', SITE_URL: 'https://s', FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ project_id: 'p', client_email: 'a@b', private_key: pem, private_key_id: 'x' }),
  ASSETS: { fetch: async (r) => (new URL(r.url).pathname === '/marches' ? new Response(shell) : new Response('introuvable', { status: 404 })) },
};
const docs = {
  legumes: { name: 'Marché des légumes ', locality: 'Lokossa', department: 'Mono', description: 'Prix $& <b>bas</b>', hours: '06:00', tags: ['légumes'], recurrence: { type: 'interval', everyDays: 4, anchor: '2026-12-20' } },
  glazoue: { name: 'Marché de Glazoué', locality: 'Glazoué', department: 'Collines', hours: '06:00', recurrence: { type: 'weekly', weekdays: [3] } },
  cache: { name: 'Marché secret', locality: 'X', hidden: true, recurrence: {} },
};
const real = globalThis.fetch;
let down;
beforeEach(() => {
  resetToken(); resetMarkets(); down = false;
  globalThis.fetch = async (url) => {
    if (String(url).includes('oauth2')) return Response.json({ access_token: 'T', expires_in: 3600 });
    if (down) return new Response('', { status: 503 });
    return Response.json(Object.entries(docs).map(([id, d]) => ({ document: { name: `projects/p/databases/(default)/documents/markets/${id}`, fields: encodeFields(d) } })));
  };
});
afterEach(() => { globalThis.fetch = real; });
const get = async (p) => { const r = await worker.fetch(new Request(`https://x${p}`), env); return { status: r.status, text: await r.text(), type: r.headers.get('content-type') }; };

test('page d’un marché : titre, contenu et données lisibles par Google', async () => {
  const { status, text } = await get('/marches/legumes');
  assert.equal(status, 200);
  assert.match(text, /<title>Jour de marché à Lokossa\s: Marché des légumes \| MarketDay<\/title>/);
  assert.match(text, />\s*<title>/);
  assert.match(text, />\s*<script type="application\/ld\+json">/);
  assert.match(text, /><script type="application\/json" id="md-marches">|>\s*<script type="application\/json" id="md-marches">/);
  assert.match(text, /<!doctype html>/i);
  assert.match(text, /<h1>Jour de marché à Lokossa\s: Marché des légumes<\/h1><p>Le marché des légumes, à Lokossa, se tient tous les 5 jours, jour du marché compris, et ouvre vers 6 h\.<\/p>/);
  assert.match(text, /Prix \$&amp; &lt;b&gt;bas/);
  assert.match(text, /rel="canonical" href="https:\/\/s\/marches\/legumes"/);
  assert.match(text, /name="robots" content="index, follow"/);
  assert.equal(JSON.parse(/id="md-marches">(.*?)<\/script>/.exec(text)[1]).length, 2);
  assert.ok(!text.includes('Marché secret'));
});
test('liste, plan du site et marché inconnu', async () => {
  const list = await get('/marches');
  assert.match(list.text, /Marché de Glazoué<\/a> \(Glazoué\) : chaque mercredi/);
  const map = await get('/sitemap.xml');
  assert.match(map.type, /xml/);
  assert.match(map.text, /<loc>https:\/\/s\/marches\/glazoue<\/loc>/);
  assert.ok(!/\/compte|\/admin|\/tarifs|cache/.test(map.text));
  assert.equal((await get('/marches/rien')).status, 404);
  assert.equal((await get('/marches/%E0%A4%A')).status, 404);
});
test('base en panne : les marchés connus restent affichés', async () => {
  down = true;
  assert.match((await get('/marches/dantokpa')).text, /Jour de marché à Cotonou/);
});
