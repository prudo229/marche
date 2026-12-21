import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '../../firebase';
import { useData } from '../../context/DataContext';
import Modal from '../../components/Modal';
import { formatDateTime, toMillis } from '../../lib/dates';
import { normalize } from '../../lib/search';
import { TRIAL_MS } from '../../lib/trial';

// Vue en lecture seule : qui a payé, combien, et l'état de chaque abonnement.
// L'administrateur ne peut ni modifier les comptes clients ni gérer leurs mots de passe.
function statusOf(u, now) {
  const paidUntil = toMillis(u.subscription?.accessUntil || u.subscription?.expiresAt);
  const trialEnd = toMillis(u.createdAt) + TRIAL_MS;
  if (paidUntil > now) return { key: 'payant', label: 'Abonné payant', cls: 'badge-ok', until: paidUntil };
  if (trialEnd > now) return { key: 'essai', label: 'Mois gratuit', cls: 'badge-warn', until: trialEnd };
  if (paidUntil) return { key: 'expire', label: 'Abonnement expiré', cls: 'badge-danger', until: paidUntil };
  return { key: 'gratuit', label: 'Essai terminé, jamais payé', cls: '', until: trialEnd };
}

export default function SubscribersAdmin() {
  const { plans } = useData();
  const [users, setUsers] = useState(null);
  const [payments, setPayments] = useState([]);
  const [filter, setFilter] = useState('payant');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(null);

  useEffect(() => {
    getDocs(query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(2000))).then((s) => setUsers(s.docs.map((d) => ({ id: d.id, ...d.data() })))).catch(() => setUsers([]));
    getDocs(query(collection(db, 'payments'), where('status', '==', 'approved'), orderBy('createdAt', 'desc'), limit(5000))).then((s) => setPayments(s.docs.map((d) => ({ id: d.id, ...d.data() })))).catch(() => {});
  }, []);

  const now = Date.now();
  const paidBy = useMemo(() => {
    const m = {};
    payments.forEach((p) => {
      const e = (m[p.uid] ||= { total: 0, count: 0, list: [] });
      e.total += Number(p.amount || 0);
      e.count += 1;
      e.list.push(p);
    });
    return m;
  }, [payments]);

  const rows = useMemo(() => {
    if (!users) return [];
    const nq = normalize(q);
    return users
      .map((u) => ({ u, st: statusOf(u, now), paid: paidBy[u.id] || { total: 0, count: 0, list: [] } }))
      .filter((r) => (filter === 'tous' || r.st.key === filter) && (!nq || normalize(`${r.u.firstName} ${r.u.lastName} ${r.u.email} ${r.u.phone}`).includes(nq)));
  }, [users, paidBy, filter, q]); // eslint-disable-line

  if (!users) return <p className="muted">Chargement…</p>;
  const counts = users.reduce((c, u) => ((c[statusOf(u, now).key] = (c[statusOf(u, now).key] || 0) + 1), c), {});
  const totalRevenue = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const planName = (id) => plans.find((p) => p.id === id)?.name || id || '—';

  const csv = () => {
    const lines = [['prenom', 'nom', 'email', 'telephone', 'statut', 'formule', 'valable_jusqu_au', 'nb_paiements', 'total_paye_fcfa']].concat(
      rows.map(({ u, st, paid }) => [u.firstName, u.lastName, u.email, u.phone, st.label, planName(u.subscription?.planId), new Date(st.until).toISOString().slice(0, 10), paid.count, paid.total])
    );
    const blob = new Blob(['\ufeff' + lines.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\n')], { type: 'text/csv;charset=utf-8' });
    Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'abonnes.csv' }).click();
  };

  return (
    <div className="stack">
      <div className="stats">
        <div className="card stat"><div className="v">{counts.payant || 0}</div><div className="l">Abonnés payants actifs</div></div>
        <div className="card stat"><div className="v">{counts.essai || 0}</div><div className="l">En mois gratuit</div></div>
        <div className="card stat"><div className="v">{counts.expire || 0}</div><div className="l">Abonnements expirés</div></div>
        <div className="card stat"><div className="v">{totalRevenue.toLocaleString('fr-FR')}</div><div className="l">FCFA encaissés au total</div></div>
      </div>
      <div className="row">
        <div className="chips" role="group" aria-label="Filtrer" style={{ marginTop: 0 }}>
          {[['payant', 'Abonnés payants'], ['essai', 'Mois gratuit'], ['expire', 'Expirés'], ['gratuit', 'Jamais payé'], ['tous', 'Tous']].map(([k, l]) => (
            <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{l} ({k === 'tous' ? users.length : counts[k] || 0})</button>
          ))}
        </div>
        <span className="spacer" />
        <input className="input" style={{ maxWidth: 260 }} placeholder="Rechercher nom, e-mail…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher un client" />
        <button className="btn btn-sm" onClick={csv} disabled={!rows.length}>Exporter (CSV)</button>
      </div>
      <div className="card table-wrap">
        {rows.length === 0 ? <p className="muted">Aucun client dans cette catégorie.</p> : (
          <table>
            <thead><tr><th>Client</th><th>Statut</th><th>Formule</th><th>Valable jusqu'au</th><th>Paiements</th><th>Total payé</th><th /></tr></thead>
            <tbody>
              {rows.map(({ u, st, paid }) => (
                <tr key={u.id}>
                  <td><strong>{u.firstName} {u.lastName}</strong><div className="muted small">{u.email}{u.phone ? ` · ${u.phone}` : ''}</div></td>
                  <td><span className={`badge ${st.cls}`}>{st.label}</span></td>
                  <td>{st.key === 'essai' ? 'Essai' : planName(u.subscription?.planId)}</td>
                  <td>{formatDateTime(st.until)}</td>
                  <td>{paid.count}</td>
                  <td><strong>{paid.total.toLocaleString('fr-FR')} FCFA</strong></td>
                  <td><button className="btn btn-sm" onClick={() => setSel({ u, st, paid })}>Détails</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {sel && (
        <Modal title={`${sel.u.firstName} ${sel.u.lastName}`} onClose={() => setSel(null)}>
          <table className="small"><tbody>
            <tr><th>E-mail</th><td>{sel.u.email}</td></tr>
            <tr><th>Téléphone</th><td>{sel.u.phone || '—'}</td></tr>
            <tr><th>Inscrit le</th><td>{formatDateTime(sel.u.createdAt)}</td></tr>
            <tr><th>Fin du mois gratuit</th><td>{formatDateTime(toMillis(sel.u.createdAt) + TRIAL_MS)}</td></tr>
            <tr><th>Statut</th><td><span className={`badge ${sel.st.cls}`}>{sel.st.label}</span> jusqu'au {formatDateTime(sel.st.until)}</td></tr>
            <tr><th>Total payé</th><td><strong>{sel.paid.total.toLocaleString('fr-FR')} FCFA</strong> en {sel.paid.count} paiement(s)</td></tr>
          </tbody></table>
          <h4 style={{ marginTop: '1rem' }}>Historique des paiements</h4>
          {sel.paid.list.length === 0 ? <p className="muted small">Aucun paiement.</p> : (
            <table className="small">
              <thead><tr><th>Date</th><th>Formule</th><th>Montant</th><th>Réf. FedaPay</th></tr></thead>
              <tbody>{sel.paid.list.map((p) => <tr key={p.id}><td>{formatDateTime(p.approvedAt || p.createdAt)}</td><td>{p.planName}</td><td>{Number(p.amount).toLocaleString('fr-FR')} FCFA</td><td>{p.transactionId}</td></tr>)}</tbody>
            </table>
          )}
        </Modal>
      )}
    </div>
  );
}
