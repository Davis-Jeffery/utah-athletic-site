// A program page (Academy, Club, Recreation, Futures), shown full screen over the home page.
// Overview tab: who it's for, development model, competition, season, week, comparison,
// leadership and regions. Region tabs render RegionTab.
import React from 'react';
import RichText from '../RichText.jsx';
import { Added, addedKeys, laidOut } from '../CustomSection.jsx';
import { MapPin } from '@phosphor-icons/react';
import { ORDER, PATHWAY, PYRAMID_POINTS as PTS, REGION_ORDER, NO_COACH_LIST } from '../../data/site';
import { tryoutsFor, money, sessionLabel, sessionAction, sessionsFor, regDone, earlyText, sessionPriceOn, lowestPrice, earlyNote, fmtDay } from '../../lib/schedule';
import { ACC, Kicker, SectionHead, Rule, Head, kick, fillHead } from '../ui.jsx';
import { RegionMenu } from '../SiteHeader.jsx';
import DevModel from './DevModel.jsx';
import CompareTable from './CompareTable.jsx';
import RegionTab from './RegionTab.jsx';
import RecFormats from '../RecFormats.jsx';
import SiteBanner from '../SiteBanner.jsx';
import { Season, WeekGrid, StaffGrid } from './sections.jsx';
import { orderOf } from '../../../studio/shared/sections';

// The map (d3 + geometry) loads only in the browser, after the page is up.
const UtahMap = React.lazy(() => import('../UtahMap.jsx'));

const ENROLLMENT = {
  trial: { label: 'Accepting player trial applications', cta: 'Apply for a player trial' },
  tryouts: { label: 'Open tryouts', cta: 'Register for tryouts' },
};
const poly = (id) => PTS[id].slice(0, id === 'pro' ? 3 : 4).map((q) => q.join(',')).join(' ');
// Regions running the program first, then coming soon, then not offered (North, South, West within each).
const RANK = { active: 0, soon: 1, none: 2 };
const regionsOf = (p) => [...REGION_ORDER].sort((a, b) => (RANK[p.regions[a].status] ?? 2) - (RANK[p.regions[b].status] ?? 2));
const statusSub = (r) => (r.status === 'active' ? r.hub : r.status === 'soon' ? 'Coming ' + r.season : 'Not offered');

