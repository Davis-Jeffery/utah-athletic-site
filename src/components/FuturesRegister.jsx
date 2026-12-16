// /futures/register/: register one or more players for one or more Futures sessions and pay once.
// Each player picks their sessions; a session can have age groups (e.g. U4 to U5 and U6 to U8), each
// with its own price and class times, and the player's birth date puts them in theirs. A player with
// several sessions gets the program's multi-session savings (studio/shared/futuresPricing.ts). Parent, emergency contact and waivers
// (Studio > Settings > Waivers) are asked once. The server re-checks everything and sets the price
// (src/pages/api/futures/checkout.ts); this page only collects details and shows the total.
import React, { useEffect, useMemo, useState } from 'react';
import { CalendarBlank, MapPin, Plus, X } from '@phosphor-icons/react';
import { money, sessionLabel } from '../lib/schedule';
import { ageFor, ageProblem, bundleLine, groupFor, priceFor, quotePlayer } from '../../studio/shared/futuresPricing';
import { ACC, Field, FormGuard, GroupSchedules, useSubmit, useToday } from './ui.jsx';

const box = { borderRadius: '14px', background: 'var(--color-surface)', boxShadow: 'var(--shadow-md)' };
const legend = { padding: 0, marginBottom: '12px', font: '500 20px/1.1 var(--font-heading)', letterSpacing: '-.02em', color: 'var(--color-text)' };
const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: '12px' };
const kicker = { fontSize: '11px', letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--color-accent)' };
const MAX_PLAYERS = 6;
const usd = (n) => (Number.isInteger(n) ? money(n) : '$' + n.toFixed(2));

let n = 0;
const blank = (sessions = []) => ({ key: `p${n++}`, playerFirst: '', playerLast: '', birthDate: '', gender: '', medical: '', sessions });
const NO_CONTACT = { parentName: '', email: '', phone: '', emergencyName: '', emergencyPhone: '' };

// What the family typed is kept in this tab (sessionStorage) when they go to Stripe, so the Back button
// or Stripe's cancel link brings it all back. Waivers are left unticked so they're accepted again.
// Cleared on the thank-you page (registered.astro) and ignored after 6 hours.
const DRAFT = 'ua_futures_draft';
const DRAFT_HOURS = 6;
const readDraft = () => {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT) || 'null');
    return d && Date.now() - d.at < DRAFT_HOURS * 3600e3 ? d : null;
  } catch { return null; }
};
const saveDraft = (players, contact) => {
  try { sessionStorage.setItem(DRAFT, JSON.stringify({ at: Date.now(), players: players.map(({ key, ...p }) => p), contact })); } catch { /* storage blocked: nothing kept */ }
};

