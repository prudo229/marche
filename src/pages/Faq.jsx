import { FAQ } from '../lib/faq';

export default function Faq() {
  return (
    <div className="container" style={{ maxWidth: 820, paddingBottom: '4rem' }}>
      <div className="page-head">
        <div className="eyebrow">FAQ</div>
        <h1 style={{ fontSize: 'clamp(2rem,5vw,3rem)' }}>Questions fréquentes</h1>
      </div>
      {FAQ.map(([q, a]) => <details className="faq" key={q}><summary>{q}</summary><p>{a}</p></details>)}
    </div>
  );
}