export default function ProgramPage({ data, program: p, region, today, mounted, swap, regionMenu, copied, onClose, onSwitch, onRegion, onJoin, onCopy }) {
  const P = Object.fromEntries(data.programs.map((x) => [x.id, x]));
  const en = p.enrollment ? ENROLLMENT[p.enrollment] : null;
  const ctaLabel = en ? en.cta : p.cta;
  const firstTryout = p.enrollment === 'tryouts' ? tryoutsFor(data, { program: p.id }, today)[0] : null;
  // On a region tab the ages and price follow that region (Studio > Programs > Regions).
  const rr = region && p.regions[region].status === 'active' ? p.regions[region] : null;
  const ages = rr ? rr.ages : p.ages;
  // The lowest price on the visitor's date, with the early bird's end date and regular price when it applies.
  const price = lowestPrice((rr ? rr.price : p.price)?.items, today);
  const investment = price ? (price.from ? 'From ' : '') + money(price.cost) + (p.unit === 'per year' ? ' / year' : ' / season') : 'To be announced';
  const investmentNote = earlyNote(price, today);
  const status = en ? {
    label: en.label,
    next: p.enrollment === 'trial' ? p.nextTryout : firstTryout ? firstTryout.when : 'To be announced',
    reg: p.enrollment === 'trial' ? `Opens ${p.registrationOpens}` : 'Open now',
  } : null;
  // Rec and Futures list every region's open sessions in the hero; with none open it shows the program facts.
  const regionLabel = (k) => data.regions.find((r) => r.id === k)?.label ?? k;
  // Recreation and Futures: the sessions still to come (on a region tab, that region's), at the top of the page.
  const heroSessions = p.kind === 'season'
    ? (rr ? [region] : data.regions.map((r) => r.id)).flatMap((k) => sessionsFor(data, p.id, k, today))
      .sort((a, b) => a.start.localeCompare(b.start) || a.region.localeCompare(b.region))
    : [];

  return (
    <>
      {/* The site banner, here because the program view covers the page (Base.astro's copy hides on program pages). */}
      {data.banners.length ? <SiteBanner banners={data.banners} path={`/${p.id}/${region ? region + '/' : ''}`} builtOn={today} follow={false} /> : null}
      <div style={{ position: 'sticky', top: 0, zIndex: 10, display: 'flex', alignItems: 'center', gap: '16px', minHeight: '57px', padding: '7px clamp(16px,3vw,40px)', background: 'rgba(17,19,24,.88)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' }}>
        <button type="button" onClick={onClose} className="hv-ghost" style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: '12px', minHeight: '42px', cursor: 'pointer', background: 'transparent', border: '1px solid var(--color-divider)', color: 'var(--color-text)', padding: '0 14px 0 8px', borderRadius: '8px', font: '500 14px/1 var(--font-body)' }}>
          <svg viewBox="0 0 600 480" width="34" height="27" aria-hidden="true">
            <polygon points={poly('pro')} fill="rgba(120,183,179,.45)" />
            {ORDER.map((k) => <polygon key={k} points={poly(k)} fill={k === p.id ? ACC : 'rgba(233,233,237,.22)'} />)}
          </svg>
          ← All programs <span className="ov-esc" style={{ fontSize: '10px', color: 'var(--color-neutral-500)', border: '1px solid var(--color-divider)', borderRadius: '4px', padding: '3px 5px' }}>ESC</span>
        </button>
        <div style={{ marginRight: 'auto', display: 'flex', minWidth: 0 }}>
          <div className="ov-switcher" style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
            {ORDER.map((k) => {
              const on = k === p.id;
              return <button key={k} type="button" onClick={() => onSwitch(k)} aria-current={on ? 'page' : undefined} style={{ cursor: 'pointer', border: `1px solid ${on ? ACC : 'transparent'}`, background: on ? 'rgba(120,183,179,.1)' : 'transparent', color: on ? ACC : 'var(--color-neutral-300)', padding: '10px 12px', borderRadius: '7px', font: '500 13px/1 var(--font-body)', transition: 'all .2s' }}>{P[k].name}</button>;
            })}
          </div>
        </div>
        <RegionMenu {...regionMenu} />
        <button type="button" onClick={onJoin} className="ov-cta hv-t12" style={{ flex: 'none', cursor: 'pointer', minHeight: '42px', background: 'transparent', border: '1px solid var(--color-accent)', color: 'var(--color-accent)', font: '500 14px/1 var(--font-body)', padding: '0 16px', borderRadius: '8px' }}>{ctaLabel} →</button>
      </div>

      <div style={{ transform: swap ? 'translateY(24px)' : 'none', opacity: swap ? 0 : 1, transition: 'transform .5s cubic-bezier(.2,.8,.2,1),opacity .3s' }}>
        <section id="ovhero" style={{ position: 'relative', minHeight: 'min(80vh,760px)', display: 'flex', alignItems: 'flex-end', overflow: 'hidden' }}>
          <img src={p.img.src} alt={p.img.alt || ''} fetchPriority="high" decoding="async" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: p.img.pos, filter: 'grayscale(1) contrast(1.15) brightness(.62)' }} />
          <div style={{ position: 'absolute', inset: 0, background: '#78b7b3', mixBlendMode: 'color', opacity: 0.55 }} />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg,rgba(17,19,24,.25),rgba(17,19,24,.6) 50%,#111318),radial-gradient(ellipse at 15% 100%,rgba(120,183,179,.22),transparent 55%)' }} />
          <div style={{ position: 'relative', width: '100%', maxWidth: '1360px', margin: '0 auto', padding: '96px clamp(20px,4vw,56px) 44px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '12px', letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--color-accent)' }}>{p.tier}</span>
              <span style={{ width: '36px', height: '1px', background: 'var(--color-accent)' }} />
              <span style={{ display: 'flex', alignItems: 'baseline', gap: '8px', padding: '6px 11px', borderRadius: '8px', background: 'rgba(17,19,24,.55)', backdropFilter: 'blur(10px)', boxShadow: 'inset 0 0 0 1px rgba(120,183,179,.45)' }}>
                <span style={{ fontSize: '10px', letterSpacing: '.16em', textTransform: 'uppercase', color: 'var(--color-accent-300)' }}>Age groups</span>
                <span style={{ font: '500 15px/1 var(--font-heading)', letterSpacing: '-.01em', color: ACC, whiteSpace: 'nowrap' }}>{ages}</span>
              </span>
            </div>
            <h1 style={{ margin: 0, font: '500 clamp(72px,14vw,220px)/.86 var(--font-heading)', letterSpacing: '-.06em' }}>{p.name}</h1>
            <RichText as="p" style={{ margin: 0, maxWidth: '640px', fontSize: 'clamp(17px,1.5vw,21px)', lineHeight: 1.5, color: 'var(--color-neutral-200)', textWrap: 'pretty' }} text={p.tagline} />
            {status ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1px', marginTop: '10px', maxWidth: '1120px', borderRadius: '12px', overflow: 'hidden', background: 'var(--color-divider)', boxShadow: '0 18px 40px rgba(0,0,0,.35)' }}>
                <StatusCell flex="1.6 1 280px" k="Status"><span style={{ width: '9px', height: '9px', flex: 'none', borderRadius: '50%', background: ACC, boxShadow: '0 0 0 4px rgba(120,183,179,.18),0 0 12px #78b7b3' }} />{status.label}</StatusCell>
                <StatusCell k="Next open tryouts">{status.next}</StatusCell>
                <StatusCell k="Tryout registration">{status.reg}</StatusCell>
                <button type="button" onClick={onJoin} className="hv-t26" style={{ flex: '1 1 220px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', minHeight: '64px', padding: '16px 20px', border: 0, background: 'rgba(120,183,179,.16)', color: '#b5e1dd', font: '500 16px/1.2 var(--font-body)', textAlign: 'left', transition: 'background .2s' }}>{en.cta}<span style={{ fontSize: '20px' }}>→</span></button>
              </div>
            ) : p.kind === 'season' ? (
              <HeroSessions list={heroSessions} region={rr ? region : null} regionLabel={regionLabel} today={today} contactHref={`/contact/?program=${p.id}${rr ? `&region=${region}` : ''}`} onPick={(s) => onRegion(s.region, `session-${s.id}`)} />
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: '1px', marginTop: '10px', borderRadius: '10px', overflow: 'hidden', background: 'var(--color-divider)' }}>
                {[['Ages', ages], ['Competes in', p.line], ['Investment', investment, investmentNote], ['Training', p.commit]].map(([k, v, note]) => (
                  <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '16px 18px', background: 'rgba(27,29,36,.92)' }}>
                    <span style={{ fontSize: '11px', letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--color-neutral-500)' }}>{k}</span>
                    <span style={{ font: '500 20px/1.2 var(--font-heading)', letterSpacing: '-.02em' }}>{v}</span>
                    {note ? <span style={{ fontSize: '12px', color: 'var(--color-accent-300)' }}>{note}</span> : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <nav id="rnav" aria-label={`${p.name} regions`} style={{ position: 'sticky', top: '57px', zIndex: 9, background: 'rgba(17,19,24,.92)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}>
          <div style={{ maxWidth: '1360px', margin: '0 auto', padding: '0 clamp(20px,4vw,56px)', display: 'flex', alignItems: 'stretch', gap: '2px', overflowX: 'auto' }}>
            {[[null, 'Overview'], ...regionsOf(p).map((k) => [k, data.regions.find((r) => r.id === k).label])].map(([k, label]) => {
              const on = region === k, r = k ? p.regions[k] : null;
              return (
                <a key={label} href={`/${p.id}/${k ? k + '/' : ''}`} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); onRegion(k); }} aria-current={on ? 'page' : undefined} className="hv-faint"
                  style={{ flex: 'none', display: 'flex', flexDirection: 'column', gap: '6px', padding: '14px 18px 12px', minWidth: '104px', whiteSpace: 'nowrap', color: 'inherit', boxShadow: `inset 0 -2px 0 ${on ? ACC : 'transparent'}`, transition: 'box-shadow .2s,background .2s' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '8px', font: '500 16px/1 var(--font-heading)', letterSpacing: '-.01em', color: on ? 'var(--color-text)' : 'var(--color-neutral-400)' }}>
                    <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: r && r.status === 'active' ? ACC : 'transparent', boxShadow: `0 0 0 1px ${!r ? 'var(--color-neutral-500)' : r.status === 'none' ? 'var(--color-neutral-600)' : ACC}` }} />{label}
                  </span>
                  <span style={{ fontSize: '11px', color: on ? 'var(--color-neutral-300)' : 'var(--color-neutral-500)' }}>{r ? statusSub(r) : 'Every region'}</span>
                </a>
              );
            })}
            <span style={{ flex: 1 }} />
            {region ? (
              <button type="button" onClick={onCopy} title="Copy a shareable link to this region" className="hv-outline" style={{ alignSelf: 'center', flex: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px', minHeight: '36px', padding: '0 12px', borderRadius: '8px', border: '1px solid var(--color-divider)', background: 'transparent', color: 'var(--color-neutral-300)', font: '500 12px/1 ui-monospace,Menlo,monospace', transition: 'all .2s' }}>
                /{p.id}/{region}<span style={{ fontFamily: 'var(--font-body)', color: ACC }}>{copied ? 'Copied ✓' : 'Copy link'}</span>
              </button>
            ) : null}
          </div>
          <Rule />
        </nav>

        {region
          ? <RegionTab key={p.id + region} program={p} regionId={region} data={data} today={today} onRegion={onRegion} />
          : <Overview key={p.id} data={data} p={p} P={P} status={status} ctaLabel={ctaLabel} mounted={mounted} onJoin={onJoin} onSwitch={onSwitch} onRegion={onRegion} />}

        {p.hide.includes('explore') ? null : (
        <section style={{ background: 'var(--color-surface)', padding: '64px clamp(20px,4vw,56px) 88px' }}>
          <div style={{ maxWidth: '1360px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: '16px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, font: '500 clamp(30px,3.4vw,46px)/1 var(--font-heading)', letterSpacing: '-.035em' }}><Head h={data.heads.program.explore} /></h3>
              <button type="button" onClick={onClose} style={{ cursor: 'pointer', minHeight: '44px', background: 'transparent', border: 0, color: 'var(--color-accent)', font: '500 14px/1 var(--font-body)' }}>↑ Back to the pyramid</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,220px),1fr))', gap: '12px' }}>
              {ORDER.filter((k) => k !== p.id).map((k) => (
                <button key={k} type="button" onClick={() => onSwitch(k)} className="hv-lift" style={{ all: 'unset', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '12px', padding: '22px', borderRadius: '8px', background: 'var(--color-bg)', boxShadow: 'var(--shadow-sm)', transition: 'box-shadow .25s,transform .25s' }}>
                  <span style={{ fontSize: '11px', letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--color-accent)' }}>{P[k].num} · {P[k].ages}</span>
                  <span style={{ font: '500 38px/1 var(--font-heading)', letterSpacing: '-.04em' }}>{P[k].name}</span>
                  <span style={{ fontSize: '14px', color: 'var(--color-neutral-400)' }}>{P[k].line}</span>
                  <span style={{ fontSize: '14px', color: 'var(--color-accent)' }}>View program →</span>
                </button>
              ))}
            </div>
          </div>
        </section>
        )}
      </div>
    </>
  );
}

