// POST /api/futures/checkout: a family registers one or more players for one or more Futures sessions
// and pays once. Puts each player in their age group of each session (by birth date), checks the
// session is open and the group has room, prices each from Sanity (the group's price, then that
// player's multi-session savings; see studio/shared/futuresPricing.ts), saves one pending Futures
// registration per player and session (sharing an orderId), then returns a Stripe Checkout link.
// Prices never come from the browser.
// Payment results arrive at /api/stripe/webhook.
import type { APIRoute } from 'astro';
import Stripe from 'stripe';
import { randomUUID } from 'node:crypto';
import { env, isEmail, json, privateId, s, sanity, spamCheck, utahToday } from '../../../lib/server';
import { sessionStatus, fmtRange } from '../../../lib/schedule';
import { ageLabel, seasonEnd, seasonLabel } from '../../../../studio/shared/registrants';
import { ageFor, ageProblem, groupAges, groupFor, quotePlayer, type Bundle, type FuturesGroup } from '../../../../studio/shared/futuresPricing';

import { ENROLLED_GROQ } from '../../../../studio/shared/enrollment';

export const prerender = false;

/** Checkout links last 30 minutes (Stripe's minimum); a pending spot is held a little longer. */
const HOLD_MINUTES = 35;
const MAX_PLAYERS = 6, MAX_SESSIONS = 8;

type Session = {
  _id: string; name: string; region: string; minAge?: number; maxAge?: number; groups: FuturesGroup[];
  status: string; registrationOpens: string; registrationCloses: string; start: string; end: string; venue?: string;
};
// A session saved before age groups (one price and spot count) is one group, "all", for everyone.
const LEGACY = 'all';
const bare = (id: string) => id.replace(/^futuresSession\./, '');
const regionName = (r: string) => r[0].toUpperCase() + r.slice(1);

