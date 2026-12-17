// Every email the site sends, in one design: the auto-reply to whoever filled in a form, the
// notification to staff, and the Futures payment confirmation. Each builder returns
// { subject, html, text } for sendEmail(). Server-only, like the rest of src/lib/server.
//
// Email clients ignore most CSS, so the layout is tables with inline styles in the site's colors
// (teal on near-black, src/styles/global.css). Inter loads where the client allows web fonts
// (Apple Mail, iOS); elsewhere it falls back to the system sans-serif.

import { isEmpty, readBlocks, safeHref, toPlain, type RichBlock, type Run } from '../../../studio/shared/richText';
import { EMAIL_TEMPLATES, fillTemplate, type TemplateKey, type TemplateText } from '../../../studio/shared/emailTemplates';

// The site logo as a PNG on Sanity's CDN: a fixed address that works before and after the domain moves.
// brandEmails() (server/index.ts) swaps in the logo from Site settings when one is set.
const DEFAULT_LOGO = 'https://cdn.sanity.io/images/03wnsd9x/production/7136068a606a4a8c18b238e508f4eda1a27b6a96-166x77.png';
let LOGO = DEFAULT_LOGO;
export const setEmailLogo = (url?: string | null) => { LOGO = url || DEFAULT_LOGO; };
export const STUDIO = 'https://utah-athletic.sanity.studio';

// Wording for the automatic emails from Settings > Automatic emails (studio/shared/emailTemplates.ts).
// brandEmails() (server/index.ts) loads it before sending; any field left empty uses the default.
let TEMPLATES: Partial<Record<TemplateKey, Partial<TemplateText>>> = {};
export const setEmailTemplates = (t: typeof TEMPLATES) => { TEMPLATES = t; };
// The message is formatted text (bold, italic, links, lists; saved as JSON blocks, or older plain text).
const wording = (key: TemplateKey, values: Record<string, string | undefined | null>): Omit<TemplateText, 'message'> & { message: RichBlock[] } => {
  const d: TemplateText = EMAIL_TEMPLATES[key].defaults, own = TEMPLATES[key] ?? {};
  const text = Object.fromEntries((Object.keys(d) as (keyof TemplateText)[]).map((k) => [k, fillTemplate(own[k]?.trim() || d[k], values)])) as TemplateText;
  const ownMessage = readBlocks(own.message);
  const blocks = isEmpty(ownMessage) ? readBlocks(d.message) : ownMessage;
  const fill = (rs: Run[]) => rs.map((r) => ({ ...r, t: fillTemplate(r.t, values, { keepEdges: true }) }));
  return { ...text, message: blocks.map((b) => (b.k === 'p' ? { k: 'p', c: fill(b.c) } : { k: b.k, items: b.items.map(fill) })) };
};

export const C = {
  page: '#0c0d11', bg: '#111318', card: '#1b1d24', line: '#2c2f38',
  text: '#e9e9ed', soft: '#cfd3e5', mute: '#9397ab', accent: '#78b7b3', accentSoft: '#b5e1dd',
};
export const FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";

export type Person = { name: string; role?: string; email: string };
export type Row = [label: string, value: string | undefined | null];
type Email = { subject: string; html: string; text: string };

export const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nl = (v: string) => esc(v).replace(/\n/g, '<br>');
// Formatted text from the Studio's editor (studio/shared/richText.ts, already checked by parseRich).
// Every piece of text is escaped here and links are limited to web, email and phone addresses.
const runHtml = (r: Run) => {
  let h = nl(r.t);
  if (r.b) h = `<strong style="font-weight:600;color:${C.text}">${h}</strong>`;
  if (r.i) h = `<em>${h}</em>`;
  const href = safeHref(r.href);
  return href ? `<a href="${esc(href)}" style="color:${C.accent};text-decoration:underline">${h}</a>` : h;
};
const richHtml = (blocks: RichBlock[]) => blocks.map((b, n) => {
  const gap = n < blocks.length - 1 ? '0 0 14px' : '0';
  if (b.k === 'p') return `<p style="margin:${gap};font:400 16px/1.65 ${FONT};color:${C.soft}">${b.c.map(runHtml).join('')}</p>`;
  const tag = b.k === 'ol' ? 'ol' : 'ul';
  return `<${tag} style="margin:${gap};padding-left:22px;font:400 16px/1.65 ${FONT};color:${C.soft}">${b.items.map((it) => `<li style="margin:0 0 6px">${it.map(runHtml).join('')}</li>`).join('')}</${tag}>`;
}).join('');
const first = (name?: string) => (name ?? '').trim().split(/\s+/)[0] || 'there';
const filled = (rows: Row[]) => rows.filter((r): r is [string, string] => !!r[1]);

