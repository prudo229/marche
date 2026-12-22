import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore';
import { initializeApp, deleteApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, getAuth, reauthenticateWithCredential, signOut, updateProfile } from 'firebase/auth';
import { app, db, SUPER_ADMIN_UID } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { sendReset } from '../../lib/passwordReset';
import { authError } from '../../lib/authErrors';
import { formatDateTime } from '../../lib/dates';
import PasswordInput from '../../components/PasswordInput';
import { logAction } from './audit';

// Création de NOUVEAUX comptes administrateurs (et uniquement d'administrateurs).
// Le compte est créé via une instance Firebase séparée, pour ne pas déconnecter l'admin en cours.
async function createAdminAccount({ email, password, name }, grant) {
  const secondary = initializeApp(app.options, `admin-creation-${Date.now()}`);
  const secAuth = getAuth(secondary);
  if (import.meta.env.VITE_EMULATORS) connectAuthEmulator(secAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
  try {
    const { user } = await createUserWithEmailAndPassword(secAuth, email, password);
    try {
      await updateProfile(user, { displayName: name });
      await grant(user.uid);
    } catch (e) {
      await deleteUser(user); // pas de compte à moitié créé
      throw e;
    }
    await signOut(secAuth);
  } finally {
    await deleteApp(secondary);
  }
}

export default function AdminsAdmin() {
  const { user } = useAuth();
  const [admins, setAdmins] = useState([]);
  const [log, setLog] = useState([]);
  const [f, setF] = useState({ name: '', email: '', password: '', myPassword: '' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => onSnapshot(collection(db, 'admins'), (s) => setAdmins(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {}), []);
  useEffect(() => { getDocs(query(collection(db, 'auditLog'), orderBy('at', 'desc'), limit(50))).then((s) => setLog(s.docs.map((d) => ({ id: d.id, ...d.data() })))).catch(() => {}); }, [admins]);

  const create = async (e) => {
    e.preventDefault();
    setMsg(null);
    if (f.password.length < 10 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) return setMsg({ t: 'error', m: 'Mot de passe administrateur : 10 caractères minimum, avec lettres et chiffres.' });
    setBusy(true);
    try {
      // 1. Confirmation de l'identité de l'admin qui crée le compte.
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, f.myPassword));
      // 2. Création du compte de connexion.
      const email = f.email.trim().toLowerCase();
      // 3. Attribution du rôle administrateur (aucun profil client n'est créé).
      await createAdminAccount({ email, password: f.password, name: f.name.trim() }, (uid) => setDoc(doc(db, 'admins', uid), { email, name: f.name.trim(), grantedBy: user.uid, grantedByEmail: user.email, grantedAt: serverTimestamp() }));
      await logAction(user, 'admin.create', email);
      // 4. Lien pour que le nouvel admin choisisse son propre mot de passe.
      sendReset(email).catch(() => {});
      setMsg({ t: 'ok', m: `Compte administrateur créé pour ${email}. Un e-mail lui permet aussi de choisir son propre mot de passe.` });
      setF({ name: '', email: '', password: '', myPassword: '' });
    } catch (e2) {
      setMsg({ t: 'error', m: ['auth/invalid-credential', 'auth/wrong-password'].includes(e2.code) ? 'Votre propre mot de passe (dernier champ) est incorrect.' : e2.code === 'auth/email-already-in-use' ? "Cette adresse est déjà utilisée par un compte. Prenez une autre adresse pour l'administrateur." : authError(e2) });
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
        <p className="hint">Crée un nouveau compte de connexion réservé à l'administration (ce n'est pas un compte client). Les clients, eux, créent leur compte eux-mêmes.</p>
        <div className="field"><label htmlFor="an">Nom complet</label><input id="an" className="input" required minLength={3} maxLength={80} value={f.name} onChange={set('name')} /></div>
        <div className="field"><label htmlFor="ae">E-mail</label><input id="ae" className="input" type="email" required value={f.email} onChange={set('email')} /></div>
        <div className="field"><label htmlFor="ap">Mot de passe provisoire</label><PasswordInput id="ap" autoComplete="new-password" value={f.password} onChange={set('password')} /><div className="hint">10 caractères minimum, lettres et chiffres. Le nouvel admin recevra aussi un e-mail pour le changer.</div></div>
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
