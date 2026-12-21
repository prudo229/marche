import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';

// Configuration web Firebase (ces valeurs sont publiques par nature :
// la sécurité repose sur les règles Firestore et l'authentification).
const firebaseConfig = {
  apiKey: 'AIzaSyArmRGkFR1EQv--oNhM5rFsX8MGo6dec94',
  authDomain: 'marche-4e224.firebaseapp.com',
  projectId: 'marche-4e224',
  storageBucket: 'marche-4e224.firebasestorage.app',
  messagingSenderId: '897392096088',
  appId: '1:897392096088:web:2d8af9ad52202743a8ab2d',
};

export const app = initializeApp(firebaseConfig);

// Anti-spam / anti-robots : Firebase App Check avec reCAPTCHA v3.
// S'active dès que la clé de site reCAPTCHA est fournie au build (VITE_RECAPTCHA_SITE_KEY).
const RECAPTCHA_SITE_KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
if (RECAPTCHA_SITE_KEY) {
  initializeAppCheck(app, { provider: new ReCaptchaV3Provider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });
}
export const auth = getAuth(app);
auth.languageCode = 'fr';
export const db = getFirestore(app);
export const functions = getFunctions(app, 'europe-west1');

// Administrateur principal, créé au lancement du projet dans Firebase.
export const SUPER_ADMIN_UID = '1FB9HiQH4CaWFyIwyyYJQShr4fd2';

export const APP_NAME = 'MarketDay';
