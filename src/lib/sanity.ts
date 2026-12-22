// Reads published content from Sanity at build time and checks it before any page uses it.
// A document that's missing something the site needs fails the build with its id and the
// problem, so a bad edit never ships; the live site keeps the last good build.
//
// Offline builds: SANITY_FIXTURE=<file.json> npm run build reads a JSON array of documents
// (for example `npx sanity documents query '*' > content.json` run in studio/) instead of the API.
import { createClient } from '@sanity/client';
import { createImageUrlBuilder } from '@sanity/image-url';
import { z } from 'astro/zod';
import { readFile } from 'node:fs/promises';
import { PREVIEW, STUDIO_URL } from './preview';
import { resolveEditInfo, type ContentSourceMap } from '@sanity/client/csm';
import { createDataAttribute } from '@sanity/visual-editing/create-data-attribute';

// SANITY_READ_TOKEN (a Viewer token) is required: Sanity hides documents whose id contains a
// dot (program.academy, region.north, ...) from anonymous reads, so without it the build sees
// no programs or regions. Set it in .env locally and in Vercel's environment variables.
const token = import.meta.env.SANITY_READ_TOKEN || process.env.SANITY_READ_TOKEN;
if (!token && !process.env.SANITY_FIXTURE) {
  throw new Error('Missing SANITY_READ_TOKEN. Create a Viewer token at sanity.io/manage (API > Tokens) and add it to .env and to Vercel > Settings > Environment Variables.');
}

const config = {
  projectId: import.meta.env.SANITY_PROJECT_ID || '03wnsd9x',
  dataset: import.meta.env.SANITY_DATASET || 'production',
  apiVersion: '2025-10-01',
  token,
  useCdn: false, // builds always read the latest published content
};
// Preview site (src/lib/preview.ts): drafts, with invisible markers on visible text so the Studio's
// visual editor can open the field behind it. Every text is marked except what the site uses as a code
// or parses: fields that pick a choice or name a program, region, page or tracking ID (CODE_FIELDS, also
// the layout and hide lists and the map pins), and values that are numbers, dates or times, colors,
// emails or links. The markers would break those comparisons, lookups and links.
const CODE_FIELDS = new Set([
  'key', 'kind', 'status', 'gender', 'icon', 'look', 'page', 'photoSide', 'program', 'region', 'side', 'tone', 'unit',
  'enrollment', 'shape', 'town', 'serves', 'devShowOn', 'requiredFor', 'pages', 'regions', 'mapHubs', 'marketing',
  'labels', 'registerHosts', 'pendingType', 'slug', 'email', 'mainEmail', 'formCopyEmail',
]);
const isCode = (seg: unknown) => typeof seg === 'string' && (CODE_FIELDS.has(seg) || /^(hide|order)|(Hide|Order)$/.test(seg));
const stega = {
  enabled: true,
  studioUrl: STUDIO_URL,
  filter: (p: { value: string; sourcePath: (string | number | object)[]; filterDefault: (p: never) => boolean }) => {
    // Sanity's own rules skip fields named `tag` and `format`; here they're visible text (pillar labels,
    // network card tags, a tournament's format), so check them as an ordinary text field.
    const last = p.sourcePath.at(-1);
    const asText = last === 'tag' || last === 'format' ? { ...p, sourcePath: [...p.sourcePath.slice(0, -1), 'text'] } : p;
    if (!p.filterDefault(asText as never) || p.sourcePath.some(isCode)) return false;
    const v = p.value.trim();
    return !!v && !/^[\d\s:.,\-–/+%$]*$/.test(v) && !/^#[0-9a-f]{3,8}$/i.test(v) && !v.includes('@') && !/^(https?:|mailto:|tel:|\/)/.test(v);
  },
};
export const sanity = PREVIEW
  ? createClient({ ...config, perspective: 'drafts', stega })
  : createClient({ ...config, perspective: 'published' });
/** Published content without markers: the preview's fallback for a draft that isn't finished. */
const published = PREVIEW ? createClient({ ...config, perspective: 'published' }) : sanity;

const builder = createImageUrlBuilder(sanity);

