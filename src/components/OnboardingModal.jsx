import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Modal from './Modal';
import { updateUser } from '../lib/store';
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
  const done = () => updateUser(user.uid, { onboarded: true }).catch(() => {});
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return (
    <Modal title={`Bienvenue, ${profile.firstName || ''} 👋`} onClose={done}>
      <div className="stack">
        <p>Ton compte est prêt. Tu ne rateras plus le jour du marché ! Voici ce que tu peux faire :</p>
        <ul>
          <li><strong>Consulter</strong> les jours de marché de ta localité et leurs comptes à rebours.</li>
          <li><strong>Suivre</strong> tes marchés (★) pour recevoir une alerte 3 jours, 1 jour et 1 heure avant.</li>
          <li><strong>Noter</strong> tes achats dans ton bloc-notes.</li>
          <li><strong>Recevoir</strong> les alertes sur ton téléphone et par e-mail (modifiable dans Mon espace › Notifications).</li>
        </ul>
        <div className="card" style={{ background: 'var(--surface-2)' }}>
          <strong>📱 Installer l'application</strong>
          <p className="small muted" style={{ margin: '.3rem 0 .6rem' }}>
            Ajoute MarketDay à l'écran d'accueil de ton téléphone pour l'ouvrir comme une application, même avec une connexion faible.
          </p>
          {installEvt ? (
            <button className="btn btn-accent btn-sm" onClick={() => installEvt.prompt()}>Installer</button>
          ) : (
            <p className="small" style={{ margin: 0 }}>
              {isIOS ? 'Sur iPhone : bouton Partager, puis « Sur l’écran d’accueil ».' : 'Dans le menu du navigateur : « Installer l’application » ou « Ajouter à l’écran d’accueil ».'}
            </p>
          )}
        </div>
        <div className="row">
          <Link to="/marches" className="btn btn-primary" onClick={done}>Choisir mes marchés</Link>
          <button className="btn" onClick={done}>Plus tard</button>
        </div>
      </div>
    </Modal>
  );
}
