import { sendPasswordResetEmail } from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';
import { auth, functions } from '../firebase';

/** E-mail « mot de passe oublié » : envoyé par notre serveur depuis l'adresse de l'équipe ; par Firebase si le serveur n'est pas en service. */
export async function sendReset(email) {
  try {
    await httpsCallable(functions, 'requestPasswordReset', { timeout: 30000 })({ email });
  } catch (e) {
    if (['functions/invalid-argument', 'functions/resource-exhausted'].includes(e.code)) throw e;
    await sendPasswordResetEmail(auth, email).catch((e2) => {
      if (e2.code !== 'auth/user-not-found') throw e2; // ne pas révéler l'existence d'un compte
    });
  }
}
