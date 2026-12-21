import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import MarketCard from '../../components/MarketCard';

export default function Followed() {
  const { profile, subscription } = useAuth();
  const { markets } = useData();
  const list = markets.filter((m) => profile?.followedMarkets?.includes(m.id));
  return (
    <div className="stack">
      {!subscription.active && list.length > 0 && (
        <div className="alert alert-warn">Vous suivez {list.length} marché(s), mais les rappels ne sont envoyés qu'aux abonnés. <Link to="/compte/abonnement">Activer les rappels</Link></div>
      )}
      {list.length === 0 ? (
        <div className="card center"><p>Vous ne suivez encore aucun marché.</p><Link className="btn btn-primary" to="/marches">Choisir mes marchés</Link></div>
      ) : (
        <div className="grid grid-3">{list.map((m) => <MarketCard key={m.id} market={m} />)}</div>
      )}
    </div>
  );
}
