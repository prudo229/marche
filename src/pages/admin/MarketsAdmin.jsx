import { useEffect, useState } from 'react';
import { db, collection, deleteDoc, doc, getDoc, onSnapshot, serverTimestamp, setDoc, writeBatch } from '../../db';
import { useAuth } from '../../context/AuthContext';
import { SEED_MARKETS, DEFAULT_PLANS, DEFAULT_NOTIFICATION_SETTINGS, DEFAULT_GENERAL_SETTINGS } from '../../lib/seed';
import { formatDate, nextDate, upcomingDates, WEEKDAYS } from '../../lib/dates';
import { normalize } from '../../lib/search';
import { tidy } from '../../lib/alerts';
import { authError } from '../../lib/authErrors';
import Modal from '../../components/Modal';
import { asset } from '../../lib/asset';

const EMPTY = { id: '', name: '', locality: '', department: '', description: '', tags: [], photo: 'images/marche-1.webp', lat: '', lng: '', approximate: true, hours: '06:00', dates: [], recurrence: { type: 'none' }, hidden: false };
const PHOTOS = [1, 2, 3, 4, 5, 6].map((i) => `images/marche-${i}.webp`);

function MarketForm({ initial, onClose }) {
  const { user } = useAuth();
  const [m, setM] = useState({ ...EMPTY, ...initial, tagsText: (initial?.tags || []).join(', ') });
  const [newDate, setNewDate] = useState('');
  const [err, setErr] = useState('');
  const isNew = !initial?.id;
  const set = (k) => (e) => setM({ ...m, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const rec = m.recurrence || { type: 'none' };
  const setRec = (r) => setM({ ...m, recurrence: r });

  const next = upcomingDates(m, { count: 4 });

  const save = async (e) => {
    e.preventDefault();
    setErr('');
    const id = isNew ? normalize(m.name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : m.id;
    if (!id) return setErr('Nom invalide.');
    if (rec.type === 'weekly' && !rec.weekdays.length) return setErr('Rythme du marché : cochez au moins un jour de la semaine.');
    if (isNew && (await getDoc(doc(db, 'markets', id))).exists()) return setErr('Un marché avec ce nom existe déjà.');
    const { tagsText, ...rest } = m;
    const data = {
      ...rest,
      id,
      name: tidy(m.name),
      locality: tidy(m.locality),
      department: tidy(m.department),
      description: m.description.trim(),
      tags: tagsText.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean),
      lat: m.lat === '' ? null : Number(m.lat),
      lng: m.lng === '' ? null : Number(m.lng),
      dates: [...m.dates].sort((a, b) => a.date.localeCompare(b.date)),
      updatedAt: serverTimestamp(),
      updatedBy: user.uid,
    };
    try {
      await setDoc(doc(db, 'markets', id), data);
    } catch (e2) {
      return setErr(`L'enregistrement a échoué : ${authError(e2)}`);
    }
    onClose();
  };

  return (
    <Modal title={isNew ? 'Nouveau marché' : `Modifier : ${initial.name}`} onClose={onClose}>
      <form onSubmit={save}>
        <div className="field"><label htmlFor="m1">Nom du marché</label><input id="m1" className="input" required value={m.name} onChange={set('name')} /></div>
        <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0 1rem' }}>
          <div className="field"><label htmlFor="m2">Localité</label><input id="m2" className="input" required value={m.locality} onChange={set('locality')} /></div>
          <div className="field"><label htmlFor="m3">Département</label><input id="m3" className="input" required value={m.department} onChange={set('department')} list="depts" /></div>
        </div>
        <datalist id="depts">{['Alibori', 'Atacora', 'Atlantique', 'Borgou', 'Collines', 'Couffo', 'Donga', 'Littoral', 'Mono', 'Ouémé', 'Plateau', 'Zou'].map((d) => <option key={d} value={d} />)}</datalist>
        <div className="field"><label htmlFor="m4">Description</label><textarea id="m4" value={m.description} onChange={set('description')} /></div>
        <div className="field"><label htmlFor="m5">Produits / mots-clés (séparés par des virgules)</label><input id="m5" className="input" value={m.tagsText} onChange={set('tagsText')} placeholder="légumes, céréales, poissons" /><div className="hint">Utilisés pour la recherche par besoin.</div></div>
        <div className="field">
          <strong className="small">Photo</strong>
          <div className="row">{PHOTOS.map((p) => <button type="button" key={p} onClick={() => setM({ ...m, photo: p })} aria-label={`Choisir la photo ${p.match(/\d/)[0]}`} aria-pressed={m.photo === p} style={{ padding: 0, border: m.photo === p ? '3px solid var(--primary)' : '3px solid transparent', borderRadius: 10, background: 'none', cursor: 'pointer' }}><img src={asset(p)} alt={`Photo ${p.match(/\d/)[0]}`} width="64" height="44" style={{ objectFit: 'cover', borderRadius: 7 }} /></button>)}</div>
          <input className="input" style={{ marginTop: '.5rem' }} value={m.photo} onChange={set('photo')} placeholder="ou URL d'une image" aria-label="Adresse de la photo" />
        </div>
        <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr', gap: '0 1rem' }}>
          <div className="field"><label htmlFor="m6">Latitude</label><input id="m6" className="input" type="number" step="any" value={m.lat ?? ''} onChange={set('lat')} /></div>
          <div className="field"><label htmlFor="m7">Longitude</label><input id="m7" className="input" type="number" step="any" value={m.lng ?? ''} onChange={set('lng')} /></div>
          <div className="field"><label htmlFor="m8">Ouverture</label><input id="m8" className="input" type="time" value={m.hours} onChange={set('hours')} /></div>
        </div>
        <label className="checkbox"><input type="checkbox" checked={!!m.approximate} onChange={set('approximate')} /> Position approximative</label>

        <h4 style={{ marginTop: '1rem' }}>Rythme du marché</h4>
        <select aria-label="Rythme du marché" value={rec.type === 'interval' && rec.everyDays === 1 ? 'daily' : rec.type} onChange={(e) => setRec(e.target.value === 'daily' ? { type: 'interval', everyDays: 1, anchor: '2026-12-22' } : e.target.value === 'weekly' ? { type: 'weekly', weekdays: [] } : e.target.value === 'interval' ? { type: 'interval', everyDays: 4, anchor: '' } : { type: 'none' })}>
          <option value="none">Aucun (seulement les jours ajoutés ci-dessous)</option>
          <option value="weekly">Chaque semaine, certains jours</option>
          <option value="daily">Tous les jours</option>
          <option value="interval">Tous les … jours (jour du marché compris)</option>
        </select>
        {rec.type === 'weekly' && (
          <div className="row" style={{ marginTop: '.5rem' }}>
            {WEEKDAYS.map((w, i) => (
              <label key={w} className="checkbox" style={{ margin: 0 }}>
                <input type="checkbox" checked={rec.weekdays.includes(i)} onChange={() => setRec({ ...rec, weekdays: rec.weekdays.includes(i) ? rec.weekdays.filter((x) => x !== i) : [...rec.weekdays, i] })} /> {w.slice(0, 3)}
              </label>
            ))}
          </div>
        )}
        {rec.type === 'interval' && rec.everyDays !== 1 && (
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0 1rem', marginTop: '.5rem' }}>
            <div className="field"><label htmlFor="m9">Tous les … jours (marché compris)</label><select id="m9" value={rec.everyDays} onChange={(e) => setRec({ ...rec, everyDays: Number(e.target.value) })}>{Array.from({ length: 28 }, (_, i) => i + 2).map((n) => <option key={n} value={n}>{n + 1}</option>)}</select></div>
            <div className="field"><label htmlFor="m10">Un jour où il s'est tenu</label><input id="m10" className="input" type="date" required value={rec.anchor} onChange={(e) => setRec({ ...rec, anchor: e.target.value })} /></div>
          </div>
        )}

        <h4 style={{ marginTop: '1rem' }}>Changements exceptionnels (facultatif)</h4>
        <p className="hint">Ajoutez un jour en plus du rythme, ou ajoutez un jour prévu et cochez « annulé » pour le retirer.</p>
        {m.dates.map((d, i) => (
          <div key={d.date} className="list-item">
            <span style={{ flex: 1 }}>{formatDate(d.date)}</span>
            <label className="checkbox" style={{ margin: 0 }}><input type="checkbox" checked={!!d.cancelled} onChange={() => setM({ ...m, dates: m.dates.map((x, j) => (j === i ? { ...x, cancelled: !x.cancelled } : x)) })} /> annulé</label>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setM({ ...m, dates: m.dates.filter((_, j) => j !== i) })} aria-label="Retirer">✕</button>
          </div>
        ))}
        <div className="row" style={{ marginTop: '.5rem' }}>
          <input className="input" type="date" aria-label="Jour à ajouter" value={newDate} onChange={(e) => setNewDate(e.target.value)} style={{ width: 'auto' }} />
          <button type="button" className="btn btn-sm" disabled={!newDate || m.dates.some((d) => d.date === newDate)} onClick={() => { setM({ ...m, dates: [...m.dates, { date: newDate, verified: true }] }); setNewDate(''); }}>Ajouter la date</button>
        </div>
        {next.length > 0 && <div className="alert alert-ok" style={{ marginTop: '1rem' }}><strong>Prochains jours calculés :</strong> {next.map((d) => formatDate(d.date)).join(' · ')}</div>}
        <label className="checkbox" style={{ marginTop: '1rem' }}><input type="checkbox" checked={!!m.hidden} onChange={set('hidden')} /> Masquer ce marché du site public</label>
        {err && <div className="alert alert-error" role="alert" style={{ marginTop: '1rem' }}>{err}</div>}
        <div className="row" style={{ marginTop: '1rem' }}>
          <button className="btn btn-primary">Enregistrer</button>
          <button type="button" className="btn" onClick={onClose}>Annuler</button>
        </div>
      </form>
    </Modal>
  );
}

export default function MarketsAdmin() {
  const { user } = useAuth();
  const [list, setList] = useState(null);
  const [edit, setEdit] = useState(null);
  const [msg, setMsg] = useState(null);
  const fail = (e) => setMsg({ t: 'error', m: authError(e) });
  useEffect(() => onSnapshot(collection(db, 'markets'), (s) => setList(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.name.localeCompare(b.name))), fail), []); // eslint-disable-line

  const seed = async () => {
    const b = writeBatch(db);
    SEED_MARKETS.forEach((m) => b.set(doc(db, 'markets', m.id), { ...m, updatedAt: serverTimestamp(), updatedBy: user.uid }));
    b.set(doc(db, 'settings', 'plans'), { plans: DEFAULT_PLANS }, { merge: true });
    b.set(doc(db, 'settings', 'notifications'), DEFAULT_NOTIFICATION_SETTINGS, { merge: true });
    b.set(doc(db, 'settings', 'general'), DEFAULT_GENERAL_SETTINGS, { merge: true });
    try { await b.commit(); } catch (e) { return fail(e); }
    setMsg({ t: 'ok', m: `${SEED_MARKETS.length} marchés importés, ainsi que les réglages par défaut.` });
  };
  const remove = async (m) => {
    if (!confirm(`Supprimer définitivement « ${m.name} » ?`)) return;
    await deleteDoc(doc(db, 'markets', m.id)).catch(fail);
  };

  const note = msg && <div className={`alert alert-${msg.t}`} role="status">{msg.m}</div>;
  if (!list) return note || <p className="muted">Chargement…</p>;
  return (
    <div className="stack">
      {note}
      {list.length === 0 && (
        <div className="alert alert-warn">
          <strong>La base ne contient encore aucun marché.</strong> Le site affiche pour l'instant le calendrier du cahier des charges.
          <div style={{ marginTop: '.6rem' }}><button className="btn btn-primary btn-sm" onClick={seed}>Importer les {SEED_MARKETS.length} marchés initiaux et les réglages</button></div>
        </div>
      )}
      <div className="row"><h3 style={{ margin: 0 }}>{list.length} marchés</h3><span className="spacer" /><button className="btn btn-primary" onClick={() => setEdit({})}>+ Ajouter un marché</button></div>
      <div className="card table-wrap">
        <table className="cards">
          <thead><tr><th>Marché</th><th>Localité</th><th>Prochain jour</th><th /></tr></thead>
          <tbody>
            {list.map((m) => {
              const n = nextDate(m);
              return (
                <tr key={m.id}>
                  <td><strong>{m.name}</strong> {m.hidden && <span className="badge">masqué</span>}</td>
                  <td data-l="Localité"><div>{m.locality}<div className="muted small">{m.department}</div></div></td>
                  <td data-l="Prochain jour">{n ? formatDate(n.date) : <span className="badge badge-danger">à compléter</span>}</td>
                  <td><div className="row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                    <button className="btn btn-sm" onClick={() => setEdit(m)}>Modifier</button>
                    <button className="btn btn-sm btn-ghost" onClick={() => remove(m)} aria-label="Supprimer">🗑</button>
                  </div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {edit && <MarketForm initial={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
