import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { usePageMeta } from '../lib/usePageMeta';
import { asset } from '../lib/asset';

// Page 404 personnalisée : on aide le visiteur à retrouver son chemin.
export default function NotFound() {
  usePageMeta({ title: 'Page introuvable | MarketDay', description: "Cette page n'existe pas.", noindex: true });
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  return (
    <div className="container section center" style={{ maxWidth: 640 }}>
      <img src={asset('logo-mark.svg')} alt="" width="96" height="96" style={{ margin: '0 auto 1.5rem', transform: 'rotate(-12deg)' }} />
      <div className="eyebrow">Erreur 404</div>
      <h1 className="title-3d" style={{ transformOrigin: 'center', fontSize: 'clamp(2rem,6vw,3.2rem)' }}>Ce marché est fermé…</h1>
      <p className="muted">La page que vous cherchez n'existe pas ou a été déplacée. Pas de trajet pour rien : cherchez directement votre marché.</p>
      <form className="searchbar" style={{ margin: '1.5rem auto' }} onSubmit={(e) => { e.preventDefault(); navigate(`/marches?q=${encodeURIComponent(q)}`); }} role="search">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ville, marché ou produit" aria-label="Rechercher un marché" />
        <button className="btn btn-primary btn-sm">Rechercher</button>
      </form>
      <div className="row" style={{ justifyContent: 'center' }}>
        <Link className="btn btn-primary" to="/">Accueil</Link>
        <Link className="btn" to="/calendrier">Calendrier</Link>
        <Link className="btn" to="/marches">Tous les marchés</Link>
      </div>
    </div>
  );
}
