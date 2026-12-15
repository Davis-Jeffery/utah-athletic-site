// Follow-up on form submissions without the Studio: the assignee's email links to a status page
// (/api/submissions/status/) signed for that submission and that person, and Google Sheets reads the
// list from /api/submissions/sheet/ with its own key. Both come from FORM_LINKS_SECRET (Vercel env).
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from './index';

export const STATUSES = { new: 'New', inprogress: 'In progress', done: 'Done' } as const;
export type Status = keyof typeof STATUSES;
export const isStatus = (v: unknown): v is Status => typeof v === 'string' && v in STATUSES;

export const SUBMISSION_ID = /^submission\.[0-9a-f-]{36}$/;
export const STAFF_ID = /^[\w.-]{1,100}$/;

const secret = () => env('FORM_LINKS_SECRET');
export const linksOn = () => secret().length >= 32;

const sign = (msg: string) => createHmac('sha256', secret()).update(msg).digest('base64url').slice(0, 32);
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Token for one person's status link on one submission. Reassigning makes old links read-only. */
export const linkToken = (id: string, staffId: string) => sign(`status:${id}:${staffId}`);
export const checkLink = (id: string, staffId: string, t: string) => linksOn() && same(linkToken(id, staffId), t);

/** The key Google Sheets sends to read the submissions list. */
export const sheetKey = () => sign('sheet');
export const checkSheetKey = (k: string) => linksOn() && same(sheetKey(), k);

export const statusUrl = (origin: string, id: string, staffId: string, status?: Status) =>
  `${origin}/api/submissions/status/?${new URLSearchParams({ id, by: staffId, t: linkToken(id, staffId), ...(status ? { s: status } : {}) })}`;

/** Utah date and time, e.g. "Dec 15, 2026, 3:04 PM". */
export const utahTime = (iso?: string) => (iso ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)) : '');
