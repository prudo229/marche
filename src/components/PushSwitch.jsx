import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { currentSub, disablePush, enablePush, pushPermission, pushSupported, testPush } from '../lib/push';

// Interrupteur « notifications sur ce téléphone », même application fermée.
export default function PushSwitch() {
  const { user } = useAuth();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  useEffect(() => { currentSub().then((s) => setOn(!!s && pushPermission() === 'granted')).catch(() => {}); }, []);
  const toggle = async () => {
    setBusy(true);
    setErr('');
    setInfo('');
    try {
      await (on ? disablePush(user.uid) : enablePush(user.uid));
      setOn(!on);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const test = async () => {
    setBusy(true);
    setErr('');
    setInfo('');
    try {
      await testPush(user);
      setInfo('Essai envoyé : la notification arrive dans quelques secondes.');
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
      {on && <button type="button" className="btn btn-sm" style={{ marginTop: '.8rem' }} disabled={busy} onClick={test}>Envoyer un essai</button>}
      {info && <p className="small" role="status" style={{ margin: '.6rem 0 0' }}>{info}</p>}
      {err && <p className="small" role="alert" style={{ color: 'var(--danger)', margin: '.6rem 0 0' }}>{err}</p>}
    </div>
  );
}