export const POST: APIRoute = async ({ request, clientAddress, url }) => {
  const secret = env('STRIPE_SECRET_KEY');
  if (!secret) return json({ error: 'Online registration isn\'t switched on yet. Please contact us to register.' }, 503);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Something went wrong. Please try again.' }, 400);
  }
  const spam = await spamCheck(body, clientAddress ?? null);
  if (spam) return json({ error: spam }, 400);

  const family = {
    parentName: s(body.parentName, 120), email: s(body.email, 200), phone: s(body.phone, 40),
    emergencyName: s(body.emergencyName, 120), emergencyPhone: s(body.emergencyPhone, 40),
  };
  if (Object.values(family).some((v) => !v)) return json({ error: 'Please fill in every required field.' }, 400);
  if (!isEmail(family.email)) return json({ error: 'Please enter a valid email address.' }, 400);

  const rawPlayers = Array.isArray(body.players) ? body.players.slice(0, MAX_PLAYERS + 1) : [];
  if (!rawPlayers.length) return json({ error: 'Add at least one player.' }, 400);
  if (rawPlayers.length > MAX_PLAYERS) return json({ error: `Please register up to ${MAX_PLAYERS} players at a time.` }, 400);
  const players = rawPlayers.map((p) => {
    const o = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
    const ids = Array.isArray(o.sessions) ? o.sessions.filter((x): x is string => typeof x === 'string').map((x) => bare(s(x, 120))) : [];
    return {
      playerFirst: s(o.playerFirst, 80), playerLast: s(o.playerLast, 80), birthDate: s(o.birthDate, 10), gender: s(o.gender, 20), medical: s(o.medical, 2000),
      sessions: [...new Set(ids)],
    };
  });
  for (const [i, p] of players.entries()) {
    const who = p.playerFirst || `Player ${i + 1}`;
    if (!p.playerFirst || !p.playerLast || !p.gender) return json({ error: `Please fill in ${who}'s name and gender.` }, 400);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.birthDate)) return json({ error: `Please enter ${who}'s birth date.` }, 400);
    if (!p.sessions.length) return json({ error: `Pick at least one session for ${who}.` }, 400);
    if (p.sessions.length > MAX_SESSIONS) return json({ error: `Please pick up to ${MAX_SESSIONS} sessions for ${who}.` }, 400);
  }

  const db = sanity();
  const ids = [...new Set(players.flatMap((p) => p.sessions))];
  const [found, bundles] = await Promise.all([
    db.fetch<Session[]>(
      `*[_type == "futuresSession" && (_id in $ids || _id in $prefixed)]{ _id, name, region, minAge, maxAge, status, registrationOpens, registrationCloses, start, end, "venue": venue->name,
        "groups": select(count(groups) > 0 => groups[]{ _key, minAge, maxAge, cost, capacity, full }, [{ "_key": "${LEGACY}", cost, capacity, "full": false }]) }`,
      { ids, prefixed: ids.map((x) => `futuresSession.${x}`) },
    ),
    db.fetch<Bundle[] | null>(`*[_type == "program" && key == "futures"][0].bundles[]{ sessions, off }`),
  ]);
  const byId = new Map(found.map((x) => [bare(x._id), x]));
  const today = utahToday();
  for (const id of ids) {
    const x = byId.get(id);
    if (!x) return json({ error: 'A session you picked is no longer available. Please refresh the page and pick again.' }, 404);
    const st = sessionStatus({ status: x.status, opens: x.registrationOpens, closes: x.registrationCloses, start: x.start, end: x.end }, today);
    if (st !== 'open') return json({ error: st === 'full' ? `Sorry, ${x.name} is full.` : `Registration for ${x.name} isn't open.` }, 409);
  }

  // Each player in their age group of each session, then their own multi-session savings.
  for (const p of players) for (const id of p.sessions) {
    const x = byId.get(id)!;
    const why = ageProblem(x, ageFor(x, p.birthDate));
    if (why) return json({ error: `${p.playerFirst} can't join ${x.name}. ${why}` }, 400);
  }
  const lines = players.flatMap((p) => {
    const list = p.sessions.map((id) => byId.get(id)!);
    const ages = list.map((x) => ageFor(x, p.birthDate)!);
    const groups = list.map((x, i) => groupFor(x, ages[i])!);
    const q = quotePlayer(groups.map((g) => g.cost), bundles);
    return list.map((x, i) => ({ p, x, g: groups[i], age: ages[i], list: groups[i].cost, savings: q.offEach[i], amount: q.each[i] }));
  });

  // Room in each age group with spots, counting paid spots, spots held by checkouts still open, and this order.
  const since = new Date(Date.now() - HOLD_MINUTES * 60_000).toISOString();
  const groupsWanted = new Map(lines.filter((l) => l.g.capacity).map((l) => [`${l.x._id}:${l.g._key}`, l]));
  for (const [k, l] of groupsWanted) {
    const wanted = lines.filter((m) => `${m.x._id}:${m.g._key}` === k).length;
    const taken = await db.fetch<number>(
      `count(*[_type == "futuresRegistration" && session._ref == $sid && coalesce(groupKey, "${LEGACY}") == $gk && (${ENROLLED_GROQ} || (payment == "pending" && receivedAt > $since))])`,
      { sid: l.x._id, gk: l.g._key, since },
    );
    if (taken + wanted > l.g.capacity!) {
      const left = Math.max(0, l.g.capacity! - taken);
      const what = groupAges(l.g) ? `the ${groupAges(l.g)} group of ${l.x.name}` : l.x.name;
      return json({ error: left ? `Sorry, ${what} only has ${left} spot${left === 1 ? '' : 's'} left.` : `Sorry, ${what} is full.` }, 409);
    }
  }

  // Every waiver required for Futures right now (Studio > Settings > Waivers) must be ticked. Each
  // registration keeps a copy of each as accepted, so later edits never change it.
  const waivers = await db.fetch<{ _id: string; title: string; text: string }[]>(
    `*[_type == "waiver" && "futures" in requiredFor && !(_id in path("drafts.**"))] | order(title asc) { _id, title, text }`,
  );
  const ticked = Array.isArray(body.waivers) ? body.waivers.filter((x): x is string => typeof x === 'string') : [];
  const unticked = waivers.filter((w) => !ticked.includes(w._id));
  if (unticked.length) {
    return json({ error: `Please read and accept the ${unticked.map((w) => w.title).join(' and ')}. If this page has been open a while, refresh it first.` }, 400);
  }

  const now = new Date().toISOString();
  const orderId = `order-${randomUUID()}`;
  const total = Math.round(lines.reduce((a, l) => a + l.amount * 100, 0)) / 100;
  const regs = lines.map((l) => {
    const end = seasonEnd(l.x.start);
    const { sessions: _ids, ...player } = l.p;
    return {
      _id: privateId('futuresRegistration'), _type: 'futuresRegistration', receivedAt: now, payment: 'pending', orderId, orderTotal: total,
      session: { _type: 'reference', _ref: l.x._id, _weak: true }, sessionName: `${l.x.name} · ${regionName(l.x.region)}${groupAges(l.g) && l.x.groups.length > 1 ? ` · ${groupAges(l.g)}` : ''}`,
      groupKey: l.g._key, ...(groupAges(l.g) ? { groupLabel: groupAges(l.g) } : {}),
      listPrice: l.list, savings: l.savings, amount: l.amount,
      // US Soccer age group for the session's season (Aug 1 to Jul 31), for filtering and group emails.
      season: seasonLabel(end), seasonEnd: end, ageNumber: l.age, ageGroup: ageLabel(l.age),
      ...Object.fromEntries(Object.entries({ ...player, ...family }).filter(([, v]) => v)),
      waivers: waivers.map((w, i) => ({ _key: `w${i}`, _type: 'acceptedWaiver', title: w.title, text: w.text, acceptedAt: now, waiver: { _type: 'reference', _ref: w._id, _weak: true } })),
      line: l,
    };
  });
  const tx = db.transaction();
  for (const { line: _l, ...doc } of regs) tx.create(doc);
  await tx.commit();

  try {
    const stripe = new Stripe(secret);
    const names = [...new Set(players.map((p) => `${p.playerFirst} ${p.playerLast}`))];
    const checkout = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: family.email,
      client_reference_id: orderId,
      metadata: { orderId },
      payment_intent_data: { metadata: { orderId }, description: `Futures · ${names.join(', ')} · ${regs.length} registration${regs.length === 1 ? '' : 's'}`.slice(0, 1000) },
      line_items: regs.map(({ line: l }) => ({
        quantity: 1,
        price_data: {
          currency: 'usd', unit_amount: Math.round(l.amount * 100),
          product_data: {
            name: `Futures · ${l.x.name} · ${regionName(l.x.region)}`,
            description: [`${l.p.playerFirst} ${l.p.playerLast} (${ageLabel(l.age)})`, groupAges(l.g) && l.x.groups.length > 1 ? `${groupAges(l.g)} group` : '', fmtRange(l.x.start, l.x.end), l.x.venue, l.savings ? `includes $${l.savings.toFixed(2).replace(/\.00$/, '')} multi-session savings` : '']
              .filter(Boolean).join(' · '),
          },
        },
      })),
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      // The thank-you page reports the purchase to marketing tools once (Stripe fills in the session id).
      success_url: `${url.origin}/futures/registered/?cs={CHECKOUT_SESSION_ID}&value=${total}`,
      cancel_url: `${url.origin}/futures/register/?session=${encodeURIComponent(players[0].sessions[0])}&cancelled=1`,
    });
    const tx2 = db.transaction();
    for (const r of regs) tx2.patch(r._id, (p) => p.set({ stripeCheckoutId: checkout.id }));
    await tx2.commit();
    return json({ url: checkout.url });
  } catch (e) {
    console.error('checkout', e);
    const tx3 = db.transaction();
    for (const r of regs) tx3.patch(r._id, (p) => p.set({ payment: 'failed' }));
    await tx3.commit().catch(() => {});
    return json({ error: 'We couldn\'t start the payment. Please try again.' }, 502);
  }
};
