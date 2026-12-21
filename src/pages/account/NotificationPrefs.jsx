import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { DEFAULT_PREFS } from '../Signup';

export default function NotificationPrefs() {
  const { user, profile, subscription } = useAuth();
  const [p, setP] = useState(DEFAULT_PREFS);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (profile?.notificationPrefs) setP({ ...DEFAULT_PREFS, ...profile.notificationPrefs }); }, [profile]);
  const toggle = (k) => setP({ ...p, [k]: !p[k] });
  const save = async () => {
    await updateDoc(doc(db, 'users', user.uid), { notificationPrefs: p });
    setMsg('Préférences enregistrées.');
    setTimeout(() => setMsg(''), 2500);
  };
  return (
    <div className="card" style={{ maxWidth: 620 }}>
      <h3>Mes notifications</h3>
      {!subscription.active && <div className="alert alert-warn small">Les rappels de marché sont réservés aux abonnés. <Link to="/compte/abonnement">S'abonner</Link></div>}
      {msg && <div className="alert alert-ok">{msg}</div>}
      <h4>Que voulez-vous recevoir ?</h4>
      <label className="checkbox"><input type="checkbox" checked={p.marketReminders} onChange={() => toggle('marketReminders')} /> Rappels des marchés que je suis (veille 19 h, jour même 6 h et 13 h)</label>
      <label className="checkbox"><input type="checkbox" checked={p.expiryReminders} onChange={() => toggle('expiryReminders')} /> Rappels avant l'expiration de mon abonnement</label>
      <h4 style={{ marginTop: '1.2rem' }}>Par quel canal ?</h4>
      <label className="checkbox"><input type="checkbox" checked={p.inapp} onChange={() => toggle('inapp')} /> Dans l'application (🔔)</label>
      <label className="checkbox"><input type="checkbox" checked={p.email} onChange={() => toggle('email')} /> Par e-mail ({user.email})</label>
      <label className="checkbox"><input type="checkbox" checked={p.sms} onChange={() => toggle('sms')} disabled={!profile?.phone} /> Par SMS {profile?.phone ? `(${profile.phone})` : '— ajoutez un numéro dans Profil'}</label>
      <p className="hint">Nous limitons les envois au strict nécessaire : uniquement les marchés que vous suivez.</p>
      <button className="btn btn-primary" onClick={save}>Enregistrer</button>
    </div>
  );
}
