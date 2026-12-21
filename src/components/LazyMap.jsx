import { lazy, Suspense } from 'react';

const MarketMap = lazy(() => import('./MarketMap'));

// La carte (Leaflet) n'est téléchargée que lorsqu'elle est affichée.
export default function LazyMap(props) {
  return (
    <Suspense fallback={<div className="map" style={{ height: props.height || 420, display: 'grid', placeItems: 'center' }}><span className="muted">Chargement de la carte…</span></div>}>
      <MarketMap {...props} />
    </Suspense>
  );
}
