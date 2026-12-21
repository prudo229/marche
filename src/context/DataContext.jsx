import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { SEED_MARKETS, DEFAULT_PLANS } from '../lib/seed';

const DataCtx = createContext(null);

export function DataProvider({ children }) {
  const [markets, setMarkets] = useState(null);
  const [fallback, setFallback] = useState(false);
  const [plans, setPlans] = useState(DEFAULT_PLANS);
  const [general, setGeneral] = useState({});

  useEffect(() => {
    const unsubM = onSnapshot(
      collection(db, 'markets'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((m) => !m.hidden);
        // Tant que l'admin n'a pas importé les marchés, on affiche ceux du cahier des charges.
        if (list.length) {
          setMarkets(list);
          setFallback(false);
        } else {
          setMarkets(SEED_MARKETS);
          setFallback(true);
        }
      },
      () => {
        setMarkets(SEED_MARKETS);
        setFallback(true);
      }
    );
    const unsubP = onSnapshot(
      doc(db, 'settings', 'plans'),
      (snap) => snap.exists() && snap.data().plans?.length && setPlans(snap.data().plans),
      () => {}
    );
    const unsubG = onSnapshot(doc(db, 'settings', 'general'), (snap) => setGeneral(snap.data() || {}), () => {});
    return () => {
      unsubM();
      unsubP();
      unsubG();
    };
  }, []);

  const value = useMemo(
    () => ({ markets: markets || [], loadingMarkets: markets === null, fallback, plans, general }),
    [markets, fallback, plans, general]
  );
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}

export const useData = () => useContext(DataCtx);
