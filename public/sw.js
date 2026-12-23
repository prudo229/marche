// Service worker : installation de l'application, ouverture rapide et usage hors connexion.
const PAGES = 'marketday-v6';
const FILES = 'marketday-fichiers'; // fichiers dont le nom change à chaque version : jamais périmés
const MAX_FILES = 150;
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.addAll(['./', './logo-mark.svg'])));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => ![PAGES, FILES].includes(k)).map((k) => caches.delete(k)))));
  self.clients.claim();
});

const keep = async (name, req, res) => {
  if (!res.ok || res.redirected) return; // jamais une page d'erreur
  const c = await caches.open(name);
  await c.put(req, res);
  if (name !== FILES) return;
  const all = await c.keys();
  await Promise.all(all.slice(0, Math.max(0, all.length - MAX_FILES)).map((k) => c.delete(k))); // les plus anciens
};
/** Copie de l'appareil d'abord ; réseau seulement si elle manque. */
async function fileFirst(e) {
  const saved = await caches.match(e.request);
  if (saved) return saved;
  const res = await fetch(e.request);
  e.waitUntil(keep(FILES, e.request, res.clone()));
  return res;
}
/** Copie affichée aussitôt, puis mise à jour pour la prochaine fois. */
async function savedThenFresh(e) {
  const saved = await caches.match(e.request);
  const fresh = fetch(e.request).then((res) => { e.waitUntil(keep(PAGES, e.request, res.clone())); return res; });
  if (!saved) return fresh;
  e.waitUntil(fresh.catch(() => {}));
  return saved;
}
/** Réseau d'abord, pour avoir la dernière version ; au bout de 3 secondes, la copie de l'appareil. */
async function freshFirst(e) {
  const page = e.request.mode === 'navigate';
  const saved = async () => (await caches.match(e.request, { ignoreSearch: page })) || (page ? caches.match('./') : undefined);
  const fresh = fetch(e.request).then((res) => { e.waitUntil(keep(PAGES, e.request, res.clone())); return res; });
  const late = new Promise((ok) => setTimeout(async () => ok(await saved()), 3000));
  const first = await Promise.race([fresh.catch(() => null), late]);
  return first || (await saved()) || fresh;
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.includes('/push/')) return;
  if (url.pathname.includes('/assets/')) return e.respondWith(fileFirst(e));
  if (/\.(webp|png|jpe?g|svg|ico)$/.test(url.pathname)) return e.respondWith(savedThenFresh(e));
  e.respondWith(freshFirst(e));
});

// ---------- Notifications sur le téléphone, même application fermée ----------
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* message vide */ }
  const base = self.registration.scope;
  e.waitUntil(self.registration.showNotification(d.title || 'MarketDay', {
    body: d.body || '',
    icon: base + 'icons/icon-192.png',
    badge: base + 'icons/icon-192.png',
    tag: d.tag,
    vibrate: [200, 100, 200],
    data: { path: String(d.path || '/') },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = self.registration.scope.replace(/\/$/, '') + e.notification.data.path;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => {
    const w = list.find((c) => c.url.startsWith(self.registration.scope));
    return w ? w.focus().then((c) => c.navigate(url)) : self.clients.openWindow(url);
  }));
});
