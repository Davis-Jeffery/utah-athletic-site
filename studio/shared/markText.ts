// Formatted paragraph text on the website (any multi-line text field in the Studio): bold, italic, links
// and bulleted or numbered lists. The Studio edits it with the email editor (MarkTextInput.tsx, blocks from
// richText.ts) and saves it in the same text field as simple marks, so older plain text reads unchanged:
//
//   **bold**  *italic*  ***both***  [link text](https://…)      a blank line starts a new paragraph
//   - a bulleted item                                          1. a numbered item
//
// Characters that would look like marks are escaped with a backslash. The site draws it with RichText
// (src/components/RichText.jsx), never as HTML, and only follows web, email and phone links (safeHref).
// markToPlain gives the words alone, for search descriptions, link previews and structured data.
import { safeHref, type RichBlock, type Run } from './richText';

const ESC = /([\\*[\]])/g;
const esc = (t: string) => t.replace(ESC, '\\$1');

function runToMark(r: Run): string {
  let s = esc(r.t);
  if (r.href) s = `[${s}](${r.href})`;
  if (r.b && r.i) return `***${s}***`;
  if (r.b) return `**${s}**`;
  if (r.i) return `*${s}*`;
  return s;
}
/** Neighbouring runs with the same formatting joined, so marks don't stutter (**a****b**). */
function merged(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    if (!r.t) continue;
    const last = out.at(-1);
    if (last && !!last.b === !!r.b && !!last.i === !!r.i && last.href === r.href) last.t += r.t;
    else out.push({ ...r });
  }
  return out;
}
const line = (runs: Run[]) => merged(runs).map(runToMark).join('');

/** Editor blocks to the text saved in the field. */
export function blocksToMark(blocks: RichBlock[]): string {
  return blocks.map((b) => (b.k === 'p' ? line(b.c)
    : b.items.map((it, i) => `${b.k === 'ul' ? '-' : `${i + 1}.`} ${line(it).replace(/\n/g, ' ')}`).join('\n')))
    .filter((s) => s.trim()).join('\n\n');
}

/** One line or paragraph of marked text to runs. */
function parseInline(src: string): Run[] {
  const out: Run[] = [];
  let b = false, i = false, buf = '';
  const flush = (href?: string) => { if (buf) out.push({ t: buf, ...(b ? { b } : {}), ...(i ? { i } : {}), ...(href ? { href } : {}) }); buf = ''; };
  for (let k = 0; k < src.length; k++) {
    const c = src[k];
    if (c === '\\' && k + 1 < src.length) { buf += src[++k]; continue; }
    if (c === '*') {
      const n = src.startsWith('***', k) ? 3 : src.startsWith('**', k) ? 2 : 1;
      flush();
      if (n === 3) { b = !b; i = !i; } else if (n === 2) b = !b; else i = !i;
      k += n - 1;
      continue;
    }
    if (c === '[') {
      // [text](href): find the closing ] (skipping escapes) and a ( right after it.
      let j = k + 1, depth = 0;
      for (; j < src.length; j++) { if (src[j] === '\\') { j++; continue; } if (src[j] === '[') depth++; else if (src[j] === ']') { if (!depth) break; depth--; } }
      const close = src[j + 1] === '(' ? src.indexOf(')', j + 2) : -1;
      if (j < src.length && close > 0) {
        flush();
        const href = safeHref(src.slice(j + 2, close));
        for (const r of parseInline(src.slice(k + 1, j))) out.push({ ...r, ...(b && !r.b ? { b } : {}), ...(i && !r.i ? { i } : {}), ...(href ? { href } : {}) });
        k = close;
        continue;
      }
    }
    buf += c;
  }
  flush();
  return out;
}

/** The text saved in the field to blocks (plain text: one paragraph per blank-line-separated chunk). */
export function markToBlocks(text: string | undefined | null): RichBlock[] {
  if (!text || !text.trim()) return [];
  return text.replace(/\r\n?/g, '\n').split(/\n[^\S\n]*\n+/).map((chunk) => chunk.replace(/^\n+|\n+$/g, '')).filter((c) => c.trim()).map((chunk): RichBlock => {
    const lines = chunk.split('\n');
    if (lines.every((l) => /^[-•]\s+/.test(l))) return { k: 'ul', items: lines.map((l) => parseInline(l.replace(/^[-•]\s+/, ''))) };
    if (lines.every((l) => /^\d+[.)]\s+/.test(l))) return { k: 'ol', items: lines.map((l) => parseInline(l.replace(/^\d+[.)]\s+/, ''))) };
    return { k: 'p', c: parseInline(chunk) };
  });
}

/** The words alone: for search descriptions, link previews and structured data. */
export function markToPlain(text: string | undefined | null): string {
  return markToBlocks(text).map((b) => (b.k === 'p' ? b.c.map((r) => r.t).join('') : b.items.map((it) => it.map((r) => r.t).join('')).join('\n'))).join('\n\n');
}
