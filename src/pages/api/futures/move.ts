// POST /api/futures/move/ { id }: moves a player to another Futures session or age group, asked for
// in the Studio (the registration > Move to another group or session, RemoveRegistration.tsx). As
// with removals, the Studio saves the request on the registration (`move`, state "requested") as the
// signed-in editor and this reads everything from it. The same registration moves (payment, waiver
// and history stay), and the price difference is settled (studio/shared/enrollment.ts): the new
// group's price less the old one, savings unchanged. Cheaper: refund the difference in Stripe or keep
// it. Dearer: waive it (recorded in priceWaived) or collect it (balanceDue, and the family's email
// has a link to /futures/pay/). Full is turned off on the old group when asked and on for the new
// one when its spots are taken. Each request runs once.
import type { APIRoute } from 'astro';
import Stripe from 'stripe';
import { randomBytes } from 'node:crypto';
import { brandEmails, env, futuresMoved, recipients, sanity, sendEmail } from '../../../lib/server';
import {
  LEGACY, SESSION_FIELDS, classLines, fillIfAtCapacity, fmtDates, groupOf, historyEntry, reopenIfRoom, sessionLabel, studioOptions, studioReply as reply, type Session,
} from '../../../lib/server/futuresAdmin';
import { ENROLLED_GROQ, REQUEST_TTL_MS, isEnrolled, money, movedAmount, refundable, type MoveRequest } from '../../../../studio/shared/enrollment';
import { ageFor, groupAges } from '../../../../studio/shared/futuresPricing';
import { ageLabel, seasonEnd, seasonLabel } from '../../../../studio/shared/registrants';

export const prerender = false;
export const OPTIONS = studioOptions;

type Reg = {
  _id: string; _rev: string; status?: string; payment?: string; playerFirst?: string; playerLast?: string; parentName?: string; email?: string; birthDate?: string;
  listPrice?: number; savings?: number; amount?: number; amountPaid?: number; amountRefunded?: number; priceWaived?: number; balanceDue?: number; balanceToken?: string;
  stripePaymentIntent?: string; groupKey?: string; sessionName?: string;
  move?: MoveRequest; session?: Session; target?: Session;
};
const cents = (n: number) => Math.round(n * 100) / 100;

