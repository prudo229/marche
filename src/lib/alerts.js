// Alertes des jours de marché : envoyées X minutes avant l'heure d'ouverture du marché.
export const ALERT_CHOICES = [
  [10080, '1 semaine avant'],
  [4320, '3 jours avant'],
  [2880, '2 jours avant'],
  [1440, '1 jour avant'],
  [720, '12 heures avant'],
  [180, '3 heures avant'],
  [120, '2 heures avant'],
  [60, '1 heure avant'],
  [30, '30 minutes avant'],
];
export const alertLabel = (min) => ALERT_CHOICES.find(([m]) => m === Number(min))?.[1] || `${min} min avant`;

export const DEFAULT_MARKET_ALERTS = [
  { key: '3j', minutesBefore: 4320, enabled: true },
  { key: '1j', minutesBefore: 1440, enabled: true },
  { key: '1h', minutesBefore: 60, enabled: true },
];

// ---------- texte des alertes (utilisé par le site et par le serveur) ----------
export const ALERT_TAGS = ['{marche}', '{lieu}', '{date}', '{heure}', '{quand}'];
export const defaultMessage = (min) =>
  min >= 2880 ? 'Bonjour ! {marche} aura lieu {quand}, le {date} à {heure}. Préparez-vous !'
    : min >= 1440 ? 'Rappel : {marche} aura lieu {quand} à {heure}.'
      : 'Attention ! {marche} commence {quand}.';

const NUM = ['zéro', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze'];
const word = (n) => NUM[n] || String(n);
export function alertWhen(min) {
  if (min === 1440) return 'demain';
  if (min >= 1440 && min % 1440 === 0) return `dans ${word(min / 1440)} jours`;
  if (min >= 60 && min % 60 === 0) return `dans ${word(min / 60)} heure${min > 60 ? 's' : ''}`;
  return `dans ${min} minutes`;
}
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** Texte saisi à la main : espaces en trop retirés. */
export const tidy = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
export const withArticle = (name) => (/^(grand |petit )?marché/i.test(name) ? `le ${name.charAt(0).toLowerCase()}${name.slice(1)}` : `le marché ${name}`);
const hour = (hhmm) => { const [h, m] = hhmm.split(':'); return `${h} h${m === '00' ? '' : ` ${m}`}`; };

/**
 * Remplit un modèle d'alerte. Une majuscule est mise en début de phrase.
 * La ville est ajoutée après le nom si ni l'un ni l'autre ne la dit : « le marché des légumes (Lokossa) ».
 */
export function alertMessage({ minutesBefore, message }, { name, locality, date, time }) {
  const model = message?.trim() || defaultMessage(minutesBefore);
  const place = tidy(locality), town = place.split(' (')[0];
  const said = model.includes('{lieu}') || tidy(name).toLowerCase().includes(town.toLowerCase());
  const values = { marche: withArticle(tidy(name)) + (town && !said ? ` (${town})` : ''), lieu: place, date: date.charAt(0).toLowerCase() + date.slice(1), heure: hour(time), quand: alertWhen(minutesBefore) };
  const text = model.replace(/\{(\w+)\}/g, (tag, k) => values[k] ?? tag);
  return upper(text.replace(/([.!?] )(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase()));
}
