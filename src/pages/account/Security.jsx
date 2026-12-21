import { useState } from 'react';
import { EmailAuthProvider, reauthenticateWithCredential, sendEmailVerification, updatePassword, verifyBeforeUpdateEmail } from 'firebase/auth';
import { useAuth } from '../../context/AuthContext';
import { authError } from '../../lib/authErrors';

async function reauth(user, current) {
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, current));
}

export default function Security() {
  const { user } = useAuth();
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [em, setEm] = useState({ current: '', email: '' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const changePassword = async (e) => {
    e.preventDefault();
    setMsg(null);
    if (pw.next.length < 8) return setMsg({ t: 'error', m: 'Le nouveau mot de passe doit contenir au moins 8 caractères.' });
    if (!/[A-Za-z]/.test(pw.next) || !/\d/.test(pw.next)) return setMsg({ t: 'error', m: 'Le mot de passe doit contenir au moins une lettre et un chiffre.' });
    if (pw.next !== pw.confirm) return setMsg({ t: 'error', m: 'Les mots de passe ne correspondent pas.' });
    setBusy(true);
    try {
      await reauth(user, pw.current);
      await updatePassword(user, pw.next);
      setPw({ current: '', next: '', confirm: '' });
      setMsg({ t: 'ok', m: 'Mot de passe modifié.' });
    } catch (e2) {
      setMsg({ t: 'error', m: authError(e2) });
    } finally {
      setBusy(false);
    }
  };

  const changeEmail = async (e) => {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      await reauth(user, em.current);
      await verifyBeforeUpdateEmail(user, em.email.trim());
      setMsg({ t: 'ok', m: `Un lien de confirmation a été envoyé à ${em.email}. Le changement sera effectif après avoir cliqué dessus, puis reconnecté.` });
      setEm({ current: '', email: '' });
    } catch (e2) {
      setMsg({ t: 'error', m: authError(e2) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack" style={{ maxWidth: 620 }}>
      {msg && <div className={`alert alert-${msg.t}`}>{msg.m}</div>}
      {!user.emailVerified && (
        <div className="alert alert-warn row">
          <span>Votre adresse e-mail n'est pas encore vérifiée.</span>
          <button className="btn btn-sm" onClick={() => sendEmailVerification(user).then(() => setMsg({ t: 'ok', m: 'E-mail de vérification envoyé.' }))}>Renvoyer le lien</button>
        </div>
      )}
      <form className="card" onSubmit={changePassword}>
        <h3>Changer le mot de passe</h3>
        <div className="field"><label htmlFor="c1">Mot de passe actuel</label><input id="c1" className="input" type="password" autoComplete="current-password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></div>
        <div className="field"><label htmlFor="n1">Nouveau mot de passe</label><input id="n1" className="input" type="password" autoComplete="new-password" required value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></div>
        <div className="field"><label htmlFor="n2">Confirmer</label><input id="n2" className="input" type="password" autoComplete="new-password" required value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></div>
        <button className="btn btn-primary" disabled={busy}>Modifier le mot de passe</button>
      </form>
      <form className="card" onSubmit={changeEmail}>
        <h3>Changer l'adresse e-mail</h3>
        <p className="small muted">Adresse actuelle : {user.email}</p>
        <div className="field"><label htmlFor="ne">Nouvelle adresse</label><input id="ne" className="input" type="email" required value={em.email} onChange={(e) => setEm({ ...em, email: e.target.value })} /></div>
        <div className="field"><label htmlFor="c2">Mot de passe actuel</label><input id="c2" className="input" type="password" autoComplete="current-password" required value={em.current} onChange={(e) => setEm({ ...em, current: e.target.value })} /></div>
        <button className="btn btn-primary" disabled={busy}>Envoyer le lien de confirmation</button>
      </form>
    </div>
  );
}
