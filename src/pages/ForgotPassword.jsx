import { useState } from 'react';
import { Link } from 'react-router-dom';
import { authError } from '../lib/authErrors';
import { sendReset } from '../lib/passwordReset';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await sendReset(email.trim());
      setDone(true);
    } catch (e2) {
      setErr(authError(e2));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth-box card">
      <h1 className="h2">Mot de passe oublié</h1>
      {done ? (
        <div className="alert alert-ok">Si un compte existe pour {email}, un lien de réinitialisation vient d'être envoyé. Regardez aussi dans les courriers indésirables ; s'il s'y trouve, touchez « Non-spam » pour recevoir les prochains normalement.</div>
      ) : (
        <form onSubmit={submit}>
          {err && <div className="alert alert-error">{err}</div>}
          <div className="field"><label htmlFor="e">E-mail du compte</label><input id="e" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy}>{busy ? 'Envoi…' : 'Recevoir le lien'}</button>
        </form>
      )}
      <p className="small" style={{ marginTop: '1rem' }}><Link to="/connexion">← Retour à la connexion</Link></p>
    </div>
  );
}
