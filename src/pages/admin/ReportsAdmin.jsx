import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import { Link } from 'react-router-dom';
import { db } from '../../firebase';
import { formatDateTime } from '../../lib/dates';

// Retours des utilisateurs : base de la procédure de mise à jour des informations.
export default function ReportsAdmin() {
  const [items, setItems] = useState([]);
  useEffect(() => onSnapshot(query(collection(db, 'reports'), orderBy('createdAt', 'desc')), (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {}), []);
  const setStatus = (id, status) => updateDoc(doc(db, 'reports', id), { status });
  if (!items.length) return <p className="muted">Aucun signalement pour le moment.</p>;
  return (
    <div className="stack">
      {items.map((r) => (
        <div className="card" key={r.id}>
          <div className="row small">
            <strong><Link to={`/marches/${r.marketId}`}>{r.marketName}</Link></strong>
            <span className="muted">{formatDateTime(r.createdAt)}</span>
            <span className="spacer" />
            <select value={r.status} onChange={(e) => setStatus(r.id, e.target.value)} style={{ width: 'auto', minHeight: 34 }}>
              <option value="nouveau">Nouveau</option><option value="en cours">En vérification</option><option value="corrigé">Corrigé</option><option value="rejeté">Rejeté</option>
            </select>
          </div>
          <p style={{ margin: '.5rem 0 0' }}>{r.message}</p>
        </div>
      ))}
    </div>
  );
}
