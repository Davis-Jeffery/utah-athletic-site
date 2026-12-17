// /tryouts: sticky Region and Level filters (synced to ?region=&level= and the ua_region
// cookie), results grouped by level, the Academy invitation form and supporting cards.
import React, { useEffect, useState } from 'react';
import { MapPin, CalendarBlank, Clock, Backpack, CalendarX, UserCircle, Check } from '@phosphor-icons/react';
import { ORDER, REGION_ORDER } from '../data/site';
import { orderOf } from '../../studio/shared/sections';
import { fmtDate, tryoutsFor, readRegion, rememberRegion, sessionsFor, sessionLabel, sessionAction, regDone, earlyText, money, priceOn } from '../lib/schedule';
import { ACC, Field, GroupSchedules, FormGuard, useSubmit, useToday } from './ui.jsx';

const LEVELS = [['', 'All levels'], ...ORDER.map((k) => [k, null])];
const seg = (on) => ({ background: on ? 'rgba(120,183,179,.16)' : 'transparent', color: on ? '#b5e1dd' : 'var(--color-neutral-300)', boxShadow: on ? 'inset 0 0 0 1px #78b7b3' : 'none' });
const label10 = { fontSize: '10px', letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--color-neutral-500)' };
const card = { display: 'flex', flexDirection: 'column', gap: '12px', padding: '20px', borderRadius: '12px', background: 'var(--color-surface)', boxShadow: 'var(--shadow-sm)' };

