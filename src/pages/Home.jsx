import { Link, useNavigate } from 'react-router-dom';
import { useMemo, useState } from 'react';
import MarketCarousel3D from '../components/MarketCarousel3D';
import MarketCard from '../components/MarketCard';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { beninInstant, nextDate } from '../lib/dates';
import { FAQ } from '../lib/faq';
import { asset } from '../lib/asset';

export default function Home() {
  const { markets, plans } = useData();
  const { user } = useAuth();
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
  const minPrice = Math.min(...plans.map((p) => p.price / Math.max(1, Math.round(p.days / 30))));

  return (
    <>
      <section className="hero">
        <div className="blob" style={{ width: 380, height: 380, background: 'var(--accent)', top: -80, right: -60 }} />
        <div className="blob" style={{ width: 300, height: 300, background: 'var(--primary)', bottom: -100, left: -80 }} />
        <div className="container hero-grid">
          <div>
            <div className="eyebrow">Bénin · commerçants, acheteurs, habitants</div>
            <h1 className="title-3d">Le bon marché,<br /><span className="hl">le bon jour.</span></h1>
            <p className="lead">
              Fini les trajets pour rien. Consultez les jours de marché, suivez vos marchés préférés et recevez un rappel la veille et le jour même.
            </p>
            <form className="searchbar" onSubmit={(e) => { e.preventDefault(); navigate(`/marches?q=${encodeURIComponent(q)}`); }} role="search">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ville, marché ou produit (ex. légumes)" aria-label="Rechercher un marché" />
              <button className="btn btn-primary btn-sm" type="submit">Rechercher</button>
            </form>
            <div className="row" style={{ marginTop: '1.4rem' }}>
              {user ? (
                <Link to="/compte" className="btn btn-primary btn-lg">Mon espace</Link>
              ) : (
                <Link to="/inscription" className="btn btn-primary btn-lg">Créer mon compte gratuit</Link>
              )}
              <Link to="/calendrier" className="btn btn-lg">Voir le calendrier</Link>
            </div>
          </div>
          <MarketCarousel3D markets={markets} />
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <div className="eyebrow">Prochains marchés</div>
          <div className="row" style={{ marginBottom: '1.5rem' }}>
            <h2 style={{ margin: 0 }}>Ça ouvre bientôt</h2>
            <span className="spacer" />
            <Link to="/marches" className="btn btn-sm">Tous les marchés →</Link>
          </div>
          <div className="grid grid-3">
            {upcoming.map((m) => <MarketCard key={m.id} market={m} />)}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container grid grid-2" style={{ alignItems: 'center', gap: '3rem' }}>
          <div>
            <div className="eyebrow">Le problème</div>
            <h2>Un long trajet… et le marché est fermé.</h2>
            <p className="muted">
              Les jours de marché changent d'une localité à l'autre et ne sont écrits nulle part. On oublie, on se trompe de jour,
              on perd du temps et l'argent du transport.
            </p>
            <div className="eyebrow" style={{ marginTop: '2rem' }}>Notre solution</div>
            <div className="stack steps">
              <div className="step"><strong>Une source unique et vérifiée</strong><br /><span className="muted">Chaque date est marquée « confirmée » ou « estimée ».</span></div>
              <div className="step"><strong>Recherche par localité ou par besoin</strong><br /><span className="muted">« légumes », « igname », « Porto-Novo »…</span></div>
              <div className="step"><strong>Des rappels au bon moment</strong><br /><span className="muted">La veille à 19 h, le jour même à 6 h et 13 h.</span></div>
              <div className="step"><strong>Votre liste d'achats</strong><br /><span className="muted">Préparez vos courses avant de partir.</span></div>
            </div>
          </div>
          <img src={asset('images/marche-1.webp')} alt="Commerçante au marché, paniers de tomates et de piments" style={{ borderRadius: 28, boxShadow: 'var(--shadow)', transform: 'perspective(900px) rotateY(-6deg)' }} loading="lazy" />
        </div>
      </section>

      <section className="section section-alt">
        <div className="container center">
          <div className="eyebrow">Abonnement</div>
          <h2>À partir de {minPrice} FCFA par mois</h2>
          <p className="muted" style={{ maxWidth: '52ch', margin: '0 auto 1.5rem' }}>
            La consultation est gratuite. L'abonnement active les rappels personnalisés (application, e-mail, SMS) et la liste d'achats.
          </p>
          <Link to={user ? '/tarifs' : '/inscription'} className="btn btn-primary btn-lg">{user ? 'Choisir une formule' : 'Commencer'}</Link>
        </div>
      </section>

      <section className="section">
        <div className="container" style={{ maxWidth: 820 }}>
          <div className="eyebrow">FAQ</div>
          <h2>Questions fréquentes</h2>
          {FAQ.slice(0, 5).map(([q, a]) => (
            <details className="faq" key={q}><summary>{q}</summary><p>{a}</p></details>
          ))}
          <p style={{ marginTop: '1.5rem' }}><Link to="/faq">Voir les 10 questions →</Link></p>
        </div>
      </section>
    </>
  );
}
