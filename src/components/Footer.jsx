import { Link } from 'react-router-dom';
import Logo from './Logo';
import InstallButton from './InstallButton';
import { openConsent } from '../lib/consent';
import { useAuth } from '../context/AuthContext';

export default function Footer() {
  const { user } = useAuth();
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
          {user && (
            <>
              <Link to="/marches">Marchés par localité</Link>
              <Link to="/calendrier">Calendrier</Link>
              <Link to="/tarifs">Abonnement</Link>
              <Link to="/faq">Questions fréquentes</Link>
            </>
          )}
          <Link to="/installer">Comment installer MarketDay</Link>
          <Link to="/confidentialite">Politique de confidentialité</Link>
          <Link to="/conditions">Conditions générales</Link>
          <button className="btn-link" onClick={openConsent}>Gérer les cookies</button>
        </div>
        <div className="small">
          <strong>Une date incorrecte ?</strong>
          <p className="muted">Signalez-la depuis la fiche du marché : l'équipe vérifie chaque retour avant de mettre à jour le calendrier.</p>
          <InstallButton />
          <p className="muted" style={{ marginTop: '1rem' }}>© {new Date().getFullYear()} MarketDay</p>
        </div>
      </div>
    </footer>
  );
}
