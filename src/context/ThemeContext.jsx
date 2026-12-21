import { createContext, useContext, useEffect, useState } from 'react';

export const THEMES = [
  { id: 'clair', label: 'Clair' },
  { id: 'sombre', label: 'Sombre' },
  { id: 'wax', label: 'Wax' },
  { id: 'contraste', label: 'Contraste élevé' },
];

const ThemeCtx = createContext(null);

function initialTheme() {
  const saved = localStorage.getItem('jdm-theme');
  if (saved && THEMES.some((t) => t.id === saved)) return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'sombre' : 'clair';
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(initialTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('jdm-theme', theme);
  }, [theme]);
  return <ThemeCtx.Provider value={{ theme, setTheme }}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);
