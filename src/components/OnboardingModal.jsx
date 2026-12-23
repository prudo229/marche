import { useEffect, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { Link } from 'react-router-dom';
import Modal from './Modal';
import PushSwitch from './PushSwitch';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';

// Présentation de l'application et de son installation à la première connexion.
export default function OnboardingModal() {
  const { user, profile } = useAuth();
  const [installEvt, setInstallEvt] = useState(null);
  useEffect(() => {
    const h = (e) => { e.preventDefault(); setInstallEvt(e); };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);
  if (!user || !profile || profile.onboarded) return null;
  const done = () => updateDoc(doc(db, 'users', user.uid), { onboarded: true });
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return (
    <Modal title={`Bienvenue, ${profile.firstName || ''} 👋`} onClose={done}>
      <div className="stack">
        <p>Votre compte est prêt. Voici ce que vous pouvez faire :</p>
        <ul>
          <li><strong>Consulter</strong> les jours de marché et leurs comptes à rebours.</li>
          <li><strong>Suivre</strong> vos marchés (★) pour recevoir une alerte 3 jours, 1 jour et 1 heure avant.</li>
          <li><strong>Noter</strong> vos achats dans votre bloc-notes.</li>
          <li><strong>Recevoir</strong> les alertes sur votre téléphone, ou par e-mail la veille (modifiable dans Mon espace › Notifications).</li>
        </ul>
        <div className="card" style={{ background: 'var(--surface-2)' }}>
          <strong>📱 Installer l'application</strong>
          <p className="small muted" style={{ margin: '.3rem 0 .6rem' }}>
            Ajoutez MarketDay à l'écran d'accueil de votre téléphone pour l'ouvrir comme une application, même avec une connexion faible.
          </p>
          {installEvt ? (
            <button className="btn btn-accent btn-sm" onClick={() => installEvt.prompt()}>Installer</button>
          ) : (
            <p className="small" style={{ margin: 0 }}>
              {isIOS ? 'Sur iPhone : bouton Partager, puis « Sur l’écran d’accueil ».' : 'Dans le menu du navigateur : « Installer l’application » ou « Ajouter à l’écran d’accueil ».'}
            </p>
          )}
        </div>
        <PushSwitch />
        <div className="row">
          <Link to="/marches" className="btn btn-primary" onClick={done}>Choisir mes marchés</Link>
          <button className="btn" onClick={done}>Plus tard</button>
        </div>
      </div>
    </Modal>
  );
}
