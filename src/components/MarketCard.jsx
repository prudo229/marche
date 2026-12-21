import { Link } from 'react-router-dom';
import Countdown from './Countdown';
import FollowButton from './FollowButton';
import { beninInstant, formatDate, nextDate, relativeDayLabel } from '../lib/dates';
import { asset } from '../lib/asset';

export default function MarketCard({ market }) {
  const next = nextDate(market);
  return (
    <article className="card market-card">
      <Link to={`/marches/${market.id}`} className="photo" aria-label={market.name}>
        {market.photo && <img src={asset(market.photo)} alt={`Marché : ${market.name}`} loading="lazy" />}
        <span className="badge">📍 {market.department}</span>
      </Link>
      <div className="body">
        <h3><Link to={`/marches/${market.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>{market.name}</Link></h3>
        <div className="loc">{market.locality}</div>
        <div>{(market.tags || []).slice(0, 4).map((t) => <span className="tag" key={t}>{t}</span>)}</div>
        <div className="next-box">
          {next ? (
            <>
              <div className="row small" style={{ marginBottom: '.45rem' }}>
                <strong>{relativeDayLabel(next.date)}</strong>
                <span className="muted">· {formatDate(next.date)}</span>
                <span className={`badge ${next.verified ? 'badge-ok' : 'badge-warn'}`} title={next.verified ? 'Date vérifiée' : 'Date calculée à partir du jour habituel, à confirmer'}>
                  {next.verified ? '✓ confirmée' : '≈ estimée'}
                </span>
              </div>
              <Countdown target={beninInstant(next.date, market.hours || '06:00')} compact />
            </>
          ) : (
            <span className="muted small">Prochaine date à venir — l'équipe la publiera dès qu'elle sera vérifiée.</span>
          )}
        </div>
        <div className="row" style={{ marginTop: '.4rem' }}>
          <Link to={`/marches/${market.id}`} className="btn btn-sm">Détails</Link>
          <FollowButton marketId={market.id} small />
        </div>
      </div>
    </article>
  );
}
