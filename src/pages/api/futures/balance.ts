// POST /api/futures/balance/ { r, t, pay? }: a family paying the price difference from a move
// (/futures/pay/ from their email; move.ts sets balanceDue and the link key). Without `pay`, says
// what's owed; with it, opens a fresh Stripe Checkout for exactly the balance, so the emailed link
// never goes stale. The webhook clears the balance when it's paid (metadata balanceFor).
import type { APIRoute } from 'astro';
import Stripe from 'stripe';
import { timingSafeEqual } from 'node:crypto';
import { env, json, sanity } from '../../../lib/server';

export const prerender = false;

type Reg = { _id: string; balanceDue?: number; balanceToken?: string; playerFirst?: string; playerLast?: string; sessionName?: string; email?: string; status?: string };
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const POST: APIRoute = async ({ request, url }) => {
  const body = await request.json().catch(() => ({}));
  const id = typeof body.r === 'string' && /^futuresRegistration\.[0-9a-f-]{36}$/.test(body.r) ? body.r : null;
  const token = typeof body.t === 'string' ? body.t.slice(0, 100) : '';
  const nope = json({ error: 'This payment link isn\'t valid. Reply to the email you got and we\'ll sort it out.' }, 404);
  if (!id || !token) return nope;
  const r = await sanity().fetch<Reg | null>('*[_id == $id][0]{ _id, balanceDue, balanceToken, playerFirst, playerLast, sessionName, email, status }', { id });
  if (!r?.balanceToken || !same(r.balanceToken, token)) return nope;
  const player = `${r.playerFirst ?? ''} ${r.playerLast ?? ''}`.trim();
  if (!r.balanceDue || r.balanceDue <= 0 || r.status === 'removed') return json({ paid: true, player, session: r.sessionName });
  if (!body.pay) return json({ amount: r.balanceDue, player, session: r.sessionName });

  const key = env('STRIPE_SECRET_KEY');
  if (!key) return json({ error: 'Online payment isn\'t switched on yet. Please contact us.' }, 503);
  const back = `${url.origin}/futures/pay/?r=${encodeURIComponent(id)}&t=${encodeURIComponent(token)}`;
  const c = await new Stripe(key).checkout.sessions.create({
    mode: 'payment',
    customer_email: r.email,
    line_items: [{ quantity: 1, price_data: { currency: 'usd', unit_amount: Math.round(r.balanceDue * 100), product_data: { name: `Futures · ${r.sessionName ?? 'new group'}`, description: `${player}: price difference for the new group` } } }],
    metadata: { balanceFor: id },
    payment_intent_data: { metadata: { balanceFor: id }, description: `Futures · ${player} · group change difference` },
    success_url: `${back}&paid=1`,
    cancel_url: back,
  });
  return json({ url: c.url });
};
