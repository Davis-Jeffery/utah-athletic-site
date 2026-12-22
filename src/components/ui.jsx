// Small building blocks shared by every page. Styles match the design's inline styles.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { todayIso, fmtDate } from '../lib/schedule';
import { fillHead } from '../../studio/shared/sectionHeadings';
import RichText from './RichText.jsx';
export { fillHead };

export const ACC = '#78b7b3';

// Section kicker: "01 · Who it's for". `line` adds the short rule used in page heroes.
export function Kicker({ children, line = false, size = 12, color = 'var(--color-accent)', style }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: size + 'px', letterSpacing: '.14em', textTransform: 'uppercase', color, ...style }}>
      {line ? <span style={{ width: '28px', height: '1px', background: 'var(--color-accent)', flex: 'none' }} /> : null}
      {children}
    </span>
  );
}

// Section headings (Studio > Site-wide components > Section headings; content.ts `heads`).
/** A section's heading with its teal part, {program}/{region}/{league}/{event} filled in. */
export function Head({ h, v = {} }) {
  if (!h) return null;
  return <>{fillHead(h.heading, v)}{h.headingAccent ? <> <span style={{ color: ACC }}>{fillHead(h.headingAccent, v)}</span></> : null}</>;
}
/** "04 · Competition": the section number and its small heading. */
export const kick = (n, h, v = {}) => [n, fillHead(h?.kicker, v)].filter(Boolean).join(' · ');

// Section heading block used on program pages.
export function SectionHead({ kicker, title, intro, maxWidth, size = 'clamp(38px,4.4vw,64px)' }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth }}>
      <Kicker>{kicker}</Kicker>
      <h2 style={{ margin: 0, font: `500 ${size}/1 var(--font-heading)`, letterSpacing: '-.04em', textWrap: 'balance' }}>{title}</h2>
      {intro ? (typeof intro === 'string' ? <RichText text={intro} style={{ margin: 0, fontSize: '16px', lineHeight: 1.6, color: 'var(--color-neutral-400)', textWrap: 'pretty' }} /> : <p style={{ margin: 0, fontSize: '16px', lineHeight: 1.6, color: 'var(--color-neutral-400)', textWrap: 'pretty' }}>{intro}</p>) : null}
    </div>
  );
}

// Divider that fades out at both ends.
export const Rule = ({ style }) => (
  <div style={{ height: '1px', background: 'linear-gradient(to right,transparent,var(--color-divider) 48px,var(--color-divider) calc(100% - 48px),transparent)', ...style }} />
);
// Same fade, painted as a top border on list rows.
export const ROW_RULE = 'linear-gradient(to right,var(--color-divider),var(--color-divider) calc(100% - 48px),transparent) no-repeat top / 100% 1px';

// Outlined teal button or link (the design never fills buttons). 44px tall for touch.
const outline = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px', minHeight: '44px', padding: '0 18px', borderRadius: '8px', border: '1px solid #78b7b3', color: '#b5e1dd', background: 'transparent', font: '500 14px/1 var(--font-body)', cursor: 'pointer', textDecoration: 'none', transition: 'background .2s' };
export function OutlineLink({ href, children, external, style, className = 'hv-t14', ...rest }) {
  return <a href={href} {...(external ? { target: '_blank', rel: 'noopener' } : {})} className={className} style={{ ...outline, ...style }} {...rest}>{children}</a>;
}
export function OutlineButton({ children, style, className = 'hv-t14', ...rest }) {
  return <button type="button" className={className} style={{ ...outline, ...style }} {...rest}>{children}</button>;
}

// Labeled form field. Pass an <input>, <select> or <textarea> with className="ua-input".
// need: 'req' adds a * (give the input `required` too), 'opt' adds "(optional)".
export function Field({ label, children, style, need }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: 'var(--color-neutral-400)', ...style }}>
      <span>
        {label}
        {need === 'req' ? <span aria-hidden="true" style={{ color: 'var(--color-accent)' }}> *</span> : null}
        {need === 'opt' ? <span style={{ color: 'var(--color-neutral-500)' }}> (optional)</span> : null}
      </span>
      {children}
    </label>
  );
}

