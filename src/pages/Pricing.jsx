import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { paymentErrorMessage, startCheckout } from '../lib/payments';
import { formatDateTime } from '../lib/dates';

export const FEATURES_FREE = ['Consultation de tous les marchés', 'Calendrier et comptes à rebours', 'Recherche par ville ou par produit', 'Carte des marchés'];
export const FEATURES_PAID = ['Alertes 3 jours, 1 jour et 1 heure avant chaque marché suivi', 'Rappels sur ton téléphone et par e-mail', 'Bloc-notes d’achats personnel', 'Reçus et historique des paiements'];

export function PlanGrid() {
  const { plans } = useData();
  const { user, isAdmin, subscription } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  const pay = async (planId) => {
    if (!user) return navigate('/inscription');
    setErr('');
    setBusy(planId);
    try {
      await startCheckout(planId);
    } catch (e) {
      setErr(paymentErrorMessage(e));
      setBusy('');
    }
  };

  return (
    <>
      {subscription.trialActive && !subscription.paidActive && (
        <div className="alert alert-ok">🎁 Tu profites du mois gratuit jusqu'au <strong>{formatDateTime(subscription.trialEndsMs)}</strong>. Un abonnement pris maintenant démarre à la fin de l'essai.</div>
      )}
      {subscription.paidActive && (
        <div className="alert alert-ok">Ton abonnement est actif jusqu'au <strong>{formatDateTime(subscription.expiresAt)}</strong>. Un nouveau paiement prolonge cette date.</div>
      )}
      {err && <div className="alert alert-error">{err}</div>}
      <div className={plans.length > 1 ? 'grid grid-3' : 'plan-only'} style={{ alignItems: 'stretch' }}>
        {plans.map((p) => (
          <div key={p.id} className={`card plan ${p.highlight ? 'highlight' : ''}`} style={{ display: 'flex', flexDirection: 'column', gap: '.6rem' }}>
            {p.highlight && plans.length > 1 && <span className="badge badge-ok" style={{ alignSelf: 'flex-start' }}>Recommandé</span>}
            <h3 style={{ margin: 0 }}>{p.name}</h3>
            <div><span className="price">{p.price.toLocaleString('fr-FR')}</span> <span className="muted">FCFA / {p.days} jours</span></div>
            <ul className="small" style={{ paddingLeft: '1.1rem', margin: '.2rem 0 1rem', flex: 1 }}>
              {FEATURES_PAID.map((f) => <li key={f}>{f}</li>)}
            </ul>
            {!isAdmin && (
              <button className={`btn ${p.highlight ? 'btn-primary' : ''}`} disabled={!!busy} onClick={() => pay(p.id)}>
                {busy === p.id ? 'Redirection…' : 'Payer'}
              </button>
            )}
          </div>
        ))}
      </div>
      <p className="hint center" style={{ marginTop: '1rem' }}>Paiement sécurisé par BATHOS Pay (Mobile Money, carte). L'abonnement s'active dès confirmation du prestataire.</p>
    </>
  );
}

export default function Pricing() {
  const { user } = useAuth();
  return (
    <div className="container" style={{ paddingBottom: '4rem' }}>
      <div className="page-head center">
        <div className="eyebrow">Tarifs</div>
        <h1 style={{ fontSize: 'clamp(2rem,5vw,3rem)' }}>Ne rate plus aucun marché</h1>
        <p className="muted">La consultation reste gratuite. L'abonnement ajoute les rappels et le bloc-notes d'achats.</p>
      </div>
      <PlanGrid />
      <div className="card" style={{ marginTop: '2rem' }}>
        <h3>Gratuit, pour tous</h3>
        <ul className="small" style={{ paddingLeft: '1.1rem' }}>{FEATURES_FREE.map((f) => <li key={f}>{f}</li>)}</ul>
        {!user && <Link to="/inscription" className="btn btn-sm">Créer un compte</Link>}
      </div>
    </div>
  );
}
