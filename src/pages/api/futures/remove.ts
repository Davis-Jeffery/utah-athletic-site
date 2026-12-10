// POST /api/futures/remove/ { id }: takes a player out of a Futures session, asked for in the Studio
// (the registration > Remove from program, studio/components/RemoveRegistration.tsx). The Studio
// saves the request on the registration as the signed-in editor (`removal`, state "requested"; only
// Studio users can write registrations), then calls this with its id. Everything is read from the
// saved request, never from this call: the refund (up to what's left of this registration's own
// payment), the reason, the family email and turning the group's Full off. Each request runs once.
// The refund is made in Stripe for this registration only; the webhook sees it was ours and leaves the
// rest of the family's checkout alone (studio/shared/enrollment.ts).
import type { APIRoute } from 'astro';
import Stripe from 'stripe';
import { brandEmails, env, futuresRemoved, json, recipients, sanity, sendEmail } from '../../../lib/server';
import { STUDIO_ORIGINS } from '../../../lib/server/origins';
import { ENROLLED_GROQ, REQUEST_TTL_MS, isEnrolled, money, refundable, type RemovalRequest } from '../../../../studio/shared/enrollment';
import { groupAges } from '../../../../studio/shared/futuresPricing';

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

type Group = { _key: string; minAge?: number; maxAge?: number; capacity?: number; full?: boolean };
type Reg = {
  _id: string; _rev: string; status?: string; payment?: string; playerFirst?: string; playerLast?: string; parentName?: string; email?: string;
  amount?: number; amountPaid?: number; amountRefunded?: number; stripePaymentIntent?: string; groupKey?: string; groupLabel?: string; sessionName?: string;
  removal?: RemovalRequest;
  session?: { _id: string; name: string; region: string; start?: string; end?: string; capacity?: number; status?: string; groups?: Group[] };
};
const LEGACY = 'all';
const randomKey = () => Math.random().toString(36).slice(2, 12);
const fmt = (d?: string) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '');

