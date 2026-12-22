// Preview site only (rendered by VisualEditingOverlay.jsx): add, move and remove Added sections right on
// the page in the Studio's visual editor.
//
// - Between sections (EditSlot markers from CustomSection.jsx) a "+ Add section" button appears as the
//   pointer comes near. It opens the same menu of section types as the Studio, with their pictures, and the
//   new section is added to the page's Added sections and placed at that spot in its Page layout in one go.
// - Over an added section, ↑ ↓ move it past the section above or below, and Remove takes it off the page.
// - Changes are drafts written through the Studio (useDocuments: the editor's own login, never a key on
//   this site), so they need publishing like any edit. The page reloads to show them; a new section shows
//   as a placeholder until it's filled in, and opens in the Studio when clicked.
// The page's document, its layout and Added sections fields come from content.ts (`edit`, preview only).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDocuments } from '@sanity/visual-editing/react';
import { at, insert, remove, set, setIfMissing } from '@sanity/mutate';
import { orderMoved, orderWithNew, withoutSection } from '../lib/layoutEdits';
import { CUSTOM_SECTIONS, CUSTOM_SECTION_TITLE } from '../../studio/shared/customSections';
import { STUDIO_URL } from '../lib/preview';
import { rememberPlace } from '../lib/keepPlace.js';

const YELLOW = '#f5c542';
const FOCUS = 'ua_focus_section';
const ctxOf = (el) => { try { return JSON.parse(el.getAttribute('data-ua-ctx')); } catch { return null; } };
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');

const btn = { pointerEvents: 'auto', display: 'inline-flex', alignItems: 'center', gap: '6px', height: '32px', padding: '0 12px', border: 0, borderRadius: '8px', font: '600 13px/1 system-ui, sans-serif', cursor: 'pointer', boxShadow: '0 4px 14px rgba(0,0,0,.4)' };

