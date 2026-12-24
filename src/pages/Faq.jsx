import { useData } from '../context/DataContext';
import { faq } from '../lib/faq';

export default function Faq() {
  const { minPrice } = useData();
  return (
    <div className="container" style={{ maxWidth: 820, paddingBottom: '4rem' }}>
      <div className="page-head">
        <div className="eyebrow">FAQ</div>
        <h1 style={{ fontSize: 'clamp(2rem,5vw,3rem)' }}>Questions fréquentes</h1>
      </div>
      {faq(minPrice).map(([q, a]) => <details className="faq" key={q}><summary>{q}</summary><p>{a}</p></details>)}
    </div>
  );
}