type Block =
  | { kind: 'text'; body: string }
  | { kind: 'rich'; blocks: RichBlock[] }
  | { kind: 'details'; title?: string; rows: Row[] }
  | { kind: 'person'; title: string; person: Person; note?: string }
  | { kind: 'quote'; title: string; body: string }
  | { kind: 'list'; title: string; items: string[] }
  | { kind: 'button'; label: string; href: string };

type Layout = {
  preheader: string; kicker: string; heading: string; headingAccent?: string;
  /** Plain text, or formatted text (the automatic emails' editable message). */
  intro: string | RichBlock[]; blocks?: Block[]; signoff?: string; footer: string;
};

function render(l: Layout): { html: string; text: string } {
  const label = (t: string) => `<div style="font:500 11px/1.4 ${FONT};letter-spacing:.14em;text-transform:uppercase;color:${C.accent};margin:0 0 12px">${esc(t)}</div>`;
  const card = (inner: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;background:${C.card};border:1px solid ${C.line};border-radius:12px"><tr><td style="padding:20px 22px">${inner}</td></tr></table>`;
  const html = (b: Block) => {
    switch (b.kind) {
      case 'text': return `<p style="margin:0;font:400 16px/1.65 ${FONT};color:${C.soft}">${nl(b.body)}</p>`;
      case 'rich': return richHtml(b.blocks);
      case 'details': {
        const rows = filled(b.rows);
        if (!rows.length) return '';
        return card(`${b.title ? label(b.title) : ''}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.map(([k, v], i) =>
          `<tr><td style="padding:9px 12px 9px 0;vertical-align:top;width:38%;font:400 13px/1.5 ${FONT};color:${C.mute};${i ? `border-top:1px solid ${C.line}` : ''}">${esc(k)}</td><td style="padding:9px 0;vertical-align:top;font:500 14px/1.5 ${FONT};color:${C.text};${i ? `border-top:1px solid ${C.line}` : ''}">${nl(v)}</td></tr>`).join('')}</table>`);
      }
      case 'person': return card(`${label(b.title)}<div style="font:500 20px/1.25 ${FONT};letter-spacing:-.01em;color:${C.text}">${esc(b.person.name)}</div>${b.person.role ? `<div style="margin-top:2px;font:400 14px/1.5 ${FONT};color:${C.mute}">${esc(b.person.role)}</div>` : ''}<div style="margin-top:10px"><a href="mailto:${esc(b.person.email)}" style="font:500 15px/1.4 ${FONT};color:${C.accent};text-decoration:none">${esc(b.person.email)}</a></div>${b.note ? `<div style="margin-top:10px;font:400 13px/1.55 ${FONT};color:${C.mute}">${nl(b.note)}</div>` : ''}`);
      case 'quote': return card(`${label(b.title)}<div style="font:400 15px/1.65 ${FONT};color:${C.soft}">${nl(b.body)}</div>`);
      case 'list': return card(`${label(b.title)}${b.items.map((x, i) => `<div style="padding:7px 0;font:400 14px/1.5 ${FONT};color:${C.text};${i ? `border-top:1px solid ${C.line}` : ''}">${esc(x)}</div>`).join('')}`);
      case 'button': return `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border:1px solid ${C.accent};border-radius:8px"><a href="${esc(b.href)}" style="display:inline-block;padding:13px 20px;font:500 15px/1 ${FONT};color:${C.accentSoft};text-decoration:none">${esc(b.label)} &rarr;</a></td></tr></table>`;
    }
  };
  const blocks = (l.blocks ?? []).map(html).filter(Boolean).map((b) => `<tr><td style="padding:0 0 16px">${b}</td></tr>`).join('');

  const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&display=swap" rel="stylesheet">
<title>${esc(l.heading)}${l.headingAccent ? ' ' + esc(l.headingAccent) : ''}</title></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(l.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${C.bg};border-radius:16px;overflow:hidden">
  <tr><td style="padding:26px 32px 22px;border-bottom:2px solid ${C.accent}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td><img src="${LOGO}" width="78" height="36" alt="Utah Athletic" style="display:block;border:0;height:36px;width:auto"></td>
      <td align="right" style="font:500 11px/1 ${FONT};letter-spacing:.16em;text-transform:uppercase;color:${C.mute}">Utah Athletic</td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:34px 32px 8px">
    ${label(l.kicker)}
    <h1 style="margin:0 0 14px;font:500 30px/1.12 ${FONT};letter-spacing:-.03em;color:${C.text}">${esc(l.heading)}${l.headingAccent ? ` <span style="color:${C.accent}">${esc(l.headingAccent)}</span>` : ''}</h1>
    ${typeof l.intro === 'string' ? `<p style="margin:0 0 24px;font:400 16px/1.65 ${FONT};color:${C.soft}">${nl(l.intro)}</p>` : `<div style="margin:0 0 24px">${richHtml(l.intro)}</div>`}
  </td></tr>
  <tr><td style="padding:0 32px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${blocks}</table></td></tr>
  ${l.signoff ? `<tr><td style="padding:4px 32px 30px;font:400 15px/1.6 ${FONT};color:${C.soft}">${nl(l.signoff)}</td></tr>` : ''}
  <tr><td style="padding:20px 32px 26px;background:${C.card};border-top:1px solid ${C.line};font:400 12px/1.6 ${FONT};color:${C.mute}">
    <span style="color:${C.soft}">Utah Athletic</span> &middot; Every level. One standard.<br>${nl(l.footer)}
  </td></tr>
</table>
</td></tr></table>
</body></html>`;

  // Plain-text version for clients that don't show HTML (and for spam filters).
  const t = (b: Block) => {
    switch (b.kind) {
      case 'text': return b.body;
      case 'rich': return toPlain(b.blocks);
      case 'details': { const rows = filled(b.rows); return rows.length ? `${b.title ? b.title.toUpperCase() + '\n' : ''}${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}` : ''; }
      case 'person': return `${b.title.toUpperCase()}\n${b.person.name}${b.person.role ? `, ${b.person.role}` : ''}\n${b.person.email}${b.note ? `\n${b.note}` : ''}`;
      case 'quote': return `${b.title.toUpperCase()}\n${b.body}`;
      case 'list': return `${b.title.toUpperCase()}\n${b.items.map((x) => `  ${x}`).join('\n')}`;
      case 'button': return `${b.label}: ${b.href}`;
    }
  };
  const text = [`${l.heading}${l.headingAccent ? ' ' + l.headingAccent : ''}`, typeof l.intro === 'string' ? l.intro : toPlain(l.intro), ...(l.blocks ?? []).map(t).filter(Boolean), l.signoff, `--\nUtah Athletic\n${l.footer}`]
    .filter(Boolean).join('\n\n');
  return { html: page, text };
}

// ---------- auto-replies to whoever filled in a form ----------

export type Submitted = {
  form: 'contact' | 'trial' | 'invite' | 'interest' | 'register' | 'adult' | 'affiliate' | 'notify';
  /** Mailing list sign-up: the programs ticked ("Academy, Club") and the marketing opt-in ("Yes"/"No"). */
  interests?: string; marketing?: string;
  location?: string;
  name?: string; email: string; phone?: string; player?: string; birthYear?: string; club?: string; position?: string;
  video?: string; topic?: string; message?: string; session?: string;
  /** "Club", "Academy", "UPSL" … and "North" … as shown to people. */
  programName?: string; regionName?: string;
  /** The tournament or event a contact message is about. */
  eventName?: string;
};

/**
 * The confirmation sent to the person who sent a form. `contact` is who will answer: the director
 * for trials, invitations and registrations, the league staff for adult questions, the main office
 * for the contact form.
 */
export function autoReply(f: Submitted, contact: Person): Email {
  const who = f.programName && f.regionName ? `${f.regionName} ${f.programName}` : f.programName || f.regionName || 'Utah Athletic';
  // The mailing list sign-up uses the Register interest wording.
  const key: TemplateKey = f.form === 'notify' ? 'interest' : f.form in EMAIL_TEMPLATES ? f.form : 'contact';
  const t = wording(key, {
    '{Parent first name}': first(f.name), '{Parent full name}': f.name?.trim() || 'there', '{Player}': f.player || 'your player',
    '{Program}': f.form === 'adult' ? f.programName ?? 'our adult leagues' : f.programName, '{Region}': f.regionName, '{Program and region}': who,
    '{Contact name}': contact.name, '{Contact role}': contact.role, '{Session}': f.session, '{Club}': f.club || 'your club',
  });
  const director: Block = { kind: 'person', title: 'Who will contact you', person: contact, note: 'Questions before then? Reply to this email or write to them directly.' };
  const quote: Block[] = f.message ? [{ kind: 'quote', title: 'Your message', body: f.message }] : [];
  // What's shown under the message (automatic, not part of the editable wording).
  const blocks: Record<TemplateKey, Block[]> = {
    trial: [director, { kind: 'details', title: 'What you sent', rows: [['Player', f.player], ['Age group', f.birthYear], ['Current club', f.club], ['Position', f.position], ['Highlight video', f.video], ['Program', who]] }],
    invite: [director, { kind: 'details', title: 'What you sent', rows: [['Player', f.player], ['Age group', f.birthYear], ['Current club', f.club], ['Position', f.position], ['Highlight video', f.video]] }],
    register: [director, { kind: 'details', title: 'What you sent', rows: [['Player', f.player], ['Session', f.session], ['Age group', f.birthYear], ['Current club', f.club]] }],
    interest: [{ kind: 'details', title: 'What you signed up for', rows: [['Program', f.programName], ['Region', f.regionName], ['Age group', f.birthYear], ['Club news and offers', f.marketing]] }],
    adult: [...(contact.name !== 'Utah Athletic' ? [director] : []), { kind: 'details', title: 'What you sent', rows: [['League', f.programName], ['Position', f.position], ['Joining as', f.topic], ['Played for', f.club]] }, ...quote],
    contact: [{ kind: 'details', title: 'What you sent', rows: [['Topic', f.topic], ['Tournament or event', f.eventName], ['Program', f.programName], ['Region', f.regionName]] }, ...quote],
    affiliate: [director, { kind: 'details', title: 'What you sent', rows: [['Contact name', f.name], ['Club', f.club], ['Location', f.location], ['Email', f.email], ['Phone', f.phone]] }],
    futuresPaid: [],
    futuresRemoved: [],
    futuresMoved: [],
  };
  return {
    subject: t.subject,
    ...render({
      preheader: t.preview, kicker: t.kicker, heading: t.heading, headingAccent: t.headingAccent,
      intro: t.message, blocks: blocks[key], signoff: t.signoff, footer: t.footer,
    }),
  };
}

// ---------- notification to staff ----------

/** What staff get when a form comes in. Reply goes straight to the person who sent it. */
export function staffNotice(f: Submitted, formName: string): Email {
  const where = [f.eventName, f.programName, f.regionName].filter(Boolean).join(' · ');
  const who = f.player || f.name || f.email;
  return {
    subject: `${formName}${where ? ` · ${where}` : ''}: ${who}`,
    ...render({
      preheader: `${f.name || f.email}${f.topic ? ` · ${f.topic}` : ''}`,
      kicker: `New · ${formName}`, heading: who,
      intro: `Sent from the website${where ? ` for ${where}` : ''}. Reply to this email to answer ${first(f.name) === 'there' ? 'them' : first(f.name)} directly.`,
      blocks: [
        { kind: 'details', title: 'Details', rows: [[f.player ? 'Parent' : 'Name', f.name], [f.player ? 'Parent email' : 'Email', f.email], ['Phone', f.phone], ['Topic', f.topic], ['Tournament or event', f.eventName], ['Player', f.player], ['Birth year or age group', f.birthYear], ['Session', f.session], ['Club', f.club], ['Location', f.location], ['Position', f.position], ['Video', f.video], ['Program', f.programName], ['Region', f.regionName], ['Interested in', f.interests], ['News and offers emails', f.marketing]] },
        ...(f.message ? [{ kind: 'quote' as const, title: 'Message', body: f.message }] : []),
        { kind: 'button', label: 'Open Submissions in the Studio', href: STUDIO },
      ],
      footer: 'Saved in the Studio under Submissions. Mark it In progress or Done there so the team knows it\'s handled.',
    }),
  };
}

/**
 * What a staff member gets when a submission is assigned to them in the Studio. The buttons open a
 * status page signed for them (followup.ts), so they can follow up without a Studio login.
 */
export function assignedNotice(f: Submitted, formName: string, a: { assignee: string; by?: string; received?: string; links?: { inprogress: string; done: string } ; studio: string }): Email {
  const where = [f.eventName, f.programName, f.regionName].filter(Boolean).join(' · ');
  const who = f.player || f.name || f.email;
  return {
    subject: `Assigned to you: ${who} · ${formName}${where ? ` · ${where}` : ''}`,
    ...render({
      preheader: `${a.by ? `${a.by} assigned you` : 'You were assigned'} ${formName.toLowerCase()} from ${f.name || f.email}`,
      kicker: `Assigned to you · ${formName}`, heading: who,
      intro: `Hi ${first(a.assignee)}, ${a.by ? `${a.by} assigned` : 'you\'ve been assigned'} this ${where ? `${where} ` : ''}${formName.toLowerCase()}${a.by ? ' to you' : ''}. Reply to this email to answer ${first(f.name) === 'there' ? 'the family' : first(f.name)} directly, then mark it In progress or Done so the team knows it's handled.`,
      blocks: [
        { kind: 'details', title: 'Details', rows: [['Received', a.received], [f.player ? 'Parent' : 'Name', f.name], [f.player ? 'Parent email' : 'Email', f.email], ['Phone', f.phone], ['Topic', f.topic], ['Tournament or event', f.eventName], ['Player', f.player], ['Birth year or age group', f.birthYear], ['Session', f.session], ['Club', f.club], ['Location', f.location], ['Position', f.position], ['Video', f.video], ['Program', f.programName], ['Region', f.regionName], ['Interested in', f.interests], ['News and offers emails', f.marketing]] },
        ...(f.message ? [{ kind: 'quote' as const, title: 'Message', body: f.message }] : []),
        ...(a.links ? [{ kind: 'button' as const, label: 'Mark in progress', href: a.links.inprogress }, { kind: 'button' as const, label: 'Mark done', href: a.links.done }] : []),
        { kind: 'button', label: 'Open in the Studio', href: a.studio },
      ],
      footer: a.links ? 'The buttons open a page where you can set the status and add a note. They work without a Studio login; this email is your key, so don\'t forward it.' : 'Update the status in the Studio under Inbox > Form messages.',
    }),
  };
}

