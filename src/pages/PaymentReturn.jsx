import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SUPPORT_EMAIL } from '../lib/contact';
import { verifyPayment, paymentErrorMessage } from '../lib/payments';

// BATHOS Pay renvoie ici avec ?ref=<référence>. Le serveur vérifie le paiement auprès de BATHOS :
// l'adresse seule n'active rien. Mobile Money peut prendre un moment : on redemande pendant deux minutes.
export default function PaymentReturn() {
  const [params] = useSearchParams();
  const id = params.get('ref');
  const [state, setState] = useState({ status: 'checking' });

  useEffect(() => {
    if (!id) return setState({ status: 'error', message: 'Transaction introuvable.' });
    let timer, stop = false, n = 0;
    const check = () => verifyPayment(id)
      .then((r) => {
        if (stop) return;
        setState({ status: r.status });
        if (['pending', 'declined'].includes(r.status) && ++n < 20) timer = setTimeout(check, 6000);
      })
      .catch((e) => !stop && setState({ status: 'error', message: paymentErrorMessage(e) }));
    check();
    return () => { stop = true; clearTimeout(timer); };
  }, [id]);

  return (
    <div className="auth-box card center">
      {state.status === 'checking' && <><h1 className="h2">Vérification du paiement…</h1><p className="muted">Nous confirmons la transaction auprès de BATHOS Pay.</p></>}
      {state.status === 'approved' && <><h1 className="h2">🎉 Abonnement activé</h1><p>Merci ! Vos rappels et votre bloc-notes d'achats sont maintenant disponibles.</p><Link className="btn btn-primary" to="/compte">Aller à mon espace</Link></>}
      {state.status === 'pending' && <><h1 className="h2">Paiement en attente</h1><p className="muted">La transaction n'est pas encore confirmée. Votre abonnement s'activera automatiquement dès confirmation.</p><Link className="btn" to="/compte">Mon espace</Link></>}
      {['declined', 'canceled', 'refunded'].includes(state.status) && <><h1 className="h2">Paiement non abouti</h1><p className="muted">Aucun montant n'a été validé. Vous pouvez réessayer.</p><Link className="btn btn-primary" to="/tarifs">Réessayer</Link></>}
      {state.status === 'anomalie' && <><h1 className="h2">Paiement à vérifier</h1><p className="muted">Le montant reçu ne correspond pas à la formule. Écrivez-nous avec la référence {id} : nous vérifions et rétablissons votre accès.</p><a className="btn btn-primary" href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Paiement ${id}`)}`}>Nous écrire</a></>}
      {state.status === 'error' && <><h1 className="h2">Vérification impossible</h1><p className="muted">{state.message}</p><Link className="btn" to="/compte">Mon espace</Link></>}
    </div>
  );
}
