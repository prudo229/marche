import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';

// Journal des actions sensibles des administrateurs.
export function logAction(user, action, target = '') {
  return addDoc(collection(db, 'auditLog'), { uid: user.uid, email: user.email, action, target: String(target).slice(0, 300), at: serverTimestamp() }).catch(() => {});
}
