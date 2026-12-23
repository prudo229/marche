import { Link } from 'react-router-dom';
import Countdown from './Countdown';
import FollowButton from './FollowButton';
import { beninInstant, formatDate, nextDate, relativeDayLabel } from '../lib/dates';
import { smallPhoto } from '../lib/asset';

export default function MarketCard({ market }) {
  const next = nextDate(market);
  return (
    <article className="card market-card">
      <Link to={`/marches/${market.id}`} className="photo" aria-label={market.name}>
        {market.photo && <img src={smallPhoto(market.photo)} alt={`Marché : ${market.name}`} loading="lazy" decoding="async" />}
        <span className="badge">📍 {market.department}</span>
      </Link>
      <div className="body">
        <h3><Link to={`/marches/${market.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>{market.name}</Link></h3>
        <div className="loc">{market.locality}</div>
        <div className="next-box">
          {next ? (
            <>
              <div className="small next-date"><strong>{relativeDayLabel(next.date)}</strong> <span className="muted">{formatDate(next.date, { withYear: false })}</span></div>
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