// ---------- schemas for the raw documents ----------

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
// Links from the Studio end up in href attributes, so only web, email and phone links pass
// (webUrl alone also accepts javascript: links). siteHref also allows paths on this site.
const webUrl = z.string().url().regex(/^(https?:\/\/|mailto:|tel:)/i, 'Use a link starting with https://');
const siteHref = z.string().regex(/^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i, 'Use a link starting with https:// or /');
const ref = z.object({ _ref: z.string() });
// `_ve` (preview site only): where the image lives in the Studio, as a data-sanity value (stampImages).
export const image = z.object({ asset: ref, crop: z.any().optional(), hotspot: z.any().optional(), alt: z.string().optional(), _ve: z.string().optional() });
const keyedImage = image.extend({ _key: z.string() });
// Program leadership, a region's leaders and a region's coaches: people picked from Staff, with
// an optional title for that spot.
const people = z.array(z.object({ person: ref, title: z.string().optional(), offContact: z.boolean().optional() })).default([]);
const staff = z.object({ _id: z.string(), name: z.string(), title: z.string(), bio: z.string().optional(), email: z.string().email().optional(), headshot: image.optional() });
const regionStatus = z.object({
  status: z.enum(['active', 'soon', 'none']), hub: z.string().optional(), season: z.string().optional(),
  ages: z.string().optional(), registerUrl: webUrl.optional(), fees: z.array(z.object({ ages: z.string(), cost: z.number(), earlyCost: z.number().optional(), earlyEnds: isoDate.optional(), note: z.string().optional() })).default([]),
  leaders: people, coaches: people,
});
const session = z.object({ time: z.string(), label: z.string(), kind: z.enum(['training', 'match']) });
const opt = z.string().optional();
/** Section headings for one page type: section key to its edited wording (all optional). */
const heads = z.preprocess((v) => (v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !k.startsWith('_'))) : v),
  z.record(z.string(), z.object({ kicker: z.string().optional(), heading: z.string().optional(), headingAccent: z.string().optional(), intro: z.string().optional() })).optional());
/** Hide sections (studio/shared/sections.ts): the keys of the sections an editor ticked. */
const hide = z.array(z.string()).default([]);
/** Page layout: the editor's section order (keys, studio/shared/sections.ts orderOf); empty is the default order. */
const order = z.array(z.string()).default([]);

/** Added sections (studio/shared/customSections.ts, studio/schemaTypes/customSections.ts): a page's extra
 *  sections, placed with its Page layout as "block:<_key>". Unknown types (a type added to the Studio before
 *  the site knows it) are dropped rather than failing the build. */
const btn = z.object({ label: z.string().optional(), href: siteHref.optional() }).optional();
// `regions`: on a program's region tabs, which regions show it (empty: all).
const blk = { _key: z.string(), kicker: z.string().optional(), panel: z.boolean().default(false), regions: z.array(z.enum(['north', 'south', 'west'])).optional() };
const shape = z.enum(['wide', 'standard', 'natural']);
const BLOCKS = [
  z.object({ ...blk, _type: z.literal('secImage'), heading: z.string().optional(), headingAccent: z.string().optional(), photo: image, shape: shape.default('wide'), caption: z.string().optional(), button: btn }),
  z.object({ ...blk, _type: z.literal('secVideoLarge'), heading: z.string().optional(), headingAccent: z.string().optional(), url: webUrl.optional(), file: z.object({ asset: ref }).optional(), loop: z.boolean().default(true), poster: image.optional(), shape: shape.default('standard'), caption: z.string().optional(), button: btn }),
  z.object({ ...blk, _type: z.literal('secPhotoText'), heading: z.string(), headingAccent: z.string().optional(), body: z.string(), button: btn, photo: image, photoSide: z.enum(['left', 'right']).default('right') }),
  z.object({ ...blk, _type: z.literal('secCta'), heading: z.string(), headingAccent: z.string().optional(), body: z.string().optional(), button: z.object({ label: z.string(), href: siteHref }), secondButton: btn, photo: image.optional() }),
  z.object({ ...blk, _type: z.literal('secCards'), heading: z.string().optional(), intro: z.string().optional(), cards: z.array(z.object({ _key: z.string(), photo: image.optional(), kicker: z.string().optional(), title: z.string(), body: z.string().optional(), button: btn })).default([]) }),
  z.object({ ...blk, _type: z.literal('secFaq'), heading: z.string(), items: z.array(z.object({ _key: z.string(), q: z.string(), a: z.string() })).default([]) }),
  z.object({ ...blk, _type: z.literal('secVideo'), heading: z.string().optional(), body: z.string().optional(), url: webUrl, button: btn }),
  z.object({ ...blk, _type: z.literal('secGallery'), heading: z.string().optional(), photos: z.array(image.extend({ _key: z.string(), caption: z.string().optional() })).default([]) }),
  z.object({ ...blk, _type: z.literal('secStats'), heading: z.string().optional(), stats: z.array(z.object({ _key: z.string(), value: z.string(), label: z.string() })).default([]) }),
  z.object({ ...blk, _type: z.literal('secQuote'), quote: z.string(), name: z.string(), role: z.string().optional(), photo: image.optional() }),
  z.object({ ...blk, _type: z.literal('secLogos'), heading: z.string().optional(), logos: z.array(z.object({ _key: z.string(), logo: image, name: z.string(), url: siteHref.optional() })).default([]) }),
] as const;
const BLOCK_TYPES: string[] = BLOCKS.map((b) => b.shape._type.value);
/** Preview site only: an added section that isn't filled in yet (just added on the page, nothing typed
 *  yet, or mid-edit and missing something), shown as a placeholder instead of falling back to the page's
 *  published version. */
