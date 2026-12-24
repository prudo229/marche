import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import MarketCard from '../components/MarketCard';
import MarketMap from '../components/LazyMap';
import { LoadingCards } from '../components/Loading';
import { useData } from '../context/DataContext';
import { searchMarkets } from '../lib/search';
import { PAGES } from '../lib/pageMeta';
import { usePageMeta } from '../lib/usePageMeta';


export default function Markets() {
  const { markets, loadingMarkets, fallback } = useData();
  usePageMeta(PAGES['/marches']);
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const [view, setView] = useState('liste');
  const [dept, setDept] = useState('');

  const departments = useMemo(() => [...new Set(markets.map((m) => m.department))].sort(), [markets]);
  const results = useMemo(() => {
    const r = searchMarkets(markets, q);
    return dept ? r.filter((m) => m.department === dept) : r;
  }, [markets, q, dept]);

  // Groupement par localité (département)
  const groups = useMemo(() => {
    const g = {};
    results.forEach((m) => (g[m.department] ||= []).push(m));
    return Object.entries(g).sort(([a], [b]) => a.localeCompare(b));
  }, [results]);

  const setQ = (v) => setParams(v ? { q: v } : {}, { replace: true });

  return (
    <div className="container">
      <div className="page-head">
        <div className="eyebrow">Marchés</div>
        <h1 style={{ fontSize: 'clamp(2rem,5vw,3rem)' }}>Trouvez votre marché</h1>
        <div className="searchbar" role="search">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom du marché ou ville…" aria-label="Rechercher" />
          {q && <button className="btn btn-ghost btn-sm" onClick={() => setQ('')} aria-label="Effacer">✕</button>}
        </div>
        <div className="row" style={{ marginTop: '1rem' }}>
          <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Département" style={{ width: 'auto' }}>
            <option value="">Tous les départements</option>
            {departments.map((d) => <option key={d}>{d}</option>)}
          </select>
          <span className="spacer" />
          <div className="row" role="group" aria-label="Affichage">
            <button className={`chip ${view === 'liste' ? 'on' : ''}`} onClick={() => setView('liste')}>Liste</button>
            <button className={`chip ${view === 'carte' ? 'on' : ''}`} onClick={() => setView('carte')}>Carte</button>
          </div>
        </div>
        {fallback && (
          <p className="hint" style={{ marginTop: '1rem' }}>Calendrier initial issu de nos relevés ; il est mis à jour par l'équipe au fil des vérifications.</p>
        )}
      </div>

      {loadingMarkets && <LoadingCards n={6} />}
      {!loadingMarkets && results.length === 0 && (
        <div className="card center" style={{ margin: '2rem 0' }}>
          <p>Aucun marché ne correspond{q ? ` à « ${q} »` : ''}.</p>
          <button className="btn btn-sm" onClick={() => { setQ(''); setDept(''); }}>Tout afficher</button>
        </div>
      )}

      {view === 'carte' ? (
        <div style={{ paddingBottom: '3rem' }}>
          <MarketMap markets={results} height={520} />
          <p className="hint">Les positions marquées « approximative » correspondent au centre de la localité.</p>
        </div>
      ) : (
        <div className="market-groups">{groups.map(([d, list]) => (
          <section key={d} style={{ '--n2': Math.min(list.length, 2), '--n3': Math.min(list.length, 3) }}>
            <h2 style={{ fontSize: '1.5rem' }}>{d} <span className="muted small">· {list.length} marché{list.length > 1 ? 's' : ''}</span></h2>
            <div className="group-cards">{list.map((m) => <MarketCard key={m.id} market={m} />)}</div>
          </section>
        ))}</div>
      )}
    </div>
  );
}
