// Preview site only (src/lib/preview.ts): the Studio's click-to-edit overlay, loaded as an island from
// VisualEditing.astro so its code (about 0.5 MB) is only downloaded on preview pages, never on the live site.
// See VisualEditing.astro for what it does.
import { useEffect, useRef } from 'react';
import { enableVisualEditing } from '@sanity/visual-editing';
import SectionEditor from './SectionEditor.jsx';
import { restorePlace, savePlace, trackClicks } from '../lib/keepPlace.js';

/**
 * Marks every Sanity photo on the page with the field it came from (`images`: photo address to its
 * data-sanity value, from src/lib/sanity.ts), so hovering it outlines it and a click opens that image field
 * in the Studio. A photo laid behind other things (a hero background under its shading and text) marks the
 * box around it instead, unless that box already opens something else (an added section).
 */
function markImages(images) {
  const mark = (el, ve, kind) => {
    if (el.getAttribute('data-sanity') === ve) return;
    el.setAttribute('data-sanity', ve);
    el.setAttribute('data-ua-img', kind);
  };
  document.querySelectorAll('img').forEach((img) => {
    const ve = images[img.getAttribute('src')];
    if (!ve) return;
    const parent = img.parentElement;
    const behind = getComputedStyle(img).position === 'absolute' && parent && parent.children.length > 1;
    if (behind && !(parent.hasAttribute('data-sanity') && !parent.hasAttribute('data-ua-img'))) mark(parent, ve, 'background');
    else mark(img, ve, 'photo');
  });
  // Photos set as CSS backgrounds (the home page collage).
  document.querySelectorAll('[style*="cdn.sanity.io"]').forEach((el) => {
    const url = (el.getAttribute('style').match(/url\(["']?([^"')]+)/) || [])[1];
    if (url && images[url.replaceAll('&amp;', '&')]) mark(el, images[url.replaceAll('&amp;', '&')], 'background');
  });
}

export default function VisualEditingOverlay({ images = {} }) {
  // The page reload after an edit, shared with the on-page section controls (SectionEditor.jsx).
  const reloadRef = useRef(() => {});
  useEffect(() => {
    const PARAM = 'pv';
    const KEY = 'ua_pv';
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
    // After a reload for an edit, put the section you were working on back where it was (keepPlace.js).
    const unrestore = restorePlace();
    const untrack = trackClicks();

    let timer;
    const reload = (delay) => {
      clearTimeout(timer);
      // Adding a section scrolls to the new one instead (SectionEditor.jsx).
      timer = setTimeout(() => { if (!store('ua_focus_section')) savePlace(); location.replace(withPv(location.href)); }, delay);
    };

    reloadRef.current = reload;
    // Mark photos now and whenever the page changes (a program opening, a region tab).
    markImages(images);
    let pending = 0;
    const mo = new MutationObserver(() => { clearTimeout(pending); pending = setTimeout(() => markImages(images), 200); });
    mo.observe(document.body, { childList: true, subtree: true });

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
      // Typing in the Studio sends many changes: reload once it pauses. The Studio announces a change a
      // moment before Sanity has saved it, so wait long enough that the reload reads it (1.2 s sometimes
      // missed the last edit, e.g. picking a photo, and the page stayed a step behind).
      refresh: (payload) => {
        reload(payload.source === 'manual' ? 0 : 2500);
        return new Promise(() => {});
      },
    });
    return () => { clearTimeout(timer); clearTimeout(pending); mo.disconnect(); unrestore(); untrack(); disable(); };
  }, []);
  return <SectionEditor reload={(delay) => reloadRef.current(delay)} />;
}
