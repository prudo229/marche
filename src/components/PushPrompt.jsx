import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Modal from './Modal';
import { useAuth } from '../context/AuthContext';
import { isStandalone, platform } from '../lib/install';
import { askLater, canAsk, enablePush, enabledHere, preparePush, pushPermission, pushSupported } from '../lib/push';

// Message affiché à tout client connecté dont l'appareil ne reçoit pas encore les notifications.
// Le navigateur n'accepte d'ouvrir sa propre demande qu'après un clic : c'est le rôle du bouton « Autoriser ».
export default function PushPrompt() {
  const { user, profile, isAdmin } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [toast, setToast] = useState('');
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(t);
  }, [toast]);
  const ready = !!user && !isAdmin && !!profile?.onboarded;
  const uid = user?.uid;

  const iosToInstall = platform() === 'ios' && !isStandalone();
  const possible = pushSupported() || iosToInstall;
  useEffect(() => {
    setOpen(false);
    if (!ready || !possible || enabledHere() || !canAsk()) return undefined;
    const t = setTimeout(() => { setOpen(true); preparePush(); }, 1200);
    return () => clearTimeout(t);
  }, [ready, possible, uid]);

  if (toast) return <div className="toast" role="status">{toast}</div>;
  if (!open || !ready || pathname.startsWith('/installer') || pathname.startsWith('/compte/notifications') || pathname.startsWith('/paiement')) return null;
  const close = () => { askLater(); setOpen(false); };
  const allow = async () => {
    setBusy(true);
    setErr('');
    try {
      // Dès l'accord du client, le message quitte l'écran ; l'inscription du téléphone se termine derrière.
      await enablePush(uid, () => { setOpen(false); setToast('✅ Notifications activées'); });
    } catch (e) {
      if (!enabledHere()) setErr(e.message); // accord déjà donné : terminé automatiquement à la prochaine ouverture
    } finally {
      setBusy(false);
    }
  };
  const blocked = pushSupported() && pushPermission() === 'denied';

  return (
    <Modal title="🔔 Activez vos rappels" onClose={close} keepOpen>
      {iosToInstall ? (
        <p>Sur iPhone, les notifications fonctionnent une fois MarketDay ajouté à l'écran d'accueil. Ouvrez ensuite l'application depuis son icône.</p>
      ) : blocked ? (
        <p>Les notifications sont bloquées pour MarketDay. Touchez l'icône à gauche de l'adresse du site, puis « Autorisations » › « Notifications » › « Autoriser », et rechargez la page.</p>
      ) : (
        <p>Autorisez MarketDay à vous envoyer une notification 3 jours, 1 jour et 1 heure avant vos marchés, même quand l'application est fermée.</p>
      )}
      {err && !blocked && <div className="alert alert-error" role="alert">{err}</div>}
      <div className="modal-actions">
        {iosToInstall ? <Link to="/installer" className="btn btn-primary" onClick={close}>Voir comment faire</Link>
          : !blocked && <button className="btn btn-primary" disabled={busy} onClick={allow}>{busy ? 'Touchez « Autoriser »…' : 'Autoriser les notifications'}</button>}
        <button className="btn" disabled={busy} onClick={close}>Plus tard</button>
      </div>
    </Modal>
  );
}
