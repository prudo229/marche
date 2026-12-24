import { esc } from './publicMarket.js';

/** Remplit une page HTML : titre, description, adresse, aperçu de partage, contenu lisible sans JavaScript. */
export function fillPage(template, { url, title, description, noindex, body = '', data, schema }) {
  const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
  // Remplacements par fonction : un « $ » dans un texte ne doit rien déclencher.
  const put = (html, re, value) => html.replace(re, (_, before) => (typeof before === 'string' ? before : '') + value); // sans groupe, « before » est une position
  let h = put(template, /<title>.*?<\/title>/, `<title>${esc(title)}</title>`);
  h = put(h, /(<meta name="description" content=")[^"]*/, esc(description));
  h = put(h, /(<meta property="og:title" content=")[^"]*/, esc(title));
  h = put(h, /(<meta property="og:description" content=")[^"]*/, esc(description));
  h = put(h, /(<meta property="og:url" content=")[^"]*/, esc(url));
  h = put(h, /(<link rel="canonical" href=")[^"]*/, esc(url));
  h = put(h, /(<meta name="robots" content=")[^"]*/, noindex ? 'noindex' : 'index, follow');
  if (schema) h = put(h, /<\/head>/, `<script type="application/ld+json">${json(schema)}</script></head>`);
  if (body) h = put(h, /<!--contenu-->/, body);
  if (data) h = put(h, /<\/body>/, `<script type="application/json" id="md-marches">${json(data)}</script></body>`);
  return h;
}

export const siteSchema = (site) => ({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', '@id': `${site}/#site`, name: 'MarketDay', alternateName: ['MarketDay Bénin', 'Jours de marché au Bénin'], url: `${site}/`, inLanguage: 'fr', publisher: { '@id': `${site}/#equipe` } },
    { '@type': 'Organization', '@id': `${site}/#equipe`, name: 'MarketDay', url: `${site}/`, logo: `${site}/icons/icon-512.png`, email: 'pionniermodeste@gmail.com', areaServed: { '@type': 'Country', name: 'Bénin' } },
  ],
});
export const marketSchema = (site, m, t) => ({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Marchés du Bénin', item: `${site}/marches` },
      { '@type': 'ListItem', position: 2, name: t.name, item: `${site}/marches/${encodeURIComponent(m.id)}` },
    ] },
    { '@type': 'Place', name: t.name, description: t.intro, address: { '@type': 'PostalAddress', addressLocality: t.place, addressRegion: t.department, addressCountry: 'BJ' } },
  ],
});
export const sitemapXml = (site, paths, day) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `  <url><loc>${esc(site + p)}</loc>${day ? `<lastmod>${day}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`;
