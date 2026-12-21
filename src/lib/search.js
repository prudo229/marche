export const normalize = (s = '') =>
  s.toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Recherche par nom, localité, département ou besoin (« légumes », « igname »…)
export function searchMarkets(markets, query) {
  const q = normalize(query);
  if (!q) return markets;
  const terms = q.split(/\s+/).filter((t) => t.length > 1 && !['marche', 'de', 'des', 'du', 'la', 'le', 'a'].includes(t));
  if (!terms.length) return markets;
  return markets
    .map((m) => {
      const hay = {
        name: normalize(m.name),
        loc: normalize(`${m.locality} ${m.department}`),
        tags: normalize((m.tags || []).join(' ')),
        desc: normalize(m.description),
      };
      let score = 0;
      for (const t of terms) {
        const stem = t.replace(/s$/, '');
        if (hay.name.includes(stem)) score += 3;
        if (hay.loc.includes(stem)) score += 3;
        if (hay.tags.includes(stem)) score += 2;
        if (hay.desc.includes(stem)) score += 1;
      }
      return { m, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.m);
}