// The player and parent fields shared by every trial form: Request a trial on the home page, the
// Academy and Club region trial application and the /tryouts invitation request. The server joins
// the first and last names (src/pages/api/submit.ts). `before` goes under the Required note (a Region
// picker), `ageKey` resets the age menu when the program changes, `h` is a minimum input height.
export function TrialFields({ ageGroups, ageKey, before = null, h }) {
  const st = h ? { minHeight: h } : undefined;
  const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,200px),1fr))', gap: '12px' };
  const set = { border: 0, margin: 0, padding: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '12px' };
  const legend = { padding: 0, marginBottom: '12px', fontSize: '11px', letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--color-accent)' };
  const wide = { gridColumn: '1 / -1' };
  return (
    <>
      <span style={{ fontSize: '12px', color: 'var(--color-neutral-400)' }}><span aria-hidden="true" style={{ color: 'var(--color-accent)' }}>*</span> Required</span>
      {before}
      <fieldset style={set}>
        <legend style={legend}>Player</legend>
        <div style={grid}>
          <Field label="First name" need="req"><input className="ua-input" name="playerFirst" required autoComplete="off" style={st} /></Field>
          <Field label="Last name" need="req"><input className="ua-input" name="playerLast" required autoComplete="off" style={st} /></Field>
          <Field label="Age group" need="req"><select key={ageKey} className="ua-input" name="birthYear" required style={st}>{ageGroups.map((y) => <option key={y}>{y}</option>)}</select></Field>
          <Field label="Position(s)" need="opt"><input className="ua-input" name="position" placeholder="e.g. Center back, right wing" style={st} /></Field>
          <Field label="Current club and team" need="req" style={wide}><input className="ua-input" name="club" required placeholder="Club, team, league" style={st} /></Field>
          <Field label="Highlight video link" need="opt" style={wide}><input className="ua-input" name="video" type="url" placeholder="YouTube, Veo, Hudl" style={st} /></Field>
        </div>
      </fieldset>
      <hr style={{ width: '100%', margin: '4px 0', border: 0, borderTop: '1px solid var(--color-divider)' }} />
      <fieldset style={set}>
        <legend style={legend}>Parent or guardian</legend>
        <div style={grid}>
          <Field label="First name" need="req"><input className="ua-input" name="parentFirst" required autoComplete="given-name" style={st} /></Field>
          <Field label="Last name" need="req"><input className="ua-input" name="parentLast" required autoComplete="family-name" style={st} /></Field>
          <Field label="Email" need="req"><input className="ua-input" name="email" required type="email" placeholder="you@email.com" autoComplete="email" style={st} /></Field>
          <Field label="Phone" need="opt"><input className="ua-input" name="phone" type="tel" placeholder="(801) 555-0123" autoComplete="tel" style={st} /></Field>
        </div>
      </fieldset>
    </>
  );
}

export function SubmitButton({ children, style, busy = false }) {
  return (
    <button type="submit" disabled={busy} aria-busy={busy} className="hv-t16" style={{ opacity: busy ? 0.6 : 1, cursor: 'pointer', minHeight: '48px', background: 'rgba(120,183,179,.08)', border: '1px solid var(--color-accent)', color: 'var(--color-accent)', font: '500 15px/1 var(--font-body)', padding: '15px', borderRadius: '8px', ...style }}>
      {children}
    </button>
  );
}

