const STATUS = { approved: ['badge-ok', 'Payé'], pending: ['badge-warn', 'En attente'], declined: ['badge-danger', 'Refusé'], canceled: ['badge-danger', 'Annulé'], refunded: ['', 'Remboursé'], anomalie: ['badge-danger', 'À vérifier'] };
export const payLabel = (s) => STATUS[s]?.[1] || s || '';
export default function PayStatus({ status }) {
  return <span className={`badge ${STATUS[status]?.[0] || ''}`}>{payLabel(status)}</span>;
}