const StatusCell = ({ k, children, flex = '1 1 180px' }) => (
  <div style={{ flex, display: 'flex', flexDirection: 'column', gap: '8px', padding: '16px 18px', background: 'rgba(27,29,36,.94)' }}>
    <span style={{ fontSize: '11px', letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--color-neutral-500)' }}>{k}</span>
    <span style={{ display: 'flex', alignItems: 'center', gap: '10px', font: '500 19px/1.2 var(--font-heading)', letterSpacing: '-.02em' }}>{children}</span>
  </div>
);

function Overview({ data, p, P, status, ctaLabel, mounted, onJoin, onSwitch, onRegion }) {
  // Section headings (Site-wide components > Section headings), shared by all four programs.
  const H = data.heads.program, V = { program: p.name };
  // Sections in the editor's order (Studio > program > Page layout), less hidden ones and those with
  // nothing to show; the development model also follows Site-wide components. Numbers follow the
  // sections shown.
  const on = (k) => !p.hide.includes(k);
  const has = { dev: p.showDev, season: p.phases.length > 0, formats: !!p.formats };
  const order = orderOf('program', p.order, addedKeys(p.blocks)).filter((k) => on(k) && has[k] !== false);
  // Whether section `k` comes straight after `before` (spacing depends on it).
  const follows = (k, before) => order[order.indexOf(k) - 1] === before;
  const shown = order.filter((k) => !['cta', 'pathway'].includes(k));
  const num = (k) => String(shown.indexOf(k) + 1).padStart(2, '0');
  // The sections in the editor's order (program > Page layout), drawn by key.
  const SECTION = {
    who: () => (
      <section id="sec-overview" style={{ padding: '88px 0 64px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,400px),1fr))', gap: 'clamp(28px,4vw,64px)', alignItems: 'stretch' }}>
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '18px' }}>
            <Kicker>{kick(num('who'), H.who, V)}</Kicker>
            <h2 style={{ margin: 0, font: '500 clamp(38px,4.4vw,64px)/1 var(--font-heading)', letterSpacing: '-.04em', textWrap: 'balance' }}>{p.forHead}</h2>
            <RichText as="p" style={{ margin: 0, fontSize: '17px', lineHeight: 1.65, color: 'var(--color-neutral-300)', maxWidth: '520px', textWrap: 'pretty' }} text={p.intro} />
          </div>
          <div style={{ position: 'relative', minHeight: '260px', overflow: 'hidden', background: 'var(--color-bg)', clipPath: 'polygon(16% 0,100% 0,100% 100%,0 100%)' }}>
            <img src={p.photos.who.src} alt={p.photos.who.alt || `${p.name} players in action`} loading="lazy" decoding="async" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: p.photos.who.pos }} />
            <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: 'linear-gradient(180deg,transparent 55%,rgba(17,19,24,.75))' }} />
            <span style={{ position: 'absolute', right: '18px', bottom: '16px', pointerEvents: 'none', fontSize: '11px', letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--color-accent-300)' }}>{p.name} · {p.ages}</span>
          </div>
        </div>
      </section>
    ),
    cta: () => (
      <section style={{ position: 'relative', margin: follows('cta', 'who') ? '8px 0 24px' : '64px 0 24px', borderRadius: '16px', overflow: 'hidden', background: 'var(--color-bg)', boxShadow: '0 0 0 1px rgba(120,183,179,.3),0 24px 60px rgba(0,0,0,.45)' }}>
        <img src={p.photos.cta.src} alt={p.photos.cta.alt || ''} loading="lazy" decoding="async" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: p.photos.cta.pos, filter: 'grayscale(1) contrast(1.15) brightness(.7)' }} />
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: '#78b7b3', mixBlendMode: 'color', opacity: 0.5 }} />
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: 'linear-gradient(90deg,rgba(17,19,24,.94) 0%,rgba(17,19,24,.72) 50%,rgba(17,19,24,.35) 100%)' }} />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '20px 32px', flexWrap: 'wrap', padding: 'clamp(28px,3.4vw,44px) clamp(22px,4vw,52px)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '640px' }}>
            <Kicker size={11} color="var(--color-accent-300)">{status ? status.label : `${p.name} · ${p.ages}`}</Kicker>
            <h3 style={{ margin: 0, font: '500 clamp(32px,4vw,56px)/1 var(--font-heading)', letterSpacing: '-.045em', textWrap: 'balance' }}><Head h={H.cta} v={V} /></h3>
          </div>
          <button type="button" onClick={onJoin} className="hv-t18" style={{ flex: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '12px', minHeight: '50px', padding: '0 22px', borderRadius: '10px', border: '1px solid #78b7b3', background: 'rgba(17,19,24,.6)', backdropFilter: 'blur(8px)', color: '#b5e1dd', font: '500 16px/1 var(--font-body)', transition: 'background .2s,transform .2s' }}>{ctaLabel}<span style={{ fontSize: '18px' }}>→</span></button>
        </div>
      </section>
    ),
    dev: () => (
      <section id="sec-dev" style={{ padding: order[order.indexOf('dev') + 1] === 'pathway' ? '64px 0 32px' : '64px 0' }}>
        <DevModel program={p} num={num('dev')} kicker={fillHead(H.dev.kicker, V)} />
      </section>
    ),
    // Right under the development model it reads as part of it; elsewhere it's a section of its own.
    pathway: () => (
      <section id="sec-pathway" style={{ padding: follows('pathway', 'dev') ? '0 0 64px' : '64px 0' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <span style={{ fontSize: '11px', letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--color-neutral-500)' }}>{fillHead(H.pathway.kicker, V)}</span>
          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', alignItems: 'stretch', gap: '8px', flexWrap: 'wrap' }}>
            {PATHWAY.map(([k, label], i) => {
              const on = k === p.id;
              return (
                <li key={k} style={{ display: 'flex', alignItems: 'center', gap: '8px' }} aria-current={on ? 'step' : undefined}>
                  {i ? <span aria-hidden="true" style={{ fontSize: '13px', color: 'var(--color-neutral-600)' }}>→</span> : null}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', padding: '12px 16px', borderRadius: '8px', background: on ? 'rgba(120,183,179,.14)' : 'transparent', boxShadow: `inset 0 0 0 1px ${on ? ACC : 'var(--color-divider)'}` }}>
                    <span style={{ font: '500 16px/1 var(--font-heading)', color: on ? ACC : 'var(--color-neutral-300)' }}>{label}</span>
                    <span style={{ fontSize: '11px', minHeight: '11px', color: 'var(--color-neutral-500)' }}>{on ? 'You are here' : k === 'pro' ? 'Athletic Global' : ''}</span>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>
    ),
    leagues: () => (
      <section id="sec-leagues" style={{ padding: '64px 0', display: 'flex', flexDirection: 'column', gap: '32px' }}>
        <SectionHead kicker={kick(num('leagues'), H.leagues, V)} title={<Head h={H.leagues} v={V} />} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,280px),1fr))', gap: '12px' }}>
          {p.leagues.map((l) => {
            // A league with a website is a link to it.
            const Box = l.url ? 'a' : 'div';
            return (
            <Box key={l.name} {...(l.url ? { href: l.url, target: '_blank', rel: 'noopener' } : {})} className="hv-lift" style={{ display: 'flex', flexDirection: 'column', gap: '12px', minHeight: '220px', padding: '26px', borderRadius: '8px', background: 'linear-gradient(160deg,rgba(120,183,179,.1),transparent 50%),var(--color-surface)', boxShadow: 'var(--shadow-sm)', color: 'var(--color-text)', transition: 'box-shadow .25s,transform .25s' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
                <span style={{ fontSize: '11px', letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--color-accent)' }}>{l.level}</span>
                {l.logo ? <img src={l.logo.src} alt={l.logo.alt || `${l.name} logo`} width={l.lw || undefined} height={l.lh || undefined} loading="lazy" style={{ flex: 'none', width: l.lw ? l.lw + 'px' : 'auto', height: (l.lh || 72) + 'px', maxWidth: '120px', objectFit: 'contain', objectPosition: l.logo.pos, filter: 'drop-shadow(0 4px 12px rgba(0,0,0,.45))' }} /> : null}
              </div>
              <span style={{ font: '500 34px/1 var(--font-heading)', letterSpacing: '-.035em' }}>{l.name}</span>
              <RichText as="span" style={{ marginTop: 'auto', fontSize: '14px', lineHeight: 1.55, color: 'var(--color-neutral-400)' }} text={l.d} />
              {l.url ? <span style={{ fontSize: '13px', color: ACC }}>League website ↗</span> : null}
            </Box>
            );
          })}
        </div>
      </section>
    ),
    formats: () => (
      <section id="sec-formats" style={{ padding: '64px 0' }}>
        <RecFormats formats={p.formats} kicker={kick(num('formats'), H.formats, V)} title={<Head h={H.formats} v={V} />} />
      </section>
    ),
    season: () => <Season p={p} kicker={kick(num('season'), H.season, V)} title={<Head h={H.season} v={V} />} />,
    week: () => <WeekGrid week={p.week} note={p.commitNote} kicker={kick(num('week'), H.week, V)} title={<Head h={H.week} v={V} />} />,
    cost: () => (
      <section id="sec-cost" style={{ padding: '64px 0', display: 'flex', flexDirection: 'column', gap: '32px' }}>
        {p.fees ? <Fees p={p} kicker={kick(num('cost'), H.fees, V)} title={<Head h={H.fees} v={V} />} /> : (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '680px' }}>
              <Kicker>{kick(num('cost'), H.compare, V)}</Kicker>
              <h2 style={{ margin: 0, font: '500 clamp(38px,4.4vw,64px)/1 var(--font-heading)', letterSpacing: '-.04em', textWrap: 'balance' }}><Head h={H.compare} v={V} /></h2>
              <p style={{ margin: 0, fontSize: '16px', lineHeight: 1.6, color: 'var(--color-neutral-400)', textWrap: 'pretty' }}>Every program is built on the same standard. Here's how the experience grows as players move up the pathway.</p>
            </div>
            <CompareTable programs={data.programs} current={p.id} onPick={onSwitch} />
          </>
        )}
      </section>
    ),
    staff: () => (
      <section id="sec-staff" style={{ padding: '64px 0', display: 'flex', flexDirection: 'column', gap: '32px' }}>
        <SectionHead kicker={kick(num('staff'), H.staff, V)} title={p.leadershipHeading} maxWidth="640px" intro={p.leadershipIntro || `Utah Athletic leadership sets the standard for every region. Regional ${NO_COACH_LIST.includes(p.id) ? 'leaders are' : 'leaders and coaches are'} listed under each region.`} />
        {p.leadership.length ? null : <p style={{ margin: 0, fontSize: '16px', color: 'var(--color-neutral-400)' }}>Program leadership will be listed here soon.</p>}
        <StaffGrid people={p.leadership} />
      </section>
    ),
    regions: () => (
      <section id="sec-regions" style={{ padding: '64px 0 96px', display: 'flex', flexDirection: 'column', gap: '32px' }}>
        <SectionHead kicker={kick(num('regions'), H.regions, V)} title={<Head h={H.regions} v={V} />} maxWidth="640px" intro={fillHead(H.regions.intro, V)} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,260px),1fr))', gap: '12px' }}>
          {regionsOf(p).map((k) => {
            const r = p.regions[k], rm = data.regions.find((x) => x.id === k);
            const tag = r.status === 'active' ? 'Active' : r.status === 'soon' ? 'Coming ' + r.season : 'Not offered';
            return (
              <button key={k} type="button" onClick={() => onRegion(k)} className="hv-lift-sm" style={{ all: 'unset', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '12px', padding: '22px', borderRadius: '10px', background: 'var(--color-surface)', border: r.status === 'active' ? '1px solid var(--color-accent-800)' : r.status === 'soon' ? '1px dashed rgba(120,183,179,.6)' : '1px dashed var(--color-neutral-600)', transition: 'box-shadow .25s,transform .25s' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                  <span style={{ font: '500 30px/1 var(--font-heading)', letterSpacing: '-.04em' }}>{rm.label}</span>
                  <span style={{ fontSize: '10px', letterSpacing: '.1em', textTransform: 'uppercase', padding: '5px 8px', borderRadius: '5px', background: r.status === 'active' ? 'rgba(120,183,179,.14)' : 'transparent', color: r.status === 'none' ? 'var(--color-neutral-400)' : 'var(--color-accent-300)', boxShadow: `inset 0 0 0 1px ${r.status === 'active' ? 'transparent' : r.status === 'soon' ? 'rgba(120,183,179,.5)' : 'var(--color-divider)'}` }}>{tag}</span>
                </span>
                <span style={{ fontSize: '14px', color: 'var(--color-neutral-300)' }}>{r.hub || 'No hub in this region'}</span>
                <span style={{ fontSize: '13px', color: 'var(--color-neutral-500)' }}>{rm.area}</span>
                <span style={{ marginTop: '6px', fontSize: '14px', color: ACC }}>{r.status === 'active' ? `Open ${rm.label} ${p.name} →` : r.status === 'soon' ? 'Register interest →' : 'See nearest hub →'}</span>
              </button>
            );
          })}
        </div>
        {/* The map needs at least one pin (Studio > Programs > Map pins). */}
        {!p.mapHubs.length ? null : mounted ? (
          <React.Suspense fallback={<div className="uamap-placeholder" />}>
            <UtahMap key={p.id} program={p.id} hubs={p.mapHubs} counties={p.mapCounties} />
          </React.Suspense>
        ) : <div className="uamap-placeholder" />}
      </section>
    ),
  };
  return (
    <div style={{ maxWidth: '1360px', margin: '0 auto', padding: '0 clamp(20px,4vw,56px)' }}>
      {laidOut(order, p.edit, (k, prev, next) => (SECTION[k] ? SECTION[k]() : <Added blocks={p.blocks} k={k} num={num(k)} edit={p.edit} prev={prev} next={next} />))}
      {order.at(-1) === 'regions' ? null : <div style={{ height: '48px' }} />}
    </div>
  );
}

// What's included: the program fee's breakdown (Studio > Programs > Cost), in place of the compare table.
function Fees({ p, kicker, title }) {
  const list = (title, items, dot, color) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <span style={{ paddingBottom: '10px', fontSize: '12px', letterSpacing: '.14em', textTransform: 'uppercase', color }}>{title}</span>
      {items.map((x) => (
        <div key={x.item} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,260px),1fr))', gap: '4px 24px', padding: '14px 4px', borderTop: '1px solid var(--color-divider)' }}>
          <span style={{ display: 'flex', alignItems: 'baseline', gap: '12px', font: '500 17px/1.3 var(--font-heading)', letterSpacing: '-.01em' }}>
            <span aria-hidden="true" style={{ flex: 'none', width: '8px', height: '8px', borderRadius: '50%', background: dot, transform: 'translateY(-1px)' }} />{x.item}
          </span>
          {x.detail ? <span style={{ paddingLeft: '20px', fontSize: '14px', lineHeight: 1.55, color: 'var(--color-neutral-400)' }}>{x.detail}</span> : null}
        </div>
      ))}
    </div>
  );
  return (
    <>
      <SectionHead kicker={kicker} title={title} maxWidth="720px" intro={p.fees.intro} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '36px', padding: 'clamp(22px,3vw,36px)', borderRadius: '12px', background: 'var(--color-surface)', boxShadow: '0 0 0 1px var(--color-accent-800)' }}>
        {list(`Included in your ${p.name} fee`, p.fees.included, ACC, 'var(--color-accent)')}
        {p.fees.notIncluded.length ? list('Not included in the fee', p.fees.notIncluded, 'var(--color-error)', 'var(--color-error)') : null}
      </div>
    </>
  );
}