// Confirmation shown after a form is sent.
export function Sent({ head, copy, again = 'Send another', onAgain, pad = '52px 28px' }) {
  return (
    <div role="status" style={{ padding: pad, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '14px' }}>
      <span style={{ width: '44px', height: '44px', borderRadius: '50%', border: '1px solid var(--color-accent)', color: 'var(--color-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>✓</span>
      <span style={{ font: '500 30px/1.05 var(--font-heading)', letterSpacing: '-.03em' }}>{head}</span>
      <span style={{ fontSize: '15px', lineHeight: 1.6, color: 'var(--color-neutral-400)' }}>{copy}</span>
      <button type="button" onClick={onAgain} className="hv-ghost" style={{ cursor: 'pointer', marginTop: '6px', background: 'transparent', border: '1px solid var(--color-divider)', color: 'var(--color-text)', padding: '10px 16px', borderRadius: '8px', font: '500 14px/1 var(--font-body)' }}>{again}</button>
    </div>
  );
}

// Striped box standing in for a photo that hasn't been supplied yet.
export const PhotoSlot = ({ label, style }) => (
  <div style={{ background: 'repeating-linear-gradient(135deg,#20232b 0 8px,#252830 8px 16px)', display: 'flex', alignItems: 'flex-end', padding: '8px', font: '500 10px/1 ui-monospace,Menlo,monospace', color: 'var(--color-neutral-600)', textTransform: 'uppercase', ...style }}>{label}</div>
);

// Uploaded headshot ({ src, pos?, alt? }), or a "Photo coming soon" card until one is added in the Studio.
export function Headshot({ pic, name, style, slotStyle }) {
  if (!pic) return (
    <div role="img" aria-label={name ? `Photo of ${name} coming soon` : 'Photo coming soon'} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '10px', padding: '12px', background: 'linear-gradient(160deg,rgba(120,183,179,.1),transparent 60%),var(--color-surface)', boxShadow: 'inset 0 0 0 1px var(--color-divider)', color: 'var(--color-neutral-500)', textAlign: 'center', ...style, ...slotStyle }}>
      <svg viewBox="0 0 24 24" width="32%" style={{ maxWidth: '64px', minWidth: '28px', opacity: 0.6 }} fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true"><circle cx="12" cy="8.5" r="4" /><path d="M4 20.5c1.4-3.8 4.4-5.8 8-5.8s6.6 2 8 5.8" strokeLinecap="round" /></svg>
      <span style={{ fontSize: '11px', letterSpacing: '.14em', textTransform: 'uppercase', lineHeight: 1.3 }}>Coming soon</span>
    </div>
  );
  return <img src={pic.src} alt={pic.alt ?? name} loading="lazy" decoding="async" style={{ display: 'block', width: '100%', objectFit: 'cover', objectPosition: pic.pos ?? 'center 25%', ...style }} />;
}

// Club photo with the site-wide treatment: grayscale plus a teal color layer.
export function TealPhoto({ src, alt = '', position = 'center', brightness = 0.7, layer = 0.5, style, imgStyle }) {
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', ...style }}>
      <img src={src} alt={alt} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: position, filter: `grayscale(1) contrast(1.15) brightness(${brightness})`, ...imgStyle }} />
      <div style={{ position: 'absolute', inset: 0, background: '#78b7b3', mixBlendMode: 'color', opacity: layer, pointerEvents: 'none' }} />
    </div>
  );
}

// Today's date (YYYY-MM-DD). Renders with the build date, then switches to the visitor's
// date once the page is live, so date-based status never mismatches during hydration.
export function useToday(builtOn) {
  const [today, setToday] = useState(builtOn);
  useEffect(() => { setToday(todayIso()); }, []);
  return today;
}


