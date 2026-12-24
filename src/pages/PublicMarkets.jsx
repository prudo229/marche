import { Link, useParams } from 'react-router-dom';
import Loading from '../components/Loading';
import MarketLinks from '../components/MarketLinks';
import { useData } from '../context/DataContext';
import { asset } from '../lib/asset';
import { marketMeta, PAGES } from '../lib/pageMeta';
import { ASK, LIST_INTRO, LIST_TITLE, marketText } from '../lib/publicMarket';
import { usePageMeta } from '../lib/usePageMeta';

// Marchés vus sans compte : le rythme est public, la prochaine date et les alertes demandent un compte gratuit.
function Offer({ from, title }) {
  return (
    <div className="card origin">
      <span aria-hidden="true">🗓️</span>
      <div>
        <h2 style={{ fontSize: '1.35rem', margin: '0 0 .3rem' }}>{title}</h2>
        <p>{ASK}</p>
        <div className="row" style={{ marginTop: '1rem' }}>
          <Link to="/inscription" state={{ from }} className="btn btn-primary">Voir la prochaine date</Link>
          <Link to="/connexion" state={{ from }} className="btn">J'ai déjà un compte</Link>
        </div>
      </div>
    </div>
  );
}
export default function PublicMarkets() {
  const { id } = useParams();
  const { markets, loadingMarkets } = useData();
  const m = id && markets.find((x) => x.id === id);
  usePageMeta(!id ? PAGES['/marches'] : m ? marketMeta(m) : loadingMarkets ? null : { title: 'Marché introuvable | MarketDay', description: '', noindex: true });
  if (loadingMarkets) return <Loading />;
  if (!id) return (
    <div className="container" style={{ paddingBottom: '4rem' }}>
      <div className="page-head"><h1 style={{ fontSize: 'clamp(2rem,5vw,3rem)' }}>{LIST_TITLE}</h1><p className="muted">{LIST_INTRO}</p></div>
      <MarketLinks markets={markets} />
      <Offer from="/marches" title="Tu veux connaître les prochaines dates ?" />
    </div>
  );
  if (!m) return <div className="container section center"><h1 className="h2">Marché introuvable</h1><p className="muted">Il a peut-être été retiré du calendrier.</p><Link className="btn btn-primary" to="/marches">Voir tous les marchés</Link></div>;
  const t = marketText(m);
  return (
    <div className="container" style={{ paddingBottom: '4rem' }}>
      <div className="page-head"><Link to="/marches">← Tous les marchés</Link></div>
      <div className="grid grid-2" style={{ alignItems: 'start', gap: '2rem' }}>
        <img fetchPriority="high" src={asset(m.photo)} alt={`${t.name}, ${t.place}`} style={{ borderRadius: 24, width: '100%', aspectRatio: '4/3', objectFit: 'cover', boxShadow: 'var(--shadow)' }} />
        <div className="stack">
          <div className="eyebrow">{t.department} · {t.place}</div>
          <h1 style={{ fontSize: 'clamp(1.8rem,4.4vw,2.6rem)' }}>{t.title}</h1>
          <p>{t.intro}</p>
          {t.about && <p className="muted">{t.about}</p>}
          {t.goods.length > 0 && <p className="small">Tu y trouves : {t.goods.join(', ')}.</p>}
        </div>
      </div>
      <Offer from={`/marches/${m.id}`} title="Quel est le prochain jour ?" />
      <h2 style={{ fontSize: '1.5rem', marginTop: '3rem' }}>Les autres marchés</h2>
      <MarketLinks markets={markets.filter((x) => x.id !== m.id)} />
    </div>
  );
}
