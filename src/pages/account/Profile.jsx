import { useEffect, useState } from 'react';
import { updateProfile } from 'firebase/auth';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime } from '../../lib/dates';

export default function Profile() {
  const { user, profile } = useAuth();
  const [f, setF] = useState({ firstName: '', lastName: '', phone: '' });
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    if (profile) setF({ firstName: profile.firstName || '', lastName: profile.lastName || '', phone: profile.phone || '' });
  }, [profile]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setMsg(null);
    const phone = f.phone.replace(/[^\d+]/g, '');
    if (phone && !/^\+?\d{8,15}$/.test(phone)) return setMsg({ t: 'error', m: 'Numéro invalide. Exemple : +229 01 97 00 00 00' });
    try {
      await updateDoc(doc(db, 'users', user.uid), { firstName: f.firstName.trim(), lastName: f.lastName.trim(), phone });
      await updateProfile(user, { displayName: `${f.firstName.trim()} ${f.lastName.trim()}` });
      setMsg({ t: 'ok', m: 'Profil mis à jour.' });
    } catch (e2) {
      setMsg({ t: 'error', m: e2.message });
    }
  };

  return (
    <form onSubmit={save} className="card" style={{ maxWidth: 620 }}>
      <h3>Informations personnelles</h3>
      {msg && <div className={`alert alert-${msg.t}`}>{msg.m}</div>}
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0 1rem' }}>
        <div className="field"><label htmlFor="fn">Prénom</label><input id="fn" className="input" required value={f.firstName} onChange={set('firstName')} /></div>
        <div className="field"><label htmlFor="ln">Nom</label><input id="ln" className="input" required value={f.lastName} onChange={set('lastName')} /></div>
      </div>
      <div className="field">
        <label htmlFor="ph">Téléphone (pour les SMS)</label>
        <input id="ph" className="input" type="tel" inputMode="tel" placeholder="+229 01 97 00 00 00" value={f.phone} onChange={set('phone')} />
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
