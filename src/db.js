import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { app } from './firebase';

// Base de données. Cette bibliothèque pèse la moitié du site : les pages de compte et d'administration l'importent d'ici,
// tout le reste passe par lib/store.js, qui la charge après le premier affichage.
export const db = getFirestore(app);
if (import.meta.env.VITE_EMULATORS) connectFirestoreEmulator(db, '127.0.0.1', 8080);

export {
  addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, limit, onSnapshot,
  orderBy, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
