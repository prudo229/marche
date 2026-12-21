import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase';

// Le paiement est créé et vérifié côté serveur (Cloud Functions + FedaPay).
// Le navigateur ne peut jamais activer un abonnement lui-même.
export async function startCheckout(planId) {
  const call = httpsCallable(functions, 'createCheckout');
  const returnUrl = `${location.origin}${import.meta.env.BASE_URL}paiement/retour`;
  const { data } = await call({ planId, returnUrl });
  if (!data?.url) throw new Error('Lien de paiement indisponible');
  window.location.href = data.url;
}

export async function verifyPayment(transactionId) {
  const call = httpsCallable(functions, 'verifyPayment');
  const { data } = await call({ transactionId });
  return data;
}

export function paymentErrorMessage(e) {
  const code = e?.code || '';
  if (code.includes('not-found') || code.includes('unavailable') || code.includes('internal'))
    return "Le paiement en ligne n'est pas encore disponible. Réessayez un peu plus tard.";
  if (code.includes('unauthenticated')) return 'Connectez-vous pour payer.';
  return e?.message || 'Le paiement a échoué.';
}
