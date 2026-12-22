import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, orderBy, query, updateDoc, writeBatch } from 'firebase/firestore';
import { Link } from 'react-router-dom';
import { db } from '../../firebase';
import { formatDateTime } from '../../lib/dates';

const CLOSED = ['corrigé', 'rejeté'];

// Retours des utilisateurs : base de la procédure de mise à jour des informations.
export default function ReportsAdmin() {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => onSnapshot(query(collection(db, 'reports'), orderBy('createdAt', 'desc')), (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => setErr(e.message)), []);
  const run = (p) => p.then(() => setErr('')).catch((e) => setErr(e.message));
  const removeAll = (list) => {
    if (!confirm(`Supprimer ${list.length} signalement(s) traité(s) ?`)) return;
    const b = writeBatch(db);
    list.slice(0, 500).forEach((r) => b.delete(doc(db, 'reports', r.id)));
    run(b.commit());
  };
  if (!items) return err ? <div className="alert alert-error">{err}</div> : <p className="muted">Chargement…</p>;
  const closed = items.filter((r) => CLOSED.includes(r.status));
  return (
    <div className="stack">
      {err && <div className="alert alert-error">{err}</div>}
      {!items.length && <p className="muted">Aucun signalement pour le moment.</p>}
      {closed.length > 0 && <div className="row"><span className="spacer" /><button className="btn btn-sm" onClick={() => removeAll(closed)}>Supprimer les signalements traités ({closed.length})</button></div>}
      {items.map((r) => (
        <div className="card" key={r.id}>
          <div className="row small">
            <strong><Link to={`/marches/${r.marketId}`}>{r.marketName}</Link></strong>
            <span className="muted">{formatDateTime(r.createdAt)}</span>
            <span className="spacer" />
            <select value={r.status} onChange={(e) => run(updateDoc(doc(db, 'reports', r.id), { status: e.target.value }))} style={{ width: 'auto', minHeight: 34 }} aria-label="État du signalement">
              <option value="nouveau">Nouveau</option><option value="en cours">En vérification</option><option value="corrigé">Corrigé</option><option value="rejeté">Rejeté</option>
            </select>
            <button className="btn btn-sm" onClick={() => confirm('Supprimer ce signalement ?') && run(deleteDoc(doc(db, 'reports', r.id)))}>Supprimer</button>
          </div>
          <p style={{ margin: '.5rem 0 0', overflowWrap: 'anywhere' }}>{r.message}</p>
        </div>
      ))}
    </div>
  );
}
