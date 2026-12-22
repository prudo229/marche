import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { formatDateTime } from '../../lib/dates';
import { KINDS } from '../Contact';

// Messages du service client et de la boîte à suggestions.
export default function MessagesAdmin() {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => onSnapshot(query(collection(db, 'messages'), orderBy('createdAt', 'desc'), limit(300)), (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => setErr(e.message)), []);
  const run = (p) => p.catch((e) => setErr(e.message));
  if (err) return <div className="alert alert-error">{err}<br /><span className="small">Vérifiez que les règles Firestore du dépôt sont publiées.</span></div>;
  if (!items) return <p className="muted">Chargement…</p>;
  if (!items.length) return <p className="muted">Aucun message client pour le moment.</p>;
  return (
    <div className="stack">
      {items.map((m) => (
        <div className="card" key={m.id}>
          <div className="row small">
            <span className="badge">{KINDS[m.kind] || m.kind}</span>
            {m.status === 'nouveau' && <span className="badge badge-warn">Nouveau</span>}
            <span className="muted">{formatDateTime(m.createdAt)}</span>
          </div>
          <h3 style={{ margin: '.6rem 0 .2rem' }}>{m.subject}</h3>
          <p className="small muted" style={{ margin: 0 }}>{m.name} · {m.email}</p>
          <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.message}</p>
          <div className="row">
            <a className="btn btn-primary btn-sm" href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(`Re : ${m.subject}`)}`}>Répondre par e-mail</a>
            <button className="btn btn-sm" onClick={() => run(updateDoc(doc(db, 'messages', m.id), { status: m.status === 'nouveau' ? 'traité' : 'nouveau' }))}>{m.status === 'nouveau' ? 'Marquer comme traité' : 'Remettre en nouveau'}</button>
            <button className="btn btn-sm" onClick={() => confirm('Supprimer ce message ?') && run(deleteDoc(doc(db, 'messages', m.id)))}>Supprimer</button>
          </div>
        </div>
      ))}
    </div>
  );
}
