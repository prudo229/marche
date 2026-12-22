import { createUserWithEmailAndPassword, sendEmailVerification, signInWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { auth, db, functions } from '../firebase';
import { DEFAULT_PREFS } from './contact';

export const CONFIRM_SECONDS = 120;
const KEY = 'md-pending-signup';

// Inscription en attente de confirmation (jamais le mot de passe).
export const getPending = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
export const setPending = (p) => localStorage.setItem(KEY, JSON.stringify(p));
// Message affiché sur le formulaire après une annulation (l'écran change dès que le compte est supprimé).
export const flagExpired = () => sessionStorage.setItem('md-signup-expired', '1');
export const wasExpired = () => sessionStorage.getItem('md-signup-expired') === '1';
export const clearExpired = () => sessionStorage.removeItem('md-signup-expired');
export const clearPending = () => localStorage.removeItem(KEY);

// Erreurs voulues par le serveur ; toute autre erreur signifie que le serveur d'envoi n'est pas en service.
const SERVER_REFUSALS = ['functions/already-exists', 'functions/invalid-argument', 'functions/resource-exhausted'];

/** 'code' : un code a été envoyé. 'link' : serveur absent, Firebase a envoyé un lien de confirmation. */
export async function startSignup(f) {
  try {
    await httpsCallable(functions, 'requestSignupCode', { timeout: 30000 })(f);
    return 'code';
  } catch (e) {
    if (SERVER_REFUSALS.includes(e.code)) throw e;
  }
  setPending({ email: f.email.toLowerCase(), firstName: f.firstName, lastName: f.lastName, at: Date.now() });
  try {
    let user;
    try {
      ({ user } = await createUserWithEmailAndPassword(auth, f.email, f.password));
    } catch (e) {
      if (e.code !== 'auth/email-already-in-use') throw e;
      // Tentative précédente jamais confirmée : on la reprend si le mot de passe est le bon.
      user = (await signInWithEmailAndPassword(auth, f.email, f.password).catch(() => { throw e; })).user;
      if (user.emailVerified) return 'link';
    }
    await updateProfile(user, { displayName: `${f.firstName} ${f.lastName}` });
    await sendEmailVerification(user);
    return 'link';
  } catch (e) {
    if (!auth.currentUser) clearPending();
    throw e;
  }
}

export async function confirmCode(f, code) {
  await httpsCallable(functions, 'confirmSignup')({ ...f, code });
  await signInWithEmailAndPassword(auth, f.email, f.password);
}

/** Crée le profil client une fois l'e-mail confirmé (les règles Firestore l'exigent). */
export async function createProfile(user) {
  await user.getIdToken(true);
  const p = getPending();
  const mine = p?.email === user.email?.toLowerCase() ? p : null;
  const [first, ...rest] = (user.displayName || '').trim().split(/\s+/);
  await setDoc(doc(db, 'users', user.uid), {
    firstName: mine?.firstName || first || 'Client',
    lastName: mine?.lastName || rest.join(' '),
    email: user.email,
    followedMarkets: [],
    notificationPrefs: DEFAULT_PREFS,
    onboarded: false,
    createdAt: serverTimestamp(),
  });
  clearPending();
}