// Recreation and Futures, top of the page: each session still to come (region, name, dates, price and
// status, Full in red; once registration closes, no price and View schedule; Recreation's last season
// stays until the next is posted). A card opens its region tab at that session, where families sign up.
function HeroSessions({ list, region, regionLabel, today, contactHref, onPick }) {
  if (!list.length) return (
    <p style={{ margin: '10px 0 0', maxWidth: '560px', padding: '16px 18px', borderRadius: '10px', background: 'rgba(27,29,36,.92)', fontSize: '15px', color: 'var(--color-neutral-300)' }}>
      New sessions are posted here as soon as their dates are set. <a href={contactHref} className="hv-link" style={{ color: ACC }}>Questions? Contact us →</a>
    </p>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
      <span style={{ fontSize: '11px', letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--color-accent-300)' }}>{list.every((s) => regDone(sessionLabel(s, today).status)) ? 'Sessions' : 'Upcoming sessions'}{region ? ` in ${regionLabel(region)}` : ''}</span>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(100%,270px),1fr))', gap: '10px' }}>
        {list.map((s) => {
          const l = sessionLabel(s, today), x = sessionPriceOn(s, today), full = l.status === 'full', done = regDone(l.status), act = sessionAction(s, today);
          const early = x.ends && !full && !done ? earlyText(x.ends, today) : null;
          return (
            <button key={s.id} type="button" onClick={() => onPick(s)} className="hv-lift-sm" style={{ all: 'unset', boxSizing: 'border-box', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '8px', padding: '16px 18px', borderRadius: '12px', background: 'rgba(27,29,36,.92)', backdropFilter: 'blur(10px)', boxShadow: full ? '0 0 0 1px var(--color-alert)' : l.canJoin ? '0 0 0 1px var(--color-accent-800)' : 'inset 0 0 0 1px var(--color-divider)', transition: 'box-shadow .25s,transform .25s' }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', fontSize: '11px', letterSpacing: '.12em', textTransform: 'uppercase' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--color-neutral-300)' }}><MapPin size={14} weight="fill" color={ACC} aria-hidden="true" />{regionLabel(s.region)}</span>
                <span style={{ fontWeight: full || l.soon ? 700 : 400, color: full || l.soon ? 'var(--color-alert)' : l.canJoin ? ACC : 'var(--color-neutral-400)' }}>{full ? 'Full' : l.soon ? l.text.replace('Registration closes', 'Closes') : l.canJoin ? 'Open' : l.status === 'upcoming' ? `Opens ${fmtDay(s.opens)}` : l.text}</span>
              </span>
              <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px' }}>
                <span style={{ font: '500 20px/1.15 var(--font-heading)', letterSpacing: '-.02em' }}>{s.name}</span>
                {done ? null : <span style={{ flex: 'none', display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                  {x.regular != null && !full ? <s style={{ fontSize: '13px', color: 'var(--color-neutral-500)' }}>{money(x.regular)}</s> : null}
                  {x.from ? <span style={{ fontSize: '12px', color: 'var(--color-neutral-400)' }}>From</span> : null}
                  <span style={{ font: '500 26px/1 var(--font-heading)', letterSpacing: '-.03em', color: full ? 'var(--color-neutral-400)' : ACC }}>{money(x.cost)}</span>
                </span>}
              </span>
              <span style={{ fontSize: '13px', color: 'var(--color-neutral-300)' }}>{[s.ages, s.dates].filter(Boolean).join(' · ')}</span>
              {s.agePriceLine ? <span style={{ fontSize: '12px', color: 'var(--color-neutral-400)' }}>{s.agePriceLine}</span> : null}
              <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', fontSize: '13px' }}>
                <span style={{ color: early?.soon ? 'var(--color-alert)' : 'var(--color-accent-300)', fontWeight: early?.soon ? 600 : 400 }}>{early ? `${early.text}, then ${money(x.regular)}` : ''}</span>
                <span style={{ flex: 'none', color: ACC }}>{act.kind === 'signup' ? 'Sign up →' : act.kind === 'schedule' ? 'View schedule →' : 'Details →'}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
