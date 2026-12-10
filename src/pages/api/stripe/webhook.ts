// POST /api/stripe/webhook: Stripe tells us how a Futures payment went.
// Paid: mark every registration in the checkout paid, email the family once and each region's Futures
// leaders, and set sessions to Full when their spots are taken. Expired: free the held spots.
// Refunded: refunds made with Remove from program are already recorded; a full refund in the Stripe
// dashboard refunds and removes everyone in the payment, a partial one leaves them enrolled.
// Set up in Stripe > Developers > Webhooks with these events: checkout.session.completed,
// checkout.session.async_payment_succeeded, checkout.session.async_payment_failed,
// checkout.session.expired, charge.refunded.
import type { APIRoute } from 'astro';
import Stripe from 'stripe';
import { brandEmails, env, futuresConfirmation, futuresStaffNotice, json, recipients, sanity, sendEmail, type FuturesItem } from '../../../lib/server';
import { fmtDate, fmtRange } from '../../../lib/schedule';
import { groupAges } from '../../../../studio/shared/futuresPricing';
import { ENROLLED_GROQ } from '../../../../studio/shared/enrollment';

export const prerender = false;

type Registration = {
  _id: string; _rev: string; payment: string; playerFirst: string; playerLast: string; birthDate: string; gender: string; ageGroup?: string;
  parentName: string; email: string; phone: string; medical?: string; emergencyName: string; emergencyPhone: string;
  amount: number; listPrice?: number; savings?: number; groupKey?: string;
  session?: {
    _id: string; name: string; region: string; start: string; end: string; venue?: string; address?: string;
    // Age groups, each with its own spots and classes. Sessions saved before age groups have one list.
    groups?: { _key: string; minAge?: number; maxAge?: number; capacity?: number; classes?: Klass[] }[] | null; capacity?: number; classes?: Klass[];
  };
};
type Klass = { date: string; startTime: string; note?: string };
const LEGACY = 'all';

// A checkout pays for every registration with its orderId. Checkouts from before multi-session
// registration carry one registrationId instead.
const ORDER = `*[_type == "futuresRegistration" && (($order != "" && orderId == $order) || _id == $reg)]`;
const keys = (m: Stripe.Metadata | null | undefined, ref?: string | null) => ({ order: m?.orderId ?? '', reg: m?.registrationId ?? (m?.orderId ? '' : ref ?? '') });

