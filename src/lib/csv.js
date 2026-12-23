// Fichier lisible par Excel : accents corrects, et un nom commençant par « = » n'est jamais exécuté comme une formule.
const cell = (v) => {
  const s = String(v ?? '');
  return `"${(typeof v !== 'number' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};
export function downloadCsv(name, rows) {
  const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(';')).join('\n')], { type: 'text/csv;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
