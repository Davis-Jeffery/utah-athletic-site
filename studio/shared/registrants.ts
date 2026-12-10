// Registrants, age groups and email audiences, shared by the Studio's Registrations page and the
// website's /api/broadcast/ route, so the list staff see is exactly the list that gets the email.
//
// Age groups follow US Soccer's seasonal year from 2026-27: August 1 to July 31 (replacing birth
// year). A season is named by its years ("2026-27") and numbered by the year it ends (2027).
// The age group is that end year minus the year a player's own Aug-Jul birth window ends:
// born Aug 1, 2016 to Jul 31, 2017 is U10 in 2026-27. Check the chart (ageChart) against
// US Soccer's age group calculator if the rules change.

export const AGE_MIN = 3;
export const AGE_MAX = 18;

const ym = (iso: string) => iso.split('-').map(Number) as [number, number, number];

/** The year the Aug-Jul season containing this date ends: 2026-09-01 is in the season ending 2027. */
export const seasonEnd = (iso: string) => { const [y, m] = ym(iso); return m >= 8 ? y + 1 : y; };
/** 2027 -> "2026-27". */
export const seasonLabel = (end: number) => `${end - 1}-${String(end).slice(2)}`;
/** The U-number for a birth date in the season ending `end`. */
export const ageNumber = (birthISO: string, end: number) => end - seasonEnd(birthISO);
export const ageLabel = (n: number) => `U${n}`;

/** Birth date range for each age group U3 to U18 in a season, for staff to check. */
export const ageChart = (end: number) =>
  Array.from({ length: AGE_MAX - AGE_MIN + 1 }, (_, i) => {
    const n = AGE_MIN + i;
    return { n, label: ageLabel(n), from: `${end - n - 1}-08-01`, to: `${end - n}-07-31` };
  });

export type Gender = 'Boy' | 'Girl';
export const GENDERS: { value: Gender; label: string }[] = [{ value: 'Boy', label: 'Boys' }, { value: 'Girl', label: 'Girls' }];

/** One player as the Registrations page and email audiences see them, whatever program they're from. */
export type Registrant = {
  id: string; program: string; first: string; last: string; birthDate?: string; gender?: string;
  parentName?: string; email?: string; phone?: string;
  /** The session as saved at registration, e.g. "Spring 2027 · West · U4 to U5". */
  session?: string;
  /** The session itself (for the Session filter): id, "Spring 2027 · West" and first day. */
  sessionId?: string; sessionTitle?: string; sessionStart?: string;
  /** The session's age group they're in, e.g. "U4 to U5" (empty for a session with one group). */
  group?: string;
  season?: string; ageNumber?: number; payment?: string; status?: string; receivedAt?: string;
  /** A price difference from a move the family still has to pay. */
  balanceDue?: number;
};

/**
 * A registration's state for the Registrations page and group emails: 'paid' (enrolled: paid, or
 * partly refunded and still in the program), 'removed' (taken out, or refunded in full), else its
 * payment ('pending', 'expired', 'failed'). Saved filters from before use 'refunded' for removed.
 */
export const stateOf = (r: Pick<Registrant, 'payment' | 'status'>) =>
  r.status === 'removed' || r.payment === 'refunded' ? 'removed' : r.payment === 'partiallyRefunded' ? 'paid' : r.payment;

/**
 * Where each program's registrations come from. Futures registers on the site today; another
 * program that starts registering on the site gets an entry here and appears on the page.
 */
