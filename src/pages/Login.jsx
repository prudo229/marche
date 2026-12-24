import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../firebase';
import { authError } from '../lib/authErrors';
import PasswordInput from '../components/PasswordInput';

export default function Login({ onSwitch }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const loc = useLocation();

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      navigate(loc.state?.from || '/', { replace: true });
    } catch (e2) {
      setErr(authError(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-box card">
      <h1 className="h2">Connexion</h1>
      {err && <div className="alert alert-error">{err}</div>}
      <form onSubmit={submit}>
        <div className="field"><label htmlFor="e">E-mail</label><input id="e" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label htmlFor="p">Mot de passe</label><PasswordInput id="p" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
      </form>
      <p className="small" style={{ marginTop: '1rem' }}><Link to="/mot-de-passe-oublie">Mot de passe oublié ?</Link></p>
      <p className="small">Pas encore de compte ? {onSwitch ? <button type="button" className="btn-link" onClick={onSwitch}>Créer un compte</button> : <Link to="/inscription">Créer un compte</Link>}</p>
    </div>
  );
}