export default function FuturesRegister({ sessions, waivers, bundles = [], builtOn }) {
  const today = useToday(builtOn);
  const [players, setPlayers] = useState(() => [blank()]);
  const [cancelled, setCancelled] = useState(false);
  const [contact, setContact] = useState(NO_CONTACT);
  const setC = (k) => (e) => { const v = e.currentTarget.value; setContact((c) => ({ ...c, [k]: v })); };

  const open = sessions.filter((s) => s.end >= today && sessionLabel(s, today).canJoin);
  const byId = useMemo(() => new Map(sessions.map((s) => [s.id, s])), [sessions]);

  // Coming back from Stripe: put back what was typed (sessions that have since closed are dropped).
  // Otherwise a link names a session: it's ticked for the first player. With only one open session, it's ticked anyway.
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const id = q.get('session');
    setCancelled(q.get('cancelled') === '1');
    const d = readDraft();
    if (d?.players?.length) {
      const ok = new Set(open.map((s) => s.id));
      setPlayers(d.players.slice(0, MAX_PLAYERS).map((p) => ({ ...blank(), ...p, sessions: (p.sessions ?? []).filter((x) => ok.has(x)), key: `p${n++}` })));
      setContact({ ...NO_CONTACT, ...d.contact });
      return;
    }
    const pick = open.find((s) => s.id === id) ?? (open.length === 1 ? open[0] : undefined);
    if (pick) setPlayers((ps) => ps.map((p, i) => (i === 0 && !p.sessions.length ? { ...p, sessions: [pick.id] } : p)));
  }, []);

  const update = (key, patch) => setPlayers((ps) => ps.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  const toggle = (key, id) => setPlayers((ps) => ps.map((p) => (p.key !== key ? p : { ...p, sessions: p.sessions.includes(id) ? p.sessions.filter((x) => x !== id) : [...p.sessions, id] })));

  // Each player's sessions, priced for their age, with their own multi-session savings.
  const quotes = players.map((p) => {
    const list = p.sessions.map((id) => byId.get(id)).filter(Boolean).sort((a, b) => a.start.localeCompare(b.start));
    const prices = list.map((s) => priceFor(s, ageFor(s, p.birthDate)));
    return { p, list, prices, q: quotePlayer(prices, bundles) };
  });
  const total = Math.round(quotes.reduce((a, x) => a + x.q.total * 100, 0)) / 100;
  const saved = Math.round(quotes.reduce((a, x) => a + x.q.off * 100, 0)) / 100;
  const picked = quotes.reduce((a, x) => a + x.list.length, 0);
  const blocked = quotes.flatMap(({ p, list }, i) => list.map((s) => {
    const why = ageProblem(s, ageFor(s, p.birthDate));
    return why && `${p.playerFirst.trim() || `Player ${i + 1}`} can't join ${s.name}. ${why} Untick it to continue.`;
  }).filter(Boolean));

  const f = useSubmit(
    (fields) => ({
      players: players.map(({ key, ...p }) => p),
      // The waivers ticked, by id; the server checks every required one is there.
      waivers: waivers.filter((w) => fields[`waiver-${w.id}`] === 'on').map((w) => w.id),
    }),
    '/api/futures/checkout/',
  );
  const submit = async (e) => {
    const out = await f.onSubmit(e);
    if (out?.url) { saveDraft(players, contact); location.href = out.url; }
  };
  // The browser can bring this page back from its cache, still showing "Opening secure payment…".
  useEffect(() => {
    const back = (e) => { if (e.persisted) f.reset(); };
    addEventListener('pageshow', back);
    return () => removeEventListener('pageshow', back);
  }, []);
  const savingsNote = bundleLine(bundles);

  if (!open.length) {
    return (
      <main style={{ maxWidth: '1360px', margin: '0 auto', padding: '8px clamp(16px,4vw,56px) 96px' }}>
        <section style={{ ...box, padding: 'clamp(20px,3vw,32px)' }}>
          <p style={{ margin: 0, fontSize: '16px', lineHeight: 1.6, color: 'var(--color-neutral-400)' }}>No Futures session is open for registration right now. <a href="/futures/">See upcoming dates →</a></p>
        </section>
      </main>
    );
  }

  return (
    <main className="ua-fr" style={{ maxWidth: '1360px', margin: '0 auto', padding: '8px clamp(16px,4vw,56px) 96px', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(280px,380px)', gap: '24px', alignItems: 'start' }}>
      <form onSubmit={submit} style={{ ...box, minWidth: 0, padding: 'clamp(20px,3vw,32px)', position: 'relative', display: 'flex', flexDirection: 'column', gap: '30px' }} className="ua-fr-form">
        {cancelled ? <p role="status" style={{ margin: 0, fontSize: '14px', color: 'var(--color-accent-300)' }}>Payment was cancelled, so you're not registered yet. You can try again below.</p> : null}

        {players.map((p, i) => (
          <PlayerCard key={p.key} p={p} i={i} count={players.length} open={open} today={today}
            onChange={(patch) => update(p.key, patch)} onToggle={(id) => toggle(p.key, id)}
            onRemove={() => setPlayers((ps) => ps.filter((x) => x.key !== p.key))} />
        ))}
        {players.length < MAX_PLAYERS ? (
          <button type="button" onClick={() => setPlayers((ps) => [...ps, blank()])} className="hv-t16" style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', minHeight: '44px', padding: '0 16px', background: 'transparent', border: '1px dashed var(--color-accent)', color: 'var(--color-accent)', font: '500 15px/1 var(--font-body)', borderRadius: '8px' }}>
            <Plus aria-hidden="true" /> Add another player
          </button>
        ) : null}

        <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
          <legend style={legend}>Parent or guardian</legend>
          <div style={grid}>
            <Field label="Full name"><input className="ua-input" name="parentName" value={contact.parentName} onChange={setC('parentName')} required autoComplete="name" /></Field>
            <Field label="Email"><input className="ua-input" name="email" value={contact.email} onChange={setC('email')} required type="email" autoComplete="email" placeholder="you@email.com" /></Field>
            <Field label="Phone"><input className="ua-input" name="phone" value={contact.phone} onChange={setC('phone')} required type="tel" autoComplete="tel" placeholder="(801) 555-0123" /></Field>
          </div>
        </fieldset>
        <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
          <legend style={legend}>Emergency contact</legend>
          <div style={grid}>
            <Field label="Name"><input className="ua-input" name="emergencyName" value={contact.emergencyName} onChange={setC('emergencyName')} required placeholder="Someone other than you, if possible" /></Field>
            <Field label="Phone"><input className="ua-input" name="emergencyPhone" value={contact.emergencyPhone} onChange={setC('emergencyPhone')} required type="tel" /></Field>
          </div>
        </fieldset>
        {waivers.length ? (
          <fieldset style={{ border: 0, margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '22px' }}>
            <legend style={legend}>{waivers.length > 1 ? 'Waivers' : 'Waiver'}</legend>
            {waivers.map((w) => (
              <div key={w.id} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {waivers.length > 1 || w.title ? <span style={{ font: '500 16px/1.2 var(--font-heading)' }}>{w.title}</span> : null}
                <div tabIndex={0} aria-label={`${w.title} text`} style={{ maxHeight: '220px', overflowY: 'auto', padding: '14px 16px', borderRadius: '8px', background: 'var(--color-bg)', boxShadow: 'inset 0 0 0 1px var(--color-divider)', fontSize: '13px', lineHeight: 1.6, color: 'var(--color-neutral-300)', whiteSpace: 'pre-wrap' }}>
                  {w.text}
                </div>
                <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', fontSize: '14px', lineHeight: 1.5, color: 'var(--color-neutral-300)' }}>
                  <input type="checkbox" name={`waiver-${w.id}`} required style={{ marginTop: '3px', width: '18px', height: '18px', accentColor: ACC }} />
                  {w.checkboxLabel || `I'm the parent or guardian of ${players.length > 1 ? 'every player above' : 'the player'}, and I've read and accept the ${w.title}.`}
                </label>
              </div>
            ))}
          </fieldset>
        ) : null}
        <FormGuard error={f.error || (blocked.length ? blocked[0] : '')} />
        <button type="submit" disabled={f.busy || !picked || blocked.length > 0} className="hv-t16" style={{ opacity: f.busy || !picked || blocked.length ? 0.6 : 1, cursor: picked && !blocked.length ? 'pointer' : 'not-allowed', minHeight: '52px', background: 'rgba(120,183,179,.08)', border: '1px solid var(--color-accent)', color: 'var(--color-accent)', font: '500 16px/1 var(--font-body)', borderRadius: '8px' }}>
          {f.busy ? 'Opening secure payment…' : picked ? `Continue to payment · ${usd(total)} →` : 'Pick a session to continue'}
        </button>
        <span style={{ fontSize: '12px', color: 'var(--color-neutral-500)' }}>You'll pay on Stripe's secure page. Spots are confirmed once payment goes through.</span>
      </form>

      <aside className="ua-fr-sum" style={{ ...box, position: 'sticky', top: '96px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <span style={kicker}>Your registration</span>
        {picked ? quotes.filter((x) => x.list.length).map(({ p, list, prices, q }, i) => (
          <div key={p.key} style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingBottom: '14px', borderBottom: '1px solid var(--color-divider)' }}>
            <span style={{ font: '500 17px/1.2 var(--font-heading)' }}>{p.playerFirst ? `${p.playerFirst} ${p.playerLast}`.trim() : `Player ${players.indexOf(p) + 1}`}</span>
            {list.map((s, j) => (
              <span key={s.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '14px', color: 'var(--color-neutral-300)' }}>
                <span style={{ minWidth: 0 }}>{s.name} · {s.regionLabel}{(() => { const g = groupFor(s, ageFor(s, p.birthDate)); return g && s.groups.length > 1 && g.label ? ` · ${g.label}` : ''; })()}</span>
                <span style={{ flex: 'none', fontVariantNumeric: 'tabular-nums' }}>{usd(prices[j])}</span>
              </span>
            ))}
            {q.off ? (
              <span style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '14px', color: 'var(--color-accent-300)' }}>
                <span>Multi-session savings ({list.length} sessions)</span><span style={{ flex: 'none', fontVariantNumeric: 'tabular-nums' }}>−{usd(q.off)}</span>
              </span>
            ) : null}
          </div>
        )) : <span style={{ fontSize: '14px', lineHeight: 1.6, color: 'var(--color-neutral-400)' }}>Pick sessions for each player and the total shows here.</span>}
        {picked ? (
          <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px' }}>
            <span style={{ fontSize: '14px', color: 'var(--color-neutral-300)' }}>Total{saved ? ` · you save ${usd(saved)}` : ''}</span>
            <span style={{ font: '500 32px/1 var(--font-heading)', letterSpacing: '-.03em', color: ACC, fontVariantNumeric: 'tabular-nums' }}>{usd(total)}</span>
          </span>
        ) : null}
        {quotes.some((x) => x.list.length && !x.p.birthDate) ? <span style={{ fontSize: '12px', color: 'var(--color-neutral-500)' }}>Prices can depend on age group. Add each player's birth date to see theirs.</span> : null}
        {savingsNote ? <span style={{ fontSize: '13px', lineHeight: 1.5, color: 'var(--color-accent-300)' }}>{savingsNote}.</span> : null}
      </aside>
      <style>{`@media (max-width: 900px) { .ua-fr { grid-template-columns: minmax(0,1fr) !important; } .ua-fr-sum { position: static !important; } }`}</style>
    </main>
  );
}

// One player: their details, then the open sessions to tick, each priced for their age group.
function PlayerCard({ p, i, count, open, today, onChange, onToggle, onRemove }) {
  const set = (k) => (e) => onChange({ [k]: e.currentTarget.value });
  const name = p.playerFirst.trim() || `player ${i + 1}`;
  return (
    <fieldset style={{ border: 0, margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <legend style={{ ...legend, display: 'flex', alignItems: 'center', gap: '12px', width: '100%' }}>
        <span>{count > 1 ? `Player ${i + 1}` : 'Player'}</span>
        {count > 1 ? (
          <button type="button" onClick={onRemove} style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', background: 'none', border: 0, color: 'var(--color-neutral-400)', font: '500 13px/1 var(--font-body)' }}>
            <X aria-hidden="true" /> Remove
          </button>
        ) : null}
      </legend>
      <div style={grid}>
        <Field label="First name"><input className="ua-input" value={p.playerFirst} onChange={set('playerFirst')} required autoComplete="off" /></Field>
        <Field label="Last name"><input className="ua-input" value={p.playerLast} onChange={set('playerLast')} required autoComplete="off" /></Field>
        <Field label="Birth date"><input className="ua-input" value={p.birthDate} onChange={set('birthDate')} required type="date" max={today} /></Field>
        <Field label="Gender"><select className="ua-input" value={p.gender} onChange={set('gender')} required><option value="" disabled>Pick one</option><option>Boy</option><option>Girl</option></select></Field>
      </div>
      <Field label="Allergies or medical notes (optional)"><textarea className="ua-input" value={p.medical} onChange={set('medical')} rows={2} placeholder="Anything coaches should know" /></Field>
      <div role="group" aria-label={`Sessions for ${name}`} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <span style={{ fontSize: '14px', color: 'var(--color-neutral-300)' }}>Sessions for {name}</span>
        {open.map((s) => {
          const age = ageFor(s, p.birthDate), on = p.sessions.includes(s.id), why = ageProblem(s, age);
          // The player's own age group (once the birth date is in): its price and its class times.
          const g = groupFor(s, age);
          const many = s.groups.length > 1;
          const priceText = g ? usd(g.cost) : s.agePriceLine ?? usd(priceFor(s, age));
          const shown = g ? [g] : s.groups;
          const count = shown.reduce((a, x) => a + x.classes.length, 0);
          return (
            <div key={s.id} style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '13px 14px', borderRadius: '8px', background: on ? 'rgba(120,183,179,.1)' : 'var(--color-bg)', boxShadow: `inset 0 0 0 1px ${on ? '#78b7b3' : 'var(--color-divider)'}`, opacity: why && !on ? 0.55 : 1 }}>
              <label style={{ cursor: why && !on ? 'not-allowed' : 'pointer', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                <input type="checkbox" checked={on} disabled={!!why && !on} onChange={() => onToggle(s.id)} style={{ marginTop: '3px', width: '18px', height: '18px', flex: 'none', accentColor: ACC }} />
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <span style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'baseline' }}>
                    <span style={{ font: '500 16px/1.2 var(--font-heading)', color: on ? 'var(--color-accent-300)' : 'var(--color-text)' }}>{s.name} · {s.regionLabel}</span>
                    <span style={{ flex: 'none', maxWidth: '50%', font: '500 16px/1.2 var(--font-heading)', fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{priceText}</span>
                  </span>
                  <span style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: '12px', color: 'var(--color-neutral-400)' }}>
                    <span>{g && many && g.label ? `${g.label} group` : s.ages}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><CalendarBlank aria-hidden="true" />{s.dates}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><MapPin aria-hidden="true" />{s.venueName}</span>
                  </span>
                  {why ? <span style={{ fontSize: '12px', color: 'var(--color-alert)' }}>{why}</span> : null}
                </span>
              </label>
              {count ? (
                <div style={{ paddingLeft: '30px' }}>
                  <GroupSchedules groups={shown} summary={g && many ? `${count} ${count === 1 ? 'class' : 'classes'} for the ${g.label} group` : undefined} />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
