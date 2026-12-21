import { useState } from 'react';
import Login from './Login';
import Signup from './Signup';
import InstallButton from '../components/InstallButton';
import { asset } from '../lib/asset';

// Première page vue par un visiteur non connecté : créer un compte ou se connecter.
export default function AuthLanding({ initial = 'inscription' }) {
  const [tab, setTab] = useState(initial);
  return (
    <section className="hero landing">
      <div className="blob" style={{ width: 380, height: 380, background: 'var(--accent)', top: -80, right: -60 }} />
      <div className="blob" style={{ width: 300, height: 300, background: 'var(--primary)', bottom: -100, left: -80 }} />
      <div className="container hero-grid" style={{ alignItems: 'start' }}>
        <div>
          <div className="eyebrow">Bénin · commerçants, acheteurs, habitants</div>
          <h1 className="title-3d">Le bon marché,<br /><span className="hl">le bon jour.</span></h1>
          <p className="lead">
            Créez votre compte gratuit pour consulter les jours de marché, suivre vos marchés et recevoir une alerte par e-mail avant chaque marché.
          </p>
          <ul className="landing-points">
            <li>📅 Calendrier de tous les marchés, avec compte à rebours</li>
            <li>📧 Alertes par e-mail 3 jours, 1 jour et 1 heure avant</li>
            <li>🧺 Votre liste d'achats toujours sur vous</li>
          </ul>
          <img className="landing-photo" src={asset('images/marche-1.webp')} alt="Commerçante au marché, paniers de tomates et de piments" />
          <div style={{ marginTop: '1rem' }}><InstallButton /></div>
        </div>
        <div>
          <div className="tabs" role="tablist" style={{ justifyContent: 'center', marginBottom: '1rem' }}>
            <button role="tab" aria-selected={tab === 'inscription'} className={tab === 'inscription' ? 'on' : ''} onClick={() => setTab('inscription')}>Créer un compte</button>
            <button role="tab" aria-selected={tab === 'connexion'} className={tab === 'connexion' ? 'on' : ''} onClick={() => setTab('connexion')}>Se connecter</button>
          </div>
          {tab === 'inscription' ? <Signup onSwitch={() => setTab('connexion')} /> : <Login onSwitch={() => setTab('inscription')} />}
        </div>
      </div>
    </section>
  );
}
