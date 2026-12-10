// Shared by the routes the Studio calls to change a Futures registration (/api/futures/remove/ and
// /api/futures/move/): answering the Studio across origins, session labels, class lists and turning
// an age group's Full on or off. Server only.
import type { APIRoute } from 'astro';
import type { SanityClient } from '@sanity/client';
import { json } from './index';
import { STUDIO_ORIGINS } from './origins';
import { ENROLLED_GROQ } from '../../../studio/shared/enrollment';
import { groupAges } from '../../../studio/shared/futuresPricing';

export const LEGACY = 'all';
export type Klass = { date: string; startTime: string; note?: string };
export type Group = { _key: string; minAge?: number; maxAge?: number; cost?: number; capacity?: number; full?: boolean; classes?: Klass[] };
export type Session = {
  _id: string; name: string; region: string; start?: string; end?: string; capacity?: number; status?: string;
  venue?: string; address?: string; classes?: Klass[]; groups?: Group[];
};
/** GROQ projection for a session with what these routes need. */
export const SESSION_FIELDS = `{ _id, name, region, start, end, capacity, status, classes, "venue": venue->name, "address": venue->address, groups[]{ _key, minAge, maxAge, cost, capacity, full, classes } }`;

const cors = (request: Request) => {
  const origin = request.headers.get('origin') ?? '';
  return STUDIO_ORIGINS.includes(origin) ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' } : {};
};
/** A JSON answer the Studio (another origin) may read. */
export const studioReply = (request: Request, body: unknown, status = 200) => {
  const r = json(body, status);
  for (const [k, v] of Object.entries(cors(request))) r.headers.set(k, v);
  return r;
};
export const studioOptions: APIRoute = ({ request }) => new Response(null, { status: 204, headers: cors(request) });

export const regionName = (r: string) => r[0].toUpperCase() + r.slice(1);
/** "Spring 2027 · West · U4 to U5" (no group for a session with one). */
export const sessionLabel = (s: Session, g?: Group | null) => {
  const label = g && (s.groups?.length ?? 0) > 1 ? groupAges({ minAge: g.minAge, maxAge: g.maxAge }) : null;
  return `${s.name} · ${regionName(s.region)}${label ? ` · ${label}` : ''}`;
};
const day = (iso: string) => new Date(`${iso}T12:00:00Z`);
export const fmtDay = (iso: string) => day(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
export const fmtDates = (s: Session) => (s.start ? `${day(s.start).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })} to ${day(s.end ?? s.start).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}` : undefined);
const clock = (t: string) => { const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
/** "Wed, Mar 31, 4:00 PM" per class of the group (or the old session's classes). */
export const classLines = (s: Session, g?: Group | null) =>
  (g?.classes ?? s.classes ?? []).slice().sort((a, b) => a.date.localeCompare(b.date)).map((c) => `${fmtDay(c.date)}, ${clock(c.startTime)}${c.note ? ` (${c.note})` : ''}`);

/** Enrolled players in a session's age group. */
export const enrolledIn = (db: SanityClient, sid: string, gk: string) =>
  db.fetch<number>(`count(*[_type == "futuresRegistration" && session._ref == $sid && coalesce(groupKey, "${LEGACY}") == $gk && ${ENROLLED_GROQ}])`, { sid, gk });

/** Turns an age group's Full (or an old session's status) on or off, on the published session and any draft. */
export async function setFull(db: SanityClient, s: Session, gk: string, full: boolean) {
  const set = s.groups?.length ? { [`groups[_key=="${gk}"].full`]: full } : { status: full ? 'full' : 'auto' };
  const draft = `drafts.${s._id}`;
  const tx = db.transaction().patch(s._id, (p) => p.set(set));
  if (await db.fetch(`defined(*[_id == $draft][0]._id)`, { draft }, { perspective: 'raw' })) tx.patch(draft, (p) => p.set(set));
  await tx.commit();
}
export const groupOf = (s: Session, gk?: string) => s.groups?.find((x) => x._key === (gk ?? LEGACY));
export const isFull = (s: Session, gk?: string) => (s.groups?.length ? !!groupOf(s, gk)?.full : s.status === 'full');
export const capacityOf = (s: Session, gk?: string) => (s.groups?.length ? groupOf(s, gk)?.capacity : s.capacity);

/** After a player leaves a group: turn Full off if it was on and the group is now under its spots. */
export async function reopenIfRoom(db: SanityClient, s: Session, gk: string) {
  if (!isFull(s, gk)) return false;
  const capacity = capacityOf(s, gk);
  if (capacity && (await enrolledIn(db, s._id, gk)) >= capacity) return false;
  await setFull(db, s, gk, false);
  return true;
}
/** After a player joins a group: turn Full on when its spots are all taken. */
export async function fillIfAtCapacity(db: SanityClient, s: Session, gk: string) {
  const capacity = capacityOf(s, gk);
  if (!capacity || isFull(s, gk) || (await enrolledIn(db, s._id, gk)) < capacity) return false;
  await setFull(db, s, gk, true);
  return true;
}
export const historyEntry = (text: string, at = new Date().toISOString()) => ({ _key: Math.random().toString(36).slice(2, 12), _type: 'historyEntry', at, text });
