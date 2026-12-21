import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { db, SUPER_ADMIN_UID } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { authError } from '../../lib/authErrors';
import { formatDateTime } from '../../lib/dates';
import { logAction } from './audit';

// Création d'administrateurs strictement contrôlée :
// seul un admin peut promouvoir un compte existant, après avoir ressaisi son mot de passe.
export default function AdminsAdmin() {
  const { user } = useAuth();
  const [admins, setAdmins] = useState([]);
  const [log, setLog] = useState([]);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState(null);

  useEffect(() => onSnapshot(collection(db, 'admins'), (s) => setAdmins(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {}), []);
  useEffect(() => { getDocs(query(collection(db, 'auditLog'), orderBy('at', 'desc'), limit(50))).then((s) => setLog(s.docs.map((d) => ({ id: d.id, ...d.data() })))).catch(() => {}); }, [admins]);

  const confirmIdentity = () => reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, pw));

  const promote = async (e) => {
    e.preventDefault();
    setMsg(null);
    try {
      await confirmIdentity();
      const s = await getDocs(query(collection(db, 'users'), where('email', '==', email.trim().toLowerCase())));
      if (s.empty) return setMsg({ t: 'error', m: "Aucun compte avec cet e-mail. La personne doit d'abord créer un compte sur le site." });
      const target = s.docs[0];
      await setDoc(doc(db, 'admins', target.id), { email: target.data().email, name: `${target.data().firstName} ${target.data().lastName}`, grantedBy: user.uid, grantedAt: serverTimestamp() });
      await logAction(user, 'admin.grant', target.data().email);
      setMsg({ t: 'ok', m: `${target.data().email} est maintenant administrateur.` });
      setEmail('');
      setPw('');
    } catch (e2) {
      setMsg({ t: 'error', m: authError(e2) });
    }
  };
  const revoke = async (a) => {
    if (!confirm(`Retirer les droits d'administrateur à ${a.email} ?`)) return;
    await deleteDoc(doc(db, 'admins', a.id));
    await logAction(user, 'admin.revoke', a.email);
  };

  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      {msg && <div className={`alert alert-${msg.t}`}>{msg.m}</div>}
      <div className="card">
        <h3>Administrateurs</h3>
        <div className="list-item"><span style={{ flex: 1 }}><strong>Administrateur principal</strong><div className="muted small">{SUPER_ADMIN_UID}{user.uid === SUPER_ADMIN_UID ? ' (vous)' : ''}</div></span><span className="badge badge-ok">permanent</span></div>
        {admins.map((a) => (
          <div className="list-item" key={a.id}>
            <span style={{ flex: 1 }}><strong>{a.name}</strong><div className="muted small">{a.email} · depuis le {formatDateTime(a.grantedAt)}</div></span>
            {a.id !== user.uid && <button className="btn btn-sm" onClick={() => revoke(a)}>Retirer</button>}
          </div>
        ))}
      </div>
      <form className="card" onSubmit={promote}>
        <h3>Ajouter un administrateur</h3>
        <p className="hint">La personne crée d'abord un compte client sur le site, puis vous la promouvez ici. Votre mot de passe est demandé pour confirmer.</p>
        <div className="field"><label>E-mail du compte à promouvoir</label><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label>Votre mot de passe</label><input className="input" type="password" required autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
        <button className="btn btn-primary">Promouvoir administrateur</button>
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
