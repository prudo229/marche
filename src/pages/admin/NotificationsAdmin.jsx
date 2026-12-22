import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { DEFAULT_NOTIFICATION_SETTINGS } from '../../lib/seed';
import { ALERT_CHOICES } from '../../lib/alerts';
import { authError } from '../../lib/authErrors';
import { logAction } from './audit';

export default function NotificationsAdmin() {
  const { user } = useAuth();
  const [s, setS] = useState(null);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    getDoc(doc(db, 'settings', 'notifications')).then((d) => setS(d.exists() ? { ...DEFAULT_NOTIFICATION_SETTINGS, ...d.data() } : DEFAULT_NOTIFICATION_SETTINGS));
  }, []);
  if (!s) return <p className="muted">Chargement…</p>;

  const upd = (list, i, k, v) => setS({ ...s, [list]: s[list].map((r, j) => (j === i ? { ...r, [k]: v } : r)) });
  const save = async () => {
    const { inapp = true, push = true, email = true } = s.channels;
    try {
      await setDoc(doc(db, 'settings', 'notifications'), { marketAlerts: s.marketAlerts, expiryReminders: s.expiryReminders, channels: { inapp, push, email } });
    } catch (e) {
      return setMsg({ t: 'error', m: authError(e) });
    }
    await logAction(user, 'settings.notifications');
    setMsg({ t: 'ok', m: 'Réglages enregistrés. Ils sont appliqués au prochain passage du planificateur (toutes les 5 min).' });
  };

  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      {msg && <div className={`alert alert-${msg.t}`}>{msg.m}</div>}
      <div className="card">
        <h3>Alertes des jours de marché</h3>
        <p className="hint">Envoyées automatiquement aux clients qui suivent le marché, avant son heure d'ouverture (heure du Bénin). Vous n'avez rien à envoyer. Les marchés ouverts tous les jours n'envoient pas d'alerte.</p>
        {s.marketAlerts.map((r, i) => (
          <div className="list-item" key={r.key}>
            <label className="checkbox" style={{ margin: 0, flex: 1 }}><input type="checkbox" checked={r.enabled} onChange={(e) => upd('marketAlerts', i, 'enabled', e.target.checked)} /> Alerte n° {i + 1}</label>
            <select value={r.minutesBefore} onChange={(e) => upd('marketAlerts', i, 'minutesBefore', Number(e.target.value))} style={{ width: 'auto' }}>
              {ALERT_CHOICES.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
            </select>
          </div>
        ))}
      </div>
      <div className="card">
        <h3>Rappels d'expiration d'abonnement</h3>
        {s.expiryReminders.map((r, i) => (
          <div className="list-item" key={r.key}>
            <label className="checkbox" style={{ margin: 0, flex: 1 }}><input type="checkbox" checked={r.enabled} onChange={(e) => upd('expiryReminders', i, 'enabled', e.target.checked)} /> {r.label}</label>
            <input type="number" className="input" style={{ width: 110 }} min="15" value={r.minutesBefore} onChange={(e) => upd('expiryReminders', i, 'minutesBefore', Number(e.target.value))} />
            <span className="small muted">minutes avant</span>
          </div>
        ))}
      </div>
      <div className="card">
        <h3>Canaux autorisés</h3>
        <p className="hint">Chaque utilisateur choisit ensuite ses propres canaux parmi ceux-ci.</p>
        {[['push', 'Notification sur le téléphone, même application fermée'], ['email', 'E-mail'], ['inapp', "Cloche 🔔 dans l'application"]].map(([k, l]) => (
          <label className="checkbox" key={k}><input type="checkbox" checked={s.channels[k] !== false} onChange={(e) => setS({ ...s, channels: { ...s.channels, [k]: e.target.checked } })} /> {l}</label>
        ))}
        <button className="btn btn-primary" onClick={save}>Enregistrer les réglages</button>
      </div>
    </div>
  );
}
