// Futures sessions, age groups and prices, shared by the website (registration page, session cards),
// the checkout server (/api/futures/checkout/, which sets what Stripe charges) and the Studio, so a
// family is always shown exactly what they pay.
//
// A Futures session is one or more age groups. Each group has its ages (empty: everyone the session
// takes), its price, its own class days and times, and optionally its own number of spots, so one
// group can fill while another is still open. A player's age group for the session's season (Aug 1
// to Jul 31, see registrants.ts) puts them in the first group that covers it.
//
// Multi-session savings are per player: the Futures program's `bundles` (e.g. 2 sessions: $20 off,
// 3 sessions: $60 off) take money off one player's sessions bought together. The largest tier at or
// below the player's count applies. Siblings each get their own player's savings.
import { ageNumber, seasonEnd } from './registrants';

export type FuturesClass = { date: string; startTime: string; endTime: string; note?: string | null };
export type FuturesGroup = { _key: string; minAge?: number | null; maxAge?: number | null; cost: number; capacity?: number | null; full?: boolean | null; classes?: FuturesClass[] };
export type Bundle = { sessions: number; off: number };
export type GroupedSession = { start: string; minAge?: number | null; maxAge?: number | null; groups: FuturesGroup[] };

const span = (min: number, max: number) => (min === max ? `U${min}` : `U${min} to U${max}`);
/** "U4 to U5", or null for a group open to every age the session takes. */
export const groupAges = (g: Pick<FuturesGroup, 'minAge' | 'maxAge'>) => (g.minAge != null && g.maxAge != null ? span(g.minAge, g.maxAge) : null);

/** The player's U-number for this session's season, or null without a valid birth date. */
export function ageFor(s: { start: string }, birthDate?: string | null): number | null {
  return birthDate && /^\d{4}-\d{2}-\d{2}$/.test(birthDate) ? ageNumber(birthDate, seasonEnd(s.start)) : null;
}

const covers = (g: FuturesGroup, age: number) => g.minAge == null || g.maxAge == null || (age >= g.minAge && age <= g.maxAge);

/** The group a player of this age joins, or undefined (no birth date yet, or no group for their age). */
export function groupFor<G extends FuturesGroup>(s: { groups: G[] }, age: number | null): G | undefined {
  return age == null ? undefined : s.groups.find((g) => covers(g, age));
}

/** The price for a player of this age: their group's, else (age unknown) the lowest. */
export function priceFor(s: { groups: FuturesGroup[] }, age: number | null): number {
  const g = groupFor(s, age);
  return g ? g.cost : Math.min(...s.groups.map((x) => x.cost));
}

/** Why a player can't join this session (outside its ages, no group for them, or their group is full), or null. */
export function ageProblem(s: GroupedSession, age: number | null): string | null {
  if (age == null) return null;
  if (s.minAge != null && s.maxAge != null && (age < s.minAge || age > s.maxAge)) {
    return `This session is for ${span(s.minAge, s.maxAge)}, and the player is U${age} this season.`;
  }
  const g = groupFor(s, age);
  if (!g) return `This session has no group for U${age} (${s.groups.map(groupAges).filter(Boolean).join(', ')}).`;
  if (g.full) return groupAges(g) ? `The ${groupAges(g)} group is full.` : 'This session is full.';
  return null;
}

/** Dollars off for buying `n` sessions for one player together. */
export function bundleOff(n: number, bundles: Bundle[] | null | undefined): number {
  const tier = (bundles ?? []).filter((b) => b.sessions >= 2 && b.sessions <= n).sort((a, b) => b.sessions - a.sessions)[0];
  return tier ? tier.off : 0;
}

/**
 * One player's sessions bought together: list prices in, totals out. `each` is what each session
 * actually costs after the savings, split in proportion to price (to the cent, any rounding on the
 * last), so each registration records what was paid for it and refunds per session add up.
 */
export function quotePlayer(prices: number[], bundles: Bundle[] | null | undefined) {
  const cents = prices.map((p) => Math.round(p * 100));
  const subtotal = cents.reduce((a, b) => a + b, 0);
  const off = Math.min(Math.round(bundleOff(prices.length, bundles) * 100), subtotal);
  const shares = cents.map((c) => (subtotal ? Math.floor((off * c) / subtotal) : 0));
  if (shares.length) shares[shares.length - 1] += off - shares.reduce((a, b) => a + b, 0);
  const each = cents.map((c, i) => (c - shares[i]) / 100);
  return { subtotal: subtotal / 100, off: off / 100, total: (subtotal - off) / 100, each, offEach: shares.map((x) => x / 100) };
}

/** "U4 to U5 $120 · U6 to U8 $140", for cards and emails; null for a session with one group. */
export function agePriceLine(s: { groups: FuturesGroup[] }): string | null {
  const rows = s.groups.filter((g) => groupAges(g));
  if (s.groups.length < 2 || !rows.length) return null;
  return rows.map((g) => `${groupAges(g)} $${g.cost.toLocaleString('en-US')}`).join(' · ');
}

/** "Save $20 on 2 sessions, $60 on 3 for the same player", or null without savings. */
export function bundleLine(bundles: Bundle[] | null | undefined): string | null {
  const rows = [...(bundles ?? [])].filter((b) => b.sessions >= 2 && b.off > 0).sort((a, b) => a.sessions - b.sessions);
  if (!rows.length) return null;
  return 'Save ' + rows.map((b, i) => `$${b.off.toLocaleString('en-US')} on ${b.sessions}${i === 0 ? ' sessions' : ''}`).join(', ') + ' for the same player';
}

/** First and last class across every group: the session's start and end. */
export function classSpan(groups: { classes?: FuturesClass[] }[]): { start?: string; end?: string } {
  const dates = groups.flatMap((g) => (g.classes ?? []).map((c) => c.date)).filter(Boolean).sort();
  return { start: dates[0], end: dates.at(-1) };
}
