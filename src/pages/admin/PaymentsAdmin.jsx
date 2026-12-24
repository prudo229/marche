import { useEffect, useState } from 'react';
import { db, collection, getDocs, limit, orderBy, query, where } from '../../db';
import PayStatus, { payLabel } from '../../components/PayStatus';
import { authError } from '../../lib/authErrors';
import { downloadCsv } from '../../lib/csv';
import { formatDateTime } from '../../lib/dates';

export default function PaymentsAdmin() {
  const [status, setStatus] = useState('');
  const [items, setItems] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    const base = collection(db, 'payments');
    const q = status ? query(base, where('status', '==', status), orderBy('createdAt', 'desc'), limit(300)) : query(base, orderBy('createdAt', 'desc'), limit(300));
    getDocs(q).then((s) => { setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }))); setErr(''); }).catch((e) => setErr(authError(e)));
  }, [status]);

  const csv = () => downloadCsv('transactions.csv', [['date', 'client', 'email', 'formule', 'montant_fcfa', 'statut', 'transaction_bathos']].concat(
    items.map((p) => [formatDateTime(p.createdAt), p.customerName, p.email, p.planName, Number(p.amount), payLabel(p.status), p.transactionId || p.id])
  ));
  const total = (items || []).filter((p) => p.status === 'approved').reduce((s, p) => s + Number(p.amount || 0), 0);

  return (
    <div className="stack">
      <div className="row">
        <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 'auto' }}>
          <option value="">Tous les statuts</option><option value="approved">Payés</option><option value="pending">En attente</option><option value="declined">Refusés</option><option value="canceled">Annulés</option><option value="refunded">Remboursés</option><option value="anomalie">À vérifier</option>
        </select>
        <span className="muted small">Total encaissé (liste affichée) : <strong>{total.toLocaleString('fr-FR')} FCFA</strong></span>
        <span className="spacer" />
        <button className="btn btn-sm" onClick={csv} disabled={!items?.length}>Exporter (CSV)</button>
      </div>
      <div className="card table-wrap">
        {err ? <div className="alert alert-error" role="alert">Transactions non lues : {err}</div> : !items ? <p className="muted">Chargement…</p> : items.length === 0 ? <p className="muted">Aucune transaction.</p> : (
          <table className="cards">
            <thead><tr><th>Date</th><th>Client</th><th>Formule</th><th>Montant</th><th>Statut</th><th>Réf. BATHOS Pay</th></tr></thead>
            <tbody>{items.map((p) => <tr key={p.id}><td data-l="Date">{formatDateTime(p.createdAt)}</td><td data-l="Client"><div>{p.customerName}<div className="muted small">{p.email}</div></div></td><td data-l="Formule">{p.planName}</td><td data-l="Montant">{Number(p.amount).toLocaleString('fr-FR')} FCFA</td><td data-l="Statut"><PayStatus status={p.status} /></td><td data-l="Référence" className="small">{p.transactionId || p.id}</td></tr>)}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}
