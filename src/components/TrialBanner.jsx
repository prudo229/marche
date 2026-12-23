import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNow } from '../lib/useNow';
import { useData } from '../context/DataContext';
import { countdownParts } from '../lib/dates';

// Message en tête de page : jours restants de l'essai gratuit, mis à jour en direct.
export default function TrialBanner() {
  const { user, profile, isAdmin, subscription: s } = useAuth();
  const { minPrice } = useData();
  const now = useNow();
  if (!user || isAdmin || !profile || s.paidActive) return null;

  if (s.trialActive) {
    const c = countdownParts(s.trialEndsMs, now);
    const urgent = c.days < 3;
    const days = c.days + (c.hours || c.minutes || c.seconds ? 1 : 0); // jours entamés
    return (
      <div className={`trial-banner ${urgent ? 'urgent' : ''}`}>
        <div className="container trial-row">
          <span className="trial-gift" aria-hidden="true">🎁</span>
          <span className="trial-txt">
            <strong>Mois gratuit :</strong>{' '}
            {c.days >= 1 ? <><strong className="trial-days">{days} jour{days > 1 ? 's' : ''}</strong><span className="trial-left"> restant{days > 1 ? 's' : ''}</span></> : <>dernier jour</>}
            <span className="trial-clock" aria-hidden="true"> · {c.days} j {String(c.hours).padStart(2, '0')} h {String(c.minutes).padStart(2, '0')} min {String(c.seconds).padStart(2, '0')} s</span>
          </span>
          <Link to="/compte/abonnement" className="btn btn-sm btn-accent">{urgent ? 'S’abonner' : 'Formules'}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="trial-banner ended" role="status">
      <div className="container trial-row">
        <span aria-hidden="true">⏰</span>
        <span className="trial-txt"><strong>Mois gratuit terminé.</strong> Retrouvez vos rappels et votre bloc-notes dès {minPrice} FCFA / mois.</span>
        <Link to="/compte/abonnement" className="btn btn-sm btn-accent">Payer</Link>
      </div>
    </div>
  );
}