export const POST: APIRoute = async ({ request }) => {
  const key = env('STRIPE_SECRET_KEY'), secret = env('STRIPE_WEBHOOK_SECRET');
  if (!key || !secret) return json({ error: 'Not configured' }, 503);
  const stripe = new Stripe(key);
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(await request.text(), request.headers.get('stripe-signature') ?? '', secret);
  } catch {
    return json({ error: 'Bad signature' }, 400);
  }

  const db = sanity();
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const c = event.data.object;
      if (c.payment_status !== 'paid') break; // a delayed method; async_payment_succeeded follows
      if (c.metadata?.balanceFor) { await balancePaid(c.metadata.balanceFor, c); break; }
      await markPaid(keys(c.metadata, c.client_reference_id), c);
      break;
    }
    case 'checkout.session.async_payment_failed':
    case 'checkout.session.expired': {
      // Only registrations still pending change, so a late event never undoes a payment.
      const c = event.data.object;
      const pending = await db.fetch<{ _id: string; _rev: string }[]>(`${ORDER}[payment == "pending"]{ _id, _rev }`, keys(c.metadata, c.client_reference_id));
      const to = event.type.endsWith('expired') ? 'expired' : 'failed';
      for (const r of pending) await db.patch(r._id).ifRevisionId(r._rev).set({ payment: to }).commit().catch(() => {});
      break;
    }
    case 'charge.refunded': {
      // Refunds made with Remove from program are already on their registration (or being made,
      // removal.state "processing"), so those change nothing here. A refund made in the Stripe
      // dashboard: in full, every registration in the payment is refunded and removed; in part, it
      // isn't known whose it was, so everyone stays enrolled, the payment shows Partly refunded and
      // staff use Remove from program for whoever left (studio/shared/enrollment.ts).
      const ch = event.data.object;
      const pi = typeof ch.payment_intent === 'string' ? ch.payment_intent : ch.payment_intent?.id;
      if (!pi) break;
      type R = { _id: string; status?: string; payment?: string; amount?: number; amountPaid?: number; amountRefunded?: number; otherRefunds?: number; removal?: { state?: string; refund?: number }; move?: { state?: string; refund?: number } };
      const regs = await db.fetch<R[]>(`*[_type == "futuresRegistration" && stripePaymentIntent == $pi]{ _id, status, payment, amount, amountPaid, amountRefunded, otherRefunds, removal, move }`, { pi });
      if (!regs.length) break;
      const cents = (n: number) => Math.round(n * 100);
      const inFlight = (x?: { state?: string; refund?: number }) => (x?.state === 'processing' ? cents(x.refund ?? 0) : 0);
      const known = regs.reduce((a, r) => a + cents(r.amountRefunded ?? 0) + inFlight(r.removal) + inFlight(r.move), 0)
        + cents(Math.max(0, ...regs.map((r) => r.otherRefunds ?? 0)));
      if (ch.amount_refunded <= known) break;
      const now = new Date().toISOString();
      const entry = (text: string) => ({ _key: Math.random().toString(36).slice(2, 12), _type: 'historyEntry', at: now, text });
      const tx = db.transaction();
      if (ch.amount_refunded >= ch.amount) {
        for (const r of regs) {
          tx.patch(r._id, (p) => p.set({
            payment: 'refunded', refundedAt: now, amountRefunded: r.amountPaid ?? r.amount ?? 0,
            ...(r.status === 'removed' ? {} : { status: 'removed', removedAt: now, removedBy: 'Stripe', removedReason: 'Refunded in full in Stripe' }),
          }).setIfMissing({ history: [] }).append('history', [entry(`The whole payment was refunded in Stripe.${r.status === 'removed' ? '' : ' Removed from the program.'}`)]));
        }
      } else {
        const other = (ch.amount_refunded - regs.reduce((a, r) => a + cents(r.amountRefunded ?? 0), 0)) / 100;
        const added = (ch.amount_refunded - known) / 100;
        for (const r of regs) {
          tx.patch(r._id, (p) => p.set({ otherRefunds: other, refundedAt: now, ...(r.payment === 'paid' ? { payment: 'partiallyRefunded' } : {}) })
            .setIfMissing({ history: [] }).append('history', [entry(`$${added.toFixed(2)} of this checkout was refunded in Stripe.${r.status === 'removed' ? '' : ' Still enrolled: use Remove from program for anyone who left.'}`)]));
        }
      }
      await tx.commit();
      break;
    }
  }
  return json({ received: true });

  // A family paid the price difference from a move (/futures/pay/, src/pages/api/futures/balance.ts).
  async function balancePaid(id: string, c: Stripe.Checkout.Session) {
    const r = await db.fetch<{ _rev: string; balanceDue?: number; amountPaid?: number; amount?: number } | null>('*[_id == $id][0]{ _rev, balanceDue, amountPaid, amount }', { id });
    if (!r || !r.balanceDue) return;
    const paid = (c.amount_total ?? 0) / 100;
    const pi = typeof c.payment_intent === 'string' ? c.payment_intent : c.payment_intent?.id;
    const now = new Date().toISOString();
    await db.patch(id).ifRevisionId(r._rev).set({
      balanceDue: Math.max(0, Math.round((r.balanceDue - paid) * 100) / 100), balancePaidAt: now,
      amountPaid: Math.round(((r.amountPaid ?? r.amount ?? 0) + paid) * 100) / 100, ...(pi ? { balancePaymentIntent: pi } : {}),
    }).setIfMissing({ history: [] }).append('history', [{ _key: Math.random().toString(36).slice(2, 12), _type: 'historyEntry', at: now, text: `The family paid the $${paid.toFixed(2)} difference.` }])
      .commit().catch(() => {});
  }

  async function markPaid(k: { order: string; reg: string }, c: Stripe.Checkout.Session) {
    const all = await db.fetch<Registration[]>(
      `${ORDER}{ ..., "session": session->{ _id, name, region, start, end, capacity, "venue": venue->name, "address": venue->address, classes, groups[]{ _key, minAge, maxAge, capacity, classes } } } | order(playerFirst asc, session.start asc)`,
      k,
    );
    const paidAt = new Date().toISOString(), total = (c.amount_total ?? 0) / 100;
    const pi = typeof c.payment_intent === 'string' ? c.payment_intent : c.payment_intent?.id;
    // ifRevisionId: if two deliveries of this event race, each registration is marked (and emailed) once.
    const done: Registration[] = [];
    for (const r of all.filter((x) => x.payment !== 'paid')) {
      const ok = await db.patch(r._id).ifRevisionId(r._rev).set({
        payment: 'paid', paidAt, amountPaid: all.length === 1 ? total : r.amount, stripePaymentIntent: pi,
      }).commit().then(() => true, () => false);
      if (ok) done.push(r);
    }
    if (!done.length) return; // unknown, or already handled (Stripe retries)

    // The player's age group of the session (its classes and spots); older sessions have one list.
    const groupOf = (r: Registration) => r.session?.groups?.find((g) => g._key === r.groupKey);
    const item = (r: Registration): FuturesItem => {
      const s = r.session, g = groupOf(r);
      const label = g && (s?.groups?.length ?? 0) > 1 ? groupAges(g) : null;
      return {
        player: `${r.playerFirst} ${r.playerLast}`, ageGroup: r.ageGroup, session: s ? `${s.name} · ${s.region[0].toUpperCase()}${s.region.slice(1)}${label ? ` · ${label}` : ''}` : 'Futures',
        dates: s && fmtRange(s.start, s.end), where: s?.venue && `${s.venue}${s.address ? `, ${s.address}` : ''}`,
        classes: (g?.classes ?? s?.classes ?? []).slice().sort((a, b) => a.date.localeCompare(b.date)).map((x) => `${fmtDate(x.date)}, ${clock(x.startTime)}${x.note ? ` (${x.note})` : ''}`),
        listPrice: r.listPrice ?? r.amount, savings: r.savings ?? 0, paid: all.length === 1 ? total : r.amount,
        birthDate: r.birthDate, gender: r.gender, medical: r.medical,
      };
    };
    const head = done[0];
    const family = { parentName: head.parentName, email: head.email, phone: head.phone, emergency: `${head.emergencyName}, ${head.emergencyPhone}` };
    const items = done.map(item);
    const sum = (xs: FuturesItem[], k: 'paid' | 'savings') => Math.round(xs.reduce((a, i) => a + i[k], 0) * 100) / 100;

    await brandEmails();
    // The family: one email for the whole checkout, from the first region's Futures contact.
    const regions = [...new Set(done.map((r) => r.session?.region).filter((x): x is string => !!x))];
    const firstLeads = regions[0] ? await recipients({ program: 'futures', region: regions[0] }) : [];
    await sendEmail({ to: [head.email], replyTo: firstLeads[0]?.email, ...futuresConfirmation({ ...family, items, total: sum(items, 'paid'), savings: sum(items, 'savings'), contact: firstLeads[0]?.role === 'Main office' ? undefined : firstLeads[0] }) });
    // Staff: each region's Futures leaders get the registrations in their region.
    for (const region of regions) {
      const mine = done.filter((r) => r.session?.region === region).map(item);
      const leads = region === regions[0] ? firstLeads : await recipients({ program: 'futures', region });
      await sendEmail({ to: leads.map((p) => p.email), replyTo: head.email, ...futuresStaffNotice({ ...family, items: mine, total: sum(mine, 'paid'), savings: sum(mine, 'savings') }) });
    }

    // An age group is Full once its enrolled players reach its spots (a session saved before age
    // groups: the session). Patches the draft too, if one is open.
    const filled = new Map<string, { s: NonNullable<Registration['session']>; key: string; capacity: number }>();
    for (const r of done) {
      const s = r.session, g = groupOf(r);
      const capacity = s?.groups?.length ? g?.capacity : s?.capacity;
      if (s && capacity) filled.set(`${s._id}:${g?._key ?? LEGACY}`, { s, key: g?._key ?? LEGACY, capacity });
    }
    for (const { s, key: gk, capacity } of filled.values()) {
      const paid = await db.fetch<number>(`count(*[_type == "futuresRegistration" && session._ref == $sid && coalesce(groupKey, "${LEGACY}") == $gk && ${ENROLLED_GROQ}])`, { sid: s._id, gk });
      if (paid < capacity) continue;
      const set = s.groups?.length ? { [`groups[_key=="${gk}"].full`]: true } : { status: 'full' };
      const draft = `drafts.${s._id}`;
      const tx = db.transaction().patch(s._id, (p) => p.set(set));
      if (await db.fetch(`defined(*[_id == $draft][0]._id)`, { draft }, { perspective: 'raw' })) tx.patch(draft, (p) => p.set(set));
      await tx.commit();
    }
  }
};

const clock = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
