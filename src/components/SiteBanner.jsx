// The bar above the header on every page (Base.astro): the site banners that apply to this page today
// (src/lib/banners.ts). Several rotate every 7 seconds (paused while pointed at or focused, and not at
// all with reduced motion), with dots to pick one. The ✕ closes a banner for this visitor until it's
// edited. It follows the program pages' in-page navigation (UAApp sends ua:navigate). The program
// view covers the page, so ProgramPage shows its own copy (follow={false}) and the page's steps aside.
import React, { useEffect, useState } from 'react';
import { X, ArrowRight, ArrowUpRight } from '@phosphor-icons/react';
import { bannersFor } from '../lib/banners';
import { readRegion } from '../lib/schedule';
import { useToday } from './ui.jsx';

const KEY = 'ua_banners_closed';
const PROGRAM_VIEW = /^\/(academy|club|rec|futures)\/((north|south|west)\/)?$/;
const readClosed = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };

export default function SiteBanner({ banners, path: firstPath, builtOn, follow = true, hideOnPrograms = false }) {
  const today = useToday(builtOn);
  const [livePath, setPath] = useState(firstPath);
  // In the program view (ProgramPage) the path comes from the view; elsewhere it follows the address.
  const path = follow ? livePath : firstPath;
  const [region, setRegion] = useState(null);
  const [closed, setClosed] = useState([]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const sync = () => { setPath(location.pathname); setRegion(readRegion()); };
    sync(); setClosed(readClosed());
    setStill(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
    window.addEventListener('popstate', sync); window.addEventListener('ua:navigate', sync);
    return () => { window.removeEventListener('popstate', sync); window.removeEventListener('ua:navigate', sync); };
  }, []);

  // The program view shows its own copy over the page, so the page's copy steps aside there.
  const list = hideOnPrograms && PROGRAM_VIEW.test(path) ? [] : bannersFor(banners, { path, region, today, closed });
  const n = list.length;
  useEffect(() => {
    if (n < 2 || paused || still) return undefined;
    const t = setInterval(() => setI((x) => (x + 1) % n), 7000);
    return () => clearInterval(t);
  }, [n, paused, still]);
  if (!n) return null;
  const b = list[i % n];

  const close = () => {
    const next = [...closed, b.key];
    setClosed(next);
    try { localStorage.setItem(KEY, JSON.stringify(next.slice(-50))); } catch { /* storage blocked: closes for this visit */ }
  };
  const alert = b.tone === 'alert';
  return (
    <div role="region" aria-label="Announcements" className="ua-banner" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      style={{ position: 'relative', zIndex: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px 16px', flexWrap: 'wrap', minHeight: '44px', padding: '8px 52px', background: alert ? 'var(--color-alert)' : 'var(--color-accent)', color: 'var(--color-bg)', fontSize: '14px', lineHeight: 1.4, textAlign: 'center' }}>
      <span key={b.key} style={{ fontWeight: 500, textWrap: 'balance' }}>{b.text}</span>
      {b.chip ? <span style={{ flex: 'none', padding: '3px 9px', borderRadius: '999px', background: alert ? 'rgba(255,255,255,.22)' : 'var(--color-bg)', color: alert ? '#fff' : 'var(--color-alert)', fontSize: '12px', fontWeight: 700 }}>{b.chip}</span> : null}
      {b.href ? (
        <a href={b.href} {...(b.external ? { target: '_blank', rel: 'noopener' } : {})} style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: 'inherit', textDecoration: 'underline', textUnderlineOffset: '3px' }}>
          {b.label}{b.external ? <ArrowUpRight size={14} weight="bold" aria-hidden="true" /> : <ArrowRight size={14} weight="bold" aria-hidden="true" />}
        </a>
      ) : null}
      {n > 1 ? (
        <span style={{ flex: 'none', display: 'inline-flex', gap: '2px' }}>
          {list.map((x, k) => (
            <button key={x.key} type="button" onClick={() => setI(k)} aria-label={`Announcement ${k + 1} of ${n}`} aria-current={k === i % n ? 'true' : undefined}
              style={{ all: 'unset', cursor: 'pointer', display: 'grid', placeItems: 'center', width: '20px', height: '24px' }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: 'currentColor', opacity: k === i % n ? 1 : 0.35 }} />
            </button>
          ))}
        </span>
      ) : null}
      <button type="button" onClick={close} aria-label="Close this announcement"
        style={{ all: 'unset', cursor: 'pointer', position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', display: 'grid', placeItems: 'center', width: '36px', height: '36px', borderRadius: '8px' }}>
        <X size={16} weight="bold" aria-hidden="true" />
      </button>
    </div>
  );
}
