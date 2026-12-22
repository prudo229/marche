import { Link, useLocation, useNavigate } from 'react-router-dom';
import Login from './Login';
import Signup from './Signup';

// Création de compte ou connexion. La présentation du service est sur la page d'accueil.
export default function AuthLanding({ tab }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const go = (t) => navigate(`/${t}`, { state: { from: state?.from } });
  return (
    <section className="hero landing">
      <div className="blob" style={{ width: 380, height: 380, background: 'var(--accent)', top: -80, right: -60 }} />
      <div className="container">
        <div className="tabs" role="tablist" style={{ justifyContent: 'center', marginBottom: '1rem' }}>
          <button role="tab" aria-selected={tab === 'inscription'} className={tab === 'inscription' ? 'on' : ''} onClick={() => go('inscription')}>Créer un compte</button>
          <button role="tab" aria-selected={tab === 'connexion'} className={tab === 'connexion' ? 'on' : ''} onClick={() => go('connexion')}>Se connecter</button>
        </div>
        {tab === 'inscription' ? <Signup onSwitch={() => go('connexion')} /> : <Login onSwitch={() => go('inscription')} />}
        <p className="center small" style={{ marginTop: '1rem' }}><Link to="/">Découvrir MarketDay</Link></p>
      </div>
    </section>
  );
}
