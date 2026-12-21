import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createUserWithEmailAndPassword, sendEmailVerification, updateProfile } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { authError } from '../lib/authErrors';
import PasswordInput from '../components/PasswordInput';

export const DEFAULT_PREFS = { inapp: true, email: true, sms: false, marketReminders: true, expiryReminders: true };

export default function Signup({ onSwitch }) {
  const [f, setF] = useState({ firstName: '', lastName: '', email: '', password: '', confirm: '', website: '' });
  const [accept, setAccept] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (f.website) return; // champ invisible rempli : robot
    if (!/^[\p{L}' -]{2,60}$/u.test(f.firstName.trim()) || !/^[\p{L}' -]{2,60}$/u.test(f.lastName.trim())) return setErr('Prénom et nom : lettres uniquement, 2 caractères minimum.');
    if (!/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) return setErr('Le mot de passe doit contenir au moins une lettre et un chiffre.');
    if (!accept) return setErr("Veuillez accepter les conditions générales et la politique de confidentialité.");
    if (f.password.length < 8) return setErr('Le mot de passe doit contenir au moins 8 caractères.');
    if (f.password !== f.confirm) return setErr('Les deux mots de passe ne correspondent pas.');
    setBusy(true);
    try {
      const { user } = await createUserWithEmailAndPassword(auth, f.email.trim(), f.password);
      const displayName = `${f.firstName.trim()} ${f.lastName.trim()}`;
      await updateProfile(user, { displayName });
      await setDoc(doc(db, 'users', user.uid), {
        firstName: f.firstName.trim(),
        lastName: f.lastName.trim(),
        email: user.email,
        phone: '',
        followedMarkets: [],
        notificationPrefs: DEFAULT_PREFS,
        onboarded: false,
        createdAt: serverTimestamp(),
      });
      sendEmailVerification(user).catch(() => {});
      navigate('/', { replace: true });
    } catch (e2) {
      setErr(authError(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-box card">
      <h2>Créer un compte</h2>
      <p className="muted small">🎁 <strong>1 mois offert</strong> avec toutes les fonctionnalités : rappels, liste d'achats, notifications. Sans carte, sans engagement.</p>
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
        <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy}>{busy ? 'Création…' : 'Créer mon compte'}</button>
      </form>
      <p className="small" style={{ marginTop: '1rem' }}>Déjà inscrit ? {onSwitch ? <button type="button" className="btn-link" onClick={onSwitch}>Se connecter</button> : <Link to="/connexion">Se connecter</Link>}</p>
    </div>
  );
}