export default function SectionEditor({ reload }) {
  const { getDocument } = useDocuments();
  const [slot, setSlot] = useState(null);
  const [block, setBlock] = useState(null);
  const [menu, setMenu] = useState(null);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState(null);
  const pointer = useRef({ x: -1, y: -1 });
  const layer = useRef(null);
  // A container outside <body> (React would put a portal into <html> back into <body>): a page that
  // transforms the body (the Network page's zoom-in) would otherwise carry this fixed layer off screen.
  const [host] = useState(() => { const d = document.createElement('div'); d.id = 'ua-section-editor'; document.documentElement.appendChild(d); return d; });
  useEffect(() => () => host.remove(), [host]);

  // Where the pointer is: the nearest slot within reach, and the added section under it.
  const track = useCallback(() => {
    const { x, y } = pointer.current;
    if (x < 0) return;
    let best = null;
    // Only slots on the page you can see: a program view covers the home page, whose slots are still there.
    const onTop = (el, r) => { const hit = document.elementFromPoint(Math.min(Math.max(x, r.left + 1), r.right - 1), Math.min(Math.max(r.top, 1), innerHeight - 1)); return !hit || el.parentElement?.contains(hit); };
    document.querySelectorAll('[data-ua-slot]').forEach((el) => {
      const r = el.getBoundingClientRect();
      const d = Math.abs(y - r.top);
      if (d < 28 && x >= r.left && x <= r.right && (!best || d < best.d) && onTop(el, r)) best = { d, el, rect: r };
    });
    setSlot(best ? { ctx: ctxOf(best.el), after: best.el.getAttribute('data-ua-after') || null, before: best.el.getAttribute('data-ua-before') || null, rect: best.rect } : null);
    // The topmost thing under the pointer, never something hidden underneath it.
    const top = document.elementFromPoint(x, y);
    const hit = top?.closest?.('[data-ua-block]');
    // A marked photo under the pointer (VisualEditingOverlay.jsx): label it, and clicking opens its field.
    const img = top?.closest?.('[data-ua-img]');
    setPhoto(img ? { kind: img.getAttribute('data-ua-img'), rect: img.getBoundingClientRect() } : null);
    setBlock(hit ? { el: hit, ctx: ctxOf(hit), key: hit.getAttribute('data-ua-block'), prev: hit.getAttribute('data-ua-prev') || null, next: hit.getAttribute('data-ua-next') || null, rect: hit.getBoundingClientRect() } : null);
  }, []);

  useEffect(() => {
    let raf = 0;
    const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(track); };
    const move = (e) => {
      // Keep the controls while the pointer is on them.
      if (layer.current?.contains(e.target)) return;
      pointer.current = { x: e.clientX, y: e.clientY };
      later();
    };
    addEventListener('mousemove', move, { passive: true });
    addEventListener('scroll', later, { capture: true, passive: true });
    addEventListener('resize', later);
    return () => { removeEventListener('mousemove', move); removeEventListener('scroll', later, { capture: true }); removeEventListener('resize', later); cancelAnimationFrame(raf); };
  }, [track]);

  // After adding a section: bring it into view and try to open it in the Studio (the overlay opens
  // whatever is clicked under the pointer; if it doesn't, clicking the placeholder does).
  useEffect(() => {
    let key = null;
    try { key = sessionStorage.getItem(FOCUS); sessionStorage.removeItem(FOCUS); } catch { /* storage blocked */ }
    if (!key) return;
    const t = setTimeout(() => {
      const el = document.querySelector(`[data-ua-block="${key}"]`);
      if (!el) return;
      el.scrollIntoView({ block: 'center' });
      setTimeout(() => {
        const r = el.getBoundingClientRect();
        const pos = { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
        ['mouseover', 'mouseenter', 'mousemove'].forEach((t) => el.dispatchEvent(new MouseEvent(t, pos)));
        setTimeout(() => el.dispatchEvent(new MouseEvent('click', pos)), 150);
      }, 400);
    }, 1200);
    return () => clearTimeout(t);
  }, []);

  /** Writes a change to the page's draft through the Studio, then reloads the page to show it. */
  const change = async (ctx, patches, message) => {
    setNote(message);
    try {
      const doc = getDocument(ctx.id);
      const snapshot = await Promise.race([doc.getSnapshot(), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000))]);
      if (!snapshot) throw new Error('no document');
      await doc.patch(patches(snapshot));
      reload(1800);
    } catch {
      setNote('Couldn\'t reach the Studio. Reload the visual editor and try again, or use Added sections in the fields.');
      setTimeout(() => setNote(''), 6000);
    }
  };

  const add = (type) => {
    const { ctx, after, before } = menu;
    setMenu(null);
    const key = newKey();
    try { sessionStorage.setItem(FOCUS, key); } catch { /* storage blocked */ }
    change(ctx, (doc) => {
      const order = orderWithNew(ctx, doc, key, after, before);
      const item = { _type: type, _key: key };
      return (doc[ctx.blocks]?.length
        ? [at(ctx.blocks, insert([item], 'after', -1))]
        : [at(ctx.blocks, setIfMissing([])), at(ctx.blocks, set([item]))])
        .concat(at(ctx.order, set(order)));
    }, `Adding a ${CUSTOM_SECTION_TITLE[type]} section…`);
  };

  const move = (b, dir) => (rememberPlace(b.el), change(b.ctx, (doc) => [at(b.ctx.order, set(orderMoved(b.ctx, doc, b.key, dir, dir < 0 ? b.prev : b.next)))], dir < 0 ? 'Moving the section up…' : 'Moving the section down…'));

  const drop = (b) => {
    const type = CUSTOM_SECTION_TITLE[b.el?.getAttribute('data-ua-type')] ?? 'section';
    if (!confirm('Remove this section from the page? It\'s removed from the draft; until you publish, the live site keeps it. You can undo it from the document\'s history in the Studio.')) return;
    change(b.ctx, (doc) => {
      const { order, hide } = withoutSection(b.ctx, doc, b.key);
      return [at(b.ctx.blocks, remove({ _key: b.key })), at(b.ctx.order, set(order)), ...(hide ? [at(b.ctx.hide, set(hide))] : [])];
    }, `Removing the ${type} section…`);
  };

  useEffect(() => {
    if (!menu) return;
    const esc = (e) => e.key === 'Escape' && setMenu(null);
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [menu]);

  const ui = (
    <div ref={layer} data-ua-ui="" style={{ position: 'fixed', inset: 0, zIndex: 2147483001, pointerEvents: 'none', font: '13px/1.4 system-ui, sans-serif' }}>
      {slot && !menu ? (
        <div style={{ position: 'absolute', left: slot.rect.left, width: slot.rect.width, top: slot.rect.top - 16, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ position: 'absolute', left: 16, right: 16, top: 15, borderTop: `2px dashed ${YELLOW}`, opacity: 0.8 }} />
          <button type="button" style={{ ...btn, position: 'relative', background: YELLOW, color: '#111318' }} onClick={() => setMenu(slot)}>+ Add section here</button>
        </div>
      ) : null}
      {photo && !menu && !slot ? (
        <div style={{ position: 'absolute', top: Math.max(8, photo.rect.top + 10), left: Math.max(8, photo.rect.left + 10), padding: '6px 10px', borderRadius: 8, background: YELLOW, color: '#111318', font: '600 12px/1.3 system-ui, sans-serif', boxShadow: '0 4px 14px rgba(0,0,0,.4)', maxWidth: 260 }}>
          {photo.kind === 'background' ? 'Change background image: click the photo, not the text' : 'Change image: click the photo'}
        </div>
      ) : null}
      {block && !menu ? (
        <div style={{ position: 'absolute', top: Math.max(8, block.rect.top + 12), left: block.rect.right - 12, transform: 'translateX(-100%)', display: 'flex', gap: 6 }}>
          <button type="button" title="Move up" disabled={!block.prev} style={{ ...btn, background: '#1d2027', color: '#fff', opacity: block.prev ? 1 : 0.4 }} onClick={() => move(block, -1)}>↑</button>
          <button type="button" title="Move down" disabled={!block.next} style={{ ...btn, background: '#1d2027', color: '#fff', opacity: block.next ? 1 : 0.4 }} onClick={() => move(block, 1)}>↓</button>
          <button type="button" style={{ ...btn, background: '#7a2323', color: '#fff' }} onClick={() => drop(block)}>Remove</button>
        </div>
      ) : null}
      {note ? (
        <div role="status" style={{ position: 'absolute', left: '50%', bottom: 20, transform: 'translateX(-50%)', padding: '10px 16px', borderRadius: 10, background: '#1d2027', color: '#fff', border: `1px solid ${YELLOW}`, boxShadow: '0 8px 30px rgba(0,0,0,.5)' }}>{note}</div>
      ) : null}
      {menu ? (
        <div role="dialog" aria-label="Add a section" onClick={() => setMenu(null)} style={{ position: 'absolute', inset: 0, pointerEvents: 'auto', background: 'rgba(0,0,0,.6)', display: 'grid', placeItems: 'center', padding: 24 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: 'min(1100px, 100%)', maxHeight: '100%', overflowY: 'auto', padding: 20, borderRadius: 14, background: '#14161b', color: '#e9e9ed', boxShadow: '0 24px 60px rgba(0,0,0,.6)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <strong style={{ fontSize: 17 }}>Add a section here</strong>
              <button type="button" onClick={() => setMenu(null)} style={{ ...btn, background: 'transparent', color: '#e9e9ed', boxShadow: 'none' }}>Close</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
              {CUSTOM_SECTIONS.map(([type, title, about]) => (
                <button key={type} type="button" onClick={() => add(type)} style={{ all: 'unset', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 8, padding: 8, borderRadius: 10, background: '#1d2027', border: '1px solid #2c3038' }}>
                  <img src={`${STUDIO_URL}/static/sections/${type}.png`} alt="" style={{ width: '100%', aspectRatio: '3 / 2', objectFit: 'cover', borderRadius: 6, background: '#111318' }} />
                  <strong style={{ fontSize: 14 }}>{title}</strong>
                  <span style={{ fontSize: 12, color: '#a9adb8' }}>{about}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
  return createPortal(ui, host);
}