// ---------- Futures payment ----------

/** One paid registration: a player in a session. */
export type FuturesItem = {
  player: string; ageGroup?: string; session: string; dates?: string; where?: string; classes: string[];
  listPrice: number; savings: number; paid: number;
  birthDate?: string; gender?: string; medical?: string;
};
/** Everything paid in one checkout (one or more players, one or more sessions each). */
export type FuturesPaid = {
  parentName: string; email?: string; phone?: string; emergency?: string; contact?: Person;
  items: FuturesItem[]; total: number; savings: number;
};

const usd = (n: number) => `$${Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2)}`;
const andList = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** The family's confirmation after paying for Futures. */
export function futuresConfirmation(r: FuturesPaid): Email {
  const players = [...new Set(r.items.map((i) => i.player))];
  const sessions = [...new Set(r.items.map((i) => i.session))];
  const one = r.items.length === 1 ? r.items[0] : undefined;
  const t = wording('futuresPaid', {
    '{Parent first name}': first(r.parentName), '{Parent full name}': r.parentName?.trim() || 'there', '{Player}': andList(players), '{Player first name}': andList(players.map(first)),
    '{Session}': sessions.length === 1 ? sessions[0] : `${sessions.length} sessions`, '{Dates}': one?.dates, '{Where}': one?.where, '{Paid}': usd(r.total),
  });
  // The wording is written for one player ("{Player} is registered"): with siblings, "Ana and Ben are".
  if (players.length > 1) {
    const names = [andList(players), andList(players.map(first))];
    const plural = (s: string) => names.reduce((x, n) => x.replaceAll(`${n} is `, `${n} are `).replace(new RegExp(`${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} is$`), `${n} are`), s);
    t.subject = plural(t.subject); t.preview = plural(t.preview); t.heading = plural(t.heading);
  }
  return {
    subject: t.subject,
    ...render({
      preheader: t.preview, kicker: t.kicker, heading: t.heading, headingAccent: t.headingAccent, intro: t.message,
      blocks: [
        ...r.items.flatMap((i): Block[] => [
          { kind: 'details', title: r.items.length > 1 ? `${i.player} · ${i.session}` : 'Your session', rows: [
            ...(r.items.length > 1 ? [] : [['Player', i.player], ['Session', i.session]] as Row[]),
            ['Dates', i.dates], ['Where', i.where], ...(i.savings ? [['Price', usd(i.listPrice)], ['Multi-session savings', `-${usd(i.savings)}`]] as Row[] : []), ['Paid', usd(i.paid)],
          ] },
          ...(i.classes.length ? [{ kind: 'list' as const, title: r.items.length > 1 ? `Class dates · ${i.session}` : 'Class dates', items: i.classes }] : []),
        ]),
        ...(r.items.length > 1 ? [{ kind: 'details' as const, title: 'Total', rows: [...(r.savings ? [['You saved', usd(r.savings)]] as Row[] : []), ['Paid', usd(r.total)]] as Row[] }] : []),
        ...(r.contact ? [{ kind: 'person' as const, title: 'Your Futures contact', person: r.contact, note: 'Questions? Reply to this email or write to them directly.' }] : []),
      ],
      signoff: t.signoff, footer: t.footer,
    }),
  };
}