// A Futures session's classes: one column per age group (its ages, price and Full when its spots are
// taken), each with its own days and times. A session with one group shows a plain list.
export function GroupSchedules({ groups, open = false, summary }) {
  const list = groups.filter((g) => g.classes.length);
  if (!list.length) return null;
  const many = groups.length > 1;
  const count = list.reduce((a, g) => a + g.classes.length, 0);
  return (
    <details open={open} style={{ flex: '1 1 100%', fontSize: '13px', color: 'var(--color-neutral-300)' }}>
      <summary style={{ cursor: 'pointer', color: 'var(--color-accent-300)' }}>{summary ?? (many ? `Class schedule · ${groups.length} age groups` : `${count} ${count === 1 ? 'class' : 'classes'}`)}</summary>
      <div style={{ marginTop: '10px', display: 'grid', gridTemplateColumns: many ? 'repeat(auto-fit,minmax(min(100%,230px),1fr))' : '1fr', gap: '16px 28px' }}>
        {list.map((g) => (
          <div key={g._key} style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {many ? (
              <span style={{ display: 'flex', alignItems: 'baseline', gap: '8px', paddingBottom: '6px', borderBottom: '1px solid var(--color-divider)', font: '500 14px/1.2 var(--font-heading)', color: 'var(--color-text)' }}>
                {g.label ?? 'Everyone'}<span style={{ color: ACC, fontVariantNumeric: 'tabular-nums' }}>{'$' + Math.round(g.cost).toLocaleString('en-US')}</span>
                {g.full ? <span style={{ marginLeft: 'auto', fontSize: '11px', fontWeight: 700, letterSpacing: '.08em', color: 'var(--color-alert)' }}>FULL</span> : null}
              </span>
            ) : null}
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {g.classes.map((c, i) => (
                <li key={i} style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 12px' }}>
                  <span style={{ minWidth: many ? '92px' : '120px' }}>{fmtDate(c.date)}</span><span style={{ color: 'var(--color-neutral-400)' }}>{c.time}</span>
                  {c.note ? <span style={{ color: 'var(--color-accent-300)' }}>{c.note}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}

// ---------- Form sending ----------
// Every form posts to an API route (/api/submit, or /api/futures/checkout). `extra` adds what the
// form knows that isn't an input (form name, program, region). Returns the state to render.
// Which marketing action each form counts as (see uaTrack in Base.astro).
const TRACK_KIND = { trial: 'lead_trial', invite: 'lead_trial', interest: 'lead_interest', register: 'lead_interest', contact: 'contact', adult: 'contact', affiliate: 'contact', notify: 'lead_interest' };

export function useSubmit(extra, url = '/api/submit/') {
  const [state, setState] = useState({ busy: false, error: '', sent: false, result: null });
  const onSubmit = async (e) => {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    setState({ busy: true, error: '', sent: false, result: null });
    try {
      const payload = { ...fields, ...(typeof extra === 'function' ? extra(fields) : extra), page: location.pathname + location.search };
      const r = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.error || 'Something went wrong. Please try again.');
      // Marketing: report the sent form (Base.astro's uaTrack; does nothing until a tracking ID is set).
      const kind = TRACK_KIND[payload.form];
      if (kind) try { window.uaTrack?.(kind); } catch { /* tracking never breaks a form */ }
      setState({ busy: false, error: '', sent: true, result: out });
      return out;
    } catch (err) {
      try { window.turnstile?.reset(); } catch { /* no widget */ }
      setState({ busy: false, error: err instanceof TypeError ? 'We couldn\'t reach the server. Check your connection and try again.' : err.message, sent: false, result: null });
    }
  };
  return { ...state, onSubmit, reset: () => setState({ busy: false, error: '', sent: false, result: null }) };
}

// Spam protection and the error line, placed just above a form's submit button: a hidden field
// people never fill in (bots do), and Cloudflare Turnstile when PUBLIC_TURNSTILE_SITE_KEY is set.
export function FormGuard({ error }) {
  return (
    <>
      <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: '1px', height: '1px', overflow: 'hidden' }}>
        <label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <Turnstile />
      {error ? <span role="alert" style={{ fontSize: '14px', lineHeight: 1.5, color: 'var(--color-error)' }}>{error}</span> : null}
    </>
  );
}

const TURNSTILE_KEY = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY;
function Turnstile() {
  const ref = useRef(null);
  useEffect(() => {
    if (!TURNSTILE_KEY || !ref.current) return;
    let id, gone = false;
    const render = () => { if (!gone && window.turnstile && ref.current) id = window.turnstile.render(ref.current, { sitekey: TURNSTILE_KEY, theme: 'dark' }); };
    if (window.turnstile) render();
    else {
      let tag = document.querySelector('script[data-turnstile]');
      if (!tag) {
        tag = Object.assign(document.createElement('script'), { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', async: true });
        tag.dataset.turnstile = '';
        document.head.appendChild(tag);
      }
      tag.addEventListener('load', render);
    }
    return () => { gone = true; if (id !== undefined) try { window.turnstile.remove(id); } catch { /* already gone */ } };
  }, []);
  return TURNSTILE_KEY ? <div ref={ref} style={{ minHeight: '65px' }} /> : null;
}

// The mailing list sign-up ("Get notified"): name, email, region, the programs they want news about and
// an unticked opt-in for news and offers. Saves a `notify` submission (Inbox > Form messages > Mailing
// list sign-up; its own Google Sheet tab) with the opt-in wording and time. Not a card, so it can sit
// under any section. `programs`: [{ id, name }]; `checked`: ids ticked to start; `region`: the
// visitor's region (else they pick one, or All regions).
export const MARKETING_CONSENT = 'Also send me club news, camps and offers. Unsubscribe anytime.';
const andList = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
// The pop-up's line naming what's ticked to start: "We'll email you as soon as Academy and Club tryouts are posted."
function notifyIntro(programs, checked) {
  const start = programs.filter((p) => checked.includes(p.id));
  if (!start.length) return 'Pick what you\'d like to hear about and we\'ll email you as soon as dates are posted.';
  const what = start.every((p) => p.kind === 'tryout') ? 'tryouts are' : start.every((p) => p.kind === 'season') ? 'sessions are' : 'dates are';
  return `We'll email you as soon as ${andList(start.map((p) => p.name))} ${what} posted. Tick anything else you'd like to hear about.`;
}
// `compact`: in a narrow column beside cards, with the cards' side padding and a smaller heading.
export function NotifySignup({ programs, checked = [], regions, region = null, kicker = 'Stay in the loop', heading, note, compact = false, framed = true }) {
  const [picked, setPicked] = useState(checked);
  const [marketing, setMarketing] = useState(false);
  const f = useSubmit((x) => ({ form: 'notify', interests: picked, marketing, consentText: MARKETING_CONSENT, region: region ?? x.region ?? '' }));
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const pill = (on) => ({ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: compact ? '6px' : '8px', minHeight: compact ? '36px' : '40px', padding: compact ? '0 10px' : '0 14px', borderRadius: '8px', fontSize: compact ? '12.5px' : '13px', fontWeight: 500, transition: 'all .2s', border: `1px solid ${on ? 'var(--color-accent)' : 'var(--color-divider)'}`, background: on ? 'rgba(120,183,179,.12)' : 'transparent', color: on ? 'var(--color-accent)' : 'var(--color-neutral-300)' });
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,340px),1fr))', gap: compact ? '16px' : '20px 40px', padding: !framed ? 0 : compact ? '22px 18px 0' : '28px 0 0', borderTop: framed ? '1px solid var(--color-divider)' : 0 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? '6px' : '10px' }}>
        <span style={{ fontSize: '11px', letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--color-accent)' }}>{kicker}</span>
        <span style={{ font: compact ? '500 20px/1.2 var(--font-heading)' : '500 clamp(22px,2.2vw,28px)/1.15 var(--font-heading)', letterSpacing: '-.02em', textWrap: 'balance' }}>{heading || 'Get notified when new dates are posted.'}</span>
        {note ? <span style={{ fontSize: '13px', lineHeight: 1.5, color: 'var(--color-neutral-400)' }}>{note}</span> : null}
        {framed ? null : <span style={{ marginTop: '6px', fontSize: '14px', lineHeight: 1.55, color: 'var(--color-neutral-300)', textWrap: 'pretty' }}>{notifyIntro(programs, checked)}</span>}
      </div>
      {f.sent ? (
        <Sent pad="0" head="You're on the list." copy="We'll email you as soon as dates are posted." again="Add another" onAgain={() => { f.reset(); setPicked(checked); setMarketing(false); }} />
      ) : (
        <form onSubmit={f.onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,170px),1fr))', gap: '12px' }}>
            <Field label="Name" need="req"><input className="ua-input" name="name" required autoComplete="name" /></Field>
            <Field label="Email" need="req"><input className="ua-input" name="email" required type="email" placeholder="you@email.com" autoComplete="email" /></Field>
            {region ? null : <Field label="Region"><select className="ua-input" name="region"><option value="">All regions</option>{regions.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></Field>}
          </div>
          <fieldset style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
            <legend style={{ padding: 0, marginBottom: '8px', fontSize: '12px', color: 'var(--color-neutral-400)' }}>Notify me about<span aria-hidden="true" style={{ color: 'var(--color-accent)' }}> *</span></legend>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: compact ? '6px' : '8px' }}>
              {programs.map((p) => (
                <label key={p.id} style={pill(picked.includes(p.id))}>
                  <input type="checkbox" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} style={{ accentColor: 'var(--color-accent)', margin: 0 }} />{p.name}
                </label>
              ))}
            </div>
          </fieldset>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', fontSize: '13px', lineHeight: 1.5, color: 'var(--color-neutral-300)', cursor: 'pointer' }}>
            <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} style={{ accentColor: 'var(--color-accent)', margin: '3px 0 0', flex: 'none' }} />
            {MARKETING_CONSENT}
          </label>
          <FormGuard error={f.error || ''} />
          <SubmitButton busy={f.busy}>{f.busy ? 'Sending…' : 'Notify me →'}</SubmitButton>
        </form>
      )}
    </div>
  );
}

