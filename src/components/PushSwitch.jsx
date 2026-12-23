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
      {err && <p className="small" role="alert" style={{ color: 'var(--danger)', margin: '.6rem 0 0' }}>{err}</p>}
    </div>
  );
}
