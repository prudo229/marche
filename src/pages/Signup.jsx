import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { authError } from '../lib/authErrors';
import { CONFIRM_SECONDS, clearExpired, confirmCode, startSignup, wasExpired } from '../lib/signup';
import { useNow } from '../lib/useNow';
import PasswordInput from '../components/PasswordInput';

const BLANK = { firstName: '', lastName: '', email: '', password: '', confirm: '', website: '' };
export const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const EXPIRED = 'Le délai de 2 minutes est dépassé. Recommencez la création de votre compte.';

export default function Signup({ onSwitch }) {
  const [f, setF] = useState(BLANK);
  const [accept, setAccept] = useState(false);
  const [err, setErr] = useState(wasExpired() ? EXPIRED : '');
  const [busy, setBusy] = useState(false);
  const [deadline, setDeadline] = useState(0); // > 0 : on attend le code
  const [code, setCode] = useState('');
  const now = useNow();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const data = () => ({ firstName: f.firstName.trim(), lastName: f.lastName.trim(), email: f.email.trim(), password: f.password });
  const restart = (message = '') => { setF(BLANK); setAccept(false); setCode(''); setDeadline(0); setErr(message); };

  useEffect(() => { if (deadline && !busy && now >= deadline) restart(EXPIRED); }, [now, deadline, busy]);

  const submit = async (e) => {
    e.preventDefault();
    clearExpired();
    setErr('');
    if (f.website) return; // champ invisible rempli : robot
    if (!/^[\p{L}' -]{2,60}$/u.test(f.firstName.trim()) || !/^[\p{L}' -]{2,60}$/u.test(f.lastName.trim())) return setErr('Prénom et nom : lettres uniquement, 2 caractères minimum.');
    if (f.password.length < 8) return setErr('Le mot de passe doit contenir au moins 8 caractères.');
    if (!/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) return setErr('Le mot de passe doit contenir au moins une lettre et un chiffre.');
    if (f.password !== f.confirm) return setErr('Les deux mots de passe ne correspondent pas.');
    if (!accept) return setErr('Veuillez accepter les conditions générales et la politique de confidentialité.');
    setBusy(true);
    try {
      // Avec un lien de confirmation, l'écran VerifyEmail prend le relais (compte connecté mais non confirmé).
      if ((await startSignup(data())) === 'code') setDeadline(Date.now() + CONFIRM_SECONDS * 1000);
    } catch (e2) {
      setErr(authError(e2));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await confirmCode(data(), code);
    } catch (e2) {
      if (e2.code === 'api/deadline-exceeded') restart(EXPIRED);
      else { setErr(authError(e2)); setCode(''); }
    } finally {
      setBusy(false);
    }
  };

  if (deadline) {
    return (
      <div className="auth-box card center">
        <h1 className="h2">Confirmez votre e-mail</h1>
        <p>Un code à 6 chiffres vient d'être envoyé à <strong>{f.email.trim()}</strong>. Regardez aussi dans les courriers indésirables.</p>
        <div className="confirm-clock" role="timer" aria-label="Temps restant">{mmss(Math.min(deadline - now, CONFIRM_SECONDS * 1000))}</div>
        {err && <div className="alert alert-error">{err}</div>}
        <form onSubmit={confirm}>
          <label htmlFor="code" className="small">Code reçu par e-mail</label>
          <input id="code" className="input code-input" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          <button className="btn btn-primary" style={{ width: '100%', marginTop: '1rem' }} disabled={busy || code.length !== 6}>{busy ? 'Vérification…' : 'Confirmer mon compte'}</button>
        </form>
        <p className="small" style={{ marginTop: '1rem' }}><button type="button" className="btn-link" onClick={() => restart()}>Recommencer avec une autre adresse</button></p>
      </div>
    );
  }

  return (
    <div className="auth-box card">
      <h1 className="h2">Créer un compte</h1>
      <p className="muted small">🎁 <strong>1 mois offert</strong> avec toutes les fonctionnalités, sans engagement. Vous aurez 2 minutes pour confirmer votre adresse e-mail.</p>
      {err && <div className="alert alert-error">{err}</div>}
      <form onSubmit={submit}>
        <div className="grid grid-2" style={{ gap: '0 1rem', gridTemplateColumns: '1fr 1fr' }}>
          <div className="field"><label htmlFor="fn">Prénom</label><input id="fn" className="input" required minLength={2} maxLength={60} autoComplete="given-name" value={f.firstName} onChange={set('firstName')} /></div>
          <div className="field"><label htmlFor="ln">Nom</label><input id="ln" className="input" required minLength={2} maxLength={60} autoComplete="family-name" value={f.lastName} onChange={set('lastName')} /></div>
        </div>
        <div className="field"><label htmlFor="em">E-mail</label><input id="em" className="input" type="email" required autoComplete="email" value={f.email} onChange={set('email')} /></div>
        <div className="field"><label htmlFor="pw">Mot de passe</label><PasswordInput id="pw" autoComplete="new-password" minLength={8} value={f.password} onChange={set('password')} /><div className="hint">8 caractères minimum, avec au moins une lettre et un chiffre.</div></div>
        <div className="field"><label htmlFor="pc">Confirmer le mot de passe</label><PasswordInput id="pc" autoComplete="new-password" value={f.confirm} onChange={set('confirm')} /></div>
        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1 }} />
        <label className="checkbox" style={{ alignItems: 'flex-start' }}>
          <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} required />
          <span className="small">J'accepte les <Link to="/conditions" target="_blank">conditions générales</Link> et la <Link to="/confidentialite" target="_blank">politique de confidentialité</Link>.</span>
        </label>
        <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy}>{busy ? 'Envoi…' : 'Continuer'}</button>
      </form>
      <p className="small" style={{ marginTop: '1rem' }}>Déjà inscrit ? {onSwitch ? <button type="button" className="btn-link" onClick={onSwitch}>Se connecter</button> : <Link to="/connexion">Se connecter</Link>}</p>
    </div>
  );
}
