import { useState } from 'react';
import { Link } from 'react-router-dom';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../firebase';
import { authError } from '../lib/authErrors';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setDone(true);
    } catch (e2) {
      if (e2.code === 'auth/user-not-found') setDone(true); // ne pas révéler l'existence d'un compte
      else setErr(authError(e2));
    }
  };
  return (
    <div className="auth-box card">
      <h2>Mot de passe oublié</h2>
      {done ? (
        <div className="alert alert-ok">Si un compte existe pour {email}, un lien de réinitialisation vient d'être envoyé. Pensez à vérifier vos courriers indésirables.</div>
      ) : (
        <form onSubmit={submit}>
          {err && <div className="alert alert-error">{err}</div>}
          <div className="field"><label htmlFor="e">E-mail du compte</label><input id="e" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <button className="btn btn-primary" style={{ width: '100%' }}>Recevoir le lien</button>
        </form>
      )}
      <p className="small" style={{ marginTop: '1rem' }}><Link to="/connexion">← Retour à la connexion</Link></p>
    </div>
  );
}
