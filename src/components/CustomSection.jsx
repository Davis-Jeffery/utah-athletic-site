// Added sections (studio/shared/customSections.ts): the ready-made section types editors add to a page
// in the Studio (the page > Added sections) and place with its Page layout. One component draws every
// type in the site's design; data comes from blocksOf in src/lib/content.ts. Needs no JavaScript in the
// browser (questions use <details>), so Astro pages render it as plain HTML.
//
// Props: `block`, `num` (the section number on pages that number their sections, else null),
// `contained` (adds the page width and side padding, for pages whose sections each set their own:
// the home page), `faqLd` (false where the page already has its own FAQ structured data).
import React from 'react';
import { Plus } from '@phosphor-icons/react';
import { ACC, Kicker } from './ui.jsx';
import { CUSTOM_SECTION_TITLE } from '../../studio/shared/customSections';
import { tidy } from '../../studio/shared/tidy';

const isExternal = (href) => /^(https?:)?\/\//.test(href) && !/^https?:\/\/(www\.)?utathletic\.com/i.test(href);
const paras = (text) => (text || '').split(/\n\s*\n/).map((p) => tidy(p)).filter(Boolean);
const h2 = { margin: 0, font: '500 clamp(34px,4vw,56px)/1.02 var(--font-heading)', letterSpacing: '-.04em', textWrap: 'balance' };
const muted = { margin: 0, fontSize: '16px', lineHeight: 1.65, color: 'var(--color-neutral-300)', textWrap: 'pretty' };
const PANEL = { padding: 'clamp(24px,4vw,48px)', borderRadius: '14px', background: 'radial-gradient(ellipse at 0% 0%,rgba(120,183,179,.14),transparent 60%),var(--color-surface)', boxShadow: 'var(--shadow-sm)' };

function Btn({ b, ghost = false, style, field = 'button' }) {
  if (!b?.label || !b?.href) return null;
  const ext = isExternal(b.href);
  return (
    <a data-field={field} href={b.href} {...(ext ? { target: '_blank', rel: 'noopener' } : {})} className={ghost ? 'hv-ghost' : 'hv-t14'}
      style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', minHeight: '46px', padding: '0 20px', borderRadius: '8px', border: ghost ? '1px solid var(--color-divider)' : '1px solid #78b7b3', color: ghost ? 'var(--color-text)' : '#b5e1dd', background: ghost ? 'transparent' : 'rgba(17,19,24,.35)', font: '500 15px/1 var(--font-body)', textDecoration: 'none', transition: 'background .2s', ...style }}>
      {b.label}<span aria-hidden="true">→</span>
    </a>
  );
}

/** Kicker ("03 · Summer camps"), heading with its teal part, and an intro line. */
function Head({ num, kicker, heading, accent, intro, center = false }) {
  const k = [num, kicker].filter(Boolean).join(' · ');
  if (!k && !heading && !intro) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '760px', ...(center ? { alignItems: 'center', textAlign: 'center', margin: '0 auto' } : {}) }}>
      {k ? <div data-field="kicker"><Kicker>{k}</Kicker></div> : null}
      {heading ? <h2 data-field="heading" style={h2}>{heading}{accent ? <> <span data-field="headingAccent" style={{ color: ACC }}>{accent}</span></> : null}</h2> : null}
      {intro ? <p data-field="intro" style={{ ...muted, color: 'var(--color-neutral-400)' }}>{intro}</p> : null}
    </div>
  );
}

const Photo = ({ pic, ratio, className, style, imgStyle, field }) => (
  <div data-field={field} className={className} style={{ position: 'relative', aspectRatio: ratio, overflow: 'hidden', borderRadius: '12px', background: 'var(--color-surface)', ...style }}>
    <img src={pic.src} alt={pic.alt || ''} loading="lazy" decoding="async" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: pic.pos || 'center', ...imgStyle }} />
  </div>
);

