import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { PlanGrid } from '../Pricing';
import Countdown from '../../components/Countdown';
import { formatDateTime } from '../../lib/dates';

export default function Subscription() {
  const { subscription } = useAuth();
  const { plans } = useData();
  const plan = plans.find((p) => p.id === subscription.planId);
  const expired = !subscription.paidActive && subscription.expiresAtMs > 0;
  return (
    <div className="stack">
      <div className="card">
        <h3>Mon abonnement</h3>
        {subscription.trialActive && !subscription.paidActive ? (
          <>
            <p><span className="badge badge-ok">🎁 Mois gratuit en cours</span></p>
            <p className="small">Toutes les fonctionnalités sont ouvertes jusqu'au <strong>{formatDateTime(subscription.trialEndsMs)}</strong>. Si vous payez maintenant, votre abonnement commencera à la fin de l'essai : vous ne perdez aucun jour gratuit.</p>
            <Countdown target={subscription.trialEndsMs} compact label="Temps restant de l'essai gratuit" />
          </>
        ) : subscription.paidActive ? (
          <>
            <p><span className="badge badge-ok">● Actif</span> {plan ? `Formule ${plan.name}` : ''}</p>
            <p className="small">Expire le <strong>{formatDateTime(subscription.expiresAt)}</strong></p>
            <Countdown target={subscription.expiresAtMs} compact label="Temps restant avant expiration" />
          </>
        ) : expired ? (
          <div className="alert alert-warn" style={{ margin: 0 }}>
            <strong>Votre abonnement a expiré le {formatDateTime(subscription.expiresAt)}.</strong><br />
            Les rappels et la liste d'achats sont suspendus. Renouvelez pour les réactiver immédiatement.
          </div>
        ) : (
          <div className="alert alert-warn" style={{ margin: 0 }}><strong>Votre mois gratuit est terminé.</strong><br />La consultation des marchés reste libre ; abonnez-vous pour retrouver les rappels et la liste d'achats.</div>
        )}
      </div>
      <h3>{subscription.paidActive ? 'Prolonger' : subscription.trialActive ? 'S’abonner dès maintenant (après le mois gratuit)' : expired ? 'Renouveler mon abonnement' : 'Choisir une formule'}</h3>
      <PlanGrid />
    </div>
  );
}
