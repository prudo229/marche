import { useNow } from '../lib/useNow';
import { countdownParts } from '../lib/dates';

export default function Countdown({ target, compact = false, label }) {
  const now = useNow();
  const c = countdownParts(target, now);
  if (c.done) return <span className="badge badge-ok">● En cours / ouvert aujourd'hui</span>;
  const units = [
    ['j', c.days],
    ['h', c.hours],
    ['min', c.minutes],
    ['s', c.seconds],
  ];
  return (
    <div className={`countdown ${compact ? 'compact' : ''}`} role="timer" aria-label={label || `Dans ${c.days} jours ${c.hours} heures ${c.minutes} minutes`}>
      {units.map(([u, v]) => (
        <div className="u" key={u}>
          <b>{String(v).padStart(2, '0')}</b>
          <small>{u}</small>
        </div>
      ))}
    </div>
  );
}
