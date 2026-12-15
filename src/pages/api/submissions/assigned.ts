// POST /api/submissions/assigned/ { id, staff, by? }: emails a submission's assignee. The Studio calls
// it when someone picks a person in Assigned to (studio/components/AssignNotify.tsx). The recipient is
// always read from the saved submission, never taken from the request, and each assignment emails
// once (notifiedTo), so this can't be used to email anyone else or to send the same email twice.
import type { APIRoute } from 'astro';
import { ADULT_PROGRAMS, FORMS, STUDIO, assignedNotice, brandEmails, env, json, s, sanity, sendEmail, type Submitted } from '../../../lib/server';
import { STUDIO_ORIGINS } from '../../../lib/server/origins';
import { STAFF_ID, SUBMISSION_ID, linksOn, statusUrl, utahTime } from '../../../lib/server/followup';

export const prerender = false;

const cors = (request: Request) => {
  const origin = request.headers.get('origin') ?? '';
  return STUDIO_ORIGINS.includes(origin) ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' } : {};
};
const reply = (request: Request, body: unknown, status = 200) => {
  const r = json(body, status);
  for (const [k, v] of Object.entries(cors(request))) r.headers.set(k, v);
  return r;
};
export const OPTIONS: APIRoute = ({ request }) => new Response(null, { status: 204, headers: cors(request) });

const NAMES: Record<string, string> = { academy: 'Academy', club: 'Club', rec: 'Recreation', futures: 'Futures', north: 'North', south: 'South', west: 'West' };
type Doc = Submitted & { _id: string; _rev: string; program?: string; region?: string; receivedAt?: string; notifiedTo?: string; eventName?: string; assignee?: { _id: string; name?: string; email?: string } };

export const POST: APIRoute = async ({ request, url }) => {
  if (!env('RESEND_API_KEY') || !env('EMAIL_FROM')) return reply(request, { error: 'Email isn\'t switched on for this website yet.' }, 503);
  const body = await request.json().catch(() => ({}));
  const id = SUBMISSION_ID.test(s(body.id)) ? s(body.id) : '';
  const staff = STAFF_ID.test(s(body.staff)) ? s(body.staff) : '';
  if (!id || !staff) return reply(request, { error: 'Unknown submission.' }, 400);

  // The Studio saves the assignment a moment before it calls this; wait for it to land.
  const db = sanity();
  let d: Doc | null = null;
  for (let i = 0; i < 6; i++) {
    d = await db.fetch<Doc | null>('*[_id == $id][0]{..., "eventName": event->name, "assignee": assignedTo->{_id, name, email}}', { id });
    if (d?.assignee?._id === staff) break;
    await new Promise((r) => setTimeout(r, 700));
  }
  if (!d) return reply(request, { error: 'Unknown submission.' }, 404);
  if (d.assignee?._id !== staff) return reply(request, { error: 'The assignment changed. Nothing was sent.' }, 409);
  if (d.notifiedTo === staff) return reply(request, { ok: true, already: true });
  const to = d.assignee.email?.trim();
  if (!to) return reply(request, { ok: false, skipped: `${d.assignee.name ?? 'This person'} has no email in their Staff profile.` });

  // Claim it first so two calls can't both send.
  const claimed = await db.patch(id).ifRevisionId(d._rev).set({ notifiedTo: staff, notifiedAt: new Date().toISOString() }).commit().then(() => true, () => false);
  if (!claimed) return reply(request, { ok: true, already: true });

  const f: Submitted = {
    ...d, form: d.form,
    programName: d.program ? ADULT_PROGRAMS[d.program]?.name ?? NAMES[d.program] : undefined,
    regionName: d.region ? NAMES[d.region] : undefined,
  };
  const origin = url.origin;
  const links = linksOn() ? { inprogress: statusUrl(origin, id, staff, 'inprogress'), done: statusUrl(origin, id, staff, 'done') } : undefined;
  await brandEmails();
  const email = assignedNotice(f, FORMS[d.form] ?? 'Form message', {
    assignee: d.assignee.name ?? '', by: s(body.by, 80) || undefined, received: utahTime(d.receivedAt), links,
    studio: `${STUDIO}/intent/edit/id=${encodeURIComponent(id)};type=submission/`,
  });
  const ok = await sendEmail({ to: [to], replyTo: d.email, ...email });
  if (!ok) {
    await db.patch(id).unset(['notifiedTo', 'notifiedAt']).commit().catch(() => {});
    return reply(request, { error: 'The email couldn\'t be sent. Try assigning again.' }, 502);
  }
  return reply(request, { ok: true, sentTo: d.assignee.name ?? to });
};
