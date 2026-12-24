import { Link } from 'react-router-dom';
import { smallPhoto } from '../lib/asset';
import { marketText } from '../lib/publicMarket';

// Liste illustrée de liens vers les pages publiques des marchés.
export default function MarketLinks({ markets }) {
  return (
    <ul className="market-links">
      {markets.map((m) => {
        const t = marketText(m);
        return <li key={m.id}><Link to={`/marches/${m.id}`} className="card"><img src={smallPhoto(m.photo)} alt="" loading="lazy" decoding="async" /><span><strong>{t.name}</strong><span className="muted small">{t.place}{t.when && <> · {t.when.split(',')[0]}</>}</span></span></Link></li>;
      })}
    </ul>
  );
}
