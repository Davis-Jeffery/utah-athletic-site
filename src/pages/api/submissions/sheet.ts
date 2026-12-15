// GET /api/submissions/sheet/?key=: every form submission as rows for the club's Google Sheet. The
// sheet's Apps Script (docs/google-sheet-submissions.gs) fetches this every few minutes and rewrites
// its tab, so the sheet is a read-only mirror: statuses change in the Studio or from the assignment
// email. The key is sheetKey() from FORM_LINKS_SECRET (followup.ts).
import type { APIRoute } from 'astro';
import { ADULT_PROGRAMS, FORMS, STUDIO, json, s, sanity } from '../../../lib/server';
import { STATUSES, checkSheetKey, utahTime, type Status } from '../../../lib/server/followup';

export const prerender = false;

const NAMES: Record<string, string> = { academy: 'Academy', club: 'Club', rec: 'Recreation', futures: 'Futures', north: 'North', south: 'South', west: 'West' };
export const HEADERS = ['Received', 'Status', 'Assigned to', 'Form', 'Program', 'Region', 'Player', 'Name', 'Email', 'Phone', 'Birth year or age group', 'Club', 'Position', 'Topic or event', 'Session', 'Message', 'Video', 'Internal notes', 'Emailed to', 'Open in the Studio'];

type Doc = {
  _id: string; form: keyof typeof FORMS; status?: Status; program?: string; region?: string; receivedAt?: string; notes?: string; sentTo?: string[];
  name?: string; player?: string; email?: string; phone?: string; birthYear?: string; club?: string; position?: string; video?: string; topic?: string; message?: string; session?: string;
  eventName?: string; assignee?: string;
};

export const GET: APIRoute = async ({ url }) => {
  if (!checkSheetKey(s(url.searchParams.get('key'), 100))) return json({ error: 'Not allowed.' }, 403);
  const docs = await sanity().fetch<Doc[]>('*[_type == "submission"] | order(receivedAt desc)[0...5000]{..., "eventName": event->name, "assignee": assignedTo->name}');
  const rows = docs.map((d) => [
    utahTime(d.receivedAt), STATUSES[d.status ?? 'new'], d.assignee ?? '', FORMS[d.form] ?? d.form ?? '',
    d.program ? ADULT_PROGRAMS[d.program]?.name ?? NAMES[d.program] ?? d.program : '', d.region ? NAMES[d.region] ?? d.region : '',
    d.player, d.name, d.email, d.phone, d.birthYear, d.club, d.position, [d.topic, d.eventName].filter(Boolean).join(' · '), d.session,
    d.message, d.video, d.notes, (d.sentTo ?? []).join(', '), `${STUDIO}/intent/edit/id=${encodeURIComponent(d._id)};type=submission/`,
  ].map((v) => v ?? ''));
  const r = json({ updated: utahTime(new Date().toISOString()), headers: HEADERS, rows });
  r.headers.set('Cache-Control', 'no-store');
  return r;
};
