// Emails a submission's assignee, once per assignment. Used when someone is assigned in the Studio
// (/api/submissions/assigned/) and from the Google Sheet (/api/submissions/sheet/). The recipient is
// always read from the saved submission, and `notifiedTo` makes sure each assignment emails once.
import { ADULT_PROGRAMS, FORMS, STUDIO, assignedNotice, brandEmails, env, sanity, sendEmail, type Submitted } from './index';
import { linksOn, statusUrl, utahTime } from './followup';

const NAMES: Record<string, string> = { academy: 'Academy', club: 'Club', rec: 'Recreation', futures: 'Futures', north: 'North', south: 'South', west: 'West' };
type Doc = Submitted & { _id: string; _rev: string; program?: string; region?: string; receivedAt?: string; notifiedTo?: string; eventName?: string; assignee?: { _id: string; name?: string; email?: string } };

export type NotifyResult =
  | { ok: true; sentTo?: string; already?: true }
  | { ok: false; skipped?: string; error?: string; status: number };

export async function notifyAssignee(o: { id: string; staff: string; by?: string; origin: string; wait?: boolean }): Promise<NotifyResult> {
  if (!env('RESEND_API_KEY') || !env('EMAIL_FROM')) return { ok: false, error: 'Email isn\'t switched on for this website yet.', status: 503 };
  const db = sanity();
  let d: Doc | null = null;
  // From the Studio the assignment is saved a moment before this runs; wait for it to land.
  for (let i = 0; i < (o.wait ? 6 : 1); i++) {
    d = await db.fetch<Doc | null>('*[_id == $id][0]{..., "eventName": event->name, "assignee": assignedTo->{_id, name, email}}', { id: o.id });
    if (d?.assignee?._id === o.staff) break;
    if (o.wait) await new Promise((r) => setTimeout(r, 700));
  }
  if (!d) return { ok: false, error: 'Unknown submission.', status: 404 };
  if (d.assignee?._id !== o.staff) return { ok: false, error: 'The assignment changed. Nothing was sent.', status: 409 };
  if (d.notifiedTo === o.staff) return { ok: true, already: true };
  const to = d.assignee.email?.trim();
  if (!to) return { ok: false, skipped: `${d.assignee.name ?? 'This person'} has no email in their Staff profile.`, status: 200 };

  // Claim it first so two calls can't both send.
  const claimed = await db.patch(o.id).ifRevisionId(d._rev).set({ notifiedTo: o.staff, notifiedAt: new Date().toISOString() }).commit().then(() => true, () => false);
  if (!claimed) return { ok: true, already: true };

  const f: Submitted = {
    ...d,
    programName: d.program ? ADULT_PROGRAMS[d.program]?.name ?? NAMES[d.program] : undefined,
    regionName: d.region ? NAMES[d.region] : undefined,
  };
  const links = linksOn() ? { inprogress: statusUrl(o.origin, o.id, o.staff, 'inprogress'), done: statusUrl(o.origin, o.id, o.staff, 'done') } : undefined;
  await brandEmails();
  const email = assignedNotice(f, FORMS[d.form] ?? 'Form message', {
    assignee: d.assignee.name ?? '', by: o.by, received: utahTime(d.receivedAt), links,
    studio: `${STUDIO}/intent/edit/id=${encodeURIComponent(o.id)};type=submission/`,
  });
  const sent = await sendEmail({ to: [to], replyTo: d.email, ...email });
  if (!sent) {
    await db.patch(o.id).unset(['notifiedTo', 'notifiedAt']).commit().catch(() => {});
    return { ok: false, error: 'The email couldn\'t be sent. Try assigning again.', status: 502 };
  }
  return { ok: true, sentTo: d.assignee.name ?? to };
}
