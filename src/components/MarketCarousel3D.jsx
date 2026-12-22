import { Link } from 'react-router-dom';
import { asset } from '../lib/asset';

// Carrousel 3D en CSS pur : léger, sans bibliothèque 3D.
export default function MarketCarousel3D({ markets, to }) {
  const items = markets.slice(0, 9);
  const n = items.length || 1;
  const radius = Math.round(85 / Math.tan(Math.PI / n)) + 24;
  return (
    <div className="carousel-scene" aria-label="Aperçu des marchés">
      <div className="carousel">
        {items.map((m, i) => (
          <Link
            to={to || `/marches/${m.id}`}
            key={m.id}
            className="carousel-face"
            style={{ transform: `rotateY(${(360 / n) * i}deg) translateZ(${radius}px)` }}
          >
            <img src={asset(m.photo)} alt="" loading="lazy" />
            <div className="cap">
              <strong>{m.name}</strong>
              <span>{m.locality} · {m.department}</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