const pending = z.object({ _key: z.string(), _type: z.literal('secPending'), pendingType: z.string(), kicker: z.string().optional(), panel: z.boolean().default(false) });
const strictBlock = z.discriminatedUnion('_type', [...BLOCKS]);
export const block = z.discriminatedUnion('_type', [...BLOCKS, pending]);
const blocks = z.preprocess((v) => (Array.isArray(v)
  ? v.filter((b) => BLOCK_TYPES.includes(b?._type)).map((b) => (PREVIEW && b?._key && (!Object.keys(b).some((k) => !k.startsWith('_')) || !strictBlock.safeParse(b).success) ? { _key: b._key, _type: 'secPending', pendingType: b._type } : b))
  : v), z.array(block).default([]));

/** A place picked with the Studio's place search (studio/shared/places.ts). */
const place = z.object({ name: opt, address: opt, location: z.object({ lat: z.number(), lng: z.number() }).optional(), placeId: opt }).optional();
const venue = z.object({ _id: z.string(), name: z.string(), address: z.string(), place });
const region = z.object({ _id: z.string(), key: z.enum(['north', 'south', 'west']), order: z.number(), label: z.string(), area: z.string() });

/** Search and sharing (studio/schemaTypes/helpers.ts seo()): all optional. */
const seo = z.object({ title: z.string().optional(), description: z.string().optional(), image: image.optional() }).optional();
/** One pillar on a program's Development model: its own summary and photo; label, detail and focus override the shared text. */
const devPillar = z.object({ summary: z.string(), photo: image, tag: opt, deep: opt, focus: z.array(z.string()).optional() });
/** Included / Not included items; `regions` (Club age groups) limits one to those regions, empty for all. */
const feeItems = z.array(z.object({ item: z.string(), detail: opt, regions: z.array(z.enum(['north', 'south', 'west'])).optional() })).default([]);
/** Club's fees by age group: ages, a price per region (empty: to be announced) and what is and isn't included. */
const ageTab = z.object({
  _key: z.string(), minAge: z.number(), maxAge: z.number(), note: opt, included: feeItems, notIncluded: feeItems,
  prices: z.object({ north: z.number().optional(), south: z.number().optional(), west: z.number().optional() }).default({}),
});
const program = z.object({
  _id: z.string(), key: z.enum(['academy', 'club', 'rec', 'futures']), order: z.number(), num: z.string(), kind: z.enum(['tryout', 'season']), invite: z.boolean().default(false),
  name: z.string(), tier: z.string(), ages: z.string(), kicker: z.string(), line: z.string(), tagline: z.string(), forHead: z.string(), intro: z.string(),
  leagues: z.array(z.object({ name: z.string(), level: z.string(), d: z.string(), url: webUrl.optional(), logo: image.optional(), lw: z.number().optional(), lh: z.number().optional() })).default([]),
  includedIntro: opt, included: feeItems, notIncluded: feeItems, ageTabs: z.array(ageTab).default([]),
  hide, hideRegion: hide, sectionOrder: order, regionSectionOrder: order, blocks, regionBlocks: blocks,
  leadershipHeading: opt, leadershipIntro: opt, seo,
  mapHubs: z.array(z.object({ _key: z.string(), label: z.string(), town: opt, place, shownAs: opt, serves: z.array(z.string()).default([]), side: z.enum(['left', 'right']).default('right') })).default([]),
  mapCounties: z.array(z.string()).default([]),
  formats: z.object({
    intro: opt, combining: opt, rules: z.array(z.string()).default([]),
    divisions: z.array(z.object({ division: z.string(), format: z.string(), keepers: z.boolean().default(false), field: opt, goals: opt, ball: z.number().optional(), length: opt, roster: opt, referees: opt })).default([]),
  }).optional(),
  img: image,
  photos: z.object({ who: image, cta: image, core: image }),
  registerUrl: webUrl.optional(), enrollment: z.enum(['trial', 'tryouts']).optional(), nextTryout: opt, registrationOpens: opt,
  joinCopy: z.string(), cta: z.string(), sessionLabel: z.string(),
  cost: z.number().optional(), unit: z.enum(['per year', 'per season']), costNote: z.string(), includes: z.array(z.string()).default([]), commit: z.string(), commitNote: z.string(),
  bundles: z.array(z.object({ sessions: z.number().int().min(2), off: z.number().min(0) })).default([]),
  phases: z.array(z.object({ label: z.string(), d: z.string(), startMonth: z.number().min(0).max(11), endMonth: z.number().min(0).max(11) })).default([]),
  week: z.object(Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, z.array(session).default([])]))),
  devPillars: z.object({ heading: opt, headingAccent: opt, intro: opt, technical: devPillar, tactical: devPillar, physical: devPillar, mental: devPillar }),
  compare: z.object({ training: z.string(), coaching: z.string(), competition: z.string(), yearRound: opt, evaluations: opt, strength: opt, film: opt, mental: opt, next: z.string() }),
  leadership: people,
  north: regionStatus, south: regionStatus, west: regionStatus,
});

