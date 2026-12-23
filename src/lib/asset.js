// Chemin d'un fichier public, quel que soit l'emplacement du site (/ ou /marche/).
const BASE = import.meta.env.BASE_URL;
export function asset(path = '') {
  if (!path || /^(https?:|data:|blob:)/.test(path)) return path;
  const clean = path.replace(/^\.?\//, '').replace(/^(images\/marche-\d)\.jpg$/, '$1.webp');
  return BASE + clean;
}
/** Petite version (480 px) des photos du site, pour les cartes et le carrousel : deux fois plus légère. */
export const smallPhoto = (path) => asset(path).replace(/(images\/marche-\d)\.webp$/, '$1-480.webp');
// Adresse réelle du site (GitHub Pages ou marketday….web.app), sans barre finale.
export const SITE_URL = (location.origin + BASE).replace(/\/$/, '');
