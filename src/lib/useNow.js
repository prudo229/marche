import { useEffect, useState } from 'react';

// Une seule horloge partagée pour tous les comptes à rebours de la page.
const listeners = new Set();
let timer = null;
function tick() {
  if (document.hidden) return; // onglet masqué : rien à rafraîchir
  const now = Date.now();
  listeners.forEach((l) => l(now));
}

document.addEventListener('visibilitychange', () => { if (listeners.size) tick(); });

export function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    listeners.add(setNow);
    if (!timer) timer = setInterval(tick, 1000);
    return () => {
      listeners.delete(setNow);
      if (!listeners.size) {
        clearInterval(timer);
        timer = null;
      }
    };
  }, []);
  return now;
}
