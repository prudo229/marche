import { useCallback, useEffect, useRef, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { toMillis } from './dates';

// Le bloc-notes est d'abord enregistré sur l'appareil, puis envoyé dans le compte.
// Si l'envoi échoue (pas de réseau, refus du serveur), rien n'est perdu : l'élément
// reste « à envoyer » (dirty) et l'envoi est retenté.
const keyOf = (uid) => `md-notepad-${uid}`;
const EMPTY = { items: {}, note: { text: '', dirty: false } };
function load(uid) {
  try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(keyOf(uid))) }; } catch { return EMPTY; }
}
const fields = (i) => ({ text: i.text, qty: i.qty || '', price: i.price || 0, marketId: i.marketId || '', done: !!i.done, createdAt: new Date(i.createdAt) });

export function useNotepad(uid) {
  const [state, setState] = useState(() => load(uid));
  const [syncError, setSyncError] = useState(false);
  const ref = useRef(state);
  const noteTimer = useRef();

  const commit = useCallback((fn) => {
    ref.current = fn(ref.current);
    try { localStorage.setItem(keyOf(uid), JSON.stringify(ref.current)); } catch { /* stockage plein ou bloqué */ }
    setState(ref.current);
  }, [uid]);

  const pushItem = useCallback(async (id) => {
    const i = ref.current.items[id];
    if (!i?.dirty) return;
    const target = doc(db, 'users', uid, 'shoppingList', id);
    try {
      await (i.deleted ? deleteDoc(target) : setDoc(target, fields(i)));
      setSyncError(false);
      commit((s) => {
        if (s.items[id]?.rev !== i.rev) return s; // modifié entre-temps : sera renvoyé
        const items = { ...s.items };
        if (i.deleted) delete items[id];
        else items[id] = { ...i, dirty: false };
        return { ...s, items };
      });
    } catch {
      setSyncError(true);
    }
  }, [uid, commit]);

  const pushNote = useCallback(async () => {
    const { note } = ref.current;
    if (!note.dirty) return;
    try {
      await setDoc(doc(db, 'users', uid, 'notepad', 'main'), { text: note.text, updatedAt: serverTimestamp() });
      setSyncError(false);
      commit((s) => (s.note.text === note.text ? { ...s, note: { ...s.note, dirty: false } } : s));
    } catch {
      setSyncError(true);
    }
  }, [uid, commit]);

  const flush = useCallback(() => {
    Object.keys(ref.current.items).forEach(pushItem);
    pushNote();
  }, [pushItem, pushNote]);

  useEffect(() => {
    const fail = () => setSyncError(true);
    const unsubItems = onSnapshot(collection(db, 'users', uid, 'shoppingList'), { includeMetadataChanges: true }, (snap) => {
      if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return; // seulement ce que le serveur a accepté
      commit((s) => {
        const items = Object.fromEntries(Object.entries(s.items).filter(([, i]) => i.dirty));
        snap.docs.forEach((d) => { if (!items[d.id]) items[d.id] = { ...d.data(), id: d.id, createdAt: toMillis(d.data().createdAt) }; });
        return { ...s, items };
      });
    }, fail);
    const unsubNote = onSnapshot(doc(db, 'users', uid, 'notepad', 'main'), { includeMetadataChanges: true }, (d) => {
      if (d.metadata.fromCache || d.metadata.hasPendingWrites || !d.exists()) return;
      commit((s) => (s.note.dirty ? s : { ...s, note: { text: d.data().text || '', dirty: false } }));
    }, fail);
    flush();
    window.addEventListener('online', flush);
    return () => { unsubItems(); unsubNote(); window.removeEventListener('online', flush); clearTimeout(noteTimer.current); pushNote(); };
  }, [uid, commit, flush, pushNote]);

  const change = (id, patch) => {
    commit((s) => ({ ...s, items: { ...s.items, [id]: { ...s.items[id], ...patch, id, dirty: true, rev: (s.items[id]?.rev || 0) + 1 } } }));
    pushItem(id);
  };

  return {
    items: Object.values(state.items).filter((i) => !i.deleted).sort((a, b) => b.createdAt - a.createdAt),
    note: state.note.text,
    syncError,
    pending: Object.values(state.items).some((i) => i.dirty) || state.note.dirty,
    retry: flush,
    add: (item) => change(doc(collection(db, 'users', uid, 'shoppingList')).id, { ...item, done: false, createdAt: Date.now() }),
    update: change,
    remove: (id) => change(id, { deleted: true }),
    setNote: (text) => {
      commit((s) => ({ ...s, note: { text: text.slice(0, 5000), dirty: true } }));
      clearTimeout(noteTimer.current);
      noteTimer.current = setTimeout(pushNote, 700);
    },
  };
}
