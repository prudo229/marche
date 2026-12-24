import { decode } from '../worker/firestore.js';

// Filtres de recherche de la base simulée : mêmes règles que Firestore, y compris « l'une ou l'autre » de plusieurs listes.
const compare = {
  EQUAL: (a, b) => a === b, GREATER_THAN: (a, b) => a > b, LESS_THAN_OR_EQUAL: (a, b) => a <= b,
  ARRAY_CONTAINS_ANY: (a, b) => { if (!b.length || b.length > 30) throw new Error('30 valeurs au plus'); return b.some((x) => a?.includes(x)); },
};
export function matches(filter, doc) {
  if (!filter) return true;
  if (filter.compositeFilter) { const { op, filters } = filter.compositeFilter; return filters[op === 'OR' ? 'some' : 'every']((f) => matches(f, doc)); }
  const { field, op, value } = filter.fieldFilter;
  const x = field.fieldPath.split('.').reduce((o, k) => o?.[k], doc);
  return x !== undefined && x !== null && compare[op](x, decode(value)); // absent ou vide : jamais trouvé
}
