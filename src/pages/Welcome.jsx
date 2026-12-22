import { Link, useLocation } from 'react-router-dom';
import MarketCarousel3D from '../components/MarketCarousel3D';
import InstallButton from '../components/InstallButton';
import { useData } from '../context/DataContext';
import { asset } from '../lib/asset';

const PROBLEMS = [
  ['🗓️', 'On oublie les jours de marché', 'Ils changent d\'une localité à l\'autre et ne sont réunis nulle part.'],
  ['🚌', 'On se déplace pour rien', 'Un long trajet, des frais de transport, et le marché n\'est pas ouvert à l\'arrivée.'],
  ['💸', 'On perd du temps et de l\'argent', 'Une journée de vente ou d\'achat manquée ne se rattrape pas.'],
];
const SOLUTIONS = [
  ['Un calendrier unique', 'Les prochains jours de chaque marché, avec un compte à rebours. Les dates vérifiées sont marquées « confirmée ».'],
  ['Une alerte avant l\'ouverture', 'Suivez vos marchés : vous êtes prévenu automatiquement, par e-mail et sur votre téléphone.'],
  ['Une recherche par ville', 'Trouvez un marché, sa localité et sa position sur la carte.'],
  ['Un bloc-notes d\'achats', 'Produits, quantités et budget, toujours avec vous sur place.'],
];

// Première page d'un visiteur : le problème, la solution et l'offre, avant toute création de compte.
export default function Welcome() {
  const { markets, plans } = useData();
  const { state } = useLocation();
  const monthly = plans.filter((p) => p.days <= 31).map((p) => p.price);
  const price = monthly.length ? Math.min(...monthly) : 200;
  const cta = (label = 'Créer mon compte') => <Link to="/inscription" state={state} className="btn btn-primary btn-lg">{label}</Link>;
  return (
    <>
      <section className="hero">
        <div className="blob" style={{ width: 380, height: 380, background: 'var(--accent)', top: -80, right: -60 }} />
        <div className="blob" style={{ width: 300, height: 300, background: 'var(--primary)', bottom: -100, left: -80 }} />
        <div className="container hero-grid">
          <div>
            <h1 className="title-3d">Le bon marché,<br /><span className="hl">le bon jour.</span></h1>
            <p className="lead">MarketDay indique aux commerçants, aux acheteurs et aux habitants du Bénin quand chaque marché s'anime, et les prévient avant l'ouverture.</p>
            <div className="row" style={{ marginTop: '1.4rem' }}>
              {cta()}
              <Link to="/connexion" state={state} className="btn btn-lg">J'ai déjà un compte</Link>
            </div>
          </div>
          <MarketCarousel3D markets={markets} to="/inscription" />
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <h2>Le problème : arriver un jour où le marché est fermé</h2>
          <div className="grid grid-3" style={{ marginTop: '1.5rem' }}>
            {PROBLEMS.map(([icon, t, d]) => <div className="card" key={t}><div style={{ fontSize: '2rem' }} aria-hidden="true">{icon}</div><h3>{t}</h3><p className="muted" style={{ margin: 0 }}>{d}</p></div>)}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container grid grid-2" style={{ alignItems: 'center', gap: '3rem' }}>
          <div>
            <h2>Notre solution</h2>
            <ul className="solution-list">
              {SOLUTIONS.map(([t, d]) => <li key={t}><strong>{t}</strong><span className="muted">{d}</span></li>)}
            </ul>
          </div>
          <img src={asset('images/marche-1.webp')} alt="Commerçante au marché, paniers de tomates et de piments" style={{ borderRadius: 28, boxShadow: 'var(--shadow)', width: '100%' }} loading="lazy" />
        </div>
      </section>

      <section className="section section-alt">
        <div className="container center">
          <h2>Notre offre : 1 mois gratuit, puis {price} FCFA par mois</h2>
          <p className="muted" style={{ maxWidth: '54ch', margin: '0 auto 1.5rem' }}>
            Toutes les fonctionnalités sont ouvertes pendant 30 jours, sans engagement. Ensuite, choisissez une formule si le service vous est utile. Rien n'est prélevé automatiquement.
          </p>
          <div className="row" style={{ justifyContent: 'center' }}>{cta('Commencer mon mois gratuit')}<InstallButton className="btn btn-lg" /></div>
        </div>
      </section>
    </>
  );
}
