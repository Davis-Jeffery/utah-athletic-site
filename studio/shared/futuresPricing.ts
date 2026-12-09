// Futures prices, shared by the website (registration page, session cards), the checkout server
// (/api/futures/checkout/, which sets what Stripe charges) and the Studio, so a family is always
// shown exactly what they pay.
//
// A session has a price (`cost`) and optional age prices (e.g. U4 to U5 $120, U6 to U8 $140). A
// player's age group for the session's season (Aug 1 to Jul 31, see registrants.ts) picks the age
// price; anyone not covered pays `cost`.
//
// Multi-session savings are per player: the Futures program's `bundles` (e.g. 2 sessions: $20 off,
// 3 sessions: $60 off) take money off one player's sessions bought together. The largest tier at or
// below the player's count applies. Siblings each get their own player's savings.
import { ageNumber, seasonEnd } from './registrants';

export type AgePrice = { minAge: number; maxAge: number; cost: number };
export type Bundle = { sessions: number; off: number };
export type PricedSession = { cost: number; agePrices?: AgePrice[] | null; start: string; minAge?: number | null; maxAge?: number | null };

/** The player's U-number for this session's season, or null without a valid birth date. */
export function ageFor(s: { start: string }, birthDate?: string | null): number | null {
  return birthDate && /^\d{4}-\d{2}-\d{2}$/.test(birthDate) ? ageNumber(birthDate, seasonEnd(s.start)) : null;
}

/** The session's price for a player of this age (the age price that covers them, else the session's price). */
export function priceFor(s: PricedSession, age: number | null): number {
  const row = age == null ? undefined : (s.agePrices ?? []).find((a) => age >= a.minAge && age <= a.maxAge);
  return row ? row.cost : s.cost;
}

/** Why a player can't join this session (outside its ages), or null when they can. */
export function ageProblem(s: PricedSession, age: number | null): string | null {
  if (age == null || s.minAge == null || s.maxAge == null) return null;
  if (age >= s.minAge && age <= s.maxAge) return null;
  return `This session is for ${s.minAge === s.maxAge ? `U${s.minAge}` : `U${s.minAge} to U${s.maxAge}`}, and the player is U${age} this season.`;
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

/** "U4 to U5 $120 · U6 to U8 $140", for cards and emails; null when the session has one price. */
export function agePriceLine(s: PricedSession): string | null {
  const rows = [...(s.agePrices ?? [])].sort((a, b) => a.minAge - b.minAge);
  if (!rows.length) return null;
  const ages = (a: AgePrice) => (a.minAge === a.maxAge ? `U${a.minAge}` : `U${a.minAge} to U${a.maxAge}`);
  return rows.map((a) => `${ages(a)} $${a.cost.toLocaleString('en-US')}`).join(' · ');
}

/** "Save $20 on 2 sessions, $60 on 3", or null without savings. */
export function bundleLine(bundles: Bundle[] | null | undefined): string | null {
  const rows = [...(bundles ?? [])].filter((b) => b.sessions >= 2 && b.off > 0).sort((a, b) => a.sessions - b.sessions);
  if (!rows.length) return null;
  return 'Save ' + rows.map((b, i) => `$${b.off.toLocaleString('en-US')} on ${b.sessions}${i === 0 ? ' sessions' : ''}`).join(', ') + ' for the same player';
}
