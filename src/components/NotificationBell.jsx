import { useEffect, useRef, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import { Link } from 'react-router-dom';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { formatDateTime } from '../lib/dates';

export default function NotificationBell() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'users', user.uid, 'notifications'), orderBy('createdAt', 'desc'), limit(30));
    return onSnapshot(q, (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
  }, [user]);

  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);

  const unread = items.filter((n) => !n.read);
  const markAll = () => unread.forEach((n) => updateDoc(doc(db, 'users', user.uid, 'notifications', n.id), { read: true }));

  return (
    <div className="bell" ref={ref} style={{ position: 'relative' }}>
      <button className="btn btn-ghost btn-sm" onClick={() => setOpen((o) => !o)} aria-label={`Notifications (${unread.length} non lues)`}>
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
          {items.length === 0 && <p className="muted small" style={{ padding: '.5rem' }}>Aucune notification pour le moment.</p>}
          {items.map((n) => (
            <div key={n.id} className={`notif ${n.read ? '' : 'unread'}`}>
              <strong className="small">{n.path ? <Link to={n.path} onClick={() => { setOpen(false); updateDoc(doc(db, 'users', user.uid, 'notifications', n.id), { read: true }); }}>{n.title}</Link> : n.title}</strong>
              <div className="small">{n.body}</div>
              <div className="muted" style={{ fontSize: '.75rem' }}>{formatDateTime(n.createdAt)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
