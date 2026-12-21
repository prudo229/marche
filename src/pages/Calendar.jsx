import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { addDays, beninDateStr, formatDate, relativeDayLabel, upcomingDates } from '../lib/dates';

export default function Calendar() {
  const { markets } = useData();
  const [days, setDays] = useState(14);
  const [dept, setDept] = useState('');
  const departments = useMemo(() => [...new Set(markets.map((m) => m.department))].sort(), [markets]);

  const byDay = useMemo(() => {
    const end = addDays(beninDateStr(), days - 1);
    const map = {};
    markets
      .filter((m) => !dept || m.department === dept)
      .forEach((m) => upcomingDates(m, { count: 40, horizonDays: days }).forEach((d) => {
        if (d.date <= end) (map[d.date] ||= []).push({ m, d });
      }));
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [markets, days, dept]);

  return (
    <div className="container" style={{ paddingBottom: '4rem' }}>
      <div className="page-head">
        <div className="eyebrow">Calendrier</div>
        <h1 style={{ fontSize: 'clamp(2rem,5vw,3rem)' }}>Les jours de marché à venir</h1>
        <div className="row">
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ width: 'auto' }} aria-label="Période">
            <option value={7}>7 prochains jours</option>
            <option value={14}>14 prochains jours</option>
            <option value={30}>30 prochains jours</option>
          </select>
          <select value={dept} onChange={(e) => setDept(e.target.value)} style={{ width: 'auto' }} aria-label="Département">
            <option value="">Tous les départements</option>
            {departments.map((d) => <option key={d}>{d}</option>)}
          </select>
        </div>
        <p className="hint">✓ confirmée : date vérifiée · ≈ estimée : calculée d'après le jour habituel, à confirmer.</p>
      </div>
      {byDay.length === 0 && <p className="muted">Aucun marché sur cette période.</p>}
      <div className="stack">
        {byDay.map(([date, list]) => (
          <div className="card" key={date}>
            <div className="row" style={{ marginBottom: '.5rem' }}>
              <h3 style={{ margin: 0 }}>{formatDate(date)}</h3>
              <span className="badge">{relativeDayLabel(date)}</span>
            </div>
            {list.map(({ m, d }) => (
              <div key={m.id} className="list-item">
                <Link to={`/marches/${m.id}`} style={{ flex: 1, fontWeight: 600 }}>{m.name}</Link>
                <span className="muted small">{m.locality}</span>
                <span className={`badge ${d.verified ? 'badge-ok' : 'badge-warn'}`}>{d.verified ? '✓' : '≈'}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
