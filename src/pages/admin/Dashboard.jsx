import { useEffect, useState } from 'react';
import { collection, documentId, getAggregateFromServer, getCountFromServer, getDocs, limit, orderBy, query, sum, Timestamp, where } from 'firebase/firestore';
import { db } from '../../firebase';
import BarChart from '../../components/BarChart';
import { TRIAL_MS } from '../../lib/trial';
import { addDays, beninDateStr, formatDateTime } from '../../lib/dates';

export default function Dashboard() {
  const [s, setS] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const now = Timestamp.now();
        const today = beninDateStr();
        const start = addDays(today, -29);
        const trial = await getCountFromServer(query(collection(db, 'users'), where('createdAt', '>', Timestamp.fromMillis(Date.now() - TRIAL_MS)))).catch(() => null);
        const [users, active, subscribers, revenue, payCount, visitsSnap, recent] = await Promise.all([
          getCountFromServer(collection(db, 'users')),
          getCountFromServer(query(collection(db, 'users'), where('subscription.accessUntil', '>', now))),
          getCountFromServer(query(collection(db, 'users'), where('subscription.firstPaidAt', '!=', null))),
          getAggregateFromServer(query(collection(db, 'payments'), where('status', '==', 'approved')), { total: sum('amount') }),
          getCountFromServer(query(collection(db, 'payments'), where('status', '==', 'approved'))),
          getDocs(query(collection(db, 'stats'), where(documentId(), '>=', start), where(documentId(), '<=', today))),
          getDocs(query(collection(db, 'payments'), orderBy('createdAt', 'desc'), limit(8))),
        ]);
        const visits = Object.fromEntries(visitsSnap.docs.map((d) => [d.id, d.data().visits || 0]));
        const pageviews30 = visitsSnap.docs.reduce((s, d) => s + (d.data().pageviews || 0), 0);
        const series = Array.from({ length: 30 }, (_, i) => {
          const ds = addDays(start, i);
          return { label: ds.slice(8, 10) + '/' + ds.slice(5, 7), value: visits[ds] || 0 };
        });
        setS({
          users: users.data().count,
          trial: trial ? trial.data().count : 0,
          active: active.data().count,
          subscribers: subscribers.data().count,
          revenue: revenue.data().total || 0,
          payCount: payCount.data().count,
          visitsToday: visits[today] || 0,
          visits30: series.reduce((a, b) => a + b.value, 0),
          pageviews30,
          series,
          recent: recent.docs.map((d) => ({ id: d.id, ...d.data() })),
        });
      } catch (e) {
        setErr(e.message);
      }
    })();
  }, []);

  if (err) return <div className="alert alert-error">Impossible de charger les statistiques : {err}<br /><span className="small">Vérifiez que les règles Firestore du dépôt sont bien déployées.</span></div>;
  if (!s) return <p className="muted">Chargement des statistiques…</p>;
  const tiles = [
    ['Inscrits', s.users],
    ['Abonnés payants actifs', s.active],
    ['En mois gratuit', s.trial],
    ['Clients ayant déjà payé', s.subscribers],
    ['Revenus encaissés', `${s.revenue.toLocaleString('fr-FR')} FCFA`],
    ['Paiements validés', s.payCount],
    ["Visites aujourd'hui", s.visitsToday],
    ['Visites (30 jours)', s.visits30],
    ['Pages vues (30 jours)', s.pageviews30],
  ];
  return (
    <div className="stack">
      <div className="stats">
        {tiles.map(([l, v]) => <div className="card stat" key={l}><div className="v">{typeof v === 'number' ? v.toLocaleString('fr-FR') : v}</div><div className="l">{l}</div></div>)}
      </div>
      <div className="card"><BarChart data={s.series} label="Visites par jour (30 derniers jours)" /><p className="hint">Mesure anonyme, comptée uniquement pour les visiteurs ayant accepté la mesure d'audience.</p></div>
      <div className="card table-wrap">
        <h3>Dernières transactions</h3>
        {s.recent.length === 0 ? <p className="muted small">Aucune transaction.</p> : (
          <table>
            <thead><tr><th>Date</th><th>Client</th><th>Formule</th><th>Montant</th><th>Statut</th></tr></thead>
            <tbody>{s.recent.map((p) => <tr key={p.id}><td>{formatDateTime(p.createdAt)}</td><td>{p.customerName}<div className="muted small">{p.email}</div></td><td>{p.planName}</td><td>{Number(p.amount).toLocaleString('fr-FR')} FCFA</td><td>{p.status}</td></tr>)}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}
