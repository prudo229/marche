import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { confirmPasswordReset, verifyPasswordResetCode } from 'firebase/auth';
import { auth } from '../firebase';
import { authError } from '../lib/authErrors';
import PasswordInput from '../components/PasswordInput';

const LINK_ERRORS = ['auth/expired-action-code', 'auth/invalid-action-code', 'auth/user-not-found', 'auth/user-disabled'];

// Page ouverte par le lien de l'e-mail « mot de passe oublié » (le code est après le #, jamais envoyé au serveur du site).
export default function NewPassword() {
  const { hash } = useLocation();
  const [code] = useState(() => new URLSearchParams(hash.slice(1)).get('code') || '');
  const [email, setEmail] = useState('');
  const [step, setStep] = useState(code ? 'check' : 'bad'); // check | form | done | bad
  const [f, setF] = useState({ password: '', confirm: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const fail = (e) => (LINK_ERRORS.includes(e.code) ? setStep('bad') : setErr(authError(e)));
  useEffect(() => {
    if (code) verifyPasswordResetCode(auth, code).then((m) => { setEmail(m); setStep('form'); }).catch(fail);
  }, [code]);

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) return setErr('8 caractères minimum, avec au moins une lettre et un chiffre.');
    if (f.password !== f.confirm) return setErr('Les deux mots de passe ne correspondent pas.');
    setBusy(true);
    try {
      await confirmPasswordReset(auth, code, f.password);
      setStep('done');
    } catch (e2) {
      fail(e2);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-box card">
      <h1 className="h2">Nouveau mot de passe</h1>
      {err && <div className="alert alert-error" role="alert">{err}</div>}
      {step === 'check' && !err && <p className="muted">Vérification du lien…</p>}
      {step === 'bad' && (
        <>
          <div className="alert alert-warn">Ce lien a expiré ou a déjà été utilisé.</div>
          <Link className="btn btn-primary" to="/mot-de-passe-oublie">Demander un nouveau lien</Link>
        </>
      )}
      {step === 'form' && (
        <form onSubmit={submit}>
          <p className="muted">Compte : <strong>{email}</strong></p>
          <div className="field"><label htmlFor="n1">Nouveau mot de passe</label><PasswordInput id="n1" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
          <div className="field"><label htmlFor="n2">Confirmer le mot de passe</label><PasswordInput id="n2" autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></div>
          <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy}>Enregistrer</button>
        </form>
      )}
      {step === 'done' && (
        <>
          <div className="alert alert-ok">Votre mot de passe est changé.</div>
          <Link className="btn btn-primary" to="/connexion">Se connecter</Link>
        </>
      )}
    </div>
  );
}
