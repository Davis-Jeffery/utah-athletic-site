// Duplicate a session with new dates: Recreation and Futures sessions, tryouts, and a tournament's
// runnings (event sessions). Every date in the copy moves by the same number of days, so the
// registration window, early bird end, classes and tryout days keep their spacing and times. With
// "keep the weekdays" the move is rounded to whole weeks, so Wednesday classes stay on Wednesdays.
// Used by the Duplicate dialog (studio/components/DuplicateDialog.tsx) from the document menu, the
// Pricing page and the Tryouts page.

export type DuplicableType = 'recSession' | 'futuresSession' | 'tryoutSession' | 'eventSession';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 86_400_000;
const toMs = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
export const shiftDate = (iso: string, days: number) => new Date(toMs(iso) + days * DAY).toISOString().slice(0, 10);
const newKey = () => Math.random().toString(36).slice(2, 12);

/** Every YYYY-MM-DD date in a document, sorted. */
export function datesIn(doc: unknown): string[] {
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === 'string') { if (ISO.test(v)) out.push(v); }
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!k.startsWith('_')) walk(x);
  };
  walk(doc);
  return out.sort();
}

/** The date the copy is anchored on: the first class, game, tryout day or season start. */
export function firstDate(type: DuplicableType, doc: Record<string, unknown>): string | undefined {
  if (type === 'eventSession' || type === 'recSession') return (doc.start as string) ?? undefined;
  if (type === 'futuresSession') return (doc.start as string) ?? datesIn(doc.groups)[0];
  return datesIn(doc.groups ?? doc.days)[0];
}

/** Days to move by so `from` lands on `to`; with `keepWeekday`, rounded to whole weeks. */
export function offsetDays(from: string, to: string, keepWeekday: boolean) {
  const d = Math.round((toMs(to) - toMs(from)) / DAY);
  return keepWeekday ? Math.round(d / 7) * 7 : d;
}

/** A year later on the same weekday (52 weeks, or 53 when that lands closer to the same date). */
export function nextYear(from: string) {
  const a = shiftDate(from, 364), b = shiftDate(from, 371);
  const target = toMs(`${Number(from.slice(0, 4)) + 1}${from.slice(4)}`);
  return Math.abs(toMs(a) - target) <= Math.abs(toMs(b) - target) ? a : b;
}

/** "Spring 2027" becomes "Spring 2028" when the dates move a year (each 4-digit year, and "2026-27" seasons). */
export function bumpName(name: string, days: number) {
  const years = Math.round(days / 365.25);
  if (!years) return name;
  return name
    .replace(/\b(20\d\d)-(\d\d)\b/g, (_, a, b) => `${Number(a) + years}-${String((Number(b) + years) % 100).padStart(2, '0')}`)
    .replace(/\b(20\d\d)\b(?!-\d\d)/g, (y) => String(Number(y) + years));
}

// Moves every date, gives array items new keys, and leaves out the system fields.
function moved(v: unknown, days: number): unknown {
  if (typeof v === 'string') return ISO.test(v) ? shiftDate(v, days) : v;
  if (Array.isArray(v)) return v.map((x) => moved(x, days));
  if (v && typeof v === 'object') {
    const o = Object.fromEntries(Object.entries(v).filter(([k]) => !['_id', '_rev', '_createdAt', '_updatedAt'].includes(k)).map(([k, x]) => [k, moved(x, days)]));
    if ('_key' in o) o._key = newKey();
    return o;
  }
  return v;
}

/**
 * The copy: every date moved by `days`, the new name, and anything about the old one's progress
 * reset (status back to Automatic, Futures groups and tournament runnings no longer full, a
 * running's schedule and results links cleared, a Recreation season's schedule cleared).
 */
export function duplicate<T extends Record<string, unknown>>(type: DuplicableType, doc: T, days: number, name?: string): Record<string, unknown> {
  const out = moved(doc, days) as Record<string, unknown>;
  if (type === 'eventSession') {
    if (name !== undefined) { if (name.trim()) out.label = name.trim(); else delete out.label; }
    out.full = false;
    delete out.scheduleUrl;
    delete out.resultsUrl;
    return out;
  }
  if (name !== undefined) out.name = name.trim();
  if ('status' in out) out.status = 'auto';
  // A Recreation season's schedule belongs to that season.
  if (type === 'recSession') { delete out.schedulePdf; delete out.scheduleUrl; }
  if (type === 'futuresSession' && Array.isArray(out.groups)) out.groups = out.groups.map((g) => ({ ...(g as object), full: false }));
  return out;
}
