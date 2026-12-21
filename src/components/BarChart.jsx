import { useState } from 'react';

// Barres simples, une seule série : une couleur, infobulle au survol, tableau en alternative.
export default function BarChart({ data, label, unit = '' }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div>
      <div className="row small" style={{ minHeight: 24 }}>
        <strong>{label}</strong>
        <span className="spacer" />
        <span className="muted">
          {hover ? `${hover.label} : ${hover.value.toLocaleString('fr-FR')}${unit}` : `Total : ${total.toLocaleString('fr-FR')}${unit}`}
        </span>
      </div>
      <div className="bars" role="img" aria-label={`${label}, total ${total}`} onMouseLeave={() => setHover(null)}>
        {data.map((d) => (
          <div key={d.label} style={{ flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end' }} onMouseEnter={() => setHover(d)} onFocus={() => setHover(d)} tabIndex={0}>
            <div className="b" style={{ width: '100%', height: `${(d.value / max) * 100}%`, opacity: hover && hover !== d ? 0.45 : 1 }} />
          </div>
        ))}
      </div>
      <div className="row small muted" style={{ justifyContent: 'space-between' }}>
        <span>{data[0]?.label}</span><span>{data[data.length - 1]?.label}</span>
      </div>
      <details className="small" style={{ marginTop: '.4rem' }}>
        <summary className="muted" style={{ cursor: 'pointer' }}>Voir le tableau</summary>
        <div className="table-wrap" style={{ maxHeight: 220, overflow: 'auto' }}>
          <table><tbody>{data.map((d) => <tr key={d.label}><td>{d.label}</td><td>{d.value.toLocaleString('fr-FR')}{unit}</td></tr>)}</tbody></table>
        </div>
      </details>
    </div>
  );
}