const hhmmTime = z.string().regex(/^\d{2}:\d{2}$/);
const tryoutDay = z.object({ date: isoDate, venue: ref, startTime: hhmmTime, endTime: hhmmTime });
const tryoutGroup = z.object({ minAge: z.number(), maxAge: z.number(), gender: z.enum(['Boys', 'Girls', 'Coed']), days: z.array(tryoutDay).min(1), registerUrl: webUrl.optional() });
/** A tryout and its age groups. Older documents were one age group each (minAge … days at the top). */
const tryout = z.object({
  _id: z.string(), name: opt, program: z.enum(['academy', 'club']), region: z.enum(['north', 'south', 'west']),
  registerUrl: webUrl.optional(), groups: z.array(tryoutGroup).optional(),
  minAge: z.number().optional(), maxAge: z.number().optional(), gender: z.enum(['Boys', 'Girls', 'Coed']).optional(), days: z.array(tryoutDay).optional(),
}).refine((t) => t.groups?.length || t.days?.length, 'Add at least one age group with a day.');
const hhmm = z.string().regex(/^\d{2}:\d{2}$/);
const sessionBase = {
  _id: z.string(), name: z.string(), region: z.enum(['north', 'south', 'west']), venue: ref, minAge: z.number().optional(), maxAge: z.number().optional(),
  registrationOpens: isoDate, registrationCloses: isoDate, start: isoDate, end: isoDate, registerUrl: webUrl.optional(),
};
const recSession = z.object({ ...sessionBase, gameDays: z.array(z.object({ date: isoDate, note: z.string().optional() })).default([]), schedulePdf: z.object({ asset: ref }).optional(), scheduleUrl: webUrl.optional(), cost: z.number(), earlyCost: z.number().optional(), earlyEnds: isoDate.optional(), status: z.enum(['auto', 'open', 'closed', 'full']).default('auto') });
const futuresClass = z.object({ date: isoDate, startTime: hhmm, endTime: hhmm, note: z.string().optional() });
// Futures: age groups, each with its own price, spots and classes (studio/shared/futuresPricing.ts).
// A session saved before age groups (one price, spots and class list) reads as one group for everyone.
const futuresSession = z.object({
  ...sessionBase, status: z.enum(['auto', 'open', 'inseason', 'closed', 'full']).default('auto'),
  groups: z.array(z.object({
    _key: z.string(), minAge: z.number().optional(), maxAge: z.number().optional(), cost: z.number().min(0),
    capacity: z.number().optional(), full: z.boolean().default(false), classes: z.array(futuresClass).default([]),
  })).default([]),
  cost: z.number().optional(), capacity: z.number().optional(), classes: z.array(futuresClass).default([]),
}).transform(({ cost, capacity, classes, ...s }) => ({
  ...s, groups: s.groups.length ? s.groups : cost != null ? [{ _key: 'all', cost, capacity, full: s.status === 'full', classes }] : [],
})).refine((s) => s.groups.length > 0, 'Add at least one age group with a price.');
const hex = z.string().regex(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
const fee = z.object({ label: z.string(), price: z.number(), note: opt });
const eventSession = z.object({
  _key: z.string(), label: opt, logo: image.optional(), start: isoDate, end: isoDate, regOpen: isoDate, regClose: isoDate, full: z.boolean().default(false),
  location: z.string(), place, format: opt, ages: opt, fees: z.array(fee).default([]), note: opt,
  registerUrl: webUrl.optional(), scheduleUrl: webUrl.optional(), resultsUrl: webUrl.optional(),
});
const file = z.object({ asset: ref });
const event = z.object({
  _id: z.string(), name: z.string(), tagline: z.string(), page: z.enum(['link', 'hosted']).default('link'),
  url: webUrl.optional(), slug: z.object({ current: z.string().regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers and dashes') }).optional(),
  format: opt, ages: opt, sessions: z.array(eventSession).default([]),
  logo: image.optional(), brand: z.object({ bg: hex, bg2: hex, ink: hex, accent: hex, accent2: hex.optional() }),
  // Hosted page (Page and Rules tabs).
  hide, sectionOrder: order, blocks, seo,
  hero: z.object({ logo: image.optional(), heading: opt, headingAccent: opt, intro: opt, photo: image.optional(), video: file.optional() }).prefault({}),
  about: z.object({ heading: opt, body: opt, photo: image.optional(), video: file.optional() }).prefault({}),
  video: z.object({ heading: opt, url: webUrl.optional(), caption: opt }).prefault({}),
  highlights: z.object({ heading: opt, photos: z.array(keyedImage.extend({ caption: opt })).default([]) }).prefault({}),
  sponsors: z.object({ heading: opt, intro: opt, pitch: opt, list: z.array(z.object({ name: z.string(), logo: image.optional(), url: webUrl.optional() })).default([]) }).prefault({}),
  travel: z.object({ heading: opt, intro: opt, list: z.array(z.object({ name: z.string(), detail: opt, url: webUrl.optional() })).default([]) }).prefault({}),
  faqs: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
  after: z.object({ heading: opt, body: opt }).prefault({}),
  sessionsHeading: opt, stats: z.array(z.object({ value: z.string(), label: opt })).default([]),
  rulesIntro: opt, rules: z.array(z.object({ heading: z.string(), items: z.array(z.string()).default([]) })).default([]), rulesFile: file.optional(),
}).superRefine((e, ctx) => {
  if (e.page === 'hosted' && !e.slug) ctx.addIssue({ code: 'custom', path: ['slug'], message: 'A hosted page needs a web address' });
  if (e.page === 'link' && !e.url) ctx.addIssue({ code: 'custom', path: ['url'], message: 'Add the event website, or host its page here' });
  if (!e.sessions.length) ctx.addIssue({ code: 'custom', path: ['sessions'], message: 'Add a session' });
});
const pillar = z.object({ tag: z.string(), deep: z.string(), focus: z.array(z.string()).default([]) });
const heading = { heading: z.string(), headingAccent: opt };
const settingsHome = {
  homeHero: z.object({ kicker: z.string(), heading: z.string(), headingAccent: z.string(), intro: z.string() }),
  homeAdult: z.object({ kicker: z.string() }).optional(),
  homeTryouts: z.object({ kicker: z.string(), ...heading, notifyHeading: opt, notifySessionsHeading: opt, notifyNote: opt }),
  tryoutsPage: z.object({ ...heading, intro: z.string() }),
  eventsPage: z.object({
    kicker: z.string(), ...heading, intro: z.string(), reelKicker: z.string(), reelHeading: z.string(),
    cards: z.array(z.object({ icon: z.enum(['flag', 'handshake', 'none']).default('flag'), kicker: z.string(), heading: z.string(), body: z.string(), button: z.string(), href: siteHref })).default([]),
  }),
  contactPeople: z.object({ north: people, south: people, west: people }).partial().optional(),
  contactPage: z.object({ kicker: z.string(), ...heading, intro: z.string(), topics: z.array(z.string()).min(1) }),
  futuresPages: z.object({ ...heading, intro: z.string(), thanksHeading: z.string(), thanksHeadingAccent: opt, thanksBody: z.string() }),
  homeEvents: z.object({ kicker: z.string(), ...heading }),
  homePathway: z.object({
    kicker: z.string(), heading: z.string(), body: z.string(), placeholderNote: opt, button: z.string(),
    cards: z.array(z.object({ name: z.string(), details: z.string(), tag: z.string(), look: z.enum(['today', 'development']), useClubLogo: z.boolean().optional(), crest: image.optional(), crestLabel: opt })).default([]),
  }),
  homeInside: z.object({ heading: z.string(), kicker: z.string() }),
  homePlay: z.object({ heading: z.string(), body: z.string(), primaryButton: z.string(), secondaryButton: z.string() }),
  proTier: z.object({ rowName: z.string(), rowLine: z.string(), rowLink: z.string(), pyramidShort: opt, pyramidKicker: z.string(), pyramidName: z.string(), pyramidSub: z.string(), hint: z.string() }),
};
const networkPage = z.object({
  _id: z.string(), seo, hide, sectionOrder: order, blocks,
  hero: z.object({ kicker: z.string(), ...heading, intro: z.string(), placeholderNote: opt, photo: image.optional() }),
  network: z.object({
    kicker: z.string(), heading: z.string(),
    clubs: z.array(z.object({ tag: z.string(), name: z.string(), details: z.string() })).default([]),
    affiliates: z.array(z.object({ name: z.string(), details: z.string() })).default([]),
  }),
  means: z.object({ kicker: z.string(), heading: z.string(), cards: z.array(z.object({ title: z.string(), body: z.string() })).default([]), placeholderNote: opt }),
  club: z.object({
    kicker: z.string(), heading: z.string(), name: z.string(), location: z.string(), crest: image.optional(),
    facts: z.array(z.object({ label: z.string(), value: z.string(), dot: z.boolean().optional() })).default([]),
    description: z.string(), placeholderNote: opt, photo: image.optional(),
  }),
  closing: z.object({ kicker: z.string(), heading: z.string(), button: z.string() }),
  affiliate: z.object({ cardTag: opt, cardText: opt, cardButton: opt, kicker: opt, heading: opt, intro: opt }).partial().optional(),
});
const settings = z.object({
  mainEmail: z.string().email(), tryoutsLabel: z.string(),
  shareImage: image.optional(), logo: image.optional(), favicon: image.optional(),
  marketing: z.object({
    ga4: opt, metaPixel: opt, googleAds: opt, gtm: opt,
    adsLabels: z.object({ futures: opt, trial: opt, interest: opt, contact: opt, ollie: opt }).optional(),
  }).optional(), homeSeo: seo, tryoutsSeo: seo, eventsSeo: seo, contactSeo: seo,
  social: z.array(z.object({ label: z.string(), href: webUrl })).default([]),
  collage: z.array(keyedImage).min(11),
  videos: z.array(z.object({ title: z.string(), len: z.string(), thumbnail: image, url: webUrl })).default([]),
  tryoutBring: z.array(z.string()).default([]),
  eventReel: z.array(z.object({ photo: image, event: z.string(), caption: z.string() })).default([]),
  development: z.object({ heading: opt, headingAccent: opt, intro: opt, technical: pillar, tactical: pillar, physical: pillar, mental: pillar }),
  // Program pages showing the development model (Site-wide components); missing means all.
  devShowOn: z.array(z.string()).optional(),
  // Section headings (Site-wide components; studio/shared/sectionHeadings.ts): per page type, per section.
  // Top photos on the Tryouts and Events pages (empty: a club photo from src/assets).
  tryoutsHeroPhoto: image.optional(), eventsHeroPhoto: image.optional(),
  headsProgram: heads, headsRegion: heads, headsAdult: heads, headsEvent: heads, headsTryouts: heads, headsContact: heads,
  homeHide: hide, tryoutsHide: hide, eventsHide: hide, contactHide: hide, homeSectionOrder: order, tryoutsSectionOrder: order, eventsSectionOrder: order, homeBlocks: blocks, tryoutsBlocks: blocks, eventsBlocks: blocks,
  ...settingsHome,
});

/** A waiver families accept on the registration forms listed in requiredFor (studio/shared/registrationForms.ts). */
const waiver = z.object({ _id: z.string(), title: z.string(), text: z.string(), requiredFor: z.array(z.string()).default([]), checkboxLabel: opt });

const adultLeague = z.object({
  _id: z.string(), key: z.enum(['upsl', 'rec']), hide, sectionOrder: order, blocks, name: z.string(), tier: z.string(), ages: z.string(), homeLine: z.string(), tagline: z.string(), seo,
  stats: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
  forHead: z.string(), intro: z.string(),
  expect: z.array(z.object({ title: z.string(), body: z.string() })).default([]),
  leagues: z.array(z.object({ name: z.string(), level: z.string(), d: z.string(), logo: image.optional() })).default([]),
  placeholderNote: opt,
  join: z.object({ status: z.string(), heading: z.string(), headingAccent: opt, body: z.string(), button: z.string(), url: webUrl.optional(), formHeading: z.string() }),
  phases: z.array(z.object({ label: z.string(), d: z.string(), startMonth: z.number().min(0).max(11), endMonth: z.number().min(0).max(11) })).default([]),
  week: z.object(Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, z.array(session).default([])]))).default({}),
  commitNote: opt,
  cost: z.number().optional(), unit: opt, costNote: opt, includes: z.array(z.string()).default([]),
  leadership: people, venues: z.array(ref).default([]),
  faqs: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
  img: image.optional(), who: image.optional(), cta: image.optional(),
});

