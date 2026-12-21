import { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDocs, limit, orderBy, query, startAfter, Timestamp, updateDoc, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import Modal from '../../components/Modal';
import { formatDateTime, toMillis } from '../../lib/dates';
import { normalize } from '../../lib/search';
import { logAction } from './audit';

const PAGE = 50;

function UserDetail({ u, onClose, onChanged }) {
  const { user } = useAuth();
  const { markets } = useData();
  const [pays, setPays] = useState([]);
  const [days, setDays] = useState(30);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    getDocs(query(collection(db, 'payments'), where('uid', '==', u.id), orderBy('createdAt', 'desc'))).then((s) => setPays(s.docs.map((d) => ({ id: d.id, ...d.data() })))).catch(() => {});
  }, [u.id]);

  const toggleDisabled = async () => {
    const disabled = !u.disabled;
    await updateDoc(doc(db, 'users', u.id), { disabled });
    // Bloque aussi la connexion côté Firebase Auth (nécessite les Cloud Functions).
    httpsCallable(functions, 'adminSetUserDisabled')({ uid: u.id, disabled }).catch(() => setMsg("Marqué désactivé. Le blocage de connexion nécessite le déploiement des Cloud Functions."));
    await logAction(user, disabled ? 'user.disable' : 'user.enable', u.email);
    onChanged();
  };
  const grant = async () => {
    const base = Math.max(Date.now(), toMillis(u.subscription?.expiresAt));
    const exp = Timestamp.fromMillis(base + days * 86400000);
    await updateDoc(doc(db, 'users', u.id), {
      'subscription.expiresAt': exp,
      'subscription.accessUntil': exp,
      'subscription.planId': u.subscription?.planId || 'manuel',
      'subscription.grantedBy': user.uid,
    });
    await logAction(user, 'subscription.grant', `${u.email} +${days}j`);
    setMsg(`Abonnement prolongé de ${days} jours.`);
    onChanged();
  };

  return (
    <Modal title={`${u.firstName || ''} ${u.lastName || ''}`} onClose={onClose}>
      <div className="stack small">
        {msg && <div className="alert alert-ok">{msg}</div>}
        <table><tbody>
          <tr><th>E-mail</th><td>{u.email}</td></tr>
          <tr><th>Téléphone</th><td>{u.phone || '—'}</td></tr>
          <tr><th>Inscription</th><td>{formatDateTime(u.createdAt)}</td></tr>
          <tr><th>Abonnement</th><td>{toMillis(u.subscription?.accessUntil) > Date.now() ? <span className="badge badge-ok">actif</span> : <span className="badge">inactif</span>} {u.subscription?.expiresAt && `jusqu'au ${formatDateTime(u.subscription.expiresAt)}`}</td></tr>
          <tr><th>Marchés suivis</th><td>{(u.followedMarkets || []).map((id) => markets.find((m) => m.id === id)?.name || id).join(', ') || '—'}</td></tr>
          <tr><th>Notifications</th><td>{Object.entries(u.notificationPrefs || {}).filter(([, v]) => v).map(([k]) => k).join(', ')}</td></tr>
          <tr><th>Statut</th><td>{u.disabled ? <span className="badge badge-danger">désactivé</span> : <span className="badge badge-ok">actif</span>}</td></tr>
        </tbody></table>
        <h4>Paiements ({pays.length})</h4>
        {pays.map((p) => <div key={p.id}>{formatDateTime(p.createdAt)} — {p.planName} — {Number(p.amount).toLocaleString('fr-FR')} FCFA — {p.status}</div>)}
        <h4>Actions</h4>
        <div className="row">
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ width: 'auto' }}>
            {[7, 30, 90, 365].map((d) => <option key={d} value={d}>{d} jours</option>)}
          </select>
          <button className="btn btn-sm" onClick={grant}>Offrir / prolonger l'abonnement</button>
        </div>
        <p className="hint">À utiliser pour un geste commercial ou un paiement reçu hors ligne. L'action est enregistrée dans le journal.</p>
        <button className={`btn btn-sm ${u.disabled ? 'btn-primary' : 'btn-danger'}`} onClick={toggleDisabled}>{u.disabled ? 'Réactiver le compte' : 'Désactiver le compte'}</button>
      </div>
    </Modal>
  );
}

export default function UsersAdmin() {
  const [users, setUsers] = useState([]);
  const [last, setLast] = useState(null);
  const [more, setMore] = useState(true);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('');
  const [sel, setSel] = useState(null);

  const load = async (reset = false) => {
    const base = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(PAGE));
    const snap = await getDocs(reset || !last ? base : query(base, startAfter(last)));
    const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    setUsers((u) => (reset ? docs : [...u, ...docs]));
    setLast(snap.docs[snap.docs.length - 1] || null);
    setMore(snap.docs.length === PAGE);
  };
  useEffect(() => { load(true); }, []); // eslint-disable-line

  const shown = useMemo(() => {
    const nq = normalize(q);
    return users.filter((u) => {
      if (nq && !normalize(`${u.firstName} ${u.lastName} ${u.email} ${u.phone}`).includes(nq)) return false;
      const active = toMillis(u.subscription?.accessUntil) > Date.now();
      if (filter === 'abonnes' && !active) return false;
      if (filter === 'gratuits' && active) return false;
      if (filter === 'desactives' && !u.disabled) return false;
      return true;
    });
  }, [users, q, filter]);

  return (
    <div className="stack">
      <div className="row">
        <input className="input" style={{ maxWidth: 320 }} placeholder="Rechercher nom, e-mail, téléphone" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: 'auto' }}>
          <option value="">Tous</option><option value="abonnes">Abonnés actifs</option><option value="gratuits">Sans abonnement</option><option value="desactives">Désactivés</option>
        </select>
      </div>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Client</th><th>Inscription</th><th>Abonnement</th><th>Suivis</th><th /></tr></thead>
          <tbody>
            {shown.map((u) => {
              const active = toMillis(u.subscription?.accessUntil) > Date.now();
              return (
                <tr key={u.id}>
                  <td><strong>{u.firstName} {u.lastName}</strong> {u.disabled && <span className="badge badge-danger">désactivé</span>}<div className="muted small">{u.email}</div></td>
                  <td>{formatDateTime(u.createdAt)}</td>
                  <td>{active ? <span className="badge badge-ok">jusqu'au {formatDateTime(u.subscription.expiresAt)}</span> : u.subscription?.expiresAt ? <span className="badge badge-warn">expiré</span> : <span className="badge">aucun</span>}</td>
                  <td>{u.followedMarkets?.length || 0}</td>
                  <td><button className="btn btn-sm" onClick={() => setSel(u)}>Voir</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {more && <button className="btn btn-sm" style={{ marginTop: '1rem' }} onClick={() => load()}>Charger plus</button>}
      </div>
      {sel && <UserDetail u={sel} onClose={() => setSel(null)} onChanged={() => { setSel(null); load(true); }} />}
    </div>
  );
}
