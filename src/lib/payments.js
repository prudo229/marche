import { auth } from '../firebase';
import { api } from './api';

// Le paiement est créé et vérifié par le serveur MarketDay, auprès de BATHOS Pay.
// Le navigateur ne peut jamais activer un abonnement lui-même.
export async function startCheckout(planId) {
  const { url } = await api('paiement/creer', { planId }, { user: auth.currentUser });
  window.location.href = url;
}
export const verifyPayment = (ref) => api('paiement/verifier', { ref }, { user: auth.currentUser });

export function paymentErrorMessage(e) {
  const code = e?.code || '';
  if (code === 'api/not-found' || code === 'api/unavailable' || code === 'api/internal') return "Le paiement en ligne n'est pas encore disponible. Réessayez un peu plus tard.";
  if (code.includes('unauthenticated')) return 'Connectez-vous pour payer.';
  return e?.message || 'Le paiement a échoué.';
}