/** Page documents merged into Site settings (see fetchContent). Keep in step with PAGE_TYPES in studio/schemaTypes/pages.ts. */
const PAGE_TYPES = ['pageHome', 'pageTryouts', 'pageEvents', 'pageContact', 'pageFutures', 'componentDevelopment', 'componentSectionHeadings'] as const;

// Site banners (studio/schemaTypes/banner.ts): promotes a session, tryout or tournament, or free-form.
const banner = z.object({
  _id: z.string(), _rev: z.string(), title: z.string(), on: z.boolean().default(true), item: ref.optional(),
  message: opt, linkLabel: opt, link: siteHref.optional(),
  pages: z.array(z.string()).default([]), regions: z.array(z.enum(['north', 'south', 'west'])).default([]),
  startsOn: isoDate.optional(), endsOn: isoDate.optional(), tone: z.enum(['accent', 'alert']).default('accent'),
});
const SCHEMAS = { venue, staff, region, program, adultLeague, tryoutSession: tryout, recSession, futuresSession, event, siteSettings: settings, networkPage, waiver, banner } as const;
type Docs = { [K in keyof typeof SCHEMAS]: z.infer<(typeof SCHEMAS)[K]>[] };

// ---------- fetch ----------

/** Preview site only: marks every image object in the query result with `_ve`, the data-sanity value of
 *  its field (found through the content source map), so the visual editor can open it when the photo is
 *  clicked (content.ts collects them for VisualEditingOverlay.jsx). */
