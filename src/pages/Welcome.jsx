import { Link, useLocation } from 'react-router-dom';
import MarketCarousel3D from '../components/MarketCarousel3D';
import InstallButton from '../components/InstallButton';
import MarketLinks from '../components/MarketLinks';
import { useData } from '../context/DataContext';
import { asset } from '../lib/asset';

// Ton du site vitrine : on s'adresse au visiteur en le tutoyant, à partir de situations vécues.
const PROBLEMS = [
  ['🎓', 'Tu es étudiant et tes vivres sont finis', "Tu as besoin de faire tes courses, mais tu ne connais pas le jour du marché de la localité où tu étudies."],
  ['🏠', "Tu viens de t'installer dans une zone", "Tu as besoin de quelque chose, mais tu ne connais pas encore les jours de marché du coin."],
  ['🚌', 'Tu te déplaces pour rien', "Tu viens acheter ou vendre, tu paies le transport, et à ton arrivée ce n'est pas le jour du marché."],
];
const SOLUTIONS = [
  ['Un calendrier unique', 'Tu vois les prochains jours de chaque marché, avec un compte à rebours.'],
  ["Une alerte avant l'ouverture", 'Tu choisis tes marchés, et tu es prévenu sur ton téléphone et par e-mail 3 jours, 1 jour et 1 heure avant.'],
  ['Une recherche par ville', 'Tu trouves le marché de ta localité et sa position sur la carte.'],
  ["Un bloc-notes d'achats", 'Tu notes tes produits, tes quantités et ton budget, et tu les gardes avec toi sur place.'],
];

// Première page d'un visiteur : le problème, la solution et l'offre, avant toute création de compte.
export default function Welcome() {
  const { preview, minPrice: price } = useData();
  const { state } = useLocation();
  const cta = (label = 'Créer mon compte') => <Link to="/inscription" state={state} className="btn btn-primary btn-lg">{label}</Link>;
  return (
    <>
      <section className="hero">
        <div className="blob" style={{ width: 380, height: 380, background: 'var(--accent)', top: -80, right: -60 }} />
        <div className="blob" style={{ width: 300, height: 300, background: 'var(--primary)', bottom: -100, left: -80 }} />
        <div className="container hero-grid">
          <div>
            <h1 className="title-3d">Le bon marché,<br /><span className="hl">le bon jour.</span></h1>
            <p className="lead">Étudiant, acheteur ou commerçant, tu sais quel jour se tient le marché de ta localité, et tu es prévenu avant l'ouverture.</p>
            <div className="row" style={{ marginTop: '1.4rem' }}>
              {cta()}
              <Link to="/connexion" state={state} className="btn btn-lg">J'ai déjà un compte</Link>
            </div>
          </div>
          <MarketCarousel3D markets={preview} />
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <h2>Le problème : tu ne connais pas le jour du marché</h2>
          <div className="grid grid-3" style={{ marginTop: '1.5rem' }}>
            {PROBLEMS.map(([icon, t, d]) => <div className="card" key={t}><div style={{ fontSize: '2rem' }} aria-hidden="true">{icon}</div><h3>{t}</h3><p className="muted" style={{ margin: 0 }}>{d}</p></div>)}
          </div>
          <div className="card origin">
            <span aria-hidden="true">📍</span>
            <div>
              <h3>Tout est parti de Lokossa</h3>
              <p>À Lokossa, beaucoup d'étudiants vivent ce problème : ils ne savent pas quel jour aller au marché. C'est ce qui nous a amenés à créer MarketDay, pour Lokossa et pour d'autres localités du Bénin.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container grid grid-2" style={{ alignItems: 'center', gap: '3rem' }}>
          <div>
            <h2>Ce que MarketDay fait pour toi</h2>
            <ul className="solution-list">
              {SOLUTIONS.map(([t, d]) => <li key={t}><strong>{t}</strong><span className="muted">{d}</span></li>)}
            </ul>
          </div>
          <img src={asset('images/marche-1.webp')} alt="Commerçante au marché, paniers de tomates et de piments" style={{ borderRadius: 28, boxShadow: 'var(--shadow)', width: '100%' }} loading="lazy" />
        </div>
      </section>

      <section className="section">
        <div className="container">
          <h2>Les marchés que nous suivons</h2>
          <MarketLinks markets={preview} />
        </div>
      </section>

      <section className="section section-alt">
        <div className="container center">
          <h2>Ton premier mois est gratuit, puis {price} FCFA par mois</h2>
          <p className="muted" style={{ maxWidth: '54ch', margin: '0 auto 1.5rem' }}>
            Tu profites de toutes les fonctionnalités pendant 30 jours, sans engagement. Ensuite, tu choisis une formule si le service t'est utile. Rien n'est prélevé automatiquement.
          </p>
          <div className="row" style={{ justifyContent: 'center' }}>{cta('Commencer mon mois gratuit')}<InstallButton className="btn btn-lg" /></div>
        </div>
      </section>
    </>
  );
}
