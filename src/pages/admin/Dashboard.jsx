import { useCallback, useEffect, useState } from 'react';
import { collection, documentId, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../firebase';
import BarChart from '../../components/BarChart';
import { TRIAL_MS } from '../../lib/trial';
import { addDays, beninDateStr, formatDateTime, toMillis } from '../../lib/dates';

const rows = async (q) => (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
const num = (n) => n.toLocaleString('fr-FR');

export default function Dashboard() {
  const [s, setS] = useState(null);
  const [errors, setErrors] = useState([]);
  const [sync, setSync] = useState(null); // null : en cours, true : fait, false : serveur absent

  const load = useCallback(async () => {
    const today = beninDateStr();
    const start = addDays(today, -29);
    // Chaque bloc est lu séparément : si l'un échoue, les autres s'affichent quand même.
    const names = ['inscrits', 'paiements', 'visites'];
    const res = await Promise.allSettled([
      rows(collection(db, 'users')),
      rows(query(collection(db, 'payments'), orderBy('createdAt', 'desc'), limit(5000))),
      rows(query(collection(db, 'stats'), where(documentId(), '>=', start), where(documentId(), '<=', today))),
    ]);
    setErrors(res.flatMap((r, i) => (r.status === 'rejected' ? [`${names[i]} : ${r.reason.message}`] : [])));
    const [users, payments, stats] = res.map((r) => (r.status === 'fulfilled' ? r.value : null));
    const now = Date.now();
    const paid = payments?.filter((p) => p.status === 'approved');
    const visits = Object.fromEntries((stats || []).map((d) => [d.id, d.visits || 0]));
    const isPaid = (u) => toMillis(u.subscription?.accessUntil) > now;
    const count = (list, fn) => (list ? num(fn ? list.filter(fn).length : list.length) : '—');
    setS({
      tiles: [
        ['Clients inscrits', count(users)],
        ['Abonnés payants actifs', count(users, isPaid)],
        ['En mois gratuit', count(users, (u) => !isPaid(u) && toMillis(u.createdAt) + TRIAL_MS > now)],
        ['Revenus encaissés', paid ? `${num(paid.reduce((a, p) => a + Number(p.amount || 0), 0))} FCFA` : '—'],
        ['Paiements validés', count(paid)],
        ["Visites aujourd'hui", stats ? num(visits[today] || 0) : '—'],
        ['Visites (30 jours)', stats ? num(Object.values(visits).reduce((a, b) => a + b, 0)) : '—'],
        ['Pages vues (30 jours)', stats ? num(stats.reduce((a, d) => a + (d.pageviews || 0), 0)) : '—'],
      ],
      series: Array.from({ length: 30 }, (_, i) => { const ds = addDays(start, i); return { label: `${ds.slice(8, 10)}/${ds.slice(5, 7)}`, value: visits[ds] || 0 }; }),
      recent: (payments || []).slice(0, 8),
    });
  }, []);

  useEffect(() => {
    load();
    // Retire d'abord les profils dont le compte a été supprimé dans Firebase, puis recompte.
    httpsCallable(functions, 'syncAccounts')().then(({ data }) => { setSync(true); if (data.removed) load(); }).catch(() => setSync(false));
  }, [load]);

  if (!s) return <p className="muted">Chargement des statistiques…</p>;
  return (
    <div className="stack">
      {errors.length > 0 && <div className="alert alert-error">Certaines statistiques n'ont pas pu être lues : {errors.join(' ; ')}<br /><span className="small">Si le message parle de « permissions », publiez les règles Firestore du dépôt.</span></div>}
      {sync === false && <div className="alert alert-warn">Le serveur MarketDay ne répond pas : les comptes supprimés dans Firebase restent comptés ici, et les e-mails, notifications et paiements ne partent pas. La mise en service est décrite dans le README.</div>}
      <div className="row"><details className="faq" style={{ flex: 1 }}>
        <summary>Comment lire ce tableau de bord ?</summary>
        <p><strong>Clients inscrits</strong> : comptes confirmés, sans les administrateurs. <strong>Abonnés payants actifs</strong> : clients dont le paiement est encore valable. <strong>En mois gratuit</strong> : clients inscrits depuis moins de 30 jours sans paiement. <strong>Revenus</strong> : total des paiements validés par FedaPay. <strong>Visites</strong> : visiteurs ayant accepté la mesure d'audience ; les autres ne sont pas comptés.</p>
      </details><button className="btn btn-sm" onClick={load}>Actualiser</button></div>
      <div className="stats">{s.tiles.map(([l, v]) => <div className="card stat" key={l}><div className="v">{v}</div><div className="l">{l}</div></div>)}</div>
      <div className="card"><BarChart data={s.series} label="Visites par jour (30 derniers jours)" /></div>
      <div className="card table-wrap">
        <h3>Dernières transactions</h3>
        {s.recent.length === 0 ? <p className="muted small">Aucune transaction.</p> : (
          <table>
            <thead><tr><th>Date</th><th>Client</th><th>Formule</th><th>Montant</th><th>Statut</th></tr></thead>
            <tbody>{s.recent.map((p) => <tr key={p.id}><td>{formatDateTime(p.createdAt)}</td><td>{p.customerName}<div className="muted small">{p.email}</div></td><td>{p.planName}</td><td>{num(Number(p.amount))} FCFA</td><td>{p.status}</td></tr>)}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}
