import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../firebase';
import { api } from './api';

/** E-mail « mot de passe oublié » : envoyé par notre serveur depuis l'adresse de l'équipe ; par Firebase si le serveur n'est pas en service. */
export async function sendReset(email) {
  try {
    await api('mot-de-passe', { email });
  } catch (e) {
    if (['api/invalid-argument', 'api/resource-exhausted'].includes(e.code)) throw e;
    await sendPasswordResetEmail(auth, email).catch((e2) => {
      if (e2.code !== 'auth/user-not-found') throw e2; // ne pas révéler l'existence d'un compte
    });
  }
}
