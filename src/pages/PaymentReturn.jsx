import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { verifyPayment, paymentErrorMessage } from '../lib/payments';

// FedaPay renvoie ici avec ?id=<transaction>. On redemande au serveur de vérifier
// le statut auprès de FedaPay : l'URL seule n'active rien.
export default function PaymentReturn() {
  const [params] = useSearchParams();
  const id = params.get('id') || params.get('transaction_id');
  const [state, setState] = useState({ status: 'checking' });

  useEffect(() => {
    if (!id) return setState({ status: 'error', message: 'Transaction introuvable.' });
    verifyPayment(id)
      .then((r) => setState({ status: r.status, data: r }))
      .catch((e) => setState({ status: 'error', message: paymentErrorMessage(e) }));
  }, [id]);

  return (
    <div className="auth-box card center">
      {state.status === 'checking' && <><h2>Vérification du paiement…</h2><p className="muted">Nous confirmons la transaction auprès de FedaPay.</p></>}
      {state.status === 'approved' && <><h2>🎉 Abonnement activé</h2><p>Merci ! Vos rappels et votre bloc-notes d'achats sont maintenant disponibles.</p><Link className="btn btn-primary" to="/compte">Aller à mon espace</Link></>}
      {state.status === 'pending' && <><h2>Paiement en attente</h2><p className="muted">La transaction n'est pas encore confirmée. Votre abonnement s'activera automatiquement dès confirmation.</p><Link className="btn" to="/compte">Mon espace</Link></>}
      {['declined', 'canceled', 'refunded'].includes(state.status) && <><h2>Paiement non abouti</h2><p className="muted">Aucun montant n'a été validé. Vous pouvez réessayer.</p><Link className="btn btn-primary" to="/tarifs">Réessayer</Link></>}
      {state.status === 'error' && <><h2>Vérification impossible</h2><p className="muted">{state.message}</p><Link className="btn" to="/compte">Mon espace</Link></>}
    </div>
  );
}
