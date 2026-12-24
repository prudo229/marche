import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { currentSub, disablePush, enablePush, pushPermission, pushSupported } from '../lib/push';

// Interrupteur « notifications sur ce téléphone », même application fermée.
export default function PushSwitch() {
  const { user } = useAuth();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    const read = () => currentSub().then((s) => setOn(!!s && pushPermission() === 'granted')).catch(() => {});
    read();
    window.addEventListener('push-change', read);
    return () => window.removeEventListener('push-change', read);
  }, []);
  const toggle = async () => {
    setBusy(true);
    setErr('');
    try {
      await (on ? disablePush(user.uid) : enablePush(user.uid));
      setOn(!on);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`card email-optin ${on ? 'on' : ''}`}>
      <div className="row" style={{ alignItems: 'center' }}>
        <span style={{ fontSize: '2rem' }} aria-hidden="true">🔔</span>
        <div style={{ flex: 1 }}>
          <strong>Notifications sur ce téléphone</strong>
          <div className="small muted">
            {on ? "Activées : les alertes arrivent même quand l'application est fermée." : pushSupported() ? "Soyez prévenu directement sur l'écran, comme pour un nouveau message." : "Sur iPhone, installez d'abord l'application sur l'écran d'accueil, puis revenez ici."}
          </div>
        </div>
        <label className="switch"><input type="checkbox" checked={on} disabled={busy || !pushSupported()} onChange={toggle} aria-label="Notifications sur ce téléphone" /><span /></label>
      </div>
      {on && (
        <details className="small" style={{ marginTop: '.8rem' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Rien ne s'affiche sur votre téléphone ?</summary>
          <ol style={{ margin: '.6rem 0 0', paddingLeft: '1.2rem', lineHeight: 1.6 }}>
            <li>Éteignez puis rallumez l'interrupteur ci-dessus : le message « Notifications activées » doit apparaître en haut de l'écran.</li>
            <li>S'il n'apparaît pas : Paramètres du téléphone › Applications › votre navigateur (Chrome, Samsung Internet…) ou MarketDay › Notifications › Autoriser.</li>
            <li>S'il apparaît, mais que les rappels manquent : même écran › Batterie › « Sans restriction », et désactivez l'économie d'énergie la nuit.</li>
          </ol>
        </details>
      )}
      {err && <p className="small" role="alert" style={{ color: 'var(--danger)', margin: '.6rem 0 0' }}>{err}</p>}
    </div>
  );
}
