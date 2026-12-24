import { Link, useNavigate } from 'react-router-dom';
import { useMemo, useState } from 'react';
import MarketCarousel3D from '../components/MarketCarousel3D';
import MarketCard from '../components/MarketCard';
import { LoadingCards } from '../components/Loading';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { beninInstant, nextDate } from '../lib/dates';
import { FAQ_COUNT, faq } from '../lib/faq';
import { asset } from '../lib/asset';

export default function Home() {
  const { markets, preview, minPrice, loadingMarkets } = useData();
  const { isAdmin } = useAuth();
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const upcoming = useMemo(
    () =>
      markets
        .map((m) => ({ m, n: nextDate(m) }))
        .filter((x) => x.n)
        .sort((a, b) => beninInstant(a.n.date) - beninInstant(b.n.date))
        .slice(0, 3)
        .map((x) => x.m),
    [markets]
  );

  return (
    <>
      <section className="hero">
        <div className="blob" style={{ width: 380, height: 380, background: 'var(--accent)', top: -80, right: -60 }} />
        <div className="blob" style={{ width: 300, height: 300, background: 'var(--primary)', bottom: -100, left: -80 }} />
        <div className="container hero-grid">
          <div>
            <div className="eyebrow">Bénin · étudiants, acheteurs, commerçants</div>
            <h1 className="title-3d">Le bon marché,<br /><span className="hl">le bon jour.</span></h1>
            <p className="lead">
              Trouve le jour du marché de ta localité, suis tes marchés préférés et reçois une alerte sur ton téléphone 3 jours, 1 jour et 1 heure avant l'ouverture.
            </p>
            <form className="searchbar" onSubmit={(e) => { e.preventDefault(); navigate(`/marches?q=${encodeURIComponent(q)}`); }} role="search">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ville ou nom du marché" aria-label="Rechercher un marché" />
              <button className="btn btn-primary search-icon-btn" type="submit" aria-label="Rechercher" title="Rechercher"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg></button>
            </form>
            <div className="row" style={{ marginTop: '1.4rem' }}>
              {isAdmin ? <Link to="/admin" className="btn btn-primary btn-lg">Administration</Link> : <Link to="/compte" className="btn btn-primary btn-lg">Mon espace</Link>}
              <Link to="/calendrier" className="btn btn-lg">Voir le calendrier</Link>
            </div>
          </div>
          <MarketCarousel3D markets={preview} />
        </div>
      </section>

      {!isAdmin && (
        <section className="container" style={{ marginTop: '-1rem', position: 'relative', zIndex: 2 }}>
          <Link to="/bloc-notes" className="card notepad-promo">
            <span className="notepad-icon" aria-hidden="true">📝</span>
            <span><strong>Mon bloc-notes du marché</strong><br /><span className="muted small">Note ce que tu veux acheter (quantité, prix prévu) pour ne rien oublier sur place.</span></span>
            <span className="btn btn-primary btn-sm">Ouvrir</span>
          </Link>
        </section>
      )}

      <section className="section section-alt">
        <div className="container">
          <div className="eyebrow">Prochains marchés</div>
          <div className="row" style={{ marginBottom: '1.5rem' }}>
            <h2 style={{ margin: 0 }}>Ça ouvre bientôt</h2>
            <span className="spacer" />
            <Link to="/marches" className="btn btn-sm">Tous les marchés →</Link>
          </div>
          {loadingMarkets && <LoadingCards />}
          <div className="grid grid-3">
            {upcoming.map((m) => <MarketCard key={m.id} market={m} />)}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container grid grid-2" style={{ alignItems: 'center', gap: '3rem' }}>
          <div>
            <div className="eyebrow">Comment ça marche</div>
            <div className="stack steps">
              <div className="step"><strong>Une source unique</strong><br /><span className="muted">Les prochains jours sont calculés à partir du rythme réel de chaque marché.</span></div>
              <div className="step"><strong>Recherche par localité ou par besoin</strong><br /><span className="muted">Tape une ville ou le nom d'un marché.</span></div>
              <div className="step"><strong>Des rappels au bon moment</strong><br /><span className="muted">Sur ton téléphone et par e-mail, 3 jours, 1 jour et 1 heure avant l'ouverture.</span></div>
              <div className="step"><strong>Ton bloc-notes d'achats</strong><br /><span className="muted">Prépare tes courses avant de partir.</span></div>
            </div>
          </div>
          <img src={asset('images/marche-1.webp')} alt="Commerçante au marché, paniers de tomates et de piments" style={{ borderRadius: 28, boxShadow: 'var(--shadow)', transform: 'perspective(900px) rotateY(-6deg)' }} loading="lazy" decoding="async" />
        </div>
      </section>

      <section className="section section-alt">
        <div className="container center">
          <div className="eyebrow">Abonnement</div>
          <h2>À partir de {minPrice} FCFA par mois</h2>
          <p className="muted" style={{ maxWidth: '52ch', margin: '0 auto 1.5rem' }}>
            La consultation est gratuite. L'abonnement active les rappels personnalisés (e-mail et téléphone) et le bloc-notes d'achats.
          </p>
          {isAdmin ? <Link to="/admin/parametres" className="btn btn-primary btn-lg">Modifier les formules</Link> : <Link to="/tarifs" className="btn btn-primary btn-lg">Choisir une formule</Link>}
        </div>
      </section>

      <section className="section">
        <div className="container" style={{ maxWidth: 820 }}>
          <div className="eyebrow">FAQ</div>
          <h2>Questions fréquentes</h2>
          {faq(minPrice).slice(0, 5).map(([q, a]) => (
            <details className="faq" key={q}><summary>{q}</summary><p>{a}</p></details>
          ))}
          <p style={{ marginTop: '1.5rem' }}><Link to="/faq">Voir les {FAQ_COUNT} questions →</Link></p>
        </div>
      </section>
    </>
  );
}
