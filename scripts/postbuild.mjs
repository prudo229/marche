// Après `vite build` : une page HTML par adresse (titre et description propres,
// lisibles par Google et par les aperçus WhatsApp/Facebook), sitemap.xml,
// robots.txt et 404.html.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PAGES, marketMeta } from '../src/lib/pageMeta.js';
import { SEED_MARKETS } from '../src/lib/seed.js';

const DIST = 'dist';
const SITE = (process.env.SITE_URL || 'https://marketday-benin.link229.workers.dev').replace(/\/$/, '');
const template = readFileSync(join(DIST, 'index.html'), 'utf8');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function render(path, { title, description, noindex }) {
  const url = SITE + (path === '/' ? '/' : path);
  return template
    .replace(/<title>.*?<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${esc(description)}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${esc(title)}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${esc(description)}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${url}`)
    .replace(/(<link rel="canonical" href=")[^"]*/, `$1${url}`)
    .replace(/(<meta name="robots" content=")[^"]*/, `$1${noindex ? 'noindex' : 'index, follow'}`)
    .replace(/https:\/\/marketday-benin\.link229\.workers\.dev\//g, SITE + '/');
}

function write(path, html) {
  const file = path === '/' ? join(DIST, 'index.html') : join(DIST, `${path}.html`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

const pages = { ...PAGES };
for (const m of SEED_MARKETS) pages[`/marches/${m.id}`] = marketMeta(m);
// Pages privées : générées pour éviter un statut 404, mais non indexées.
delete pages['/paiement'];
const PRIVATE = { compte: ['marches', 'liste', 'abonnement', 'paiements', 'notifications', 'profil', 'securite'], admin: ['tableau-de-bord', 'marches', 'abonnes', 'paiements', 'messages', 'signalements', 'notifications', 'parametres', 'administrateurs'], paiement: ['retour'] };
for (const [dir, tabs] of Object.entries(PRIVATE)) for (const t of tabs) pages[`/${dir}/${t}`] = PAGES[`/${dir}`];

for (const [path, meta] of Object.entries(pages)) write(path, render(path, meta));
writeFileSync(join(DIST, '404.html'), render('/404', { title: 'Page introuvable | MarketDay', description: "Cette page n'existe pas.", noindex: true }));

const today = new Date().toISOString().slice(0, 10);
const indexable = Object.entries(pages).filter(([, m]) => !m.noindex).map(([p]) => p);
writeFileSync(
  join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    indexable
      .map((p) => `  <url><loc>${SITE}${p === '/' ? '/' : p}</loc><lastmod>${today}</lastmod><changefreq>${p.startsWith('/marches') || p === '/calendrier' ? 'daily' : 'monthly'}</changefreq><priority>${p === '/' ? '1.0' : p.startsWith('/marches') ? '0.8' : '0.5'}</priority></url>`)
      .join('\n') +
    `\n</urlset>\n`
);
writeFileSync(
  join(DIST, 'robots.txt'),
  `User-agent: *\nAllow: /\nDisallow: ${new URL(SITE).pathname.replace(/\/$/, '')}/compte\nDisallow: ${new URL(SITE).pathname.replace(/\/$/, '')}/admin\nDisallow: ${new URL(SITE).pathname.replace(/\/$/, '')}/paiement\n\nSitemap: ${SITE}/sitemap.xml\n`
);
console.log(`postbuild : ${Object.keys(pages).length} pages, ${indexable.length} dans le sitemap`);
