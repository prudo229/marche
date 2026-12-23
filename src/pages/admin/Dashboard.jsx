import { useCallback, useEffect, useState } from 'react';
import { db, collection, getDocs, limit, orderBy, query } from '../../db';
import { TRIAL_MS } from '../../lib/trial';
import { formatDateTime, toMillis } from '../../lib/dates';
import PayStatus from '../../components/PayStatus';
import Loading from '../../components/Loading';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';

const rows = async (q) => (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
const num = (n) => n.toLocaleString('fr-FR');

export default function Dashboard() {
  const { user } = useAuth();
  const [s, setS] = useState(null);
  const [errors, setErrors] = useState([]);
  const [sync, setSync] = useState(null); // null : en cours, true : fait, false : serveur absent

  const load = useCallback(async () => {
    // Chaque bloc est lu séparément : si l'un échoue, les autres s'affichent quand même.
    const names = ['inscrits', 'paiements'];
    const res = await Promise.allSettled([
      rows(collection(db, 'users')),
      rows(query(collection(db, 'payments'), orderBy('createdAt', 'desc'), limit(5000))),
    ]);
    setErrors(res.flatMap((r, i) => (r.status === 'rejected' ? [`${names[i]} : ${r.reason.message}`] : [])));
    const [users, payments] = res.map((r) => (r.status === 'fulfilled' ? r.value : null));
    const now = Date.now();
    const paid = payments?.filter((p) => p.status === 'approved');
    const isPaid = (u) => toMillis(u.subscription?.accessUntil) > now;
    const count = (list, fn) => (list ? num(fn ? list.filter(fn).length : list.length) : '—');
    setS({
      tiles: [
        ['Clients inscrits', count(users)],
        ['Abonnés payants actifs', count(users, isPaid)],
        ['En mois gratuit', count(users, (u) => !isPaid(u) && toMillis(u.createdAt) + TRIAL_MS > now)],
        ['Revenus encaissés', paid ? `${num(paid.reduce((a, p) => a + Number(p.amount || 0), 0))} FCFA` : '—'],
        ['Paiements validés', count(paid)],
      ],
      recent: (payments || []).slice(0, 8),
    });
  }, []);

  // Affiche aussitôt les chiffres, puis retire les comptes supprimés dans Firebase et recompte.
  const refresh = useCallback(async () => {
    setSync(null);
    await load();
    try {
      let removed = 0;
      for (let i = 0; i < 40; i++) {
        const r = await api('admin/comptes', {}, { user });
        removed += r.removed;
        if (!r.more) break;
      }
      if (removed) await load();
      setSync(true);
    } catch {
      setSync(false);
    }
  }, [load, user]);
  useEffect(() => { refresh(); }, [refresh]);

  if (!s) return <Loading label="Chargement des statistiques…" />;
  return (
    <div className="stack">
      {errors.length > 0 && <div className="alert alert-error">Certaines statistiques n'ont pas pu être lues : {errors.join(' ; ')}<br /><span className="small">Si le message parle de « permissions », publiez les règles Firestore du dépôt.</span></div>}
      {sync === false && <div className="alert alert-warn">Les comptes supprimés n'ont pas pu être vérifiés : le nombre de clients peut être trop élevé. Touchez « Actualiser ».</div>}
      <div className="row"><details className="faq" style={{ flex: 1 }}>
        <summary>Comment lire ce tableau de bord ?</summary>
        <p><strong>Clients inscrits</strong> : comptes confirmés et toujours présents dans Firebase, sans les administrateurs. <strong>Abonnés payants actifs</strong> : clients dont le paiement est encore valable. <strong>En mois gratuit</strong> : clients inscrits depuis moins de 30 jours sans paiement. <strong>Revenus</strong> : total des paiements validés par BATHOS Pay.</p>
      </details><button className="btn btn-sm" disabled={sync === null} onClick={refresh}>{sync === null ? 'Vérification…' : 'Actualiser'}</button></div>
      <div className="stats">{s.tiles.map(([l, v]) => <div className="card stat" key={l}><div className="v">{v}</div><div className="l">{l}</div></div>)}</div>
      <div className="card table-wrap">
        <h3>Dernières transactions</h3>
        {s.recent.length === 0 ? <p className="muted small">Aucune transaction.</p> : (
          <table className="cards">
            <thead><tr><th>Date</th><th>Client</th><th>Formule</th><th>Montant</th><th>Statut</th></tr></thead>
            <tbody>{s.recent.map((p) => <tr key={p.id}><td data-l="Date">{formatDateTime(p.createdAt)}</td><td data-l="Client"><div>{p.customerName}<div className="muted small">{p.email}</div></div></td><td data-l="Formule">{p.planName}</td><td data-l="Montant">{num(Number(p.amount))} FCFA</td><td data-l="Statut"><PayStatus status={p.status} /></td></tr>)}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}