function stampImages(node: unknown, csm: ContentSourceMap, path: (string | number)[] = []): void {
  if (Array.isArray(node)) return node.forEach((x, i) => stampImages(x, csm, [...path, i]));
  if (!node || typeof node !== 'object') return;
  const o = node as Record<string, unknown> & { asset?: { _ref?: unknown } };
  if (typeof o.asset?._ref === 'string' && o.asset._ref.startsWith('image-')) {
    const info = resolveEditInfo({ studioUrl: STUDIO_URL, resultSourceMap: csm, resultPath: [...path, 'asset', '_ref'] });
    if (info && Array.isArray(info.path)) o._ve = createDataAttribute({ id: info.id, type: info.type, path: info.path.slice(0, -2) as never, baseUrl: STUDIO_URL }).toString();
  }
  for (const [k, v] of Object.entries(o)) if (k !== 'asset') stampImages(v, csm, [...path, k]);
}

/** Preview site only: drafts that couldn't be shown yet, and why (shown at the top of the preview). */
export const previewProblems: string[] = [];

export async function fetchContent(): Promise<Docs> {
  const types = Object.keys(SCHEMAS);
  const fixture = process.env.SANITY_FIXTURE;
  type Raw = ({ _id: string; _type: string } & Record<string, unknown>)[];
  const query = '*[_type in $types && !(_id in path("drafts.**"))]', params = { types: [...types, ...PAGE_TYPES] };
  let raw: Raw;
  if (fixture) raw = JSON.parse(await readFile(fixture, 'utf8'));
  else if (PREVIEW) {
    // Preview: with the source map, so every image can say which field it came from (stampImages).
    const res = await sanity.fetch<Raw>(query, params, { filterResponse: false });
    raw = res.result;
    if (res.resultSourceMap) stampImages(raw, res.resultSourceMap);
  } else raw = await sanity.fetch(query, params);

  // Page documents (Home page, Tryouts page, ...; studio/schemaTypes/pages.ts) hold fields that used
  // to live in Site settings, under the same names. Lay them over Site settings so the rest of the
  // site reads one settings object.
  const mergePages = (list: typeof raw) => {
    const settingsDoc = list.find((d) => d._type === 'siteSettings');
    if (!settingsDoc) return;
    for (const d of list.filter((x) => (PAGE_TYPES as readonly string[]).includes(x._type))) {
      for (const [k, v] of Object.entries(d)) if (!k.startsWith('_')) settingsDoc[k] = v;
    }
  };
  mergePages(raw);

  const out = Object.fromEntries(types.map((t) => [t, []])) as unknown as Docs;
  const problems: string[] = [];
  previewImages.clear();
  // Preview: a draft that doesn't pass yet (someone is mid-edit) shows its published version instead,
  // and the preview names it at the top of the page (previewProblems), rather than failing every page.
  previewProblems.length = 0;
  const fallback: typeof raw = PREVIEW ? await published.fetch<typeof raw>('*[_type in $types && !(_id in path("drafts.**"))]', { types: [...types, ...PAGE_TYPES] }).catch(() => []) : [];
  mergePages(fallback);
  for (const doc of raw) {
    const schema = SCHEMAS[doc._type as keyof typeof SCHEMAS];
    if (!schema) continue;
    const r = schema.safeParse(doc);
    if (r.success) (out[doc._type as keyof Docs] as unknown[]).push(r.data);
    else if (PREVIEW) {
      const issue = r.error.issues[0];
      previewProblems.push(`${String(doc.name ?? doc.title ?? doc._id)}: ${issue.path.join(' > ') || 'the document'}: ${issue.message}`);
      const pub = fallback.find((d) => d._id === doc._id);
      const p = pub ? schema.safeParse(pub) : null;
      if (p?.success) (out[doc._type as keyof Docs] as unknown[]).push(p.data);
    }
    else problems.push(...r.error.issues.map((i) => `  ${doc._id} (${doc._type}) > ${i.path.join('.') || '(document)'}: ${i.message}`));
  }
  for (const t of ['program', 'region', 'siteSettings', 'networkPage'] as const) {
    if (!out[t].length) problems.push(`  No published ${t} documents. Run the import or publish them in the Studio.`);
  }
  if (problems.length) throw new Error(`Sanity content doesn't match what the site needs:\n${problems.join('\n')}`);
  return out;
}

