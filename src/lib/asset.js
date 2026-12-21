// Chemin d'un fichier public, quel que soit l'emplacement du site (/ ou /marche/).
const BASE = import.meta.env.BASE_URL;
export function asset(path = '') {
  if (!path || /^(https?:|data:|blob:)/.test(path)) return path;
  const clean = path.replace(/^\.?\//, '').replace(/^(images\/marche-\d)\.jpg$/, '$1.webp');
  return BASE + clean;
}
export const SITE_URL = 'https://prudo229.github.io/marche';
