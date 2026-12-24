import { useEffect, useState } from 'react';
import { updateProfile } from 'firebase/auth';
import { db, doc, updateDoc } from '../../db';
import { useAuth } from '../../context/AuthContext';
import { authError } from '../../lib/authErrors';
import { formatDateTime } from '../../lib/dates';

export default function Profile() {
  const { user, profile } = useAuth();
  const [f, setF] = useState({ firstName: '', lastName: '' });
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    if (profile) setF({ firstName: profile.firstName || '', lastName: profile.lastName || '' });
  }, [profile]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setMsg(null);
    const firstName = f.firstName.trim(), lastName = f.lastName.trim();
    if (![firstName, lastName].every((n) => /^[\p{L}' -]{2,60}$/u.test(n))) return setMsg({ t: 'error', m: 'Prénom et nom : lettres uniquement, 2 caractères minimum.' });
    try {
      await updateDoc(doc(db, 'users', user.uid), { firstName, lastName });
      await updateProfile(user, { displayName: `${firstName} ${lastName}` });
      setMsg({ t: 'ok', m: 'Profil mis à jour.' });
    } catch (e2) {
      setMsg({ t: 'error', m: authError(e2) });
    }
  };

  return (
    <form onSubmit={save} className="card" style={{ maxWidth: 620 }}>
      <h3>Informations personnelles</h3>
      {msg && <div className={`alert alert-${msg.t}`}>{msg.m}</div>}
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0 1rem' }}>
        <div className="field"><label htmlFor="fn">Prénom</label><input id="fn" className="input" required maxLength={60} autoComplete="given-name" value={f.firstName} onChange={set('firstName')} /></div>
        <div className="field"><label htmlFor="ln">Nom</label><input id="ln" className="input" required maxLength={60} autoComplete="family-name" value={f.lastName} onChange={set('lastName')} /></div>
      </div>
      <div className="field">
        <label>E-mail</label>
        <div className="muted">{user.email} {user.emailVerified ? <span className="badge badge-ok">vérifié</span> : <span className="badge badge-warn">non vérifié</span>}</div>
        <div className="hint">Pour changer d'e-mail ou de mot de passe : onglet Sécurité.</div>
      </div>
      <p className="hint">Membre depuis le {formatDateTime(profile?.createdAt)}</p>
      <button className="btn btn-primary">Enregistrer</button>
    </form>
  );
}
