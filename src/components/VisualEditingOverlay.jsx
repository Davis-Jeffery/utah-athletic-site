// Preview site only (src/lib/preview.ts): the Studio's click-to-edit overlay, loaded as an island from
// VisualEditing.astro so its code (about 0.5 MB) is only downloaded on preview pages, never on the live site.
// See VisualEditing.astro for what it does.
import { useEffect, useRef } from 'react';
import { enableVisualEditing } from '@sanity/visual-editing';
import SectionEditor from './SectionEditor.jsx';

export default function VisualEditingOverlay() {
  // The page reload after an edit, shared with the on-page section controls (SectionEditor.jsx).
  const reloadRef = useRef(() => {});
  useEffect(() => {
    const PARAM = 'pv';
    const KEY = 'ua_pv', SCROLL = 'ua_pv_scroll';
    const store = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch { /* storage blocked */ } return null; };

    const here = new URL(location.href);
    const pv = here.searchParams.get(PARAM) || store(KEY);
    if (pv) store(KEY, pv);

    /** A same-site address with the preview session on it. */
    const withPv = (href) => {
      const u = new URL(href, location.href);
      if (pv && u.origin === location.origin && !u.pathname.startsWith('/api/')) u.searchParams.set(PARAM, pv);
      return u.pathname + u.search + u.hash;
    };
    /** The address the Studio shows: this page without the session. */
    const clean = () => {
      const u = new URL(location.href);
      u.searchParams.delete(PARAM);
      return u.pathname + u.search + u.hash;
    };

    // Keep the session on links to other pages of the site.
    document.addEventListener('click', (e) => {
      const a = (e.target )?.closest?.('a[href]');
      if (!a || a.target === '_blank') return;
      if (new URL(a.href, location.href).origin === location.origin) a.href = withPv(a.href);
    }, true);

    // After a reload for an edit, go back to where the editor was.
    const saved = Number(store(SCROLL));
    if (saved) { store(SCROLL, '0'); const go = () => scrollTo(0, saved); document.readyState === 'complete' ? go() : addEventListener('load', go, { once: true }); }

    let timer;
    const reload = (delay) => {
      clearTimeout(timer);
      timer = setTimeout(() => { store(SCROLL, String(scrollY)); location.replace(withPv(location.href)); }, delay);
    };

    reloadRef.current = reload;
    const disable = enableVisualEditing({
      history: {
        subscribe: (navigate) => {
          const send = () => navigate({ type: 'push', url: clean() });
          send();
          addEventListener('popstate', send);
          addEventListener('ua:navigate', send);
          return () => { removeEventListener('popstate', send); removeEventListener('ua:navigate', send); };
        },
        update: (u) => {
          if (u.type === 'pop') return history.back();
          if (u.url !== clean()) location.assign(withPv(u.url));
        },
      },
      // Typing in the Studio sends many changes: reload once it pauses.
      refresh: (payload) => {
        reload(payload.source === 'manual' ? 0 : 1200);
        return new Promise(() => {});
      },
    });
    return () => { clearTimeout(timer); disable(); };
  }, []);
  return <SectionEditor reload={(delay) => reloadRef.current(delay)} />;
}
