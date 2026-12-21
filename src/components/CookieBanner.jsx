import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getConsent, setConsent } from '../lib/consent';

// Bandeau de consentement : seule la mesure d'audience est optionnelle.
export default function CookieBanner() {
  const [open, setOpen] = useState(getConsent() === null);
  useEffect(() => {
    const h = () => setOpen(true);
    window.addEventListener('jdm-open-consent', h);
    return () => window.removeEventListener('jdm-open-consent', h);
  }, []);
  if (!open) return null;
  const choose = (v) => { setConsent(v); setOpen(false); };
  return (
    <div role="dialog" aria-label="Cookies et mesure d'audience" className="card" style={{ position: 'fixed', left: '.75rem', right: '.75rem', bottom: '.75rem', zIndex: 80, maxWidth: 620, margin: '0 auto', padding: '.8rem 1rem' }}>
      <p className="small" style={{ margin: '0 0 .6rem' }}>
        🍪 <strong>Aucun cookie publicitaire.</strong> Acceptez-vous une mesure d'audience anonyme ? <Link to="/confidentialite">En savoir plus</Link>
      </p>
      <div className="row">
        <button className="btn btn-primary btn-sm" onClick={() => choose(true)}>Accepter</button>
        <button className="btn btn-sm" onClick={() => choose(false)}>Refuser</button>
      </div>
    </div>
  );
}
