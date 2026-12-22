// Formatted paragraph text from the Studio (studio/shared/markText.ts): bold, italic, links and bulleted or
// numbered lists, drawn as React elements, never as HTML. Plain text draws exactly as before.
//
// `as` and `style` are the element the text used to sit in (a p or span with its font, color and width):
// a single paragraph keeps that element; several paragraphs or a list sit in a wrapper of the same kind,
// each paragraph with the same style. On the preview site the visual editor's marker (the invisible
// characters at the end of the text) goes on the wrapper, so the whole block opens its field.
import React from 'react';
import { markToBlocks } from '../../studio/shared/markText';

const MARKER = /[​‌‍﻿]+$/;
const isExternal = (href) => /^https?:/i.test(href) && !/^https?:\/\/(www\.)?utathletic\.com/i.test(href);

function Runs({ runs }) {
  return runs.map((r, i) => {
    const parts = r.t.split('\n');
    let out = parts.flatMap((p, j) => (j ? [<br key={`b${j}`} />, p] : [p]));
    if (r.i) out = <em>{out}</em>;
    if (r.b) out = <strong style={{ fontWeight: 600 }}>{out}</strong>;
    if (r.href) out = <a href={r.href} {...(isExternal(r.href) ? { target: '_blank', rel: 'noopener' } : {})} style={{ color: 'inherit', textDecoration: 'underline', textUnderlineOffset: '2px' }}>{out}</a>;
    return <React.Fragment key={i}>{out}</React.Fragment>;
  });
}

/** "font-size:17px;max-width:600px" (an Astro page's style) as a React style object. */
const parseStyle = (css) => Object.fromEntries(css.split(';').map((d) => d.split(':')).filter(([k, v]) => k?.trim() && v !== undefined)
  .map(([k, ...v]) => [k.trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase()), v.join(':').trim()]));

export default function RichText({ text, as: Tag = 'p', style: styleObj, styleStr, gap = '0.8em', flat = false }) {
  if (!text) return null;
  const style = styleObj ?? (styleStr ? parseStyle(styleStr) : undefined);
  const marker = (typeof text === 'string' && text.match(MARKER)?.[0]) || '';
  const blocks = markToBlocks(marker ? text.slice(0, -marker.length) : text);
  if (!blocks.length) return null;
  // Flat: no wrapper elements, paragraphs and list items as line breaks, for text clipped to a few lines
  // inside someone else's box (a staff card's short bio), which only clips text sitting directly in it.
  if (flat) return <>{blocks.flatMap((b, i) => {
    const lines = b.k === 'p' ? [b.c] : b.items.map((it, j) => [{ t: b.k === 'ol' ? `${j + 1}. ` : '• ' }, ...it]);
    return [...(i ? [<br key={`p${i}`} />, <br key={`q${i}`} />] : []), ...lines.flatMap((runs, j) => [...(j ? [<br key={`l${i}-${j}`} />] : []), <Runs key={`r${i}-${j}`} runs={runs} />])];
  })}{marker}</>;
  const inline = Tag === 'span';
  // One paragraph: the same element and style as before.
  if (blocks.length === 1 && blocks[0].k === 'p') return <Tag style={style}><Runs runs={blocks[0].c} />{marker}</Tag>;
  const { margin, maxWidth, ...text_ } = style || {};
  const item = { ...text_, margin: 0, ...(inline ? { display: 'block' } : {}) };
  const list = { ...item, paddingLeft: '1.3em', display: 'flex', flexDirection: 'column', gap: '0.35em' };
  const Wrap = inline ? 'span' : 'div';
  return (
    <Wrap style={{ display: 'flex', flexDirection: 'column', gap, margin, maxWidth }}>
      {blocks.map((b, i) => {
        if (b.k === 'p') return <Tag key={i} style={item}><Runs runs={b.c} /></Tag>;
        const L = inline ? 'span' : b.k;
        const I = inline ? 'span' : 'li';
        return (
          <L key={i} style={{ ...list, listStyle: b.k === 'ol' ? 'decimal' : 'disc', ...(b.k === 'ol' ? { paddingLeft: '1.6em' } : {}) }}>
            {b.items.map((it, j) => <I key={j} style={inline ? { display: 'list-item' } : undefined}><Runs runs={it} /></I>)}
          </L>
        );
      })}
      {marker}
    </Wrap>
  );
}
