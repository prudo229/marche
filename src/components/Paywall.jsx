import { Link } from 'react-router-dom';

export default function Paywall({ feature }) {
  return (
    <div className="paywall">
      <h3>🔒 {feature} est réservé aux abonnés</h3>
      <p className="muted">Votre mois gratuit est terminé. À partir de 200 FCFA par mois, activation immédiate après paiement.</p>
      <Link className="btn btn-primary" to="/compte/abonnement">Payer et activer</Link>
    </div>
  );
}
