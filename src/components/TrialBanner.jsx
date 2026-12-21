import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNow } from '../lib/useNow';
import { countdownParts } from '../lib/dates';

// Message en tête de page : jours restants de l'essai gratuit, mis à jour en direct.
export default function TrialBanner() {
  const { user, profile, isAdmin, subscription: s } = useAuth();
  const now = useNow();
  if (!user || isAdmin || !profile || s.paidActive) return null;

  if (s.trialActive) {
    const c = countdownParts(s.trialEndsMs, now);
    const urgent = c.days < 3;
    const days = c.days + (c.hours || c.minutes || c.seconds ? 1 : 0); // jours entamés
    return (
      <div className={`trial-banner ${urgent ? 'urgent' : ''}`} role="status" aria-live="polite">
        <div className="container row">
          <span className="trial-gift" aria-hidden="true">🎁</span>
          <span>
            <strong>Mois gratuit :</strong>{' '}
            {c.days >= 1 ? (
              <>il vous reste <strong className="trial-days">{days} jour{days > 1 ? 's' : ''}</strong> avant de passer en mode payant</>
            ) : (
              <>votre essai se termine aujourd'hui</>
            )}
            <span className="trial-clock"> · {c.days} j {String(c.hours).padStart(2, '0')} h {String(c.minutes).padStart(2, '0')} min {String(c.seconds).padStart(2, '0')} s</span>
          </span>
          <span className="spacer" />
          <Link to="/compte/abonnement" className="btn btn-sm btn-accent">{urgent ? 'S’abonner maintenant' : 'Voir les formules'}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="trial-banner ended" role="status">
      <div className="container row">
        <span aria-hidden="true">⏰</span>
        <span><strong>Votre mois gratuit est terminé.</strong> Abonnez-vous dès 200 FCFA / mois pour retrouver vos rappels et votre liste d'achats.</span>
        <span className="spacer" />
        <Link to="/compte/abonnement" className="btn btn-sm btn-accent">Payer</Link>
      </div>
    </div>
  );
}