// Wide and Standard shapes (classes in global.css: a wide strip turns 3:2 on phones so it doesn't get too thin).
const shapeClass = (s) => (s === 'standard' ? 'ua-shape-standard' : 'ua-shape-wide');
/** Caption and button under a large photo or video. */
const Under = ({ b }) => (b.caption || b.button?.label ? (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
    {b.caption ? <p data-field="caption" style={{ margin: 0, fontSize: '14px', lineHeight: 1.5, color: 'var(--color-neutral-400)' }}>{b.caption}</p> : <span />}
    <Btn b={b.button} />
  </div>
) : null);

const SECTIONS = {
  // Preview site only: an added section that isn't filled in yet (src/lib/sanity.ts).
  secPending: (b) => (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px', minHeight: '180px', padding: '32px 24px', borderRadius: '14px', border: '2px dashed #f5c542', background: 'rgba(245,197,66,.06)', textAlign: 'center', cursor: 'pointer' }}>
      <strong style={{ font: '600 20px/1.2 var(--font-heading)', color: '#f5c542' }}>New {CUSTOM_SECTION_TITLE[b.pendingType] ?? 'section'}</strong>
      <span style={{ maxWidth: '520px', fontSize: '14px', lineHeight: 1.55, color: 'var(--color-neutral-300)' }}>Click here to fill it in. It shows here as you type, and isn't on the live site until you publish.</span>
    </div>
  ),

  secImage: (b, num) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <Head num={num} kicker={b.kicker} heading={b.heading} accent={b.headingAccent} />
      {b.shape === 'natural'
        ? <img data-field="photo" src={b.photo.src} alt={b.photo.alt || ''} loading="lazy" decoding="async" style={{ display: 'block', width: '100%', height: 'auto', borderRadius: '14px', background: 'var(--color-surface)' }} />
        : <Photo field="photo" pic={b.photo} className={shapeClass(b.shape)} style={{ borderRadius: '14px' }} />}
      <Under b={b} />
    </div>
  ),

  secVideoLarge: (b, num) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <Head num={num} kicker={b.kicker} heading={b.heading} accent={b.headingAccent} />
      <div data-field="url" className={b.embed ? 'ua-shape-video' : shapeClass(b.shape)} style={{ position: 'relative', borderRadius: '14px', overflow: 'hidden', background: b.poster ? `#000 url(${b.poster.src}) ${b.poster.pos || 'center'} / cover no-repeat` : '#000', boxShadow: 'var(--shadow-sm)' }}>
        {b.embed ? (
          <iframe src={b.embed} title={b.heading || 'Video'} loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />
        ) : (
          <video className={b.loop ? 'ev-hero-video' : undefined} src={b.src} poster={b.poster?.src} preload={b.loop ? 'auto' : 'metadata'} playsInline
            {...(b.loop ? { autoPlay: true, muted: true, loop: true } : { controls: true })}
            aria-label={b.heading || b.caption || 'Video'}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: b.poster?.pos || 'center' }} />
        )}
      </div>
      <Under b={b} />
    </div>
  ),

  secPhotoText: (b, num) => {
    const text = (
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '20px' }}>
        <Head num={num} kicker={b.kicker} heading={b.heading} accent={b.headingAccent} />
        <div data-field="body" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>{paras(b.body).map((p, i) => <p key={i} style={{ ...muted, maxWidth: '560px' }}>{p}</p>)}</div>
        {b.button?.label ? <div><Btn b={b.button} /></div> : null}
      </div>
    );
    const photo = <Photo field="photo" pic={b.photo} ratio="4 / 3" />;
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,380px),1fr))', gap: 'clamp(28px,4vw,64px)', alignItems: 'center', ...(b.panel ? PANEL : {}) }}>
        {b.photoSide === 'left' ? <>{photo}{text}</> : <>{text}{photo}</>}
      </div>
    );
  },

  secCta: (b, num) => (
    <div data-field="photo" style={{ position: 'relative', borderRadius: '16px', overflow: 'hidden', background: 'radial-gradient(ellipse at 0% 0%,rgba(120,183,179,.22),transparent 60%),var(--color-surface)', boxShadow: '0 0 0 1px rgba(120,183,179,.3),0 24px 60px rgba(0,0,0,.45)' }}>
      {b.photo ? (
        <>
          <img src={b.photo.src} alt={b.photo.alt || ''} loading="lazy" decoding="async" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: b.photo.pos || 'center', filter: 'grayscale(1) contrast(1.15) brightness(.7)' }} />
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: '#78b7b3', mixBlendMode: 'color', opacity: 0.5 }} />
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: 'linear-gradient(90deg,rgba(17,19,24,.94) 0%,rgba(17,19,24,.72) 50%,rgba(17,19,24,.35) 100%)' }} />
        </>
      ) : null}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '24px 40px', flexWrap: 'wrap', padding: 'clamp(28px,4vw,56px) clamp(22px,4vw,56px)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '720px' }}>
          {num || b.kicker ? <div data-field="kicker"><Kicker size={11} color="var(--color-accent-300)">{[num, b.kicker].filter(Boolean).join(' · ')}</Kicker></div> : null}
          <h2 data-field="heading" style={{ margin: 0, font: '500 clamp(32px,4vw,56px)/1 var(--font-heading)', letterSpacing: '-.045em', textWrap: 'balance' }}>{b.heading}{b.headingAccent ? <> <span data-field="headingAccent" style={{ color: ACC }}>{b.headingAccent}</span></> : null}</h2>
          {b.body ? <p data-field="body" style={{ ...muted, fontSize: '16px' }}>{b.body}</p> : null}
        </div>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <Btn b={b.button} />
          <Btn b={b.secondButton} ghost field="secondButton" />
        </div>
      </div>
    </div>
  ),

  secCards: (b, num) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <Head num={num} kicker={b.kicker} heading={b.heading} intro={b.intro} />
      <div data-field="cards" style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit,minmax(min(100%,${b.cards.length > 3 ? 240 : 280}px),1fr))`, gap: '14px' }}>
        {b.cards.map((c) => (
          <div key={c._key} style={{ display: 'flex', flexDirection: 'column', borderRadius: '12px', overflow: 'hidden', background: 'var(--color-surface)', boxShadow: 'var(--shadow-sm)' }}>
            {c.photo ? <Photo pic={c.photo} ratio="3 / 2" style={{ borderRadius: 0 }} /> : null}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '10px', padding: '22px 22px 24px' }}>
              {c.kicker ? <span style={{ fontSize: '11px', letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--color-accent)' }}>{c.kicker}</span> : null}
              <h3 style={{ margin: 0, font: '500 22px/1.15 var(--font-heading)', letterSpacing: '-.02em' }}>{c.title}</h3>
              {c.body ? <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.6, color: 'var(--color-neutral-400)', textWrap: 'pretty' }}>{c.body}</p> : null}
              {c.button?.label ? <div style={{ marginTop: 'auto', paddingTop: '8px' }}><Btn b={c.button} style={{ minHeight: '42px', fontSize: '14px', padding: '0 16px' }} /></div> : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  ),

  secFaq: (b, num, { faqLd }) => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'clamp(24px,4vw,64px)', alignItems: 'flex-start', ...(b.panel ? PANEL : {}) }}>
      <div style={{ flex: '1 1 260px', minWidth: 0 }}><Head num={num} kicker={b.kicker} heading={b.heading} /></div>
      <div data-field="items" style={{ flex: '2 1 440px', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {b.items.map((it) => (
          <details key={it._key} className="ua-faq" style={{ borderTop: '1px solid var(--color-divider)' }}>
            <summary style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', padding: '20px 0', cursor: 'pointer', listStyle: 'none', font: '500 18px/1.3 var(--font-heading)', letterSpacing: '-.01em' }}>
              {it.q}<Plus className="ua-faq-icon" size={20} color={ACC} aria-hidden="true" style={{ flex: 'none', transition: 'transform .2s' }} />
            </summary>
            {paras(it.a).map((p, i) => <p key={i} style={{ ...muted, fontSize: '15px', color: 'var(--color-neutral-400)', padding: '0 40px 20px 0' }}>{p}</p>)}
          </details>
        ))}
      </div>
      {faqLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          '@context': 'https://schema.org', '@type': 'FAQPage',
          mainEntity: b.items.map((it) => ({ '@type': 'Question', name: it.q, acceptedAnswer: { '@type': 'Answer', text: it.a } })),
        }).replace(/</g, '\\u003c') }} />
      ) : null}
    </div>
  ),

  secVideo: (b, num) => {
    const video = (
      <div data-field="url" style={{ position: 'relative', aspectRatio: '16 / 9', borderRadius: '12px', overflow: 'hidden', background: '#000', boxShadow: 'var(--shadow-sm)' }}>
        <iframe src={b.embed} title={b.heading || 'Video'} loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />
      </div>
    );
    if (!b.body) return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
        <Head num={num} kicker={b.kicker} heading={b.heading} />
        <div style={{ maxWidth: '1040px', width: '100%' }}>{video}</div>
        {b.button?.label ? <div><Btn b={b.button} /></div> : null}
      </div>
    );
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'clamp(28px,4vw,56px)', alignItems: 'center' }}>
        <div style={{ flex: '1 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <Head num={num} kicker={b.kicker} heading={b.heading} />
          <div data-field="body" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>{paras(b.body).map((p, i) => <p key={i} style={muted}>{p}</p>)}</div>
          {b.button?.label ? <div><Btn b={b.button} /></div> : null}
        </div>
        <div style={{ flex: '1.6 1 420px', minWidth: 0 }}>{video}</div>
      </div>
    );
  },

  secGallery: (b, num) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      <Head num={num} kicker={b.kicker} heading={b.heading} />
      <div data-field="photos" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(100%,260px),1fr))', gap: '10px' }}>
        {b.photos.map((p) => (
          <figure key={p.key} style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <Photo pic={p} ratio="4 / 3" style={{ borderRadius: '10px' }} />
            {p.caption ? <figcaption style={{ fontSize: '13px', lineHeight: 1.45, color: 'var(--color-neutral-400)' }}>{p.caption}</figcaption> : null}
          </figure>
        ))}
      </div>
    </div>
  ),

  secStats: (b, num) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px', ...(b.panel ? PANEL : {}) }}>
      <Head num={num} kicker={b.kicker} heading={b.heading} />
      <div data-field="stats" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,180px),1fr))', gap: '1px', borderRadius: '12px', overflow: 'hidden', background: 'var(--color-divider)' }}>
        {b.stats.map((s) => (
          <div key={s._key} style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: 'clamp(20px,2.4vw,32px)', background: 'var(--color-surface)' }}>
            <span style={{ font: '500 clamp(40px,4.6vw,64px)/1 var(--font-heading)', letterSpacing: '-.04em', color: ACC, fontVariantNumeric: 'tabular-nums' }}>{s.value}</span>
            <span style={{ fontSize: '14px', lineHeight: 1.45, color: 'var(--color-neutral-400)' }}>{s.label}</span>
          </div>
        ))}
      </div>
    </div>
  ),

  secQuote: (b) => (
    <figure style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: '28px', alignItems: 'center', textAlign: 'center', ...(b.panel ? PANEL : { padding: 'clamp(8px,2vw,24px) 0' }) }}>
      <span aria-hidden="true" style={{ font: '500 96px/.6 var(--font-heading)', color: ACC, height: '40px' }}>“</span>
      <blockquote data-field="quote" style={{ margin: 0, maxWidth: '880px', font: '500 clamp(24px,3vw,38px)/1.25 var(--font-heading)', letterSpacing: '-.025em', textWrap: 'balance' }}>{b.quote}</blockquote>
      <figcaption style={{ display: 'flex', alignItems: 'center', gap: '14px', textAlign: 'left' }}>
        {b.photo ? <img data-field="photo" src={b.photo.src} alt="" loading="lazy" decoding="async" style={{ width: '56px', height: '56px', borderRadius: '50%', objectFit: 'cover', objectPosition: b.photo.pos || 'center', boxShadow: '0 0 0 1px var(--color-accent-800)' }} /> : null}
        <span style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <span data-field="name" style={{ fontSize: '15px', fontWeight: 500 }}>{b.name}</span>
          {b.role ? <span data-field="role" style={{ fontSize: '13px', color: 'var(--color-neutral-400)' }}>{b.role}</span> : null}
        </span>
      </figcaption>
    </figure>
  ),

  secLogos: (b, num) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      <Head num={num} kicker={b.kicker} heading={b.heading} />
      <div data-field="logos" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(100%,160px),1fr))', gap: '10px' }}>
        {b.logos.map((l) => {
          const img = <img src={l.logo.src} alt={l.logo.alt || l.name} loading="lazy" decoding="async" style={{ maxWidth: '100%', maxHeight: '56px', objectFit: 'contain' }} />;
          const box = { display: 'flex', alignItems: 'center', justifyContent: 'center', height: '96px', padding: '16px 20px', borderRadius: '10px', background: 'var(--color-surface)', boxShadow: 'var(--shadow-sm)' };
          return l.url
            ? <a key={l._key} href={l.url} {...(isExternal(l.url) ? { target: '_blank', rel: 'noopener' } : {})} className="hv-ghost" title={l.name} style={box}>{img}</a>
            : <div key={l._key} style={box}>{img}</div>;
        })}
      </div>
    </div>
  ),
};

export default function CustomSection({ block, num = null, contained = false, faqLd = true, edit = null, prev = null, next = null }) {
  const draw = SECTIONS[block?._type];
  if (!draw) return null;
  // Preview site only (`edit`, from content.ts): marks the section for the on-page ↑ ↓ Remove controls
  // (VisualEditingOverlay.jsx) and makes a click on it open it in the Studio. Dragging is off: it would
  // reorder the Added sections list, not the page.
  const marks = edit ? { 'data-ua-block': block._key, 'data-ua-type': block._type === 'secPending' ? block.pendingType : block._type, 'data-ua-ctx': JSON.stringify(edit), 'data-ua-prev': prev ?? '', 'data-ua-next': next ?? '', 'data-sanity': block.sanity, 'data-sanity-drag-disable': '' } : {};
  const inner = <section id={`sec-${block._key}`} {...marks} style={{ padding: contained ? '48px 0' : '56px 0' }}>{draw(block, num, { faqLd })}</section>;
  return contained ? <div style={{ maxWidth: '1440px', margin: '0 auto', padding: '0 clamp(20px,4vw,56px)' }}>{inner}</div> : inner;
}

/** Preview site only: an invisible marker between two sections where the on-page "+ Add section" button
 *  appears (VisualEditingOverlay.jsx). `after` and `before` are the layout keys of the sections around it. */
export function EditSlot({ edit, after = null, before = null }) {
  return <div data-ua-slot="" data-ua-ctx={JSON.stringify(edit)} data-ua-after={after ?? ''} data-ua-before={before ?? ''} aria-hidden="true" style={{ height: 0 }} />;
}

/** A page's sections in order, drawn by `draw(key, prev, next)`, with an EditSlot between each pair and at
 *  the end when the page has an edit context (preview site only; the live site gets just the sections). */
export function laidOut(keys, edit, draw) {
  const out = [];
  keys.forEach((k, i) => {
    if (edit) out.push(<EditSlot key={`slot-${k}`} edit={edit} after={keys[i - 1]} before={k} />);
    out.push(<React.Fragment key={k}>{draw(k, keys[i - 1] ?? null, keys[i + 1] ?? null)}</React.Fragment>);
  });
  if (edit) out.push(<EditSlot key="slot-end" edit={edit} after={keys.at(-1)} />);
  return out;
}

/** The layout keys of a page's added sections, for orderOf(kind, order, addedKeys(blocks)). */
export const addedKeys = (blocks = []) => blocks.map((b) => b.key);
/** The added section with layout key `k` ("block:<_key>"), drawn; null when `k` isn't one. */
export function Added({ blocks = [], k, ...props }) {
  const block = blocks.find((b) => b.key === k);
  return block ? <CustomSection block={block} {...props} /> : null;
}
