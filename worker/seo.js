import { PAGES, marketMeta } from '../src/lib/pageMeta.js';
import { fillPage, marketSchema, sitemapXml } from '../src/lib/pageHtml.js';
import { listHtml, marketHtml, marketText } from '../src/lib/publicMarket.js';
import { SEED_MARKETS } from '../src/lib/seed.js';
import { query } from './firestore.js';

// Pages publiques des marchés, remplies avec le calendrier de la base : Google lit le vrai contenu,
// et un marché ajouté par l'administrateur a sa page sans nouvelle mise en ligne.
const KEEP = 10 * 60000;
let cache = { until: 0, list: null };
export const resetMarkets = () => { cache = { until: 0, list: null }; };
async function loadMarkets(env) {
  if (cache.until > Date.now()) return cache.list;
  try {
    const list = (await query(env, 'markets')).filter((m) => !m.hidden).map(({ updatedAt, updatedBy, ...m }) => m);
    cache = { until: Date.now() + KEEP, list: list.length ? list : SEED_MARKETS };
  } catch (e) {
    console.error('Marchés pour Google :', e.message);
    cache = { until: Date.now() + 60000, list: cache.list || SEED_MARKETS };
  }
  return cache.list;
}

export async function publicPage(request, env) {
  const { pathname, origin } = new URL(request.url);
  const site = env.SITE_URL || origin;
  const list = pathname === '/marches' || pathname === '/sitemap.xml';
  const id = /^\/marches\/([^/]+)$/.exec(pathname)?.[1];
  if (!['GET', 'HEAD'].includes(request.method) || (!list && !id)) return env.ASSETS.fetch(request);

  const markets = await loadMarkets(env);
  const send = (body, type) => new Response(request.method === 'HEAD' ? null : body, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=0, must-revalidate', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' } });
  if (pathname === '/sitemap.xml') {
    const fixed = Object.entries(PAGES).filter(([, p]) => !p.noindex).map(([p]) => p);
    return send(sitemapXml(site, [...fixed, ...markets.map((m) => `/marches/${encodeURIComponent(m.id)}`)]), 'application/xml; charset=utf-8');
  }
  const market = id && markets.find((m) => m.id === decodeURIComponent(id));
  if (id && !market) return env.ASSETS.fetch(request); // marché inconnu : page 404 du site
  const shell = await env.ASSETS.fetch(new Request(`${origin}/marches`));
  if (!shell.ok) return env.ASSETS.fetch(request);
  return send(fillPage(await shell.text(), {
    ...(market ? marketMeta(market) : PAGES['/marches']),
    url: site + pathname,
    data: markets,
    body: market ? marketHtml(market, markets) : listHtml(markets),
    schema: market && marketSchema(site, market, marketText(market)),
  }), 'text/html; charset=utf-8');
}
