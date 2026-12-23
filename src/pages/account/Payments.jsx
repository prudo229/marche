import { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import Modal from '../../components/Modal';
import { formatDateTime } from '../../lib/dates';
import { asset } from '../../lib/asset';

const STATUS = { approved: ['badge-ok', 'Payé'], pending: ['badge-warn', 'En attente'], declined: ['badge-danger', 'Refusé'], canceled: ['badge-danger', 'Annulé'], refunded: ['', 'Remboursé'], anomalie: ['badge-danger', 'À vérifier'] };

export function Receipt({ p }) {
  return (
    <div className="stack" id="receipt">
      <div className="row"><img src={asset('logo-mark.svg')} width="40" alt="" /><strong>MarketDay — Reçu</strong></div>
      <table>
        <tbody>
          <tr><th>N° de reçu</th><td>{p.receiptNumber || p.id}</td></tr>
          <tr><th>Date</th><td>{formatDateTime(p.approvedAt || p.createdAt)}</td></tr>
          <tr><th>Client</th><td>{p.customerName} — {p.email}</td></tr>
          <tr><th>Formule</th><td>{p.planName} ({p.days} jours)</td></tr>
          <tr><th>Montant</th><td><strong>{Number(p.amount).toLocaleString('fr-FR')} FCFA</strong></td></tr>
          <tr><th>Réf. BATHOS Pay</th><td>{p.transactionId || p.id}</td></tr>
          <tr><th>Période couverte</th><td>jusqu'au {formatDateTime(p.periodEnd)}</td></tr>
        </tbody>
      </table>
      <button className="btn btn-sm" onClick={() => window.print()}>Imprimer / PDF</button>
    </div>
  );
}

export default function Payments() {
  const { user } = useAuth();
  const [items, setItems] = useState(null);
  const [receipt, setReceipt] = useState(null);
  useEffect(() => {
    const q = query(collection(db, 'payments'), where('uid', '==', user.uid), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setItems([]));
  }, [user]);
  if (!items) return <p className="muted">Chargement…</p>;
  if (!items.length) return <p className="muted">Aucun paiement pour le moment.</p>;
  return (
    <div className="card table-wrap">
      <table>
        <thead><tr><th>Date</th><th>Formule</th><th>Montant</th><th>Statut</th><th /></tr></thead>
        <tbody>
          {items.map((p) => {
            const [cls, label] = STATUS[p.status] || ['', p.status];
            return (
              <tr key={p.id}>
                <td>{formatDateTime(p.createdAt)}</td>
                <td>{p.planName}</td>
                <td>{Number(p.amount).toLocaleString('fr-FR')} FCFA</td>
                <td><span className={`badge ${cls}`}>{label}</span></td>
                <td>{p.status === 'approved' && <button className="btn btn-sm" onClick={() => setReceipt(p)}>Reçu</button>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {receipt && <Modal title="Reçu de paiement" onClose={() => setReceipt(null)}><Receipt p={receipt} /></Modal>}
    </div>
  );
}
