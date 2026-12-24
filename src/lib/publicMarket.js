import { withArticle } from './alerts.js';
import { WEEKDAYS } from './dates.js';

// Textes des pages publiques des marchés, écrits une seule fois : utilisés par le site et par le serveur (pour Google).
// La date exacte n'y figure pas : elle se consulte avec un compte gratuit.
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function rhythm({ recurrence: r = {} }) {
  if (r.type === 'weekly' && r.weekdays?.length) return `chaque ${r.weekdays.map((d) => WEEKDAYS[d].toLowerCase()).join(' et ')}`;
  if (r.type === 'interval' && r.everyDays === 1) return 'tous les jours';
  if (r.type === 'interval' && r.everyDays > 1) return `tous les ${r.everyDays + 1} jours, jour du marché compris`;
  return '';
}

export function marketText(m) {
  const name = clean(m.name), place = clean(m.locality), when = rhythm(m);
  const hour = /^(\d{1,2}):(\d{2})/.exec(m.hours || '');
  const at = place && !name.includes(place) ? ` de ${place}`.replace(/ de ([AEIOUÉÈH])/, " d'$1") : '';
  return {
    name, place, department: clean(m.department), when,
    title: `Jour de marché à ${place}\u00a0: ${name}`, // espace insécable : « : » ne commence jamais une ligne
    intro: `${upper(withArticle(name))}${at ? `, à ${place},` : ''} ${when ? `se tient ${when}` : "n'a pas encore de jour fixe publié"}${hour ? `${when.includes(',') ? ',' : ''} et ouvre vers ${Number(hour[1])} h${hour[2] === '00' ? '' : ` ${hour[2]}`}` : ''}.`,
    about: clean(m.description),
    goods: (m.tags || []).map(clean).filter(Boolean),
  };
}

export const LIST_TITLE = 'Les jours de marché au Bénin';
export const LIST_INTRO = 'Tu ne connais pas le jour du marché de ta localité ? Voici les marchés suivis par MarketDay et leur rythme.';
export const ASK = 'Crée ton compte gratuit : tu vois la prochaine date avec un compte à rebours, et tu es prévenu 3 jours, 1 jour et 1 heure avant l’ouverture.';

// ---------- Version simple en HTML, lue par Google avant que l'application démarre ----------
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const link = (m) => { const t = marketText(m); return `<li><a href="/marches/${encodeURIComponent(m.id)}">${esc(t.name)}</a> (${esc(t.place)}) : ${esc(t.when || 'rythme à confirmer')}</li>`; };
const box = (html) => `<div style="max-width:760px;margin:0 auto;padding:1.5rem;font-family:sans-serif;line-height:1.6">${html}<p><a href="/inscription">Créer mon compte gratuit</a></p></div>`;

export const listHtml = (markets) => box(`<h1>${LIST_TITLE}</h1><p>${LIST_INTRO}</p><ul>${markets.map(link).join('')}</ul><p>${ASK}</p>`);
export function marketHtml(m, markets) {
  const t = marketText(m);
  return box(`<h1>${esc(t.title)}</h1><p>${esc(t.intro)}</p>${t.about ? `<p>${esc(t.about)}</p>` : ''}${t.goods.length ? `<p>Tu y trouves : ${esc(t.goods.join(', '))}.</p>` : ''}<h2>Quel est le prochain jour ?</h2><p>${ASK}</p><h2>Les autres marchés</h2><ul>${markets.filter((x) => x.id !== m.id).map(link).join('')}</ul>`);
}