// ---------- files ----------

/** CDN address of an uploaded file (video, PDF): "file-<id>-<ext>" becomes .../files/<project>/<dataset>/<id>.<ext>. */
export function fileUrl(f: z.infer<typeof file> | undefined): string | undefined {
  const m = f?.asset._ref.match(/^file-([a-f0-9]+)-(\w+)$/);
  if (!m) return undefined;
  const { projectId, dataset } = sanity.config();
  return `https://cdn.sanity.io/files/${projectId}/${dataset}/${m[1]}.${m[2]}`;
}

// ---------- images ----------

/** Preview site only: each Sanity photo's address and the data-sanity value of its field (stampImages),
 *  for the visual editor's Change image labels (VisualEditingOverlay.jsx marks the matching photos). */
export const previewImages = new Map<string, string>();
const fieldTags = new Map<string, number>();
const seen = (img: z.infer<typeof image> | undefined, url: string | undefined) => {
  if (!PREVIEW || !url || !img?._ve) return url;
  // The same picture can sit in two fields at the same size (a program photo that's also in the home
  // collage), so the address alone can't say which field a photo came from. A #tag per field (never sent
  // to the image server) keeps them apart.
  if (!fieldTags.has(img._ve)) fieldTags.set(img._ve, fieldTags.size + 1);
  const tagged = `${url}#f${fieldTags.get(img._ve)}`;
  previewImages.set(tagged, img._ve);
  return tagged;
};

