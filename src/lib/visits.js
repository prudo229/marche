import { doc, increment, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { beninDateStr } from './dates';

// Compte une visite par session de navigation (statistiques admin).
export function trackVisit() {
  if (sessionStorage.getItem('jdm-visit')) return;
  sessionStorage.setItem('jdm-visit', '1');
  setDoc(doc(db, 'stats', beninDateStr()), { visits: increment(1) }, { merge: true }).catch(() => {});
}
