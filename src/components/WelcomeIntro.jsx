import { useEffect, useState } from 'react';
import { asset } from '../lib/asset';

// Animation 3D de bienvenue, une seule fois par appareil.
// Le site se charge en dessous : l'accès aux informations n'est pas retardé.
export default function WelcomeIntro() {
  const [show, setShow] = useState(() => !localStorage.getItem('jdm-intro-seen'));
  useEffect(() => {
    if (!show) return;
    localStorage.setItem('jdm-intro-seen', '1');
    const t = setTimeout(() => setShow(false), 2300);
    return () => clearTimeout(t);
  }, [show]);
  if (!show) return null;
  return (
    <div className="intro" onClick={() => setShow(false)} role="presentation">
      <div className="center">
        <div className="intro-cube-scene" aria-hidden="true">
          <div className="intro-cube">
            <div className="f1">Dantokpa</div>
            <div className="f2">Ouando</div>
            <div className="f3">Glazoué</div>
            <div className="f4">Comè</div>
            <div className="f5"><img src={asset('logo-mark.svg')} alt="" width="90" /></div>
            <div className="f6">Savè</div>
          </div>
        </div>
        <h1 className="display" style={{ fontSize: 'clamp(2rem,7vw,3.4rem)', margin: 0, textShadow: '3px 4px 0 rgba(0,0,0,.25)' }}>MarketDay</h1>
        <p style={{ opacity: 0.9 }}>Les jours de marché du Bénin, au bon moment.</p>
        <button className="btn btn-accent btn-sm" onClick={() => setShow(false)}>Entrer</button>
      </div>
    </div>
  );
}