export const POST: APIRoute = async ({ request }) => {
  const body = await request.json().catch(() => ({}));
  const id = typeof body.id === 'string' && /^futuresRegistration\.[0-9a-f-]{36}$/.test(body.id) ? body.id : null;
  if (!id) return reply(request, { error: 'Unknown registration.' }, 400);

  const db = sanity();
  const r = await db.fetch<Reg | null>(
    `*[_id == $id][0]{ ..., "session": session->{ _id, name, region, start, end, capacity, status, groups[]{ _key, minAge, maxAge, capacity, full } } }`, { id });
  if (!r) return reply(request, { error: 'Unknown registration.' }, 404);
  const q = r.removal;
  if (!q || q.state !== 'requested') return reply(request, { error: 'This removal has already been handled. Reload the registration.' }, 409);
  if (Date.now() - Date.parse(q.requestedAt) > REQUEST_TTL_MS) return reply(request, { error: 'This request is too old. Try Remove from program again.' }, 410);
  if (!isEnrolled(r)) return reply(request, { error: 'This player isn\'t enrolled (not paid, or already removed).' }, 409);
  const refund = Math.round((Number(q.refund) || 0) * 100) / 100;
  const max = refundable(r);
  if (refund < 0 || refund > max + 0.001) return reply(request, { error: `The refund can be up to ${money(max)}, what's left of this registration's payment.` }, 400);
  if (refund > 0 && !r.stripePaymentIntent) return reply(request, { error: 'This registration has no Stripe payment to refund. Remove it with no refund.' }, 400);

  // Claim it, so two clicks can't refund twice.
  const claimed = await db.patch(id).ifRevisionId(r._rev).set({ 'removal.state': 'processing' }).commit().then(() => true, () => false);
  if (!claimed) return reply(request, { error: 'This registration changed. Reload it and try again.' }, 409);
  const fail = async (error: string, status = 500) => {
    await db.patch(id).set({ 'removal.state': 'failed', 'removal.error': error }).commit().catch(() => {});
    return reply(request, { error }, status);
  };

  if (refund > 0) {
    const key = env('STRIPE_SECRET_KEY');
    if (!key) return fail('Stripe isn\'t set up on this site.', 503);
    try {
      await new Stripe(key).refunds.create(
        { payment_intent: r.stripePaymentIntent!, amount: Math.round(refund * 100), reason: 'requested_by_customer', metadata: { registrationId: id, reason: q.reason } },
        { idempotencyKey: `remove-${id}-${q.requestedAt}` },
      );
    } catch (e) {
      return fail(`Stripe didn't make the refund: ${e instanceof Error ? e.message : String(e)}`, 502);
    }
  }

  const now = new Date().toISOString();
  const refunded = Math.round(((r.amountRefunded ?? 0) + refund) * 100) / 100;
  const paidFor = r.amountPaid ?? r.amount ?? 0;
  const by = q.requestedBy || 'Staff';
  const what = `Removed by ${by} (${q.reason}${q.note ? `: ${q.note}` : ''}). ${refund ? `Refunded ${money(refund)}.` : 'No refund.'}`;
  await db.patch(id).set({
    status: 'removed', removedAt: now, removedBy: by, removedReason: q.reason, removedNote: q.note ?? '',
    'removal.state': 'done',
    ...(refund ? { amountRefunded: refunded, refundedAt: now, payment: refunded >= paidFor - 0.005 ? 'refunded' : 'partiallyRefunded' } : {}),
  }).setIfMissing({ history: [] }).append('history', [{ _key: randomKey(), _type: 'historyEntry', at: now, text: what }]).commit();

  // A spot is free again: turn the age group's (or old session's) Full off if asked, and if it's now under its spots.
  const s = r.session;
  let reopened = false;
  if (q.reopen && s) {
    const gk = r.groupKey ?? LEGACY;
    const g = s.groups?.find((x) => x._key === gk);
    const capacity = s.groups?.length ? g?.capacity : s.capacity;
    const isFull = s.groups?.length ? !!g?.full : s.status === 'full';
    const taken = await db.fetch<number>(`count(*[_type == "futuresRegistration" && session._ref == $sid && coalesce(groupKey, "${LEGACY}") == $gk && ${ENROLLED_GROQ}])`, { sid: s._id, gk });
    if (isFull && (!capacity || taken < capacity)) {
      const set = s.groups?.length ? { [`groups[_key=="${gk}"].full`]: false } : { status: 'auto' };
      const draft = `drafts.${s._id}`;
      const tx = db.transaction().patch(s._id, (p) => p.set(set));
      if (await db.fetch(`defined(*[_id == $draft][0]._id)`, { draft }, { perspective: 'raw' })) tx.patch(draft, (p) => p.set(set));
      await tx.commit();
      reopened = true;
    }
  }

  let emailed = false;
  if (q.notify && r.email) {
    await brandEmails();
    const leads = s ? await recipients({ program: 'futures', region: s.region }) : [];
    const g = s?.groups?.find((x) => x._key === r.groupKey);
    const label = g && (s?.groups?.length ?? 0) > 1 ? groupAges(g) : null;
    const session = s ? `${s.name} · ${s.region[0].toUpperCase()}${s.region.slice(1)}${label ? ` · ${label}` : ''}` : r.sessionName ?? 'Futures';
    emailed = await sendEmail({
      to: [r.email], replyTo: leads[0]?.email,
      ...futuresRemoved({
        parentName: r.parentName, player: `${r.playerFirst ?? ''} ${r.playerLast ?? ''}`.trim(), session,
        dates: s?.start ? `${fmt(s.start)} to ${fmt(s.end)}` : undefined, refund, contact: leads[0]?.role === 'Main office' ? undefined : leads[0],
      }),
    });
  }
  return reply(request, { ok: true, refunded: refund, reopened, emailed });
};
