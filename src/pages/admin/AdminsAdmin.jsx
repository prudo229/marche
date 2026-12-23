import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { db, SUPER_ADMIN_UID } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { authError } from '../../lib/authErrors';
import { formatDateTime } from '../../lib/dates';
import PasswordInput from '../../components/PasswordInput';
import { logAction } from './audit';

export default function AdminsAdmin() {
  const { user } = useAuth();
  const [admins, setAdmins] = useState([]);
  const [log, setLog] = useState([]);
  const [f, setF] = useState({ name: '', email: '', myPassword: '' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => onSnapshot(collection(db, 'admins'), (s) => setAdmins(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {}), []);
  useEffect(() => { getDocs(query(collection(db, 'auditLog'), orderBy('at', 'desc'), limit(50))).then((s) => setLog(s.docs.map((d) => ({ id: d.id, ...d.data() })))).catch(() => {}); }, [admins]);

  const create = async (e) => {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      // Confirmation de l'identité de l'admin ; le serveur vérifie ensuite son rôle et crée le compte.
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, f.myPassword));
      await user.getIdToken(true);
      const email = f.email.trim().toLowerCase();
      const { sent } = await api('admin/creer', { name: f.name, email }, { user });
      setMsg(sent
        ? { t: 'ok', m: `Compte administrateur créé. Un e-mail vient de partir à ${email} pour choisir son mot de passe (valable 1 heure).` }
        : { t: 'warn', m: `Compte administrateur créé, mais l'e-mail n'est pas parti. ${email} doit utiliser « Mot de passe oublié » sur la page de connexion.` });
      setF({ name: '', email: '', myPassword: '' });
    } catch (e2) {
      setMsg({ t: 'error', m: ['auth/invalid-credential', 'auth/wrong-password'].includes(e2.code) ? 'Votre propre mot de passe (dernier champ) est incorrect.' : authError(e2) });
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (a) => {
    if (!confirm(`Retirer les droits d'administrateur à ${a.email} ? Son compte ne pourra plus accéder à l'administration.`)) return;
    await deleteDoc(doc(db, 'admins', a.id));
    await logAction(user, 'admin.revoke', a.email);
  };

  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      {msg && <div className={`alert alert-${msg.t}`}>{msg.m}</div>}
      <div className="card">
        <h3>Administrateurs</h3>
        <div className="list-item"><span style={{ flex: 1 }}><strong>Administrateur principal</strong><div className="muted small">{user.uid === SUPER_ADMIN_UID ? `${user.email} (vous)` : SUPER_ADMIN_UID}</div></span><span className="badge badge-ok">permanent</span></div>
        {admins.map((a) => (
          <div className="list-item" key={a.id}>
            <span style={{ flex: 1 }}><strong>{a.name}</strong><div className="muted small">{a.email} · créé le {formatDateTime(a.grantedAt)}{a.grantedByEmail ? ` par ${a.grantedByEmail}` : ''}</div></span>
            {a.id !== user.uid && <button className="btn btn-sm" onClick={() => revoke(a)}>Retirer</button>}
          </div>
        ))}
      </div>
      <form className="card" onSubmit={create}>
        <h3>Créer un compte administrateur</h3>
        <p className="hint">La personne reçoit un e-mail pour choisir elle-même son mot de passe. Utilisez une adresse qui n'a pas déjà un compte client.</p>
        <div className="field"><label htmlFor="an">Nom complet</label><input id="an" className="input" required minLength={3} maxLength={80} value={f.name} onChange={set('name')} /></div>
        <div className="field"><label htmlFor="ae">E-mail</label><input id="ae" className="input" type="email" required value={f.email} onChange={set('email')} /></div>
        <div className="field"><label htmlFor="mp">Votre mot de passe (confirmation)</label><PasswordInput id="mp" value={f.myPassword} onChange={set('myPassword')} /></div>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Création…' : 'Créer le compte administrateur'}</button>
      </form>
      <div className="card table-wrap">
        <h3>Journal des actions</h3>
        <table>
          <thead><tr><th>Date</th><th>Admin</th><th>Action</th><th>Cible</th></tr></thead>
          <tbody>{log.map((l) => <tr key={l.id}><td>{formatDateTime(l.at)}</td><td className="small">{l.email}</td><td>{l.action}</td><td className="small">{l.target}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
