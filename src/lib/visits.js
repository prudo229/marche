import { doc, increment, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { beninDateStr } from './dates';
import { getConsent } from './consent';

// Mesure d'audience anonyme, uniquement avec consentement :
// une visite par session + une page vue par changement de page.
export function trackPageView() {
  if (getConsent() !== true) return;
  const firstOfSession = !sessionStorage.getItem('jdm-visit');
  if (firstOfSession) sessionStorage.setItem('jdm-visit', '1');
  const data = { pageviews: increment(1) };
  if (firstOfSession) data.visits = increment(1);
  setDoc(doc(db, 'stats', beninDateStr()), data, { merge: true }).catch(() => {});
}
