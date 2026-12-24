// Toutes les dates de marché sont exprimées à l'heure du Bénin (UTC+1, sans heure d'été).
export const BENIN_OFFSET_MIN = 60;
const DAY = 86400000;
export const WEEKDAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

// "YYYY-MM-DD" (jour béninois) + "HH:MM" → instant (ms)
export function beninInstant(dateStr, time = '00:00') {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return Date.UTC(y, m - 1, d, hh, mm) - BENIN_OFFSET_MIN * 60000;
}

// instant → "YYYY-MM-DD" du jour béninois
export function beninDateStr(ms = Date.now()) {
  const d = new Date(ms + BENIN_OFFSET_MIN * 60000);
  return d.toISOString().slice(0, 10);
}

export function addDays(dateStr, n) {
  return beninDateStr(beninInstant(dateStr, '12:00') + n * DAY);
}

export function weekdayOf(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function formatDate(dateStr, { withWeekday = true, withYear = true } = {}) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const wd = WEEKDAYS[weekdayOf(dateStr)];
  return `${withWeekday ? wd + ' ' : ''}${d === 1 ? '1er' : d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ''}`;
}

/**
 * Prochaines dates d'un marché, à partir d'aujourd'hui (inclus).
 * Il suffit d'un jour où le marché s'est tenu et de son rythme : les jours suivants en sont déduits.
 * Renvoie [{ date }]. Une date annulée est retirée, sans décaler les suivantes.
 */
export function upcomingDates(market, { from = Date.now(), count = 4, horizonDays = 120 } = {}) {
  const today = beninDateStr(from);
  const map = new Map();
  for (const d of market.dates || []) {
    if (d.date >= today && !d.cancelled) map.set(d.date, { date: d.date });
  }
  const cancelled = new Set((market.dates || []).filter((d) => d.cancelled).map((d) => d.date));
  const rec = market.recurrence || { type: 'none' };
  if (rec.type === 'weekly' && rec.weekdays?.length) {
    for (let i = 0; i < horizonDays && map.size < count + 8; i++) {
      const ds = addDays(today, i);
      if (rec.weekdays.includes(weekdayOf(ds)) && !map.has(ds) && !cancelled.has(ds)) map.set(ds, { date: ds });
    }
  } else if (rec.type === 'interval' && rec.everyDays > 0 && rec.anchor) {
    const anchorMs = beninInstant(rec.anchor, '12:00');
    const todayMs = beninInstant(today, '12:00');
    let k = Math.ceil((todayMs - anchorMs) / (rec.everyDays * DAY));
    for (let i = 0; i < count + 8; i++, k++) {
      const ds = beninDateStr(anchorMs + k * rec.everyDays * DAY);
      if (!map.has(ds) && !cancelled.has(ds)) map.set(ds, { date: ds });
    }
  }
  return [...map.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, count);
}

/** Marché ouvert tous les jours : aucun rappel n'est envoyé, il y en aurait plusieurs par jour. */
export const isDaily = ({ recurrence: r }) => (r?.type === 'interval' && r.everyDays === 1) || (r?.type === 'weekly' && r.weekdays?.length === 7);

export function nextDate(market, from = Date.now()) {
  return upcomingDates(market, { from, count: 1 })[0] || null;
}

export function countdownParts(targetMs, now = Date.now()) {
  let diff = Math.max(0, targetMs - now);
  const days = Math.floor(diff / DAY); diff -= days * DAY;
  const hours = Math.floor(diff / 3600000); diff -= hours * 3600000;
  const minutes = Math.floor(diff / 60000); diff -= minutes * 60000;
  const seconds = Math.floor(diff / 1000);
  return { days, hours, minutes, seconds, done: targetMs <= now };
}

export function relativeDayLabel(dateStr, now = Date.now()) {
  const today = beninDateStr(now);
  if (dateStr === today) return "Aujourd'hui";
  if (dateStr === addDays(today, 1)) return 'Demain';
  const diff = Math.round((beninInstant(dateStr, '12:00') - beninInstant(today, '12:00')) / DAY);
  return diff > 0 ? `Dans ${diff} jours` : `Il y a ${-diff} jours`;
}

export function toMillis(v) {
  if (!v) return 0;
  if (typeof v === 'number') return v;
  if (v.toMillis) return v.toMillis();
  if (v.seconds) return v.seconds * 1000;
  return new Date(v).getTime();
}

export function formatDateTime(v) {
  const ms = toMillis(v);
  if (!ms) return '—';
  return new Date(ms).toLocaleString('fr-FR', { timeZone: 'Africa/Porto-Novo', dateStyle: 'medium', timeStyle: 'short' });
}
