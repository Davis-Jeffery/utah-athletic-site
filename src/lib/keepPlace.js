// Preview site only (VisualEditingOverlay.jsx): after an edit reloads the page, put the section you were
// working on back where it was on screen. Remembers that section (the one last clicked, else the one in
// the middle of the screen) and its distance from the top of the screen, then finds it again after the
// reload and scrolls whatever it scrolls in (the page, or a program's own panel) to match. It tries again
// a few times while photos load and the page settles, and stops as soon as you scroll yourself.

const KEY = 'ua_pv_place';
// The section to come back to: an added section, else the nearest section or element with an id.
const anchorOf = (el) => el?.closest?.('[data-ua-block], [id^="sec-"], section[id], section, [id]') ?? null;

let lastClicked = null;
/** Remembers what was last clicked on the page (not the editing controls). */
export function trackClicks() {
  const on = (e) => { if (!e.target.closest?.('[data-ua-ui]')) lastClicked = e.target; };
  addEventListener('pointerdown', on, true);
  return () => removeEventListener('pointerdown', on, true);
}

/** Makes `el` the section to come back to (e.g. a section just moved with ↑ ↓, so the page follows it). */
export const rememberPlace = (el) => { lastClicked = el; };

/** An id, else the element's position among its siblings at each level from <body>. */
function refOf(el) {
  if (el.id) return { id: el.id };
  const path = [];
  for (let n = el; n && n !== document.body; n = n.parentElement) path.unshift([...n.parentElement.children].indexOf(n));
  return { path };
}
function find(ref) {
  if (ref.id) return document.getElementById(ref.id);
  let n = document.body;
  for (const i of ref.path ?? []) n = n?.children[i];
  return n ?? null;
}
function scrollerOf(el) {
  for (let n = el?.parentElement; n && n !== document.body; n = n.parentElement) {
    const o = getComputedStyle(n).overflowY;
    if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n;
  }
  return null;
}
const onScreen = (r) => r.bottom > 0 && r.top < innerHeight;

/** Call just before reloading for an edit. */
export function savePlace() {
  try {
    let el = lastClicked && document.contains(lastClicked) ? anchorOf(lastClicked) : null;
    if (!el || !onScreen(el.getBoundingClientRect())) el = anchorOf(document.elementFromPoint(innerWidth / 2, innerHeight / 2));
    if (!el) return;
    sessionStorage.setItem(KEY, JSON.stringify({ ...refOf(el), top: el.getBoundingClientRect().top, page: location.pathname }));
  } catch { /* storage blocked: the page reloads at the top */ }
}

/** Call once on load. */
export function restorePlace() {
  let place = null;
  try { place = JSON.parse(sessionStorage.getItem(KEY) || 'null'); sessionStorage.removeItem(KEY); } catch { /* storage blocked */ }
  if (!place || place.page !== location.pathname) return () => {};
  let stopped = false;
  const stop = () => { stopped = true; };
  const settle = () => {
    if (stopped) return;
    const el = find(place);
    if (!el) return;
    const d = el.getBoundingClientRect().top - place.top;
    if (Math.abs(d) < 2) return;
    const box = scrollerOf(el);
    if (box) box.scrollBy(0, d); else scrollBy(0, d);
  };
  const timers = [100, 400, 900, 1600, 2800].map((t) => setTimeout(settle, t));
  // Your own scrolling wins: no more corrections after it.
  const events = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
  setTimeout(() => events.forEach((e) => addEventListener(e, stop, { capture: true, once: true, passive: true })), 150);
  return () => { timers.forEach(clearTimeout); events.forEach((e) => removeEventListener(e, stop, { capture: true })); };
}
