// Emplacement grisé pendant un chargement : la page garde sa forme au lieu de sauter.
export default function Loading({ cards = 0, label = 'Chargement…' }) {
  return (
    <div className="container section" role="status" aria-label={label}>
      <div className="sk" style={{ width: '45%', height: 34 }} />
      <div className="sk" style={{ width: '75%', height: 16, marginTop: 18 }} />
      <div className="sk" style={{ width: '60%', height: 16, marginTop: 10 }} />
      {cards > 0 && <LoadingCards n={cards} />}
    </div>
  );
}
export function LoadingCards({ n = 3 }) {
  return <div className="grid grid-3" style={{ marginTop: '1.5rem' }}>{Array.from({ length: n }, (_, i) => <div key={i} className="sk" style={{ height: 320, borderRadius: 20 }} />)}</div>;
}
