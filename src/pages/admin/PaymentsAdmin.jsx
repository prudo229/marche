import { useEffect, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '../../firebase';
import { formatDateTime, toMillis } from '../../lib/dates';

export default function PaymentsAdmin() {
  const [status, setStatus] = useState('');
  const [items, setItems] = useState(null);
  useEffect(() => {
    const base = collection(db, 'payments');
    const q = status ? query(base, where('status', '==', status), orderBy('createdAt', 'desc'), limit(300)) : query(base, orderBy('createdAt', 'desc'), limit(300));
    getDocs(q).then((s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() })))).catch(() => setItems([]));
  }, [status]);

  const csv = () => {
    const rows = [['date', 'client', 'email', 'formule', 'montant_fcfa', 'statut', 'transaction_bathos']].concat(
      items.map((p) => [new Date(toMillis(p.createdAt)).toISOString(), p.customerName, p.email, p.planName, p.amount, p.status, p.transactionId])
    );
    const blob = new Blob([rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'transactions.csv' });
    a.click();
  };
  const total = (items || []).filter((p) => p.status === 'approved').reduce((s, p) => s + Number(p.amount || 0), 0);

  return (
    <div className="stack">
      <div className="row">
        <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 'auto' }}>
          <option value="">Tous les statuts</option><option value="approved">Payés</option><option value="pending">En attente</option><option value="declined">Refusés</option><option value="canceled">Annulés</option><option value="anomalie">À vérifier</option>
        </select>
        <span className="muted small">Total encaissé (liste affichée) : <strong>{total.toLocaleString('fr-FR')} FCFA</strong></span>
        <span className="spacer" />
        <button className="btn btn-sm" onClick={csv} disabled={!items?.length}>Exporter (CSV)</button>
      </div>
      <div className="card table-wrap">
        {!items ? <p className="muted">Chargement…</p> : items.length === 0 ? <p className="muted">Aucune transaction.</p> : (
          <table>
            <thead><tr><th>Date</th><th>Client</th><th>Formule</th><th>Montant</th><th>Statut</th><th>Réf. BATHOS Pay</th></tr></thead>
            <tbody>{items.map((p) => <tr key={p.id}><td>{formatDateTime(p.createdAt)}</td><td>{p.customerName}<div className="muted small">{p.email}</div></td><td>{p.planName}</td><td>{Number(p.amount).toLocaleString('fr-FR')}</td><td>{p.status}</td><td className="small">{p.transactionId || p.id}</td></tr>)}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}
