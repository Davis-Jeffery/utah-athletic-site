// POST /api/submissions/assigned/ { id, staff, by? }: emails a submission's assignee. The Studio calls
// it when someone picks a person in Assigned to (studio/components/AssignNotify.tsx). The recipient is
// always read from the saved submission, never taken from the request, and each assignment emails
// once (notifiedTo), so this can't be used to email anyone else or to send the same email twice.
import type { APIRoute } from 'astro';
import { json, s } from '../../../lib/server';
import { notifyAssignee } from '../../../lib/server/assign';
import { STUDIO_ORIGINS } from '../../../lib/server/origins';
import { STAFF_ID, SUBMISSION_ID } from '../../../lib/server/followup';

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

export const POST: APIRoute = async ({ request, url }) => {
  const body = await request.json().catch(() => ({}));
  const id = SUBMISSION_ID.test(s(body.id)) ? s(body.id) : '';
  const staff = STAFF_ID.test(s(body.staff)) ? s(body.staff) : '';
  if (!id || !staff) return reply(request, { error: 'Unknown submission.' }, 400);
  const r = await notifyAssignee({ id, staff, by: s(body.by, 80) || undefined, origin: url.origin, wait: true });
  if (r.ok) return reply(request, r);
  return reply(request, r.skipped ? { ok: false, skipped: r.skipped } : { error: r.error }, r.status);
};
