import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { store } from '../lib/store';
import { SEED_MARKETS, DEFAULT_PLANS } from '../lib/seed';

const DataCtx = createContext(null);

// Dernier calendrier reçu, gardé sur l'appareil : affiché aussitôt, puis mis à jour dès que la base répond.
const KEY = 'md-calendrier';
function readSaved() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(d?.markets) && d.markets.length ? d : null; } catch { return null; }
}
/** Calendrier joint à la page par le serveur (pages publiques) : le plus récent, sans attendre la base. */
function readSent() {
  try { const l = JSON.parse(document.getElementById('md-marches').textContent); return l.length ? l : null; } catch { return null; }
}
const save = (patch) => { try { localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY) || '{}'), ...patch })); } catch { /* stockage plein ou bloqué */ } };
/** Prix de la formule d'un mois la moins chère, jamais une moyenne. */
const cheapest = (plans) => { const p = plans.filter((x) => x.days <= 31).map((x) => x.price); return p.length ? Math.min(...p) : 200; };

export function DataProvider({ children }) {
  const [saved] = useState(readSaved);
  const [markets, setMarkets] = useState(() => readSent() || saved?.markets || null);
  const [fallback, setFallback] = useState(false);
  const [plans, setPlans] = useState(saved?.plans || DEFAULT_PLANS);
  const [general, setGeneral] = useState({});

  useEffect(() => {
    let alive = true;
    const stops = [];
    const unreachable = () => {
      if (saved || readSent() || !alive) return; // hors connexion : on garde le dernier calendrier reçu
      setMarkets(SEED_MARKETS);
      setFallback(true);
    };
    store().then(({ db, collection, doc, onSnapshot }) => {
      if (!alive) return;
      stops.push(
        onSnapshot(collection(db, 'markets'), (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((m) => !m.hidden);
          // Tant que l'admin n'a pas importé les marchés, on affiche ceux du cahier des charges.
          if (!list.length) {
            if (snap.metadata.fromCache && (saved || readSent())) return;
            setMarkets(SEED_MARKETS);
            return setFallback(true);
          }
          setMarkets(list);
          setFallback(false);
          save({ markets: list.map(({ updatedAt, updatedBy, ...m }) => m) });
        }, unreachable),
        onSnapshot(doc(db, 'settings', 'plans'), (snap) => {
          const list = snap.data()?.plans;
          if (!list?.length) return;
          setPlans(list);
          save({ plans: list });
        }, () => {}),
        onSnapshot(doc(db, 'settings', 'general'), (snap) => setGeneral(snap.data() || {}), () => {}),
      );
    }).catch(unreachable);
    return () => {
      alive = false;
      stops.forEach((stop) => stop());
    };
  }, [saved]);

  const value = useMemo(
    () => ({ markets: markets || [], preview: markets || SEED_MARKETS, loadingMarkets: markets === null, fallback, plans, minPrice: cheapest(plans), general }),
    [markets, fallback, plans, general]
  );
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}

export const useData = () => useContext(DataCtx);
