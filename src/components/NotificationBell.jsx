import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { store } from '../lib/store';
import { useAuth } from '../context/AuthContext';
import { formatDateTime } from '../lib/dates';

export default function NotificationBell() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ref = useRef(null);

  useEffect(() => {
    if (!user) return undefined;
    let alive = true, stop = () => {};
    store().then(({ db, collection, limit, onSnapshot, orderBy, query }) => {
      if (!alive) return;
      const q = query(collection(db, 'users', user.uid, 'notifications'), orderBy('createdAt', 'desc'), limit(30));
      stop = onSnapshot(q, (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    }).catch(() => {});
    return () => { alive = false; stop(); };
  }, [user]);

  useEffect(() => {
    // composedPath : un bouton retiré de la liste par son propre clic compte encore comme « à l'intérieur ».
    const close = (e) => ref.current && !e.composedPath().includes(ref.current) && setOpen(false);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);

  const unread = items.filter((n) => !n.read);
  const markRead = (n) => store().then(({ db, doc, updateDoc }) => updateDoc(doc(db, 'users', user.uid, 'notifications', n.id), { read: true })).catch(() => {});
  const markAll = () => unread.forEach(markRead);
  const FAILED = 'La suppression a échoué. Vérifiez votre connexion, puis réessayez.';
  const remove = (n) => {
    setErr('');
    return store().then(({ db, deleteDoc, doc }) => deleteDoc(doc(db, 'users', user.uid, 'notifications', n.id))).catch(() => setErr(FAILED));
  };
  // Toutes, y compris les plus anciennes, qui ne sont pas affichées ici.
  const removeAll = async () => {
    setBusy(true);
    setErr('');
    try {
      const { db, collection, getDocs, writeBatch } = await store();
      const { docs } = await getDocs(collection(db, 'users', user.uid, 'notifications'));
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db);
        docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch {
      setErr(FAILED);
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  };

  return (
    <div className="bell" ref={ref} style={{ position: 'relative' }}>
      <button className="btn btn-ghost btn-sm" onClick={() => { setOpen((o) => !o); setConfirm(false); setErr(''); }} aria-label={`Notifications (${unread.length} non lues)`}>
        🔔
        {unread.length > 0 && <span className="dot">{unread.length}</span>}
      </button>
      {open && (
        <div className="dropdown">
          <div className="row" style={{ padding: '.3rem .5rem .6rem' }}>
            <strong>Notifications</strong>
            <span className="spacer" />
            {unread.length > 0 && <button className="btn btn-ghost btn-sm" onClick={markAll}>Tout marquer lu</button>}
          </div>
          {err && <p className="small" role="alert" style={{ color: 'var(--danger)', padding: '0 .8rem .5rem', margin: 0 }}>{err}</p>}
          {items.length === 0 && <p className="muted small" style={{ padding: '.5rem' }}>Aucune notification pour le moment.</p>}
          {items.map((n) => (
            <div key={n.id} className={`notif ${n.read ? '' : 'unread'}`}>
              <button className="notif-x" onClick={() => remove(n)} aria-label={`Supprimer : ${n.title}`} title="Supprimer">✕</button>
              <strong className="small">{n.path ? <Link to={n.path} onClick={() => { setOpen(false); if (!n.read) markRead(n); }}>{n.title}</Link> : n.title}</strong>
              <div className="small">{n.body}</div>
              <div className="muted" style={{ fontSize: '.75rem' }}>{formatDateTime(n.createdAt)}</div>
            </div>
          ))}
          {items.length > 0 && (
            <div className="notif-end">
              {confirm ? (
                <>
                  <span className="small">Supprimer toutes les notifications ?</span>
                  <button className="btn btn-danger btn-sm" disabled={busy} onClick={removeAll}>{busy ? 'Suppression…' : 'Oui, tout supprimer'}</button>
                  <button className="btn btn-sm" disabled={busy} onClick={() => setConfirm(false)}>Annuler</button>
                </>
              ) : <button className="btn btn-ghost btn-sm" onClick={() => setConfirm(true)}>🗑 Tout supprimer</button>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
