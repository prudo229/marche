import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Countdown from '../components/Countdown';
import FollowButton from '../components/FollowButton';
import MarketMap from '../components/LazyMap';
import Modal from '../components/Modal';
import Loading from '../components/Loading';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { db, addDoc, collection, serverTimestamp } from '../db';
import { beninInstant, formatDate, isDaily, relativeDayLabel, upcomingDates, WEEKDAYS } from '../lib/dates';
import { asset } from '../lib/asset';
import { usePageMeta } from '../lib/usePageMeta';
import { marketMeta } from '../lib/pageMeta';

export default function MarketDetail() {
  const { id } = useParams();
  const { markets, loadingMarkets } = useData();
  const { user, isAdmin } = useAuth();
  const [report, setReport] = useState(false);
  const [msg, setMsg] = useState('');
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState(false);
  const m = markets.find((x) => x.id === id);
  usePageMeta(m ? marketMeta(m) : loadingMarkets ? null : { title: 'Marché introuvable | MarketDay', description: '', noindex: true });
  const [website, setWebsite] = useState(''); // piège anti-robots
  if (loadingMarkets) return <Loading />;
  if (!m) return <div className="container section center"><h1 className="h2">Marché introuvable</h1><p className="muted">Il a peut-être été retiré du calendrier.</p><Link className="btn btn-primary" to="/marches">Voir tous les marchés</Link></div>;
  const dates = upcomingDates(m, { count: 6 });
  const next = dates[0];

  const send = async (e) => {
    e.preventDefault();
    // Anti-spam : champ caché rempli = robot ; et un signalement par minute maximum.
    const last = Number(localStorage.getItem('jdm-last-report') || 0);
    if (website || Date.now() - last < 60000) { setSent(true); return; }
    setFailed(false);
    try {
      await addDoc(collection(db, 'reports'), { marketId: m.id, marketName: m.name, message: msg.slice(0, 1000), uid: user.uid, createdAt: serverTimestamp(), status: 'nouveau' });
      localStorage.setItem('jdm-last-report', String(Date.now()));
      setSent(true);
    } catch {
      setFailed(true);
    }
  };

  return (
    <div className="container" style={{ paddingBottom: '4rem' }}>
      <div className="page-head"><Link to="/marches">← Tous les marchés</Link></div>
      <div className="grid grid-2" style={{ alignItems: 'start', gap: '2rem' }}>
        <div>
          <img fetchPriority="high" src={asset(m.photo)} alt={`Marché : ${m.name}`} style={{ borderRadius: 24, width: '100%', aspectRatio: '4/3', objectFit: 'cover', boxShadow: 'var(--shadow)' }} />
        </div>
        <div className="stack">
          <div className="eyebrow">{m.department} · {m.locality}</div>
          <h1 style={{ fontSize: 'clamp(2rem,5vw,3rem)' }}>{m.name}</h1>
          <p className="muted">{m.description}</p>
          {m.recurrence?.type === 'weekly' && m.recurrence.weekdays?.length > 0 && (
            <p className="small">Jour habituel : <strong>{m.recurrence.weekdays.map((d) => WEEKDAYS[d]).join(' et ')}</strong></p>
          )}
          {m.recurrence?.type === 'interval' && <p className="small">S'anime <strong>{m.recurrence.everyDays === 1 ? 'tous les jours' : `tous les ${m.recurrence.everyDays + 1} jours`}</strong>{m.recurrence.everyDays > 1 && ', jour du marché compris'}.</p>}
          {next ? (
            <div className="card">
              <div className="row small" style={{ marginBottom: '.6rem' }}>
                <strong>Prochain marché : {relativeDayLabel(next.date)}</strong>
              </div>
              <Countdown target={beninInstant(next.date, m.hours || '06:00')} />
              <p className="small muted" style={{ margin: '.6rem 0 0' }}>{formatDate(next.date)} · ouverture vers {m.hours || '06:00'}</p>
            </div>
          ) : (
            <div className="alert alert-warn">Aucune date publiée pour l'instant. Suis ce marché : tu seras prévenu avant le prochain jour, dès que l'équipe l'aura publié.</div>
          )}
          {isDaily(m) && <p className="small muted">Ce marché est ouvert tous les jours : aucun rappel n'est envoyé pour lui.</p>}
          {isAdmin ? (
            <div className="row"><Link to="/admin/marches" className="btn btn-primary">Modifier le calendrier</Link></div>
          ) : (
            <div className="row">
              <FollowButton marketId={m.id} />
              <Link to={`/bloc-notes?marche=${m.id}`} className="btn">📝 Noter mes achats</Link>
              <button className="btn" onClick={() => setReport(true)}>Signaler une erreur</button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-2" style={{ marginTop: '3rem', gap: '2rem' }}>
        <div>
          <h2 style={{ fontSize: '1.5rem' }}>Prochaines dates</h2>
          {dates.length === 0 && <p className="muted">À compléter.</p>}
          <ul className="upcoming-list">
            {dates.map((d) => {
              const [, mo, da] = d.date.split('-');
              return (
                <li key={d.date}>
                  <div className="date-pill"><small>{WEEKDAYS[new Date(d.date + 'T12:00:00Z').getUTCDay()].slice(0, 3)}</small><b>{Number(da)}</b><small>{['jan','fév','mar','avr','mai','juin','juil','août','sep','oct','nov','déc'][Number(mo) - 1]}</small></div>
                  <div style={{ flex: 1 }}>
                    <strong>{formatDate(d.date)}</strong>
                    <div className="small muted">{relativeDayLabel(d.date)}</div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <h2 style={{ fontSize: '1.5rem' }}>Localisation</h2>
          {m.lat && m.lng ? (
            <>
              <MarketMap markets={[m]} height={320} zoom={m.approximate ? 12 : 15} />
              <p className="row small" style={{ marginTop: '.6rem' }}>
                {m.approximate && <span className="badge badge-warn">Position approximative</span>}
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${m.lat},${m.lng}`} target="_blank" rel="noreferrer">Itinéraire ↗</a>
              </p>
            </>
          ) : <p className="muted">{m.locality}</p>}
        </div>
      </div>

      {report && (
        <Modal title="Signaler une erreur" onClose={() => { setReport(false); setSent(false); setMsg(''); }}>
          {sent ? (
            <div className="alert alert-ok">Merci ! L'équipe va vérifier votre signalement.</div>
          ) : (
            <form onSubmit={send}>
              {failed && <div className="alert alert-error" role="alert">L'envoi a échoué. Vérifiez votre connexion, puis réessayez.</div>}
              <div className="field">
                <label htmlFor="r">Qu'est-ce qui est incorrect ?</label>
                <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1 }} />
                <textarea id="r" required minLength={10} maxLength={1000} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Ex. : le marché se tient le mardi, pas le mercredi." />
              </div>
              <button className="btn btn-primary" type="submit">Envoyer</button>
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}
