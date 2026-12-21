import { useEffect, useState } from 'react';

// Une seule horloge partagée pour tous les comptes à rebours de la page.
const listeners = new Set();
let timer = null;
function tick() {
  const now = Date.now();
  listeners.forEach((l) => l(now));
}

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
