// /api/submissions/status/?id=&by=&t=[&s=]: the page behind the buttons in an assignment email
// (followup.ts signs the link for that submission and that person). Opening it changes nothing, so
// email link scanners can't mark anything done: the person picks a status, can add a note, and
// saves (a POST to the same address). The note is added to the submission's Internal notes with
// their name and the time. Once it's assigned to someone else, the old link only shows the details.
import type { APIRoute } from 'astro';
import { ADULT_PROGRAMS, C, FONT, FORMS, esc, s, sanity } from '../../../lib/server';
import { STAFF_ID, STATUSES, SUBMISSION_ID, checkLink, isStatus, utahTime, type Status } from '../../../lib/server/followup';

export const prerender = false;

const NAMES: Record<string, string> = { academy: 'Academy', club: 'Club', rec: 'Recreation', futures: 'Futures', north: 'North', south: 'South', west: 'West' };
type Doc = {
  _id: string; form: keyof typeof FORMS; status?: Status; program?: string; region?: string; receivedAt?: string; notes?: string;
  name?: string; player?: string; email?: string; phone?: string; birthYear?: string; club?: string; position?: string; video?: string; topic?: string; message?: string; session?: string;
  eventName?: string; assignee?: { _id: string; name?: string };
};

const page = (title: string, inner: string, status = 200) => new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${esc(title)} · Utah Athletic</title>
<style>
*{box-sizing:border-box}body{margin:0;background:${C.page};color:${C.text};font:400 16px/1.6 ${FONT}}
main{max-width:620px;margin:0 auto;padding:28px 16px 48px}
.k{font:500 11px/1.4 ${FONT};letter-spacing:.14em;text-transform:uppercase;color:${C.accent}}
h1{margin:6px 0 8px;font:500 30px/1.12 ${FONT};letter-spacing:-.03em}
.card{margin:18px 0;padding:18px 20px;background:${C.card};border:1px solid ${C.line};border-radius:12px}
.row{display:grid;grid-template-columns:38% 1fr;gap:10px;padding:8px 0;border-top:1px solid ${C.line};font-size:14px}.row:first-child{border-top:0}
.row span:first-child{color:${C.mute}}.row span:last-child{overflow-wrap:anywhere}
p{color:${C.soft};margin:0 0 12px}a{color:${C.accent}}
fieldset{border:0;padding:0;margin:0 0 14px;display:flex;flex-wrap:wrap;gap:8px}
label.opt{flex:1 1 140px}label.opt input{position:absolute;opacity:0}
label.opt span{display:block;padding:12px 14px;border:1px solid ${C.line};border-radius:8px;text-align:center;cursor:pointer}
label.opt input:checked+span{border-color:${C.accent};background:rgba(120,183,179,.12);color:${C.accentSoft}}
label.opt input:focus-visible+span{outline:2px solid ${C.accent};outline-offset:2px}
textarea{width:100%;min-height:96px;padding:12px;border-radius:8px;border:1px solid ${C.line};background:${C.bg};color:${C.text};font:inherit}
button{margin-top:14px;width:100%;min-height:48px;border-radius:8px;border:1px solid ${C.accent};background:rgba(120,183,179,.08);color:${C.accentSoft};font:500 15px/1 ${FONT};cursor:pointer}
.ok{padding:12px 14px;border-radius:8px;background:rgba(120,183,179,.12);color:${C.accentSoft};margin:14px 0 0}
pre{white-space:pre-wrap;font:inherit;margin:0;color:${C.soft}}
</style></head><body><main>${inner}</main></body></html>`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });

const notFound = () => page('Link not valid', '<div class="k">Utah Athletic</div><h1>This link isn\'t valid</h1><p>It may have been copied incompletely. Use the buttons in your assignment email, or ask whoever assigned it to you.</p>', 404);

async function load(params: URLSearchParams) {
  const id = s(params.get('id')), by = s(params.get('by')), t = s(params.get('t'));
  if (!SUBMISSION_ID.test(id) || !STAFF_ID.test(by) || !checkLink(id, by, t)) return null;
  const d = await sanity().fetch<Doc | null>('*[_id == $id][0]{..., "eventName": event->name, "assignee": assignedTo->{_id, name}}', { id });
  if (!d) return null;
  const me = await sanity().fetch<string | null>('*[_id == $by][0].name', { by });
  return { id, by, t, d, me: me ?? 'Staff' };
}

function view(x: NonNullable<Awaited<ReturnType<typeof load>>>, pick: Status | undefined, saved?: string) {
  const { d } = x;
  const mine = d.assignee?._id === x.by;
  const where = [d.eventName, d.program ? ADULT_PROGRAMS[d.program]?.name ?? NAMES[d.program] : '', d.region ? NAMES[d.region] : ''].filter(Boolean).join(' · ');
  const who = d.player || d.name || d.email || 'Form message';
  const rows: [string, string | undefined][] = [
    ['Status', STATUSES[d.status ?? 'new']], ['Assigned to', d.assignee?.name], ['Received', utahTime(d.receivedAt)],
    ['Name', d.name], ['Email', d.email], ['Phone', d.phone], ['Topic', d.topic], ['Player', d.player], ['Birth year or age group', d.birthYear],
    ['Session', d.session], ['Club', d.club], ['Position', d.position], ['Video', d.video],
  ];
  const cell = (k: string, v: string) => {
    if (k === 'Email') return `<a href="mailto:${esc(v)}">${esc(v)}</a>`;
    if (k === 'Phone') return `<a href="tel:${esc(v.replace(/[^\d+]/g, ''))}">${esc(v)}</a>`;
    if (k === 'Video' && /^https?:\/\//i.test(v)) return `<a href="${esc(v)}" rel="noopener noreferrer" target="_blank">${esc(v)}</a>`;
    return esc(v);
  };
  const details = rows.filter((r): r is [string, string] => !!r[1]).map(([k, v]) => `<div class="row"><span>${esc(k)}</span><span>${cell(k, v)}</span></div>`).join('');
  const current = pick ?? (d.status === 'new' || !d.status ? 'inprogress' : d.status);
  const form = mine ? `<form method="post" class="card">
    <div class="k" style="margin-bottom:12px">Update the status</div>
    <fieldset><legend class="k" style="position:absolute;left:-9999px">Status</legend>${(Object.keys(STATUSES) as Status[]).map((k) =>
      `<label class="opt"><input type="radio" name="status" value="${k}"${k === current ? ' checked' : ''}><span>${STATUSES[k]}</span></label>`).join('')}</fieldset>
    <label for="note" style="display:block;font-size:14px;color:${C.mute};margin-bottom:6px">Add a note (optional, only staff see it)</label>
    <textarea id="note" name="note" maxlength="2000" placeholder="e.g. Called the parent, trial set for Saturday"></textarea>
    <button type="submit">Save</button>
    ${saved ? `<div class="ok" role="status">${esc(saved)}</div>` : ''}
  </form>` : `<div class="card"><p style="margin:0">This is now assigned to ${esc(d.assignee?.name ?? 'someone else')}, so only they can update it.</p></div>`;
  return page(who, `<div class="k">${esc(FORMS[d.form] ?? 'Form message')}${where ? ` · ${esc(where)}` : ''}</div>
    <h1>${esc(who)}</h1>
    <p>${mine ? `Hi ${esc(x.me.split(/\s+/)[0])}. Set where this is at so the team knows it's handled.` : ''}</p>
    ${form}
    <div class="card">${details}</div>
    ${d.message ? `<div class="card"><div class="k" style="margin-bottom:8px">Message</div><pre>${esc(d.message)}</pre></div>` : ''}
    ${d.notes ? `<div class="card"><div class="k" style="margin-bottom:8px">Internal notes</div><pre>${esc(d.notes)}</pre></div>` : ''}`);
}

export const GET: APIRoute = async ({ url }) => {
  const x = await load(url.searchParams);
  if (!x) return notFound();
  const pick = url.searchParams.get('s');
  return view(x, isStatus(pick) ? pick : undefined);
};

export const POST: APIRoute = async ({ url, request }) => {
  const x = await load(url.searchParams);
  if (!x) return notFound();
  if (x.d.assignee?._id !== x.by) return view(x, undefined);
  const form = await request.formData().catch(() => null);
  const status = form?.get('status');
  const note = s(form?.get('note'), 2000);
  if (!isStatus(status)) return view(x, undefined);
  const what = [status !== x.d.status ? `Marked ${STATUSES[status]}.` : '', note].filter(Boolean).join(' ');
  const line = `[${utahTime(new Date().toISOString())} · ${x.me}] ${what}`;
  const changed = status !== x.d.status || note;
  if (changed) {
    await sanity().patch(x.id).set({ status, notes: x.d.notes ? `${x.d.notes.trimEnd()}\n${line}` : line }).commit();
  }
  const fresh = await load(url.searchParams);
  return view(fresh ?? x, status, changed ? `Saved. It's marked ${STATUSES[status]}.` : 'Nothing changed.');
};
