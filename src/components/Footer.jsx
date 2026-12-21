import { Link } from 'react-router-dom';
import Logo from './Logo';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container grid grid-3">
        <div>
          <Logo />
          <p className="muted small" style={{ marginTop: '.8rem' }}>
            Les jours de marché du Bénin réunis en un seul endroit, avec des rappels pour ne plus faire de trajet inutile.
          </p>
        </div>
        <div className="small stack" style={{ display: 'flex', flexDirection: 'column', gap: '.4rem' }}>
          <strong>Navigation</strong>
          <Link to="/marches">Marchés par localité</Link>
          <Link to="/calendrier">Calendrier</Link>
          <Link to="/tarifs">Abonnement</Link>
          <Link to="/faq">Questions fréquentes</Link>
        </div>
        <div className="small">
          <strong>Une date incorrecte ?</strong>
          <p className="muted">Signalez-la depuis la fiche du marché : l'équipe vérifie chaque retour avant de mettre à jour le calendrier.</p>
          <p className="muted">© {new Date().getFullYear()} Jour de Marché</p>
        </div>
      </div>
    </footer>
  );
}