export const SOURCES = [
  {
    program: 'futures', label: 'Futures', docType: 'futuresRegistration',
    query: `*[_type == "futuresRegistration"]{
      _id, playerFirst, playerLast, birthDate, gender, parentName, email, phone, sessionName,
      season, seasonEnd, ageNumber, payment, status, receivedAt, groupLabel, balanceDue,
      "sessionId": session._ref, "sessionTitle": session->name, "sessionRegion": session->region, "sessionStart": session->start
    }`,
    toRegistrant: (d: Record<string, any>): Registrant => {
      // Age group as saved at registration, or worked out from the session (or registration) date.
      const end: number | undefined = d.seasonEnd ?? (d.sessionStart || d.receivedAt ? seasonEnd(String(d.sessionStart ?? d.receivedAt).slice(0, 10)) : undefined);
      return {
        id: d._id, program: 'futures', first: d.playerFirst ?? '', last: d.playerLast ?? '', birthDate: d.birthDate, gender: d.gender,
        parentName: d.parentName, email: d.email, phone: d.phone, session: d.sessionName, payment: d.payment, status: d.status, receivedAt: d.receivedAt,
        season: d.season ?? (end ? seasonLabel(end) : undefined),
        ageNumber: d.ageNumber ?? (end && d.birthDate ? ageNumber(d.birthDate, end) : undefined),
        sessionId: d.sessionId, sessionStart: d.sessionStart, group: d.groupLabel, balanceDue: d.balanceDue || undefined,
        sessionTitle: d.sessionTitle ? `${d.sessionTitle}${d.sessionRegion ? ` · ${d.sessionRegion[0].toUpperCase()}${d.sessionRegion.slice(1)}` : ''}` : d.sessionName,
      };
    },
  },
] as const;
export const PROGRAM_LABEL = Object.fromEntries(SOURCES.map((s) => [s.program, s.label])) as Record<string, string>;

/**
 * Who an email goes to: everything left empty means "all". Payments default to enrolled (paid) only.
 * `sessions` are session ids and `groups` the sessions' age groups ("U4 to U5"); `sessionNames`
 * keeps the picked sessions' names for the group's description.
 */
export type Audience = {
  program: string; season?: string; sessions?: string[]; sessionNames?: string[]; groups?: string[]; ages?: number[]; genders?: string[]; payments?: string[];
};

export const matches = (r: Registrant, a: Audience) =>
  r.program === a.program &&
  (!a.season || r.season === a.season) &&
  (!a.sessions?.length || (r.sessionId != null && a.sessions.includes(r.sessionId))) &&
  (!a.groups?.length || (r.group != null && a.groups.includes(r.group))) &&
  (!a.ages?.length || (r.ageNumber != null && a.ages.includes(r.ageNumber))) &&
  (!a.genders?.length || (r.gender != null && a.genders.includes(r.gender))) &&
  (a.payments?.length
    ? a.payments.map((p) => (p === 'refunded' ? 'removed' : p)).includes(stateOf(r) ?? '') || (a.payments.includes('balance') && !!r.balanceDue && stateOf(r) === 'paid')
    : stateOf(r) === 'paid');

/** "Futures · 2026-27 · U7, U8 · Girls" */
export function describe(a: Audience) {
  const ages = [...(a.ages ?? [])].sort((x, y) => x - y).map(ageLabel);
  const genders = (a.genders ?? []).map((g) => GENDERS.find((x) => x.value === g)?.label ?? g);
  return [
    PROGRAM_LABEL[a.program] ?? a.program, a.season, ...(a.sessionNames ?? []), ...(a.groups?.length ? [`${a.groups.join(' and ')} group${a.groups.length > 1 ? 's' : ''}`] : []),
    ...(ages.length ? [ages.join(', ')] : a.groups?.length ? [] : ['All ages']), genders.length ? genders.join(' and ') : 'Boys and girls',
  ].filter(Boolean).join(' · ');
}

/** One entry per parent email (siblings share one email), keeping the first parent name. */
export function recipientsOf(list: Registrant[]) {
  const seen = new Map<string, { email: string; name?: string; players: string[]; playerFirsts: string[] }>();
  for (const r of list) {
    if (!r.email) continue;
    const k = r.email.trim().toLowerCase();
    const cur = seen.get(k) ?? { email: r.email.trim(), name: r.parentName, players: [], playerFirsts: [] };
    cur.players.push(`${r.first} ${r.last}`.trim());
    cur.playerFirsts.push(r.first.trim());
    seen.set(k, cur);
  }
  return [...seen.values()];
}
