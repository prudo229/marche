import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { PlanGrid } from '../Pricing';
import Countdown from '../../components/Countdown';
import { formatDateTime } from '../../lib/dates';

export default function Subscription() {
  const { subscription } = useAuth();
  const { plans } = useData();
  const plan = plans.find((p) => p.id === subscription.planId);
  const expired = !subscription.active && subscription.expiresAtMs > 0;
  return (
    <div className="stack">
      <div className="card">
        <h3>Mon abonnement</h3>
        {subscription.active ? (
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
          <p className="muted">Vous n'avez pas encore d'abonnement. La consultation des marchés reste gratuite.</p>
        )}
      </div>
      <h3>{subscription.active ? 'Prolonger' : expired ? 'Renouveler mon abonnement' : 'Choisir une formule'}</h3>
      <PlanGrid />
    </div>
  );
}
