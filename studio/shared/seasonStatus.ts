// Recreation and Futures session status on a given day, shared by the website (src/lib/schedule.ts,
// on the visitor's own date) and the Studio (each session's status line). Dates are YYYY-MM-DD.
//
// Automatic: "Registration opens …" before the open date, open through the close date, closed after
// it ("In season" from the start date), Full when the editor says so, and "Season complete" after the
// end date. Early bird prices apply through their end date, then the regular price. In the last
// SOON_DAYS days the early bird and the close date count down.

export type SessionStatus = 'upcoming' | 'open' | 'closed' | 'full' | 'inseason' | 'past';
export type SessionDates = { status: string; opens: string; closes: string; start: string; end: string };

/** Days from the last countdown that count down ("ends in 3 days"). */
export const SOON_DAYS = 7;

const noon = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
/** Whole days from a to b (b later is positive). */
export const daysBetween = (a: string, b: string) => Math.round((noon(b) - noon(a)) / 86400000);
export const shortDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function sessionStatus(s: SessionDates, today: string): SessionStatus {
  if (today > s.end) return 'past';
  if (s.status !== 'auto') return s.status as SessionStatus;
  if (today < s.opens) return 'upcoming';
  if (today <= s.closes) return 'open';
  return today >= s.start ? 'inseason' : 'closed';
}

/** "today", "tomorrow" or "in 3 days" when within SOON_DAYS, else null. */
export function countdown(until: string, today: string) {
  const d = daysBetween(today, until);
  return d < 0 || d >= SOON_DAYS ? null : d === 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`;
}

/** The status line: "Registration opens Dec 1", "Registration open until Mar 11" (or "Registration
 *  closes in 3 days" near the end), "Full", "Registration closed", "In season", "Season complete".
 *  `soon` is true while counting down. */
export function statusText(s: SessionDates, today: string) {
  const st = sessionStatus(s, today);
  const auto = s.status === 'auto';
  const left = st === 'open' && auto ? countdown(s.closes, today) : null;
  const text = st === 'upcoming' ? `Registration opens ${shortDay(s.opens)}`
    : st === 'open' ? (left ? `Registration closes ${left}` : auto ? `Registration open until ${shortDay(s.closes)}` : 'Registration open')
      : st === 'full' ? 'Full' : st === 'inseason' ? 'In season' : st === 'past' ? 'Season complete' : 'Registration closed';
  return { status: st, text, soon: !!left };
}

/** The early bird line: "Early bird until Dec 31" or, near the end, "Early bird ends in 3 days". */
export function earlyText(ends: string, today: string) {
  const left = countdown(ends, today);
  return { text: left ? `Early bird ends ${left}` : `Early bird until ${shortDay(ends)}`, soon: !!left };
}

const usd = (n: number) => '$' + (n % 1 ? n.toFixed(2) : String(n));

/** For the Studio: what a session document shows on the website on `today`, from its saved fields.
 *  `short` is the list line ("Open until Mar 11 · $85 early bird until Dec 31"). Null until it has dates. */
export function sessionSummary(d: Record<string, any>, today: string) {
  if (!d.registrationOpens || !d.registrationCloses || !d.start || !d.end) return null;
  const s = { status: d.status ?? 'auto', opens: d.registrationOpens, closes: d.registrationCloses, start: d.start, end: d.end };
  const { status: st, text } = statusText(s, today);
  const rec = d._type === 'recSession';
  const hasSchedule = !!(d.schedulePdf?.asset || d.scheduleUrl);
  const done = st === 'closed' || st === 'inseason' || st === 'past';
  const early = typeof d.earlyCost === 'number' && d.earlyEnds && today <= d.earlyEnds;
  // A list preview's selection hands arrays over as numbered objects ({0: …, 1: …}), so take either.
  const groups: any[] = Array.isArray(d.groups) ? d.groups : Object.values(d.groups ?? {});
  const groupCosts: number[] = groups.map((g: any) => g?.cost).filter((c: any) => typeof c === 'number');
  const price = done ? null
    : early ? `${usd(d.earlyCost)} ${earlyText(d.earlyEnds, today).text.replace('Early bird', 'early bird')}, then ${usd(d.cost)}`
      : typeof d.cost === 'number' ? usd(d.cost)
        : groupCosts.length ? (new Set(groupCosts).size > 1 ? `From ${usd(Math.min(...groupCosts))}` : usd(groupCosts[0])) : null;
  const button = st === 'open' ? 'Button: Sign up.'
    : st === 'upcoming' ? 'No button until registration opens.'
      : hasSchedule ? (st === 'full' ? 'Shows Full, with a View schedule button.' : 'Button: View schedule.')
        : rec && st !== 'full' ? 'Button: "Schedule coming soon". Add a schedule PDF or link below to turn it into View schedule.'
          : st === 'full' ? 'Shows Full.' : 'No button.';
  const next = st === 'upcoming' ? `Registration opens ${shortDay(s.opens)} and closes ${shortDay(s.closes)}.`
    : st === 'open' && s.status === 'auto' ? `Registration closes ${shortDay(s.closes)}${rec ? ', then the button becomes View schedule' : ''}.`
      : st === 'past' ? (rec ? 'Shows as Season complete until a newer session is posted in this region.' : 'No longer shown on the website.')
        : done && rec ? 'Stays this way until the season ends, then shows as Season complete until a newer session is posted in this region.' : null;
  const lines = [price && `Price: ${price}.`, button, next, s.status !== 'auto' ? 'Registration status is set by hand. Set it to Automatic to follow the dates.' : null].filter(Boolean) as string[];
  const tone: 'positive' | 'critical' | 'primary' | 'caution' | 'transparent' = st === 'open' ? 'positive' : st === 'full' ? 'critical' : st === 'upcoming' ? 'primary' : done && rec && !hasSchedule ? 'caution' : 'transparent';
  const short = [text, price].filter(Boolean).join(' · ');
  return { headline: `On the website today: ${text}`, lines, tone, short };
}
