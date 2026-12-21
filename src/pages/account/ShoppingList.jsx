import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import Paywall from '../../components/Paywall';

export default function ShoppingList() {
  const { user, subscription } = useAuth();
  const { markets } = useData();
  const [items, setItems] = useState([]);
  const [text, setText] = useState('');
  const [qty, setQty] = useState('');
  const [marketId, setMarketId] = useState('');
  const [filter, setFilter] = useState('');
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    const q = query(collection(db, 'users', user.uid, 'shoppingList'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
  }, [user]);

  if (!subscription.active) {
    return (
      <div className="stack">
        <Paywall feature="La liste d'achats" />
        {items.length > 0 && <p className="hint center">Vos {items.length} articles sont conservés et réapparaîtront dès le renouvellement.</p>}
      </div>
    );
  }

  const col = collection(db, 'users', user.uid, 'shoppingList');
  const add = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    await addDoc(col, { text: text.trim().slice(0, 200), qty: qty.trim().slice(0, 40), marketId, done: false, createdAt: serverTimestamp() });
    setText('');
    setQty('');
  };
  const saveEdit = async (e) => {
    e.preventDefault();
    await updateDoc(doc(col, editing.id), { text: editing.text.slice(0, 200), qty: (editing.qty || '').slice(0, 40), marketId: editing.marketId || '' });
    setEditing(null);
  };
  const shown = items.filter((i) => !filter || i.marketId === filter);
  const mName = (id) => markets.find((m) => m.id === id)?.name;

  return (
    <div className="card" style={{ maxWidth: 760 }}>
      <h3>Ma liste d'achats</h3>
      <form onSubmit={add} className="row" style={{ alignItems: 'stretch' }}>
        <input className="input" style={{ flex: 3, minWidth: 160 }} placeholder="Produit (ex. tomates)" value={text} onChange={(e) => setText(e.target.value)} aria-label="Produit" />
        <input className="input" style={{ flex: 1, minWidth: 90 }} placeholder="Quantité" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Quantité" />
        <select style={{ flex: 2, minWidth: 150 }} value={marketId} onChange={(e) => setMarketId(e.target.value)} aria-label="Marché">
          <option value="">Marché (facultatif)</option>
          {markets.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <button className="btn btn-primary">Ajouter</button>
      </form>
      <div className="row" style={{ margin: '1rem 0 .3rem' }}>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: 'auto' }} aria-label="Filtrer par marché">
          <option value="">Tous les articles ({items.length})</option>
          {[...new Set(items.map((i) => i.marketId).filter(Boolean))].map((id) => <option key={id} value={id}>{mName(id) || id}</option>)}
        </select>
        <span className="spacer" />
        {items.some((i) => i.done) && (
          <button className="btn btn-sm" onClick={() => items.filter((i) => i.done).forEach((i) => deleteDoc(doc(col, i.id)))}>Supprimer les articles cochés</button>
        )}
      </div>
      {shown.length === 0 && <p className="muted small">Votre liste est vide.</p>}
      {shown.map((i) =>
        editing?.id === i.id ? (
          <form key={i.id} className="list-item" onSubmit={saveEdit}>
            <input className="input" value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} />
            <input className="input" style={{ maxWidth: 110 }} value={editing.qty || ''} onChange={(e) => setEditing({ ...editing, qty: e.target.value })} />
            <button className="btn btn-sm btn-primary">OK</button>
          </form>
        ) : (
          <div key={i.id} className={`list-item ${i.done ? 'done' : ''}`}>
            <input type="checkbox" checked={!!i.done} onChange={() => updateDoc(doc(col, i.id), { done: !i.done })} aria-label={`Acheté : ${i.text}`} style={{ width: 22, height: 22, accentColor: 'var(--primary)' }} />
            <span style={{ flex: 1 }}>{i.text}{i.qty && <span className="muted"> · {i.qty}</span>}{i.marketId && <span className="tag" style={{ marginLeft: '.5rem' }}>{mName(i.marketId)}</span>}</span>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(i)} aria-label="Modifier">✎</button>
            <button className="btn btn-ghost btn-sm" onClick={() => deleteDoc(doc(col, i.id))} aria-label="Supprimer">🗑</button>
          </div>
        )
      )}
    </div>
  );
}