/** Staff copy of a Futures payment (the registrations in their region). */
export function futuresStaffNotice(r: FuturesPaid): Email {
  const players = [...new Set(r.items.map((i) => i.player))];
  const one = r.items.length === 1 ? r.items[0] : undefined;
  const paid = r.items.reduce((a, i) => a + i.paid, 0);
  return {
    subject: one ? `New Futures registration · ${one.session}: ${one.player}` : `New Futures registrations · ${andList(players)} (${r.items.length})`,
    ...render({
      preheader: `${andList(players)} · paid ${usd(paid)}`,
      kicker: r.items.length > 1 ? 'New · Futures registrations' : 'New · Futures registration', heading: andList(players), headingAccent: players.length > 1 ? 'are registered.' : 'is registered.',
      intro: `Paid online for ${one ? one.session : `${r.items.length} registrations`}. Reply to this email to answer the family directly.`,
      blocks: [
        { kind: 'details', title: 'Family', rows: [['Parent', r.parentName], ['Email', r.email], ['Phone', r.phone], ['Emergency contact', r.emergency]] },
        ...r.items.map((i): Block => ({ kind: 'details', title: `${i.player} · ${i.session}`, rows: [
          ['Age group', i.ageGroup], ['Birth date', i.birthDate], ['Gender', i.gender], ['Medical notes', i.medical], ['Dates', i.dates], ['Where', i.where],
          ...(i.savings ? [['Multi-session savings', `-${usd(i.savings)}`]] as Row[] : []), ['Paid', usd(i.paid)],
        ] })),
        { kind: 'button', label: 'Open Futures registrations in the Studio', href: STUDIO },
      ],
      footer: 'Saved in the Studio under Futures registrations.',
    }),
  };
}

