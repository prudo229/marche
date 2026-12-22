import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import Countdown from '../components/Countdown';
import FollowButton from '../components/FollowButton';
import MarketMap from '../components/LazyMap';
import Modal from '../components/Modal';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase';
import { beninInstant, formatDate, relativeDayLabel, upcomingDates, WEEKDAYS } from '../lib/dates';
import { asset } from '../lib/asset';
import { usePageMeta } from '../lib/usePageMeta';
import { marketMeta } from '../lib/pageMeta';

export default function MarketDetail() {
  const { id } = useParams();
  const { markets, loadingMarkets } = useData();
  const { user } = useAuth();
  const [report, setReport] = useState(false);
  const [msg, setMsg] = useState('');
  const [sent, setSent] = useState(false);
  const m = markets.find((x) => x.id === id);
  usePageMeta(m ? marketMeta(m) : { title: 'Marché introuvable | MarketDay', description: '', noindex: !loadingMarkets });
  const [website, setWebsite] = useState(''); // piège anti-robots
  if (loadingMarkets) return <div className="container section muted">Chargement…</div>;
  if (!m) return <div className="container section"><h2>Marché introuvable</h2><Link to="/marches">← Tous les marchés</Link></div>;
  const dates = upcomingDates(m, { count: 6 });
  const next = dates[0];

  const send = async (e) => {
    e.preventDefault();
    // Anti-spam : champ caché rempli = robot ; et un signalement par minute maximum.
    const last = Number(localStorage.getItem('jdm-last-report') || 0);
    if (website || Date.now() - last < 60000) { setSent(true); return; }
    localStorage.setItem('jdm-last-report', String(Date.now()));
    await addDoc(collection(db, 'reports'), { marketId: m.id, marketName: m.name, message: msg.slice(0, 1000), uid: user?.uid || null, createdAt: serverTimestamp(), status: 'nouveau' });
    setSent(true);
  };

  return (
    <div className="container" style={{ paddingBottom: '4rem' }}>
      <div className="page-head"><Link to="/marches">← Tous les marchés</Link></div>
      <div className="grid grid-2" style={{ alignItems: 'start', gap: '2rem' }}>
        <div>
          <img src={asset(m.photo)} alt={`Marché : ${m.name}`} style={{ borderRadius: 24, width: '100%', aspectRatio: '4/3', objectFit: 'cover', boxShadow: 'var(--shadow)' }} />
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
                <span className={`badge ${next.verified ? 'badge-ok' : 'badge-warn'}`}>{next.verified ? '✓ confirmée' : '≈ estimée'}</span>
              </div>
              <Countdown target={beninInstant(next.date, m.hours || '06:00')} />
              <p className="small muted" style={{ margin: '.6rem 0 0' }}>{formatDate(next.date)} · ouverture vers {m.hours || '06:00'}</p>
            </div>
          ) : (
            <div className="alert alert-warn">Aucune date publiée pour l'instant. Suivez ce marché pour être prévenu dès qu'une date est confirmée.</div>
          )}
          <div className="row">
            <FollowButton marketId={m.id} />
            <Link to={`/bloc-notes?marche=${m.id}`} className="btn">📝 Noter mes achats</Link>
            <button className="btn" onClick={() => setReport(true)}>Signaler une erreur</button>
          </div>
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
                  <span className={`badge ${d.verified ? 'badge-ok' : 'badge-warn'}`}>{d.verified ? 'confirmée' : 'estimée'}</span>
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
