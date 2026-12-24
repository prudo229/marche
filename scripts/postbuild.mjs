// Après `vite build` : une page HTML par adresse (titre et description propres,
// lisibles par Google et par les aperçus WhatsApp/Facebook), sitemap.xml,
// robots.txt et 404.html.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PAGES, marketMeta } from '../src/lib/pageMeta.js';
import { fillPage, siteSchema, sitemapXml } from '../src/lib/pageHtml.js';
import { SEED_MARKETS } from '../src/lib/seed.js';

const DIST = 'dist';
const SITE = (process.env.SITE_URL || 'https://marketday-benin.link229.workers.dev').replace(/\/$/, '');
const template = readFileSync(join(DIST, 'index.html'), 'utf8');

const render = (path, meta) =>
  fillPage(template, { ...meta, url: SITE + path, ...(path === '/' ? { schema: siteSchema(SITE), body: homeHtml } : {}) })
    .replace(/https:\/\/marketday-benin\.link229\.workers\.dev\//g, SITE + '/');
// Contenu de l'accueil, lisible avant le démarrage de l'application (Google, aperçus de liens).
const homeHtml = `<div style="max-width:760px;margin:0 auto;padding:1.5rem;font-family:sans-serif;line-height:1.6"><h1>Le bon marché, le bon jour.</h1><p>Étudiant, acheteur ou commerçant, tu sais quel jour se tient le marché de ta localité, et tu es prévenu avant l'ouverture.</p><p><a href="/marches">Voir les marchés du Bénin</a> · <a href="/inscription">Créer mon compte gratuit</a></p></div>`;

function write(path, html) {
  const file = path === '/' ? join(DIST, 'index.html') : join(DIST, `${path}.html`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

const pages = { ...PAGES };
for (const m of SEED_MARKETS) pages[`/marches/${m.id}`] = marketMeta(m);
// Pages privées : générées pour éviter un statut 404, mais non indexées.
delete pages['/paiement'];
const PRIVATE = { compte: ['marches', 'liste', 'abonnement', 'paiements', 'notifications', 'profil', 'securite'], admin: ['tableau-de-bord', 'marches', 'abonnes', 'paiements', 'signalements', 'notifications', 'parametres', 'administrateurs'], paiement: ['retour'] };
for (const [dir, tabs] of Object.entries(PRIVATE)) for (const t of tabs) pages[`/${dir}/${t}`] = PAGES[`/${dir}`];

for (const [path, meta] of Object.entries(pages)) write(path, render(path, meta));
writeFileSync(join(DIST, '404.html'), render('/404', { title: 'Page introuvable | MarketDay', description: "Cette page n'existe pas.", noindex: true }));

const today = new Date().toISOString().slice(0, 10);
const indexable = Object.entries(pages).filter(([, m]) => !m.noindex).map(([p]) => p);
writeFileSync(join(DIST, 'sitemap.xml'), sitemapXml(SITE, indexable, today)); // secours : le serveur en fournit une à jour
writeFileSync(
  join(DIST, 'robots.txt'),
  `User-agent: *\nAllow: /\nDisallow: ${new URL(SITE).pathname.replace(/\/$/, '')}/compte\nDisallow: ${new URL(SITE).pathname.replace(/\/$/, '')}/admin\nDisallow: ${new URL(SITE).pathname.replace(/\/$/, '')}/paiement\n\nSitemap: ${SITE}/sitemap.xml\n`
);
console.log(`postbuild : ${Object.keys(pages).length} pages, ${indexable.length} dans le sitemap`);
