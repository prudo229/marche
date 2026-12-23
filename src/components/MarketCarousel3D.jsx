import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { smallPhoto } from '../lib/asset';

// Carrousel 3D en CSS pur : léger, sans bibliothèque 3D.
export default function MarketCarousel3D({ markets, to }) {
  // Hors de l'écran, l'animation s'arrête : moins de batterie et une page plus fluide.
  const scene = useRef(null);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.target.classList.toggle('still', !e.isIntersecting));
    io.observe(scene.current);
    return () => io.disconnect();
  }, []);
  const items = markets.slice(0, 9);
  const n = items.length || 1;
  const radius = Math.round(85 / Math.tan(Math.PI / n)) + 24;
  return (
    <div ref={scene} className="carousel-scene" aria-label="Aperçu des marchés">
      <div className="carousel">
        {items.map((m, i) => (
          <Link
            to={to || `/marches/${m.id}`}
            key={m.id}
            className="carousel-face"
            style={{ transform: `rotateY(${(360 / n) * i}deg) translateZ(${radius}px)` }}
          >
            <img src={smallPhoto(m.photo)} alt="" decoding="async" />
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