let localAssets: Record<string, string> | undefined;
export function useLocalAssets(map: Record<string, string>) { localAssets = map; }

/** The logo at `height` px (for retina, pass twice the shown height). PNG when asked, e.g. for emails. */
export function logoUrl(img: z.infer<typeof image> | undefined, height: number, png = false): string | undefined {
  if (!img || img.asset._ref.startsWith('image-dryrun-')) return undefined;
  const b = builder.image(img).height(height);
  return seen(img, (png ? b.format('png') : b.auto('format')).url());
}
/** A square PNG icon cut from the favicon upload around its hotspot (browser tab, home screen). */
export function iconUrl(img: z.infer<typeof image> | undefined, size: number): string | undefined {
  if (!img || img.asset._ref.startsWith('image-dryrun-')) return undefined;
  return builder.image(img).width(size).height(size).fit('crop').format('png').url();
}

/** Link-preview image: 1200 x 630 JPEG, cropped around the editor's hotspot. */
export function shareImageUrl(img: z.infer<typeof image> | undefined): string | undefined {
  if (!img || img.asset._ref.startsWith('image-dryrun-')) return undefined;
  return builder.image(img).width(1200).height(630).fit('crop').format('jpg').quality(80).url();
}

/** Optimized image URL at `width`. Keeps the editor's crop; serves WebP or AVIF to browsers that take it. */
export function imageUrl(img: z.infer<typeof image> | undefined, width: number, quality = 72): string | undefined {
  if (!img) return undefined;
  const r = img.asset._ref;
  // Offline fixture builds point at local files: "image-dryrun-<file key>".
  if (r.startsWith('image-dryrun-')) {
    const k = r.slice('image-dryrun-'.length);
    return localAssets?.[width >= 1800 && localAssets[k + '@lg'] ? k + '@lg' : k] ?? k;
  }
  return seen(img, builder.image(img).width(width).quality(quality).fit('max').auto('format').url());
}