export default function TryoutsApp({ data }) {
  const today = useToday(data.builtOn);
  // 'all' shows every region; it's also where a visitor with no region starts.
  const [region, setRegion] = useState('all');
  const [level, setLevel] = useState('');
  const [fade, setFade] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const r = q.get('region') === 'all' ? null : readRegion();
    const l = q.get('level');
    if (r) setRegion(r);
    if (l && ORDER.includes(l)) setLevel(l);
  }, []);

  const update = (patch) => {
    setFade(true);
    setTimeout(() => {
      const r = patch.region ?? region, l = patch.level ?? level;
      setRegion(r); setLevel(l); setFade(false); invite.reset();
      rememberRegion(r === 'all' ? null : r);
      const u = new URL(location.href);
      u.searchParams.set('region', r);
      if (l) u.searchParams.set('level', l); else u.searchParams.delete('level');
      history.replaceState(null, '', u);
    }, 140);
  };

  // R is the picked region, null for all regions (the invite form then asks for one).
  const R = data.regions.find((x) => x.id === region) ?? null;
  const invite = useSubmit((f) => ({ form: 'invite', program: 'academy', region: R ? region : f.region }));
  const P = Object.fromEntries(data.programs.map((p) => [p.id, p]));
  // Contact card: the picked level's leaders here when it has some, else the region's, else the main office.
  const own = R && level && P[level].regions[region].status !== 'none' ? P[level].regions[region].leaders : [];
  const leads = own.length ? own : R ? R.leaders : [];
  const mail = R ? leads.find((l) => l.email)?.email : data.mainEmail;
  const regionLabel = (k) => data.regions.find((x) => x.id === k).label;
  // Other regions with dates posted for a program, for the "nothing here" cards.
  const postedIn = (id) => REGION_ORDER.filter((k) => k !== region && (P[id].kind === 'season' ? sessionsFor(data, id, k, today).length : tryoutsFor(data, { program: id, region: k }, today).length)).map(regionLabel);
  const levels = level ? [level] : ORDER;
  let count = 0;
  const blocks = levels.map((id) => {
    const p = P[id];
    if (!R) {
      // All regions: every region's tryouts or sessions, each labelled with its region.
      const kicker = `${p.name} · ${p.ages} · All regions`;
      if (p.kind === 'season') {
        const sessions = REGION_ORDER.flatMap((k) => sessionsFor(data, id, k, today).map((x) => ({ ...x, place: regionLabel(k) })));
        return sessions.length
          ? { id, p, kicker, title: sessions.length === 1 ? '1 session' : `${sessions.length} sessions`, sessions }
          : { id, p, kicker, title: 'No posted sessions', empty: true, head: 'Sessions to be announced', copy: `We'll post ${p.name} sessions here as soon as they're set.`, cta: 'Get notified', href: `/contact/?program=${id}` };
      }
      const rows = tryoutsFor(data, { program: id }, today).map((t) => ({ ...t, place: regionLabel(t.region) }));
      count += rows.reduce((n, t) => n + t.groups.length, 0);
      return rows.length
        ? { id, p, kicker, title: rows.length === 1 ? rows[0].name : `${rows.length} tryouts`, rows }
        : { id, p, kicker, title: 'No posted dates', empty: true, head: 'Dates to be announced', copy: `We'll post ${p.name} dates here as soon as they're set.`, cta: p.invite ? 'Request an invitation' : 'Get notified', href: p.invite ? '#invite' : `/contact/?program=${id}` };
    }
    const st = p.regions[region];
    const kicker = `${p.name} · ${p.ages} · ${R.label}`;
    if (st.status !== 'active') {
      const alt = REGION_ORDER.find((k) => p.regions[k].status === 'active');
      const altR = data.regions.find((x) => x.id === alt);
      return {
        id, p, kicker, title: st.status === 'soon' ? 'Coming ' + st.season : 'Not offered here', empty: true,
        head: st.status === 'soon' ? `${p.name} launches in ${R.label}: ${st.season}` : `${p.name} isn't offered in the ${R.label} region`,
        copy: st.status === 'soon'
          ? (p.invite ? `There are no ${R.label} ${p.name} tryouts yet. Request an invitation and the ${R.label} staff will contact you as the program opens.` : `Register interest and the ${R.label} team will contact you first when sign-up opens.`)
          : `${R.area} families are welcome at our ${altR.label} hub in ${p.regions[alt].hub}.`,
        cta: st.status === 'soon' ? (p.invite ? 'Request an invitation' : 'Register interest') : `See ${altR.label} ${p.name}`,
        href: st.status === 'soon' ? (p.invite ? '#invite' : `/${id}/${region}/`) : `/${id}/${alt}/`,
        elsewhere: postedIn(id),
      };
    }
    if (p.kind === 'season') {
      const sessions = sessionsFor(data, id, region, today);
      return sessions.length
        ? { id, p, kicker, title: sessions.length === 1 ? '1 session' : `${sessions.length} sessions`, sessions }
        : { id, p, kicker, title: 'No posted sessions', empty: true, head: 'Sessions to be announced', copy: `We'll post ${R.label} ${p.name} sessions here as soon as they're set.`, cta: 'Get notified when registration opens', href: `/${id}/${region}/#notify`, elsewhere: postedIn(id) };
    }
    const rows = tryoutsFor(data, { program: id, region }, today);
    // Each age group is a session families can register for.
    count += rows.reduce((n, t) => n + t.groups.length, 0);
    return rows.length
      // One tryout: its name is the heading ("2027 Academy Tryouts"); several: how many.
      ? { id, p, kicker, title: rows.length === 1 ? rows[0].name : `${rows.length} tryouts`, rows }
      : { id, p, kicker, title: 'No posted dates', empty: true, head: 'Dates to be announced', copy: `We'll post ${R.label} dates here as soon as they're set.`, cta: p.invite ? 'Request an invitation' : 'Get notified', href: p.invite ? '#invite' : `/contact/?region=${region}&program=${id}`, elsewhere: postedIn(id) };
  });
  // Sections the editor hid (Tryouts page > Hide sections). The region and level filters always show.
  const on = (k) => !data.hide.includes(k);
  const showInvite = levels.includes('academy') && on('invite');
  const contactHref = '/contact/?' + new URLSearchParams({ ...(R ? { region } : {}), ...(level ? { program: level } : {}) });

  // The sections under the filters, drawn in order by key.
  const SECTION = {
    sessions: () => (
      <>
        {blocks.map((b) => (
          <section key={b.id} aria-labelledby={`lv-${b.id}`} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: '11px', letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--color-accent)' }}>{b.kicker}</span>
                <h2 id={`lv-${b.id}`} style={{ margin: 0, font: '500 clamp(28px,3.2vw,40px)/1 var(--font-heading)', letterSpacing: '-.035em' }}>{b.title}</h2>
              </div>
              <a href={`/${b.id}/${R ? region + '/' : ''}`} style={{ fontSize: '13px', color: 'var(--color-accent-300)' }}>About {b.p.name} →</a>
            </div>

            {/* Each tryout: its dates, ages and players, then each age group with its days and Register. */}
            {b.rows ? b.rows.map((t) => (
              <div key={t.id} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', alignItems: 'baseline', fontSize: '14px', color: 'var(--color-neutral-300)' }}>
                  {b.rows.length > 1 ? <span style={{ font: '500 18px/1.2 var(--font-heading)', color: 'var(--color-text)' }}>{t.name}</span> : null}
                  <span>{t.place ? `${t.place} · ` : ''}{t.when} · {t.ages} · {t.players}</span>
                </span>
                {t.groups.map((r) => (
                  <div key={r.key} className="hv-row" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 20px', padding: '14px 16px', borderRadius: '10px', background: 'var(--color-surface)', boxShadow: 'var(--shadow-sm)', transition: 'box-shadow .2s' }}>
                    <Cell label="Age group" flex="1 1 120px"><span style={{ font: '500 18px/1 var(--font-heading)', letterSpacing: '-.02em' }}>{r.age}</span></Cell>
                    <Cell label="Gender" flex="0 1 70px">{r.gender}</Cell>
                    {/* Each day still to come: a tryout can run over several days, each with its own field and times. */}
                    <div style={{ flex: '4 1 420px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {r.left.map((d, i) => (
                        <div key={d.date + d.startTime} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 20px' }}>
                          <Cell label={r.left.length > 1 ? `Day ${i + 1}` : 'Date'} flex="1 1 120px">{fmtDate(d.date)}</Cell>
                          <Cell label="Time" flex="1 1 120px"><span style={{ whiteSpace: 'nowrap' }}>{d.time}</span></Cell>
                          <a href={d.mapUrl} target="_blank" rel="noopener" className="hv-link" style={{ flex: '2 1 200px', display: 'flex', flexDirection: 'column', gap: '4px', color: 'var(--color-text)' }}>
                            <span style={label10}>Location</span>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}><MapPin color={ACC} aria-hidden="true" />{d.venueName}</span>
                          </a>
                        </div>
                      ))}
                    </div>
                    {r.url
                      ? <a href={r.url} target="_blank" rel="noopener" aria-label={`Register for ${t.name}, ${r.age} ${r.gender}`} className="hv-t14" style={{ flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', minHeight: '44px', padding: '0 18px', borderRadius: '8px', border: '1px solid #78b7b3', color: '#b5e1dd', font: '500 14px/1 var(--font-body)', transition: 'background .2s' }}>Register →</a>
                      : <span style={{ flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '44px', padding: '0 18px', borderRadius: '8px', boxShadow: 'inset 0 0 0 1px var(--color-divider)', color: 'var(--color-neutral-400)', font: '500 14px/1 var(--font-body)' }}>Registration link coming soon</span>}
                  </div>
                ))}
              </div>
            )) : null}

            {b.empty ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px', padding: '22px', borderRadius: '12px', background: 'var(--color-surface)', boxShadow: '0 0 0 1px var(--color-divider)' }}>
                <span style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxWidth: '560px' }}>
                  <span style={{ font: '500 20px/1.2 var(--font-heading)' }}>{b.head}</span>
                  <span style={{ fontSize: '14px', lineHeight: 1.55, color: 'var(--color-neutral-400)' }}>{b.copy}</span>
                  {/* Dates posted in other regions: one click to see them all. */}
                  {b.elsewhere?.length ? (
                    <span style={{ fontSize: '14px', color: 'var(--color-neutral-300)' }}>
                      {b.elsewhere.join(' and ')} {b.elsewhere.length === 1 ? 'has' : 'have'} dates posted.{' '}
                      <a href={`/tryouts/?region=all&level=${b.id}`} onClick={(e) => { e.preventDefault(); update({ region: 'all', level: b.id }); }} style={{ color: 'var(--color-accent-300)', whiteSpace: 'nowrap' }}>See all regions →</a>
                    </span>
                  ) : null}
                </span>
                <a href={b.href} className="hv-t14" style={{ display: 'flex', alignItems: 'center', minHeight: '44px', padding: '0 18px', borderRadius: '8px', border: '1px solid #78b7b3', color: '#b5e1dd', font: '500 14px/1 var(--font-body)' }}>{b.cta} →</a>
              </div>
            ) : null}

            {b.sessions ? (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,280px),1fr))', gap: '10px' }}>
                  {b.sessions.map((s) => {
                    const l = sessionLabel(s, today), act = sessionAction(s, today), done = regDone(l.status);
                    // The price, with the early bird and when it ends (counting down in its last week); not once registration is over.
                    const price = s.agePriceLine ?? (({ cost, regular, ends }) => ends ? `${money(cost)}, ${earlyText(ends, today).text.replace('Early bird', 'early bird')}, then ${money(regular)}` : money(cost))(priceOn(s, today));
                    return (
                      <div key={s.id} style={card}>
                        <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
                          <span style={{ font: '500 24px/1 var(--font-heading)', letterSpacing: '-.03em' }}>{s.name}</span>
                          <span style={{ fontSize: '12px', letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--color-accent-300)' }}>{s.place ? `${s.place} · ` : ''}{s.ages}</span>
                        </span>
                        <span style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '14px', color: 'var(--color-neutral-300)' }}>
                          <span style={{ display: 'flex', gap: '8px', alignItems: 'center' }}><CalendarBlank color={ACC} aria-hidden="true" />{done ? s.dates : `${s.dates} · ${price}`}</span>
                          <a href={s.mapUrl} target="_blank" rel="noopener" className="hv-link" style={{ display: 'flex', gap: '8px', alignItems: 'center', color: 'var(--color-neutral-300)' }}><MapPin color={ACC} aria-hidden="true" />{s.venueName}</a>
                          <span style={{ display: 'flex', gap: '8px', alignItems: 'center' }}><Clock color={l.soon ? 'var(--color-alert)' : ACC} aria-hidden="true" /><span style={l.soon ? { color: 'var(--color-alert)', fontWeight: 600 } : undefined}>{l.text}</span></span>
                        </span>
                        {s.groups?.length ? <GroupSchedules groups={s.groups} /> : null}
                        {act.kind === 'schedule'
                          ? <a href={act.href} target="_blank" rel="noopener" className="hv-t14" style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '44px', borderRadius: '8px', border: '1px solid #78b7b3', color: '#b5e1dd', font: '500 14px/1 var(--font-body)' }}>View {s.name} schedule →</a>
                          : act.kind === 'signup'
                          ? <a href={s.url} {...(/^https?:/.test(s.url) ? { target: '_blank', rel: 'noopener' } : {})} className="hv-t14" style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '44px', borderRadius: '8px', border: '1px solid #78b7b3', color: '#b5e1dd', font: '500 14px/1 var(--font-body)' }}>Sign up for {s.name} →</a>
                          : <span style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '44px', borderRadius: '8px', boxShadow: 'inset 0 0 0 1px var(--color-divider)', color: 'var(--color-neutral-400)', font: '500 14px/1 var(--font-body)' }}>{act.kind === 'soon' ? act.label : l.text}</span>}
                      </div>
                    );
                  })}
                </div>
                <span style={{ fontSize: '13px', color: 'var(--color-neutral-500)' }}>{b.p.name} has no tryouts. Every player who signs up is placed on a team.</span>
              </>
            ) : null}
          </section>
        ))}
      </>
    ),
    invite: () => (
          <section id="invite" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,360px),1fr))', gap: '24px', padding: 'clamp(20px,3vw,32px)', borderRadius: '14px', background: 'radial-gradient(ellipse at 0% 0%,rgba(120,183,179,.14),transparent 60%),var(--color-surface)', boxShadow: '0 0 0 1px var(--color-accent-800)', scrollMarginTop: '120px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <span style={{ fontSize: '11px', letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--color-accent)' }}>Academy · {R ? R.label : 'All regions'}</span>
              <h2 style={{ margin: 0, font: '500 clamp(28px,3.2vw,40px)/1.02 var(--font-heading)', letterSpacing: '-.035em', textWrap: 'balance' }}>Request an invitation to trial</h2>
              <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.6, color: 'var(--color-neutral-400)', textWrap: 'pretty' }}>Can't make a posted date, or want to be seen sooner? Apply and the {R ? `${R.label} ` : ''}Academy staff will invite you to a training session.</p>
            </div>
            {invite.sent ? (
              <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: '10px', justifyContent: 'center' }}>
                <span style={{ font: '500 26px/1.1 var(--font-heading)' }}>Request sent.</span>
                <span style={{ fontSize: '14px', color: 'var(--color-neutral-400)' }}>The {R ? `${R.label} ` : ''}Academy staff will reply within 5 days.</span>
              </div>
            ) : (
              <form onSubmit={invite.onSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: '10px', alignContent: 'start' }}>
                <Field label="Player first name"><input className="ua-input" name="playerFirst" required autoComplete="off" style={{ minHeight: '44px' }} /></Field>
                <Field label="Player last name"><input className="ua-input" name="playerLast" required autoComplete="off" style={{ minHeight: '44px' }} /></Field>
                <Field label="Age group"><select className="ua-input" name="birthYear" required style={{ minHeight: '44px' }}>{P.academy.ageGroups.map((y) => <option key={y}>{y}</option>)}</select></Field>
                <Field label="Position"><select className="ua-input" name="position" style={{ minHeight: '44px' }}><option value="">Select</option><option>Goalkeeper</option><option>Defender</option><option>Midfielder</option><option>Forward</option></select></Field>
                <Field label="Current club" style={{ gridColumn: '1 / -1' }}><input className="ua-input" name="club" required placeholder="Club and team" style={{ minHeight: '44px' }} /></Field>
                <Field label="Parent first name"><input className="ua-input" name="parentFirst" required autoComplete="given-name" style={{ minHeight: '44px' }} /></Field>
                <Field label="Parent last name"><input className="ua-input" name="parentLast" required autoComplete="family-name" style={{ minHeight: '44px' }} /></Field>
                <Field label="Parent email" style={{ gridColumn: '1 / -1' }}><input className="ua-input" name="email" required type="email" autoComplete="email" style={{ minHeight: '44px' }} /></Field>
                {R ? null : <Field label="Region"><select className="ua-input" name="region" required style={{ minHeight: '44px' }}>{data.regions.map((r) => <option key={r.id} value={r.id}>{r.label} · {r.area}</option>)}</select></Field>}
                <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: '8px' }}><FormGuard error={invite.error} /></div>
                <button type="submit" disabled={invite.busy} className="hv-t16" style={{ opacity: invite.busy ? 0.6 : 1, gridColumn: '1 / -1', cursor: 'pointer', minHeight: '48px', borderRadius: '8px', border: '1px solid #78b7b3', background: 'rgba(120,183,179,.08)', color: '#b5e1dd', font: '500 15px/1 var(--font-body)' }}>{invite.busy ? 'Sending…' : `Send to ${R ? `${R.label} ` : ''}Academy →`}</button>
              </form>
            )}
          </section>
    ),
    before: () => (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <span style={{ fontSize: '11px', letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--color-accent)' }}>Before you come · {R ? `${R.label} region` : 'All regions'}</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,280px),1fr))', gap: '10px' }}>
            <div style={card}>
              <CardHead Icon={Backpack}>What to bring</CardHead>
              {data.bring.map((b) => <span key={b} style={{ display: 'flex', gap: '10px', alignItems: 'center', fontSize: '14px', color: 'var(--color-neutral-300)' }}><Check color={ACC} aria-hidden="true" />{b}</span>)}
            </div>
            <div style={card}>
              <CardHead Icon={CalendarX}>Missed your date?</CardHead>
              <span style={{ fontSize: '14px', lineHeight: 1.6, color: 'var(--color-neutral-300)', textWrap: 'pretty' }}>Request a private trial with {R ? `the ${R.label}` : 'our'} staff. We'll invite your player to a regular training session with the right age group.</span>
              <a href={showInvite ? '#invite' : contactHref} className="hv-t14" style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '44px', borderRadius: '8px', border: '1px solid #78b7b3', color: '#b5e1dd', font: '500 14px/1 var(--font-body)' }}>Request a private trial →</a>
            </div>
            <div style={card}>
              <CardHead Icon={UserCircle}>{R ? `${R.label} contact` : 'Contact'}</CardHead>
              {leads.length ? leads.slice(0, 3).map((l) => (
                <span key={l.id} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}><span style={{ fontSize: '11px', letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--color-accent-300)' }}>{l.role}</span><span style={{ fontSize: '15px' }}>{l.name}</span></span>
              )) : <span style={{ fontSize: '14px', lineHeight: 1.6, color: 'var(--color-neutral-400)' }}>{R ? 'Leaders to be announced.' : 'Our main office will put you in touch with the right region.'}</span>}
              {mail ? <a href={'mailto:' + mail} style={{ fontSize: '14px' }}>{mail}</a> : null}
              <a href={contactHref} style={{ marginTop: 'auto', fontSize: '13px', color: 'var(--color-accent-300)' }}>{R ? `Contact the ${R.label} team` : 'Contact us'} →</a>
            </div>
          </div>
        </section>
    ),
  };
  return (
    <>
      <div style={{ position: 'sticky', top: 0, zIndex: 30 }}>
        <div style={{ background: 'linear-gradient(180deg,rgba(27,29,36,.97),rgba(21,23,29,.97))', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', boxShadow: 'inset 0 1px 0 rgba(120,183,179,.25),0 12px 30px rgba(0,0,0,.45)' }}>
          <div className="tf-bar" style={{ maxWidth: '1280px', margin: '0 auto', padding: '12px clamp(16px,4vw,56px)', display: 'flex', flexWrap: 'wrap', gap: '12px 28px', alignItems: 'center' }}>
            <div role="group" aria-label="Region" style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 }}>
              <span className="tf-label" style={label10}>Region</span>
              <div style={{ display: 'flex', gap: '4px', padding: '3px', borderRadius: '10px', background: 'var(--color-surface)' }}>
                {[{ id: 'all', label: 'All' }, ...data.regions].map((r) => (
                  <button key={r.id} type="button" aria-pressed={region === r.id} onClick={() => update({ region: r.id })} style={{ cursor: 'pointer', minHeight: '40px', padding: '0 16px', borderRadius: '8px', border: 0, font: '500 14px/1 var(--font-body)', transition: 'all .2s', ...seg(region === r.id) }}>{r.label}</button>
                ))}
              </div>
            </div>
            <div role="group" aria-label="Level" style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0, maxWidth: '100%' }}>
              <span className="tf-label" style={label10}>Level</span>
              <div style={{ display: 'flex', gap: '4px', padding: '3px', borderRadius: '10px', background: 'var(--color-surface)', overflowX: 'auto' }}>
                {LEVELS.map(([k, l]) => (
                  <button key={k || 'all'} type="button" aria-pressed={level === k} onClick={() => update({ level: k })} style={{ flex: 'none', cursor: 'pointer', minHeight: '40px', padding: '0 14px', borderRadius: '8px', border: 0, font: '500 14px/1 var(--font-body)', transition: 'all .2s', ...seg(level === k) }}>{l || P[k].name}</button>
                ))}
              </div>
            </div>
            <div className="tf-showing" style={{ marginLeft: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
              <span style={label10}>Showing</span>
              <span aria-live="polite" style={{ display: 'flex', alignItems: 'center', gap: '8px', minHeight: '40px', padding: '0 14px', borderRadius: '8px', background: 'rgba(120,183,179,.12)', boxShadow: 'inset 0 0 0 1px #78b7b3', font: '500 14px/1 var(--font-body)', color: '#e9e9ed', whiteSpace: 'nowrap' }}>
                <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: ACC, boxShadow: '0 0 8px #78b7b3' }} />
                {R ? R.label : 'All regions'} · {level ? P[level].name : 'All levels'}{count ? ` · ${count} session${count === 1 ? '' : 's'}` : ''}
              </span>
            </div>
          </div>
          <div style={{ height: '2px', background: 'linear-gradient(to right,transparent,#78b7b3 48px,#78b7b3 calc(100% - 48px),transparent)', opacity: 0.55 }} />
        </div>
      </div>

      <main style={{ maxWidth: '1280px', margin: '0 auto', padding: '28px clamp(16px,4vw,56px) 40px', display: 'flex', flexDirection: 'column', gap: '44px', opacity: fade ? 0.25 : 1, transition: 'opacity .2s' }}>
        {/* Sections in the editor's order (Studio > Tryouts page > Page layout); the filters above stay put. */}
        {orderOf('tryouts', data.order).filter((k) => (k === 'invite' ? showInvite : on(k))).map((k) => <React.Fragment key={k}>{SECTION[k]()}</React.Fragment>)}
      </main>
    </>
  );
}

const Cell = ({ label, flex, children }) => (
  <span style={{ flex, display: 'flex', flexDirection: 'column', gap: '4px' }}>
    <span style={label10}>{label}</span>
    <span style={{ fontSize: '14px' }}>{children}</span>
  </span>
);
const CardHead = ({ Icon, children }) => (
  <span style={{ display: 'flex', alignItems: 'center', gap: '10px', font: '500 18px/1 var(--font-heading)' }}><Icon size={22} color={ACC} aria-hidden="true" />{children}</span>
);
