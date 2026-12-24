import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { db, doc, getDoc, updateDoc } from '../../db';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { DEFAULT_PREFS } from '../../lib/contact';
import PushSwitch from '../../components/PushSwitch';
import { DEFAULT_MARKET_ALERTS, alertLabel } from '../../lib/alerts';
import { isDaily } from '../../lib/dates';

export default function NotificationPrefs() {
  const { user, profile, subscription } = useAuth();
  const { markets } = useData();
  const [p, setP] = useState(DEFAULT_PREFS);
  const [alerts, setAlerts] = useState(DEFAULT_MARKET_ALERTS);
  const [msg, setMsg] = useState(null);
  useEffect(() => { if (profile?.notificationPrefs) setP({ ...DEFAULT_PREFS, ...profile.notificationPrefs }); }, [profile]);
  useEffect(() => {
    getDoc(doc(db, 'settings', 'notifications')).then((d) => d.exists() && d.data().marketAlerts && setAlerts(d.data().marketAlerts)).catch(() => {});
  }, []);
  const active = alerts.filter((a) => a.enabled);
  const chosen = p.alerts || active.map((a) => a.key);
  const toggle = (k) => setP({ ...p, [k]: !p[k] });
  const toggleAlert = (k) => setP({ ...p, alerts: chosen.includes(k) ? chosen.filter((x) => x !== k) : [...chosen, k] });
  const save = async (next = p) => {
    const { inapp, push = true, email, marketReminders, expiryReminders, alerts: keys } = next;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        // Champ par champ : « phone », tenu à jour par l'interrupteur du téléphone, garde sa valeur.
        'notificationPrefs.inapp': inapp, 'notificationPrefs.push': push, 'notificationPrefs.email': email,
        'notificationPrefs.marketReminders': marketReminders, 'notificationPrefs.expiryReminders': expiryReminders,
        ...(keys ? { 'notificationPrefs.alerts': keys } : {}),
      });
    } catch {
      return setMsg({ t: 'error', m: "L'enregistrement a échoué. Réessayez." });
    }
    setMsg({ t: 'ok', m: 'Préférences enregistrées.' });
    setTimeout(() => setMsg(null), 2500);
  };
  const followed = markets.filter((m) => profile?.followedMarkets?.includes(m.id));

  return (
    <div className="stack" style={{ maxWidth: 640 }}>
      {msg && <div className={`alert alert-${msg.t}`} role="status">{msg.m}</div>}
      {!subscription.active && <div className="alert alert-warn small">Les alertes de marché sont réservées aux abonnés. <Link to="/compte/abonnement">S'abonner</Link></div>}

      <PushSwitch />
      <div className={`card email-optin ${p.email ? 'on' : ''}`}>
        <div className="row" style={{ alignItems: 'center' }}>
          <span style={{ fontSize: '2rem' }} aria-hidden="true">📧</span>
          <div style={{ flex: 1 }}>
            <strong>Alertes par e-mail</strong>
            <div className="small muted">{p.email ? `Activées sur ${user.email} : les mêmes rappels que sur votre téléphone.` : 'Désactivées : activez-les pour être prévenu par e-mail.'}</div>
          </div>
          <label className="switch">
            <input type="checkbox" checked={!!p.email} onChange={() => { const n = { ...p, email: !p.email, marketReminders: true }; setP(n); save(n); }} aria-label="Recevoir les alertes par e-mail" />
            <span />
          </label>
        </div>
      </div>

      <div className="card">
        <h3>Quand être prévenu ?</h3>
        <p className="hint">Pour chaque marché que vous suivez, avant son heure d'ouverture.</p>
        {active.map((a) => (
          <label className="checkbox" key={a.key}><input type="checkbox" checked={chosen.includes(a.key)} onChange={() => toggleAlert(a.key)} /> {alertLabel(a.minutesBefore)}</label>
        ))}
        <label className="checkbox"><input type="checkbox" checked={p.expiryReminders} onChange={() => toggle('expiryReminders')} /> Me prévenir avant la fin de mon abonnement</label>

        <h4 style={{ marginTop: '1.2rem' }}>Dans l'application</h4>
        <label className="checkbox"><input type="checkbox" checked={p.inapp} onChange={() => toggle('inapp')} /> Afficher aussi les alertes sous la cloche 🔔</label>

        <h4 style={{ marginTop: '1.2rem' }}>Marchés concernés ({followed.length})</h4>
        {followed.length ? (
          <p className="small">{followed.map((m) => (isDaily(m) ? `${m.name} (ouvert tous les jours : pas de rappel)` : m.name)).join(' · ')} — <Link to="/marches">modifier</Link></p>
        ) : (
          <p className="small">Vous ne suivez aucun marché : touchez ★ sur un marché pour recevoir ses alertes. <Link to="/marches">Choisir mes marchés</Link></p>
        )}
        <button className="btn btn-primary" onClick={() => save({ ...p, alerts: chosen, marketReminders: true })}>Enregistrer</button>
      </div>
    </div>
  );
}