export const POST: APIRoute = async ({ request, url }) => {
  const body = await request.json().catch(() => ({}));
  const id = typeof body.id === 'string' && /^futuresRegistration\.[0-9a-f-]{36}$/.test(body.id) ? body.id : null;
  if (!id) return reply(request, { error: 'Unknown registration.' }, 400);

  const db = sanity();
  const r = await db.fetch<Reg | null>(
    `*[_id == $id][0]{ ..., "session": session->${SESSION_FIELDS}, "target": *[_type == "futuresSession" && _id == ^.move.to.session][0]${SESSION_FIELDS} }`, { id });
  if (!r) return reply(request, { error: 'Unknown registration.' }, 404);
  const q = r.move;
  if (!q || q.state !== 'requested') return reply(request, { error: 'This move has already been handled. Reload the registration.' }, 409);
  if (Date.now() - Date.parse(q.requestedAt) > REQUEST_TTL_MS) return reply(request, { error: 'This request is too old. Try the move again.' }, 410);
  if (!isEnrolled(r)) return reply(request, { error: 'Only an enrolled player can be moved.' }, 409);
  const from = r.session, to = r.target;
  if (!to) return reply(request, { error: 'That session no longer exists.' }, 404);
  const toGroup = groupOf(to, q.to.group);
  if (to.groups?.length && !toGroup) return reply(request, { error: 'That age group no longer exists in the session.' }, 404);
  const toKey = toGroup?._key ?? LEGACY;
  if (from && from._id === to._id && (r.groupKey ?? LEGACY) === toKey) return reply(request, { error: 'The player is already in that group.' }, 400);
  // Not into a session they already have a place in (e.g. moving Spring into Summer when they're in both).
  if ((!from || from._id !== to._id) && await db.fetch<boolean>(
    `count(*[_type == "futuresRegistration" && _id != $id && session._ref == $sid && email == $email && playerFirst == $first && birthDate == $birth && ${ENROLLED_GROQ}]) > 0`,
    { id, sid: to._id, email: r.email ?? '', first: r.playerFirst ?? '', birth: r.birthDate ?? '' },
  )) return reply(request, { error: `${r.playerFirst ?? 'This player'} already has a registration in ${to.name}. Move or remove that one instead.` }, 409);

  // The price difference, with the player's multi-session savings kept as they were.
  const oldAmount = r.amount ?? 0;
  const newList = toGroup?.cost ?? r.listPrice ?? 0;
  const newAmount = movedAmount(newList, r.savings);
  const diff = cents(newAmount - oldAmount);
  const refund = diff < 0 && q.difference === 'refund' ? Math.min(-diff, refundable(r)) : 0;
  if (refund > 0 && !r.stripePaymentIntent) return reply(request, { error: 'This registration has no Stripe payment to refund. Choose Keep the difference.' }, 400);
  const collect = diff > 0 && q.difference === 'collect' ? diff : 0;
  const waive = diff > 0 && q.difference !== 'collect' ? diff : 0;

  // Claim it (two clicks can't refund twice); the refund is noted first so the webhook knows it's ours.
  const claimed = await db.patch(id).ifRevisionId(r._rev).set({ 'move.state': 'processing', 'move.refund': refund }).commit().then(() => true, () => false);
  if (!claimed) return reply(request, { error: 'This registration changed. Reload it and try again.' }, 409);
  const fail = async (error: string, status = 500) => {
    await db.patch(id).set({ 'move.state': 'failed', 'move.error': error }).commit().catch(() => {});
    return reply(request, { error }, status);
  };
  if (refund > 0) {
    const key = env('STRIPE_SECRET_KEY');
    if (!key) return fail('Stripe isn\'t set up on this site.', 503);
    try {
      await new Stripe(key).refunds.create(
        { payment_intent: r.stripePaymentIntent!, amount: Math.round(refund * 100), reason: 'requested_by_customer', metadata: { registrationId: id, reason: `Moved: ${q.reason}` } },
        { idempotencyKey: `move-${id}-${q.requestedAt}` },
      );
    } catch (e) {
      return fail(`Stripe didn't make the refund: ${e instanceof Error ? e.message : String(e)}`, 502);
    }
  }

  const now = new Date().toISOString();
  const fromLabel = from ? sessionLabel(from, groupOf(from, r.groupKey)) : r.sessionName ?? 'their old group';
  const toLabel = sessionLabel(to, toGroup);
  const end = to.start ? seasonEnd(to.start) : undefined;
  const age = to.start ? ageFor({ start: to.start }, r.birthDate) : null;
  const label = toGroup ? groupAges(toGroup) : null;
  const balance = cents((r.balanceDue ?? 0) + collect);
  const token = collect ? r.balanceToken || randomBytes(18).toString('base64url') : r.balanceToken;
  const refunded = cents((r.amountRefunded ?? 0) + refund);
  const paidFor = r.amountPaid ?? oldAmount;
  const money$ = diff === 0 ? 'Same price.'
    : diff < 0 ? `${money(-diff)} cheaper: ${refund ? `refunded ${money(refund)}` : 'difference kept (no refund)'}.`
      : `${money(diff)} more: ${collect ? 'the family was asked to pay it' : 'waived'}.`;
  const by = q.requestedBy || 'Staff';
  // Exceptional players can play up (or down) a group: allowed, and noted.
  const playing = age != null && toGroup?.minAge != null && age < toGroup.minAge ? `Plays up (U${age} in a ${label} group). `
    : age != null && toGroup?.maxAge != null && age > toGroup.maxAge ? `Plays down (U${age} in a ${label} group). ` : '';
  await db.patch(id).set({
    session: { _type: 'reference', _ref: to._id, _weak: true }, sessionName: toLabel,
    groupKey: toKey, ...(label ? { groupLabel: label } : {}),
    listPrice: newList, amount: newAmount,
    ...(end ? { season: seasonLabel(end), seasonEnd: end } : {}),
    ...(age != null ? { ageNumber: age, ageGroup: ageLabel(age) } : {}),
    ...(refund ? { amountRefunded: refunded, refundedAt: now, payment: refunded >= paidFor - 0.005 ? 'refunded' : 'partiallyRefunded' } : {}),
    ...(waive ? { priceWaived: cents((r.priceWaived ?? 0) + waive) } : {}),
    ...(collect ? { balanceDue: balance, balanceToken: token } : {}),
    'move.state': 'done',
  }).unset(label ? [] : ['groupLabel']).setIfMissing({ history: [] })
    .append('history', [historyEntry(`Moved by ${by} from ${fromLabel} to ${toLabel} (${q.reason}${q.note ? `: ${q.note}` : ''}). ${playing}${money$}`, now)]).commit();

  // Spots: the old group may open again, the new one may now be full.
  const reopened = q.reopen && from ? await reopenIfRoom(db, from, r.groupKey ?? LEGACY) : false;
  const filled = await fillIfAtCapacity(db, to, toKey);

  let emailed = false;
  if (q.notify && r.email) {
    await brandEmails();
    const leads = await recipients({ program: 'futures', region: to.region });
    emailed = await sendEmail({
      to: [r.email], replyTo: leads[0]?.email,
      ...futuresMoved({
        parentName: r.parentName, player: `${r.playerFirst ?? ''} ${r.playerLast ?? ''}`.trim(), from: fromLabel, to: toLabel,
        dates: fmtDates(to), where: to.venue ? `${to.venue}${to.address ? `, ${to.address}` : ''}` : undefined, classes: classLines(to, toGroup),
        refund, balance, payUrl: balance ? `${url.origin}/futures/pay/?r=${encodeURIComponent(id)}&t=${token}` : undefined,
        contact: leads[0]?.role === 'Main office' ? undefined : leads[0],
      }),
    });
  }
  return reply(request, { ok: true, difference: diff, refunded: refund, waived: waive, balance, reopened, filled, emailed });
};