/** To the family when staff remove a player from a Futures session (/api/futures/remove/). */
export function futuresRemoved(r: { parentName?: string; player: string; session: string; dates?: string; refund: number; contact?: Person }): Email {
  const t = wording('futuresRemoved', {
    '{Parent first name}': first(r.parentName), '{Parent full name}': r.parentName?.trim() || 'there', '{Player}': r.player, '{Player first name}': first(r.player),
    '{Session}': r.session, '{Refund}': r.refund ? usd(r.refund) : '',
  });
  return {
    subject: t.subject,
    ...render({
      preheader: t.preview, kicker: t.kicker, heading: t.heading, headingAccent: t.headingAccent, intro: t.message,
      blocks: [
        { kind: 'details', title: 'Registration', rows: [['Player', r.player], ['Session', r.session], ['Dates', r.dates], ['Refund', r.refund ? `${usd(r.refund)} to the card you paid with. It usually shows within 5 to 10 business days.` : 'None']] },
        ...(r.contact ? [{ kind: 'person' as const, title: 'Your Futures contact', person: r.contact, note: 'Questions? Reply to this email or write to them directly.' }] : []),
      ],
      signoff: t.signoff, footer: t.footer,
    }),
  };
}

/** To the family when staff move a player to another Futures session or age group (/api/futures/move/). */
export function futuresMoved(r: {
  parentName?: string; player: string; from: string; to: string; dates?: string; where?: string; classes: string[];
  contact?: Person;
}): Email {
  const t = wording('futuresMoved', {
    '{Parent first name}': first(r.parentName), '{Parent full name}': r.parentName?.trim() || 'there', '{Player}': r.player, '{Player first name}': first(r.player),
    '{From}': r.from, '{To}': r.to,
  });
  return {
    subject: t.subject,
    ...render({
      preheader: t.preview, kicker: t.kicker, heading: t.heading, headingAccent: t.headingAccent, intro: t.message,
      blocks: [
        { kind: 'details', title: 'New group', rows: [
          ['Player', r.player], ['Session', r.to], ['Dates', r.dates], ['Where', r.where],
        ] },
        ...(r.classes.length ? [{ kind: 'list' as const, title: 'Class dates', items: r.classes }] : []),
        ...(r.contact ? [{ kind: 'person' as const, title: 'Your Futures contact', person: r.contact, note: 'Questions? Reply to this email or write to them directly.' }] : []),
      ],
      signoff: t.signoff, footer: t.footer,
    }),
  };
}

// ---------- group email from the Studio's Registrations page ----------

/** A message staff send to a group of registered families (/api/broadcast/). One per family. */
export function groupMessage(m: { subject: string; body: string; rich?: RichBlock[] | null; audienceLabel: string; parentName?: string; players: string[]; programName: string; sender?: string }): Email {
  return {
    subject: m.subject,
    ...render({
      preheader: m.body.slice(0, 120),
      kicker: m.audienceLabel, heading: m.subject,
      intro: `Hi ${first(m.parentName)},`,
      blocks: [m.rich?.length ? { kind: 'rich', blocks: m.rich } : { kind: 'text', body: m.body }],
      signoff: `${m.sender ? `${m.sender}\n` : ''}Utah Athletic`,
      footer: `You're getting this because you registered ${m.players.join(' and ')} for Utah Athletic ${m.programName}. Reply to this email to reach us.`,
    }),
  };
}
