import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { DEFAULT_NOTIFICATION_SETTINGS } from '../../lib/seed';
import { logAction } from './audit';

export default function NotificationsAdmin() {
  const { user } = useAuth();
  const { markets } = useData();
  const [s, setS] = useState(null);
  const [msg, setMsg] = useState(null);
  const [b, setB] = useState({ title: '', body: '', target: 'all', channels: { inapp: true, email: false, sms: false } });

  useEffect(() => {
    getDoc(doc(db, 'settings', 'notifications')).then((d) => setS(d.exists() ? { ...DEFAULT_NOTIFICATION_SETTINGS, ...d.data() } : DEFAULT_NOTIFICATION_SETTINGS));
  }, []);
  if (!s) return <p className="muted">Chargement…</p>;

  const upd = (list, i, k, v) => setS({ ...s, [list]: s[list].map((r, j) => (j === i ? { ...r, [k]: v } : r)) });
  const save = async () => {
    await setDoc(doc(db, 'settings', 'notifications'), s);
    await logAction(user, 'settings.notifications');
    setMsg({ t: 'ok', m: 'Réglages enregistrés. Ils sont appliqués au prochain passage du planificateur (toutes les 15 min).' });
  };
  const broadcast = async (e) => {
    e.preventDefault();
    if (!confirm('Envoyer ce message maintenant ?')) return;
    try {
      const { data } = await httpsCallable(functions, 'adminBroadcast')(b);
      await logAction(user, 'broadcast', `${b.target}: ${b.title}`);
      setMsg({ t: 'ok', m: `Message envoyé à ${data.count} utilisateur(s).` });
      setB({ ...b, title: '', body: '' });
    } catch (e2) {
      setMsg({ t: 'error', m: "Envoi impossible : les Cloud Functions ne sont pas encore déployées (" + (e2.code || e2.message) + ')' });
    }
  };

  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      {msg && <div className={`alert alert-${msg.t}`}>{msg.m}</div>}
      <div className="card">
        <h3>Rappels des jours de marché</h3>
        <p className="hint">Envoyés aux abonnés, pour chaque marché qu'ils suivent. Heure du Bénin.</p>
        {s.marketReminders.map((r, i) => (
          <div className="list-item" key={r.key}>
            <label className="checkbox" style={{ margin: 0, flex: 1 }}><input type="checkbox" checked={r.enabled} onChange={(e) => upd('marketReminders', i, 'enabled', e.target.checked)} /> {r.label}</label>
            <select value={r.dayOffset} onChange={(e) => upd('marketReminders', i, 'dayOffset', Number(e.target.value))} style={{ width: 'auto' }}>
              <option value={-2}>2 jours avant</option><option value={-1}>la veille</option><option value={0}>le jour même</option>
            </select>
            <input type="time" className="input" style={{ width: 120 }} value={r.time} onChange={(e) => upd('marketReminders', i, 'time', e.target.value)} />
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
        {[['inapp', "Notification dans l'application"], ['email', 'E-mail'], ['sms', 'SMS (nécessite un fournisseur SMS configuré)']].map(([k, l]) => (
          <label className="checkbox" key={k}><input type="checkbox" checked={!!s.channels[k]} onChange={(e) => setS({ ...s, channels: { ...s.channels, [k]: e.target.checked } })} /> {l}</label>
        ))}
        <button className="btn btn-primary" onClick={save}>Enregistrer les réglages</button>
      </div>
      <form className="card" onSubmit={broadcast}>
        <h3>Envoyer un message</h3>
        <div className="field"><label>Destinataires</label>
          <select value={b.target} onChange={(e) => setB({ ...b, target: e.target.value })}>
            <option value="all">Tous les utilisateurs</option>
            <option value="subscribers">Abonnés actifs</option>
            {markets.map((m) => <option key={m.id} value={`market:${m.id}`}>Abonnés suivant : {m.name}</option>)}
          </select>
        </div>
        <div className="field"><label>Titre</label><input className="input" required maxLength={80} value={b.title} onChange={(e) => setB({ ...b, title: e.target.value })} /></div>
        <div className="field"><label>Message</label><textarea required maxLength={300} value={b.body} onChange={(e) => setB({ ...b, body: e.target.value })} /><div className="hint">{b.body.length}/300 — restez court : un SMS fait 160 caractères.</div></div>
        <div className="row">
          {['inapp', 'email', 'sms'].map((k) => <label className="checkbox" key={k} style={{ margin: 0 }}><input type="checkbox" checked={b.channels[k]} onChange={(e) => setB({ ...b, channels: { ...b.channels, [k]: e.target.checked } })} /> {k === 'inapp' ? 'Application' : k === 'email' ? 'E-mail' : 'SMS'}</label>)}
        </div>
        <button className="btn btn-primary" style={{ marginTop: '1rem' }}>Envoyer</button>
      </form>
    </div>
  );
}
