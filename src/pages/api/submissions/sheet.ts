// The club's Google Sheet of form submissions (Apps Script: docs/google-sheet-submissions.gs). The key
// is sheetKey() from FORM_LINKS_SECRET (followup.ts), sent as ?key= on both calls.
//
// GET  /api/submissions/sheet/?key=  every submission as rows, one tab per program plus Affiliate inquiry (TABS), New first,
//      then In progress, then Done, newest first within each; plus the staff names for the Assigned
//      to dropdown. The script rewrites each tab from this every few minutes.
// POST /api/submissions/sheet/?key=  { id, field: 'status' | 'assignee', value, by } when someone
//      changes a Status or Assigned to cell. Saves it in Sanity, logs it in Internal notes, and a new
//      assignee is emailed the same way as from the Studio (notifyAssignee).
import type { APIRoute } from 'astro';
import { ADULT_PROGRAMS, FORMS, STUDIO, json, s, sanity } from '../../../lib/server';
import { STATUSES, SUBMISSION_ID, checkSheetKey, utahTime, type Status } from '../../../lib/server/followup';
import { notifyAssignee } from '../../../lib/server/assign';

export const prerender = false;

const NAMES: Record<string, string> = { academy: 'Academy', club: 'Club', rec: 'Recreation', futures: 'Futures', north: 'North', south: 'South', west: 'West' };
const TABS = ['Academy', 'Club', 'Recreation', 'Futures', 'Adult leagues', 'General contact', 'Affiliate inquiry', 'Mailing list'];
const tabOf = (d: { form?: string; program?: string }) => (d.form === 'notify' ? 'Mailing list' : d.form === 'affiliate' ? 'Affiliate inquiry' : d.program && ADULT_PROGRAMS[d.program] ? 'Adult leagues' : (d.program && NAMES[d.program]) || 'General contact');
const HEADERS = ['Status', 'Assigned to', 'Received', 'Form', 'Program', 'Region', 'Player', 'Name', 'Email', 'Phone', 'Birth year or age group', 'Club', 'Location', 'Position', 'Topic or event', 'Session', 'Message', 'Video', 'Interested in', 'News and offers emails', 'Internal notes', 'Emailed to', 'Open in the Studio', 'ID'];
const ORDER: Status[] = ['new', 'inprogress', 'done'];

type Doc = {
  _id: string; form: keyof typeof FORMS; status?: Status; program?: string; region?: string; receivedAt?: string; notes?: string; sentTo?: string[];
  name?: string; player?: string; email?: string; phone?: string; birthYear?: string; club?: string; location?: string; position?: string; video?: string; topic?: string; message?: string; session?: string;
  eventName?: string; assignee?: string; interests?: string[]; marketing?: boolean;
};

export const GET: APIRoute = async ({ url }) => {
  if (!checkSheetKey(s(url.searchParams.get('key'), 100))) return json({ error: 'Not allowed.' }, 403);
  const db = sanity();
  const [docs, staff] = await Promise.all([
    db.fetch<Doc[]>('*[_type == "submission"] | order(receivedAt desc)[0...5000]{..., "eventName": event->name, "assignee": assignedTo->name}'),
    db.fetch<string[]>('*[_type == "staff" && defined(name)] | order(name asc).name'),
  ]);
  const rank = (d: Doc) => ORDER.indexOf(d.status ?? 'new');
  const sorted = [...docs].sort((a, b) => rank(a) - rank(b) || (b.receivedAt ?? '').localeCompare(a.receivedAt ?? ''));
  const rows = sorted.map((d) => ({
    tab: tabOf(d),
    cells: [
      STATUSES[d.status ?? 'new'], d.assignee ?? '', utahTime(d.receivedAt), FORMS[d.form] ?? d.form ?? '',
      d.program ? ADULT_PROGRAMS[d.program]?.name ?? NAMES[d.program] ?? d.program : '', d.region ? NAMES[d.region] ?? d.region : '',
      d.player, d.name, d.email, d.phone, d.birthYear, d.club, d.location, d.position, [d.topic, d.eventName].filter(Boolean).join(' · '), d.session,
      d.message, d.video, (d.interests ?? []).map((k) => NAMES[k] ?? k).join(', '), d.form === 'notify' ? (d.marketing ? 'Yes' : 'No') : '', d.notes, (d.sentTo ?? []).join(', '), `${STUDIO}/intent/edit/id=${encodeURIComponent(d._id)};type=submission/`, d._id,
    ].map((v) => v ?? ''),
  }));
  const r = json({ updated: utahTime(new Date().toISOString()), tabs: TABS, headers: HEADERS, statuses: ORDER.map((k) => STATUSES[k]), staff: [...new Set(staff)], rows });
  r.headers.set('Cache-Control', 'no-store');
  return r;
};