// The sign-up as a call to action: heading, the Studio note and a Notify me button that opens the form
// in a pop-up (home page, under Play for us). `compact` beside the session cards, else full width.
export function NotifyTeaser({ compact = false, kicker = 'Stay in the loop', heading, note, label = 'Notify me', ...signup }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '14px 32px', padding: compact ? '22px 18px 0' : '28px 0 0', borderTop: '1px solid var(--color-divider)' }}>
      <div style={{ flex: '1 1 280px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <span style={{ fontSize: '11px', letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--color-accent)' }}>{kicker}</span>
        <span style={{ font: compact ? '500 20px/1.2 var(--font-heading)' : '500 clamp(22px,2.2vw,28px)/1.15 var(--font-heading)', letterSpacing: '-.02em', textWrap: 'balance' }}>{heading || 'Get notified when new dates are posted.'}</span>
        {note ? <span style={{ fontSize: '13px', lineHeight: 1.5, color: 'var(--color-neutral-400)' }}>{note}</span> : null}
      </div>
      <NotifyButton label={label} style={{ flex: compact ? '1 1 100%' : 'none', justifyContent: 'center', minHeight: '48px' }} kicker={kicker} heading={heading} note={note} {...signup} />
    </div>
  );
}

// A "Get notified" button that opens the mailing list sign-up in a pop-up (the Tryouts page's empty
// Academy, Club, Futures and Recreation sections). Escape, × or a click outside closes it.
export function NotifyButton({ label = 'Get notified', style, ...signup }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="hv-t14" style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', minHeight: '44px', padding: '0 18px', borderRadius: '8px', border: '1px solid #78b7b3', background: 'transparent', color: '#b5e1dd', font: '500 14px/1 var(--font-body)', ...style }}>{label} →</button>
      {open ? <NotifyModal signup={signup} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
function NotifyModal({ signup, onClose }) {
  const [shown, setShown] = useState(false);
  const close = () => { setShown(false); setTimeout(onClose, 220); };
  useEffect(() => {
    requestAnimationFrame(() => setShown(true));
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    window.addEventListener('keydown', onKey, true);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey, true); document.body.style.overflow = overflow; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div onClick={close} style={{ position: 'fixed', inset: 0, zIndex: 150, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'clamp(10px,3vw,40px)', background: 'rgba(10,11,16,.74)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)', opacity: shown ? 1 : 0, transition: 'opacity .22s ease' }}>
      <div role="dialog" aria-modal="true" aria-label="Get notified" onClick={(e) => e.stopPropagation()} style={{ position: 'relative', width: '100%', maxWidth: '520px', maxHeight: '100%', overflowY: 'auto', padding: 'clamp(22px,3vw,32px)', borderRadius: '16px', background: 'var(--color-surface)', boxShadow: 'var(--shadow-lg),0 0 0 1px var(--color-accent-800)', transform: shown ? 'none' : 'scale(.94) translateY(16px)', transition: 'transform .4s cubic-bezier(.2,.8,.2,1)' }}>
        <button type="button" onClick={close} aria-label="Close" autoFocus className="hv-outline" style={{ position: 'absolute', top: '16px', right: '16px', cursor: 'pointer', width: '40px', height: '40px', borderRadius: '8px', border: '1px solid var(--color-divider)', background: 'transparent', color: 'var(--color-text)', fontSize: '17px' }}>×</button>
        <NotifySignup {...signup} compact framed={false} />
      </div>
    </div>,
    document.body,
  );
}
