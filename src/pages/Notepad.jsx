import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addDoc, collection, deleteDoc, doc, getDoc, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import Paywall from '../components/Paywall';

const fcfa = (n) => `${Number(n || 0).toLocaleString('fr-FR')} FCFA`;

// Bloc-notes du marché : ce que l'on veut acheter, en quelle quantité, à quel prix prévu,
// et des notes libres. Tout est enregistré dans le compte (téléphone et ordinateur).
export default function Notepad({ embedded = false }) {
  const { user, subscription } = useAuth();
  const { markets } = useData();
  const [params] = useSearchParams();
  const [items, setItems] = useState([]);
  const [f, setF] = useState({ text: '', qty: '', price: '', marketId: params.get('marche') || '' });
  const [filter, setFilter] = useState(params.get('marche') || '');
  const [editing, setEditing] = useState(null);
  const [note, setNote] = useState('');
  const [noteState, setNoteState] = useState('');
  const timer = useRef();
  const inputRef = useRef();

  const col = collection(db, 'users', user.uid, 'shoppingList');
  const noteRef = doc(db, 'users', user.uid, 'notepad', 'main');
  useEffect(() => onSnapshot(query(col, orderBy('createdAt', 'desc')), (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {}), [user]); // eslint-disable-line
  useEffect(() => { getDoc(noteRef).then((d) => d.exists() && setNote(d.data().text || '')).catch(() => {}); }, [user]); // eslint-disable-line

  const head = (
    <div className="notepad-head">
      <span className="notepad-icon" aria-hidden="true">📝</span>
      <div>
        <h1 className={embedded ? 'h3' : ''} style={{ margin: 0 }}>Mon bloc-notes du marché</h1>
        <p className="muted small" style={{ margin: 0 }}>Notez ce que vous voulez acheter pour ne rien oublier une fois sur place.</p>
      </div>
    </div>
  );

  if (!subscription.active) {
    return (
      <div className={embedded ? 'stack' : 'container section stack'} style={{ maxWidth: 760 }}>
        {head}
        <Paywall feature="Le bloc-notes" />
        {items.length > 0 && <p className="hint center">Vos {items.length} articles sont conservés et réapparaîtront dès l'abonnement.</p>}
      </div>
    );
  }

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const add = async (e) => {
    e.preventDefault();
    if (!f.text.trim()) return inputRef.current?.focus();
    await addDoc(col, { text: f.text.trim().slice(0, 200), qty: f.qty.trim().slice(0, 40), price: Math.max(0, Math.round(Number(f.price) || 0)), marketId: f.marketId, done: false, createdAt: serverTimestamp() });
    setF({ ...f, text: '', qty: '', price: '' });
    inputRef.current?.focus();
  };
  const saveEdit = async (e) => {
    e.preventDefault();
    await updateDoc(doc(col, editing.id), { text: editing.text.slice(0, 200), qty: (editing.qty || '').slice(0, 40), price: Math.max(0, Math.round(Number(editing.price) || 0)), marketId: editing.marketId || '' });
    setEditing(null);
  };
  const onNote = (v) => {
    setNote(v);
    setNoteState('…');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setDoc(noteRef, { text: v.slice(0, 5000), updatedAt: serverTimestamp() }).then(() => setNoteState('Enregistré ✓')).catch(() => setNoteState("Échec de l'enregistrement")), 700);
  };

  const shown = items.filter((i) => !filter || i.marketId === filter);
  const todo = shown.filter((i) => !i.done);
  const total = todo.reduce((s, i) => s + Number(i.price || 0), 0);
  const mName = (id) => markets.find((m) => m.id === id)?.name;
  const share = () => {
    const txt = `🧺 Ma liste de marché${filter ? ` (${mName(filter)})` : ''}\n` + todo.map((i) => `☐ ${i.text}${i.qty ? ` · ${i.qty}` : ''}${i.price ? ` · ${fcfa(i.price)}` : ''}`).join('\n') + (total ? `\nTotal prévu : ${fcfa(total)}` : '') + (note ? `\n\n${note}` : '');
    if (navigator.share) navigator.share({ text: txt }).catch(() => {});
    else navigator.clipboard?.writeText(txt).then(() => alert('Liste copiée : collez-la dans WhatsApp ou un SMS.'));
  };

  return (
    <div className={embedded ? 'stack' : 'container section stack'} style={{ maxWidth: 760 }}>
      {head}
      <div className="notepad">
        <form onSubmit={add} className="notepad-form">
          <input ref={inputRef} className="input np-text" placeholder="J'achète… (ex. tomates)" value={f.text} onChange={set('text')} aria-label="Produit à acheter" maxLength={200} />
          <input className="input np-qty" placeholder="Quantité" value={f.qty} onChange={set('qty')} aria-label="Quantité" maxLength={40} />
          <input className="input np-price" type="number" inputMode="numeric" min="0" placeholder="Prix prévu" value={f.price} onChange={set('price')} aria-label="Prix prévu en FCFA" />
          <select className="np-market" value={f.marketId} onChange={set('marketId')} aria-label="Marché">
            <option value="">Quel marché ? (facultatif)</option>
            {markets.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <button className="btn btn-primary np-add">＋ Ajouter</button>
        </form>

        <div className="row" style={{ margin: '1rem 0 .4rem' }}>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: 'auto' }} aria-label="Filtrer par marché">
            <option value="">Tous les marchés ({items.length})</option>
            {[...new Set(items.map((i) => i.marketId).filter(Boolean))].map((id) => <option key={id} value={id}>{mName(id) || id}</option>)}
          </select>
          <span className="spacer" />
          {todo.length > 0 && <button className="btn btn-sm" onClick={share}>📤 Partager</button>}
          {shown.some((i) => i.done) && <button className="btn btn-sm" onClick={() => shown.filter((i) => i.done).forEach((i) => deleteDoc(doc(col, i.id)))}>Effacer les achetés</button>}
        </div>

        <div className="notepad-lines">
          {shown.length === 0 && <p className="muted" style={{ padding: '.6rem 0' }}>Votre bloc-notes est vide. Ajoutez votre premier article ci-dessus.</p>}
          {shown.map((i) =>
            editing?.id === i.id ? (
              <form key={i.id} className="np-line" onSubmit={saveEdit}>
                <input className="input" value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} aria-label="Produit" />
                <input className="input" style={{ maxWidth: 100 }} value={editing.qty || ''} onChange={(e) => setEditing({ ...editing, qty: e.target.value })} aria-label="Quantité" />
                <input className="input" style={{ maxWidth: 110 }} type="number" min="0" value={editing.price || ''} onChange={(e) => setEditing({ ...editing, price: e.target.value })} aria-label="Prix prévu" />
                <button className="btn btn-sm btn-primary">OK</button>
              </form>
            ) : (
              <div key={i.id} className={`np-line ${i.done ? 'done' : ''}`}>
                <input type="checkbox" checked={!!i.done} onChange={() => updateDoc(doc(col, i.id), { done: !i.done })} aria-label={`Acheté : ${i.text}`} />
                <span className="np-label">
                  {i.text}{i.qty && <span className="muted"> · {i.qty}</span>}
                  {i.marketId && !filter && <span className="tag" style={{ marginLeft: '.4rem' }}>{mName(i.marketId)}</span>}
                </span>
                {!!i.price && <span className="np-price-tag">{fcfa(i.price)}</span>}
                <button className="btn btn-ghost btn-sm" onClick={() => setEditing(i)} aria-label={`Modifier ${i.text}`}>✎</button>
                <button className="btn btn-ghost btn-sm" onClick={() => deleteDoc(doc(col, i.id))} aria-label={`Supprimer ${i.text}`}>🗑</button>
              </div>
            )
          )}
        </div>
        {todo.length > 0 && (
          <div className="np-total"><span>{todo.length} article{todo.length > 1 ? 's' : ''} à acheter</span><strong>Budget prévu : {fcfa(total)}</strong></div>
        )}

        <label htmlFor="np-notes" className="np-notes-label">✏️ Notes libres <span className="muted small">{noteState}</span></label>
        <textarea id="np-notes" className="np-notes" rows={5} maxLength={5000} placeholder="Ex. : passer voir la vendeuse de pagnes, demander le prix du sac de maïs, rembourser 500 F à Afi…" value={note} onChange={(e) => onNote(e.target.value)} />
      </div>
    </div>
  );
}