export const POST: APIRoute = async ({ url, request }) => {
  if (!checkSheetKey(s(url.searchParams.get('key'), 100))) return json({ error: 'Not allowed.' }, 403);
  const body = await request.json().catch(() => ({}));
  const id = SUBMISSION_ID.test(s(body.id)) ? s(body.id) : '';
  const field = s(body.field), value = s(body.value, 120);
  if (!id) return json({ error: 'This row has no submission ID. Use Refresh submissions now.' }, 400);
  const db = sanity();
  const d = await db.fetch<{ status?: Status; notes?: string; assignedTo?: { _ref: string } } | null>('*[_id == $id][0]{status, notes, assignedTo}', { id });
  if (!d) return json({ error: 'That submission no longer exists.' }, 404);

  // Who changed it: their Staff name when their Google email is on a Staff profile, else the email.
  const email = s(body.by, 200).toLowerCase();
  const by = (email && await db.fetch<string | null>('*[_type == "staff" && lower(email) == $email][0].name', { email })) || email || 'Someone';
  const log = (what: string) => {
    const line = `[${utahTime(new Date().toISOString())} · ${by}, in the Google Sheet] ${what}`;
    return d.notes ? `${d.notes.trimEnd()}\n${line}` : line;
  };

  if (field === 'status') {
    const status = ORDER.find((k) => STATUSES[k].toLowerCase() === value.toLowerCase());
    if (!status) return json({ error: `Pick New, In progress or Done.` }, 400);
    if (status === (d.status ?? 'new')) return json({ ok: true, message: 'No change.' });
    await db.patch(id).set({ status, notes: log(`Marked ${STATUSES[status]}.`) }).commit();
    return json({ ok: true, message: `Marked ${STATUSES[status]}.` });
  }

  if (field === 'assignee') {
    if (!value) {
      if (!d.assignedTo) return json({ ok: true, message: 'No change.' });
      await db.patch(id).unset(['assignedTo']).set({ notes: log('Unassigned.') }).commit();
      return json({ ok: true, message: 'Unassigned.' });
    }
    const matches = await db.fetch<{ _id: string; name: string }[]>('*[_type == "staff" && lower(name) == $name]{_id, name}', { name: value.toLowerCase() });
    if (!matches.length) return json({ error: `No staff member is named "${value}". Pick a name from the list.` }, 400);
    if (matches.length > 1) return json({ error: `Two staff profiles are named "${value}". Assign this one in the Studio.` }, 409);
    const staff = matches[0];
    if (d.assignedTo?._ref === staff._id) return json({ ok: true, message: 'No change.' });
    await db.patch(id).set({ assignedTo: { _type: 'reference', _ref: staff._id, _weak: true }, notes: log(`Assigned to ${staff.name}.`) }).commit();
    const r = await notifyAssignee({ id, staff: staff._id, by: by.includes('@') ? undefined : by, origin: url.origin });
    if (r.ok) return json({ ok: true, message: r.already ? `Assigned to ${staff.name}.` : `Assigned to ${staff.name} and emailed them.` });
    return json({ ok: true, message: r.skipped ? `Assigned to ${staff.name}. ${r.skipped} No email was sent.` : `Assigned to ${staff.name}, but the email failed: ${r.error}` });
  }
  return json({ error: 'Only Status and Assigned to can be changed here.' }, 400);
};
