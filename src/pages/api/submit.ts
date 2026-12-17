// POST /api/submit: every site form except Futures registration (which pays through Stripe).
// Saves a Submission in Sanity (Studio > Submissions), emails the people it's addressed to, and
// sends the person who filled it in a confirmation naming who will get back to them
// (src/lib/server/email.ts). The contact form goes to the main contact email, or, when it's about
// a tournament or event, to that event's directors (Studio: the event's Directors tab).
import type { APIRoute } from 'astro';
import { ADULT_PROGRAMS, FORMS, autoReply, autoRepliesOn, brandEmails, eventOf, isEmail, json, privateId, recipients, s, sanity, sendEmail, spamCheck, staffNotice } from '../../lib/server';

export const prerender = false;

type Form = keyof typeof FORMS;

const YOUTH = ['academy', 'club', 'rec', 'futures'];
const PROGRAMS = [...YOUTH, ...Object.keys(ADULT_PROGRAMS)];
const REGIONS = ['north', 'south', 'west'];
const NAMES: Record<string, string> = { academy: 'Academy', club: 'Club', rec: 'Recreation', futures: 'Futures', north: 'North', south: 'South', west: 'West' };

export const POST: APIRoute = async ({ request, clientAddress }) => {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Something went wrong. Please try again.' }, 400);
  }
  const spam = await spamCheck(body, clientAddress ?? null);
  if (spam) return json({ error: spam }, 400);

  const form = s(body.form) as Form;
  if (!(form in FORMS)) return json({ error: 'Unknown form.' }, 400);
  const program = PROGRAMS.includes(s(body.program)) ? s(body.program) : undefined;
  const region = REGIONS.includes(s(body.region)) ? s(body.region) : undefined;
  // The Academy and Club forms ask first and last names separately; they're saved joined.
  const both = (a: unknown, b: unknown) => [s(a, 60), s(b, 60)].filter(Boolean).join(' ');
  const f = {
    name: s(body.name, 120) || both(body.parentFirst, body.parentLast), email: s(body.email, 200), phone: s(body.phone, 40),
    player: s(body.player, 120) || both(body.playerFirst, body.playerLast),
    birthYear: s(body.birthYear ?? body.age, 40), club: s(body.club, 200), position: s(body.position, 120),
    video: s(body.video, 400), location: s(body.location, 200), topic: s(body.topic, 80), message: s(body.message, 5000), session: s(body.session, 200),
  };
  if (!isEmail(f.email)) return json({ error: 'Please enter a valid email address.' }, 400);
  if (form === 'adult' && !f.name) return json({ error: 'Please add your name.' }, 400);
  if (form === 'contact' && (!f.name || !f.message)) return json({ error: 'Please add your name and a message.' }, 400);
  if (form === 'affiliate' && (!f.name || !f.club || !f.location || !f.phone)) return json({ error: 'Please fill in every field.' }, 400);
  // Mailing list sign-up: the youth programs ticked, and the marketing opt-in with the wording shown.
  const interests = form === 'notify' && Array.isArray(body.interests) ? [...new Set(body.interests.map((x: unknown) => s(x)).filter((x: string) => YOUTH.includes(x)))] as string[] : [];
  const marketing = form === 'notify' && body.marketing === true;
  if (form === 'notify' && !f.name) return json({ error: 'Please add your name.' }, 400);
  if (form === 'notify' && !interests.length) return json({ error: 'Pick at least one program.' }, 400);
  if ((form === 'trial' || form === 'invite' || form === 'register') && !f.player) return json({ error: 'Please add the player\'s name.' }, 400);
  if ((form === 'trial' || form === 'invite') && (!s(body.player) && (!s(body.playerFirst) || !s(body.playerLast)))) return json({ error: 'Please add the player\'s first and last name.' }, 400);
  if ((form === 'trial' || form === 'invite') && (!s(body.parentFirst) || !s(body.parentLast)) && !s(body.name)) return json({ error: 'Please add the parent\'s first and last name.' }, 400);
  if ((form === 'trial' || form === 'invite') && !f.club) return json({ error: 'Please add the player\'s current club.' }, 400);

  const event = form === 'contact' ? await eventOf(s(body.event, 100)) : null;
  // Affiliate inquiries go to Network page > Become an affiliate > Who gets inquiries (else the main email).
  const affiliateContacts = form === 'affiliate'
    ? await sanity().fetch<{ id: string; name?: string; email?: string; role?: string }[]>('*[_id == "networkPage"][0].affiliate.contacts[]{ "id": person->_id, "name": person->name, "email": person->email, "role": coalesce(title, person->title) }') ?? []
    : null;
  const to = await recipients(event ? { directors: event.directors ?? [] } : affiliateContacts ? { directors: affiliateContacts } : form === 'contact' || form === 'notify' ? { main: true } : { program, region, leader: s(body.leader, 100) || undefined });
  // Site settings > Copy all form submissions to: the club's inbox gets every notice too.
  const copy = s(await sanity().fetch<string | null>('*[_id == "siteSettings"][0].formCopyEmail'), 200);
  const staffTo = [...to.map((p) => p.email)];
  if (isEmail(copy) && !staffTo.some((e) => e.toLowerCase() === copy.toLowerCase())) staffTo.push(copy);
  const doc = {
    _id: privateId('submission'), _type: 'submission', form, receivedAt: new Date().toISOString(), status: 'new',
    program, region, sentTo: staffTo, page: s(body.page, 300),
    ...(event ? { event: { _type: 'reference', _ref: event._id, _weak: true } } : {}),
    ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)),
    ...(form === 'notify' ? { interests, marketing, ...(marketing ? { marketingConsent: { text: s(body.consentText, 300), at: new Date().toISOString() } } : {}) } : {}),
  };
  try {
    await sanity().create(doc);
  } catch (e) {
    console.error('submission', e);
    return json({ error: 'We couldn\'t send that just now. Please try again, or email us directly.' }, 500);
  }

  const sent = {
    form, ...f,
    programName: form === 'notify' ? interests.map((k) => NAMES[k]).join(' and ').replace(/ and (?=.* and )/g, ', ') : program ? ADULT_PROGRAMS[program]?.name ?? NAMES[program] : undefined,
    ...(form === 'notify' ? { interests: interests.map((k) => NAMES[k]).join(', '), marketing: marketing ? 'Yes' : 'No' } : {}),
    regionName: region ? NAMES[region] : undefined,
    eventName: event?.name,
  };
  await brandEmails();
  const staff = staffNotice(sent, FORMS[form]);
  await sendEmail({ to: staffTo, replyTo: f.email, ...staff });
  // The confirmation goes out only when the message is saved; replies reach whoever will answer.
  if (autoRepliesOn()) await sendEmail({ to: [f.email], replyTo: to[0].email, ...autoReply(sent, to[0]) });
  else console.warn('Auto-reply skipped: set TURNSTILE_SECRET_KEY and PUBLIC_TURNSTILE_SITE_KEY to send confirmations.');
  // The affiliate form names who will reply (the other forms say it in their own wording).
  return json({ ok: true, ...(form === 'affiliate' && to[0].name !== 'Utah Athletic' ? { contact: to[0].name } : {}) });
};
