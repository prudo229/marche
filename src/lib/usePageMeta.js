import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { PAGES, DEFAULT_DESC, APP } from './pageMeta';
import { SITE_URL } from './asset';

function setMeta(attr, key, value) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', value);
}

// Met à jour le titre, la description, l'URL canonique et les balises de partage.
export function usePageMeta(override) {
  const { pathname: raw } = useLocation();
  const pathname = raw.replace(/(.)\/$/, '$1');
  const skip = override === null; // la page gère elle-même ses balises
  const meta = override || PAGES[pathname] || PAGES[`/${pathname.split('/')[1]}`] || { title: APP, description: DEFAULT_DESC, noindex: true };
  useEffect(() => {
    if (skip) return;
    document.title = meta.title;
    setMeta('name', 'description', meta.description);
    setMeta('property', 'og:title', meta.title);
    setMeta('property', 'og:description', meta.description);
    setMeta('property', 'og:url', SITE_URL + pathname);
    setMeta('name', 'robots', meta.noindex ? 'noindex' : 'index, follow');
    let link = document.head.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = SITE_URL + (pathname === '/' ? '/' : pathname);
  }, [skip, meta.title, meta.description, meta.noindex, pathname]);
}
