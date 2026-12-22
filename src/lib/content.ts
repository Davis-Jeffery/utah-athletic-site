// Loads all site content from Sanity into one plain object the pages and client islands share.
// Content is edited in the Studio (studio/); this file reshapes it into what components expect,
// so components never deal with Sanity documents or image references directly.
import { buildAssets } from './assets';
import { fetchContent, fileUrl, iconUrl, imageUrl, logoUrl, shareImageUrl, useLocalAssets } from './sanity';
import type { block } from './sanity';
import { PREVIEW, STUDIO_URL } from './preview';
import { tidy } from '../../studio/shared/tidy';
import { markToPlain } from '../../studio/shared/markText';
import { SECTION_HEADINGS, headingsField, type HeadingPage } from '../../studio/shared/sectionHeadings';
import { createEditUrl } from '@sanity/client/csm';
import { vercelStegaCombine } from '@vercel/stega';

/** Built-in wording shown while a field is empty. On the preview site it carries a marker pointing at
 *  that empty field, so clicking it in the visual editor opens the field to write your own. */
function byDefault(text: string, id: string, type: string, path: string) {
  if (!PREVIEW) return text;
  return vercelStegaCombine(text, { origin: 'sanity.io', href: createEditUrl({ baseUrl: STUDIO_URL, id, type, path: path.split('.') }) }, false);
}
import { createDataAttribute } from '@sanity/visual-editing/create-data-attribute';
import { FUTURES_REGION_ORDER, type PageKind } from '../../studio/shared/sections';
import type { z } from 'astro/zod';
import { fmtRange } from './schedule';
import { directions } from '../../studio/shared/places';
import { agePriceLine, groupAges, type FuturesGroup } from '../../studio/shared/futuresPricing';
import { ADULT, NO_COACH_LIST, NO_PRICE_LIST } from '../data/site';
import { CITIES } from '../data/locations';

// Image widths, matching the sizes the design uses.
const W = { hero: 2000, phoneHero: 1200, section: 760, logo: 320, headshot: 400, video: 960 } as const;

const DAYS = [['mon', 'Mon'], ['tue', 'Tue'], ['wed', 'Wed'], ['thu', 'Thu'], ['fri', 'Fri'], ['sat', 'Sat'], ['sun', 'Sun']] as const;
const PILLARS = [['technical', 'Technical'], ['tactical', 'Tactical'], ['physical', 'Physical'], ['mental', 'Mental']] as const;

/**
 * Image as components use it: { src, pos?, alt? }.
 * - src: CDN URL at `width`, with the editor's crop applied (see imageUrl in sanity.ts).
 * - pos: CSS object-position from the editor's hotspot, only when one is set. Components fall back
 *   to their own position when it's missing, so images without a hotspot render as before.
 * - alt: the editor's description, only when filled in. Components keep their own alt otherwise.
 */
export type Pic = { src: string; pos?: string; alt?: string };
type SanityImage = Parameters<typeof imageUrl>[0];

const pct = (n: number) => `${Math.round(Math.min(1, Math.max(0, n)) * 1000) / 10}%`;
/** Hotspot as object-position. Sanity stores it relative to the original image, but the URL is
 *  already cropped, so it's re-expressed relative to the crop. Offline fixture builds serve
 *  uncropped local files, so they use the hotspot as is. */
function focus(im: NonNullable<SanityImage>): string | undefined {
  const h = im.hotspot as { x?: number; y?: number } | undefined;
  if (typeof h?.x !== 'number' || typeof h?.y !== 'number') return undefined;
  const c = im.asset._ref.startsWith('image-dryrun-') ? undefined : (im.crop as { left?: number; right?: number; top?: number; bottom?: number } | undefined);
  const l = c?.left ?? 0, r = c?.right ?? 0, t = c?.top ?? 0, b = c?.bottom ?? 0;
  return `${pct((h.x - l) / (1 - l - r || 1))} ${pct((h.y - t) / (1 - t - b || 1))}`;
}

function pic(im: SanityImage, width: number, quality?: number): Pic | undefined {
  const src = imageUrl(im, width, quality);
  if (!src || !im) return undefined;
  const out: Pic = { src };
  const pos = focus(im);
  if (pos) out.pos = pos;
  const alt = tidy(im.alt);
  if (alt) out.alt = alt;
  return out;
}

/** "venue.lehi" -> "lehi" */
const idOf = (_id: string) => _id.replace(/^[a-zA-Z]+\./, '');
// A fee item limited to some regions (Club age groups) shows only on those regions' pages.
const inRegion = <T extends { regions?: string[] }>(items: T[], k: string) => items.filter((x) => !x.regions?.length || x.regions.includes(k)).map(({ regions, ...x }) => x);

/** "19:30" -> { h: "7:30", ap: "PM" } */
const clock = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return { h: `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}`, ap: h < 12 ? 'AM' : 'PM' };
};
/** "7:30–9:00 PM", or "11:30 AM–1:00 PM" when it crosses noon. */
export const fmtTimeRange = (start: string, end: string) => {
  const a = clock(start), b = clock(end);
  return a.ap === b.ap ? `${a.h}–${b.h} ${b.ap}` : `${a.h} ${a.ap}–${b.h} ${b.ap}`;
};
/** "U10 to U19" -> ['U10', 'U11', ... 'U19'] (also "U12" alone). Age group choices on the forms. */
export const ageGroupsFrom = (ages: string) => {
  const m = ages.match(/U(\d+)(?:\s*to\s*U(\d+))?/i);
  if (!m) return [];
  const a = Number(m[1]), b = Number(m[2] ?? m[1]);
  return Array.from({ length: Math.max(0, b - a) + 1 }, (_, i) => `U${a + i}`);
};
/** U15 to U18, or U12 for a single age group. */
export const fmtAges = (min: number, max: number) => (min === max ? `U${min}` : `U${min} to U${max}`);

let cache: ReturnType<typeof build> | undefined;
let cachedAt = 0;
// Built once per build on the live site. On the preview site (src/lib/preview.ts) pages render when
// they're opened, so content is read again after 2 seconds: fresh for every page view, shared by the
// several loadSite() calls that build one page.
const built = () => {
  if (PREVIEW && Date.now() - cachedAt > 2000) cache = undefined;
  if (!cache) { cache = build(); cachedAt = Date.now(); }
  return cache;
};
/** The site data every page and island shares. */
export async function loadSite() {
  return (await built()).site;
}
/** Hosted tournament pages (/events/<slug>/): card data and sessions plus the page content. Kept
 *  out of loadSite's data, which the home and program islands ship to the browser whole. */
export async function loadEventPages() {
  return (await built()).eventPages;
}

/** A YouTube or Vimeo link as an address the page can play in place, else null. */
export function embedUrl(url?: string) {
  if (!url) return null;
  const yt = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0`;
  const vm = url.match(/vimeo\.com\/(\d+)/);
  return vm ? `https://player.vimeo.com/video/${vm[1]}?dnt=1` : null;
}

/** A page's Added sections (studio/shared/customSections.ts) ready to draw: images as { src, pos, alt }
 *  at the size they show, videos as a playable address, and each one's layout key ("block:<_key>").
 *  Drawn by src/components/CustomSection.jsx. */
type Block = z.infer<typeof block>;
/** Preview site only: the document a page's layout and added sections live in, for adding, moving and
 *  removing sections on the page (VisualEditingOverlay.jsx). Left off the live site's data entirely. */
type Edit = { id: string; type: string; kind: PageKind; order: string; blocks: string; hide: string; defaults?: string[] };
const editOf = (e: Edit) => (PREVIEW ? { edit: e } : {});
/** Preview site only: a data-sanity value that opens a page's Top photo field, even while it's empty and
 *  the page shows a built-in photo (Tryouts, Events and Network heroes). */
const heroField = (id: string, path: string) => (PREVIEW ? { heroSanity: createDataAttribute({ id, type: id, path, baseUrl: STUDIO_URL }).toString() } : {});
function blocksOf(list: Block[] = [], edit?: Edit) {
  return list.map((b) => {
    // Preview: clicking the section opens it in the Studio.
    const sanity = PREVIEW && edit ? createDataAttribute({ id: edit.id, type: edit.type, path: `${edit.blocks}[_key=="${b._key}"]`, baseUrl: STUDIO_URL }).toString() : undefined;
    return sanity ? { ...section(b), sanity } : section(b);
  }).filter((b) => (b._type !== 'secVideo' || ('embed' in b && b.embed)) && (b._type !== 'secVideoLarge' || ('embed' in b && b.embed) || ('src' in b && b.src)));
}
/** One added section ready to draw (see blocksOf). */
function section(b: Block) {
  const key = `block:${b._key}`;
  switch (b._type) {
    case 'secImage': return { ...b, key, photo: pic(b.photo, W.hero, 75)! };
    case 'secVideoLarge': return { ...b, key, embed: b.url ? embedUrl(b.url) : null, src: b.file ? fileUrl(b.file) ?? null : null, poster: pic(b.poster, W.hero, 70) ?? null };
    case 'secPhotoText': return { ...b, key, photo: pic(b.photo, W.phoneHero, 75)! };
    case 'secCta': return { ...b, key, photo: pic(b.photo, W.hero, 70) ?? null };
    case 'secCards': return { ...b, key, cards: b.cards.map((c) => ({ ...c, photo: pic(c.photo, W.section, 75) ?? null })) };
    case 'secVideo': return { ...b, key, embed: embedUrl(b.url) };
    case 'secGallery': return { ...b, key, photos: b.photos.map((p) => ({ ...pic(p, W.section, 75)!, key: p._key, caption: p.caption })) };
    case 'secQuote': return { ...b, key, photo: pic(b.photo, W.logo, 80) ?? null };
    case 'secLogos': return { ...b, key, logos: b.logos.map((l) => ({ ...l, logo: pic(l.logo, W.logo, 85)! })) };
    default: return { ...b, key };
  }
}

async function build() {
  const A = await buildAssets();
  useLocalAssets(A);
  const c = await fetchContent();
  const settings = c.siteSettings[0];
  const img = pic;

  // Search and sharing: an editor's title (with " | Utah Athletic" added), description and share
  // image, each falling back to the page's default. Titles default to what families search for.
  type Seo = { title?: string; description?: string; image?: Parameters<typeof shareImageUrl>[0] } | undefined;
  const shareDefault = shareImageUrl(settings.shareImage) ?? shareImageUrl(settings.collage[0]);
  const seoOf = (s: Seo, d: { title: string; description: string; image?: string }) => ({
    title: tidy(s?.title) ? `${tidy(s.title)} | Utah Athletic` : d.title,
    // Defaults often come from formatted paragraph text (markText.ts): the words alone.
    description: tidy(s?.description) || markToPlain(d.description),
    image: shareImageUrl(s?.image) ?? d.image ?? shareDefault,
  });

  // Directions to each venue: to its exact spot when one was found in the Studio, else a search for name and address.
  const venues = c.venue.map((v) => ({ id: idOf(v._id), name: v.name, address: v.address, mapUrl: directions({ ...v.place, name: v.name, address: v.address }).href }));
  const venue = (_ref: string) => {
    const v = venues.find((x) => x.id === idOf(_ref));
    if (!v) throw new Error(`A document points to venue "${_ref}", which isn't published.`);
    return v;
  };

  // Staff, by id. Program lists point at these; the person's details live only here.
  const people = new Map(c.staff.map(({ _id, title, headshot, ...x }) => [idOf(_id), { id: idOf(_id), ...x, title, headshot: img(headshot, W.headshot), headshotLg: img(headshot, W.section) }]));
  type Person = { id: string; name: string; role: string; offContact?: boolean; bio?: string; email?: string; headshot?: Pic; headshotLg?: Pic };
  /** A program list (leadership, a region's leaders or coaches) as people. `role` is the title for
   *  this spot, or the person's own title. A pick of someone whose Staff entry isn't published is skipped. */
  const staff = (list: { person: { _ref: string }; title?: string; offContact?: boolean }[]): Person[] =>
    list.flatMap(({ person, title, offContact }) => {
      const s = people.get(idOf(person._ref));
      // headshotLg: a sharper copy for the profile pop-up (StaffBio.jsx); only people with a bio need it.
      return s ? [{ id: s.id, name: s.name, role: title || s.title, ...(offContact ? { offContact: true } : {}), bio: s.bio, email: s.email, headshot: s.headshot, ...(s.bio ? { headshotLg: s.headshotLg } : {}) }] : [];
    });
  const regionFor = (p: (typeof c.program)[number], k: 'north' | 'south' | 'west') => {
    const { leaders, coaches, fees, ages, ...r } = p[k];
    const hide = NO_PRICE_LIST.includes(p.key);
    // Age tabs (Club): each age group offered in this region, with its price and what is and isn't
    // included. An age group with no price for this region isn't offered here, so it's left out.
    // They take the place of the region's Fees by age group.
    const tabs = hide ? [] : p.ageTabs.flatMap((t) => (t.prices[k] == null ? [] : [{
      key: t._key, label: fmtAges(t.minAge, t.maxAge), min: t.minAge, max: t.maxAge, cost: t.prices[k]!, note: t.note, included: inRegion(t.included, k), notIncluded: inRegion(t.notIncluded, k),
    }]));
    // `price`: the prices a family might pay in this region ({ items }; pages show the lowest on the
    // visitor's date, with any early bird, via lowestPrice in schedule.ts). From the age tabs, else the
    // region's Fees by age group, else its sessions (Rec, Futures). Null when no price is posted yet.
    const price = hide ? null : p.ageTabs.length ? (tabs.length ? priceOf(tabs) : null) : fees.length ? priceOf(fees)
      : p.kind === 'season' ? sessionPrice(p.key, k) : null;
    // Ages shown on the region's page: the region's own, else the age groups offered here, else the program's.
    const offered = tabs.length ? fmtAges(Math.min(...tabs.map((t) => t.min)), Math.max(...tabs.map((t) => t.max))) : null;
    return { ...r, ages: ages || offered || p.ages, fees: hide || p.ageTabs.length ? [] : fees, tabs, price, leaders: staff(leaders), coaches: NO_COACH_LIST.includes(p.key) ? [] : staff(coaches) };
  };

  // Recreation and Futures sessions, each in one region at its own venue and price. Status is the
  // editor's override ('auto' = work it out from the dates, done on the visitor's date by sessionStatus).
  const builtOn = new Date().toISOString().slice(0, 10);
  const programDoc = (k: string) => c.program.find((p) => p.key === k)!;
  const sessions = [
    ...c.recSession.map((s) => ({ ...s, program: 'rec' as const, groups: [] as FuturesGroup[], schedule: fileUrl(s.schedulePdf) ?? s.scheduleUrl ?? null,
      games: [...s.gameDays].sort((a, b) => a.date.localeCompare(b.date)).map((g) => ({ date: g.date, note: g.note ?? null })) })),
    // Futures: priced and scheduled by age group; the card shows the lowest price ("From" when they differ).
    ...c.futuresSession.map((s) => ({ ...s, program: 'futures' as const, schedule: null as string | null, games: [] as { date: string; note: string | null }[], cost: Math.min(...s.groups.map((g) => g.cost)) })),
  ]
    .map((s) => {
      const v = venue(s.venue._ref), p = programDoc(s.program);
      return {
        id: idOf(s._id), program: s.program, region: s.region, name: s.name,
        ages: s.minAge != null && s.maxAge != null ? fmtAges(s.minAge, s.maxAge) : p.ages,
        cost: s.cost, earlyCost: 'earlyCost' in s ? s.earlyCost ?? null : null, earlyEnds: 'earlyEnds' in s ? s.earlyEnds ?? null : null,
        // Futures: its age groups, each with ages, price, spots taken (full) and its own classes. The
        // registration form puts each player in their group by birth date (studio/shared/futuresPricing.ts).
        minAge: s.minAge ?? null, maxAge: s.maxAge ?? null,
        groups: [...s.groups].sort((a, b) => (a.minAge ?? 0) - (b.minAge ?? 0)).map((g) => ({
          _key: g._key, label: groupAges(g), minAge: g.minAge ?? null, maxAge: g.maxAge ?? null, cost: g.cost, full: !!g.full,
          classes: [...(g.classes ?? [])].sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime))
            .map((x) => ({ date: x.date, time: fmtTimeRange(x.startTime, x.endTime), note: x.note })),
        })),
        agePriceLine: agePriceLine(s),
        // Recreation: the season schedule (an uploaded PDF, else a link), shown as View schedule once registration closes.
        schedule: s.schedule,
        // Recreation: the season's game days (shown grouped by month on its card).
        games: s.games,
        venueName: v.name, mapUrl: v.mapUrl,
        opens: s.registrationOpens, closes: s.registrationCloses, start: s.start, end: s.end, dates: fmtRange(s.start, s.end),
        // Futures registers on the site (Stripe); Recreation uses the session's link, else its region's, else the program's Ollie link.
        // Every age group full: the session shows Full (unless the editor set another status).
        status: s.status === 'auto' && s.groups.length && s.groups.every((g) => g.full) ? 'full' : s.status, url: s.program === 'futures' ? `/futures/register/?session=${idOf(s._id)}` : s.registerUrl ?? p[s.region].registerUrl ?? p.registerUrl ?? null,
      };
    })
    .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));

  // A set of prices ({ items }), each with any early bird price and end date; null for none. For
  // programs priced by session, the sessions still running when the site was built.
  type PriceItem = { cost: number; earlyCost?: number | null; earlyEnds?: string | null };
  const priceOf = (list: PriceItem[]) =>
    list.length ? { items: list.map((x) => ({ cost: x.cost, earlyCost: x.earlyCost ?? null, earlyEnds: x.earlyEnds ?? null })) } : null;
  const sessionPrice = (program: string, region?: string) =>
    priceOf(sessions.filter((s) => s.program === program && (!region || s.region === region) && s.end >= builtOn)
      .flatMap((s): PriceItem[] => (s.groups.length ? s.groups : [s])));

  const programs = [...c.program].sort((a, b) => a.order - b.order).map((p) => ({
    id: p.key,
    order: p.order, num: p.num, name: p.name, tier: p.tier, ages: p.ages, kicker: p.kicker, line: p.line,
    kind: p.kind, invite: p.invite, registerUrl: p.registerUrl ?? null, enrollment: p.enrollment,
    nextTryout: p.nextTryout, registrationOpens: p.registrationOpens,
    img: img(p.img, W.hero)!,
    photos: { who: img(p.photos.who, W.section)!, cta: img(p.photos.cta, W.section)!, core: img(p.photos.core, W.section)! },
    tagline: p.tagline, forHead: p.forHead, intro: p.intro,
    leagues: p.leagues.map(({ logo, ...l }) => ({ ...l, logo: img(logo, W.logo, 80) })),
    // The prices across running regions (the overview shows the lowest, "From" when they differ),
    // falling back to the program's own cost.
    price: (() => {
      if (NO_PRICE_LIST.includes(p.key)) return null;
      const keys = (['north', 'south', 'west'] as const).filter((k) => p[k].status === 'active');
      const items = keys.flatMap((k) => regionFor(p, k).price?.items ?? []);
      return items.length ? { items } : p.cost != null ? priceOf([{ cost: p.cost }]) : null;
    })(),
    ...(NO_PRICE_LIST.includes(p.key) ? { unit: null, costNote: '', includes: [] } : { unit: p.unit, costNote: p.costNote, includes: p.includes }),
    commit: p.commit, commitNote: p.commitNote,
    // Fee breakdown: when `included` has items, it replaces the Compare programs table.
    fees: p.included.length ? { intro: p.includedIntro, included: p.included, notIncluded: p.notIncluded } : null,
    // Sections the editor hid (program > Hide sections), on the overview and on every region tab.
    hide: p.hide, hideRegion: p.hideRegion, order: p.sectionOrder, regionOrder: p.regionSectionOrder, ...(() => { const e: Edit = { id: p._id, type: 'program', kind: 'program', order: 'sectionOrder', blocks: 'blocks', hide: 'hide' }; return { blocks: blocksOf(p.blocks, e), ...editOf(e) }; })(),
    // Added sections on the region tabs (each may be limited to some regions), placed with the region tabs' layout.
    ...(() => {
      const e: Edit = { id: p._id, type: 'program', kind: 'region', order: 'regionSectionOrder', blocks: 'regionBlocks', hide: 'hideRegion', ...(p.key === 'futures' ? { defaults: FUTURES_REGION_ORDER } : {}) };
      return { regionBlocks: blocksOf(p.regionBlocks, e), ...(PREVIEW ? { regionEdit: e } : {}) };
    })(),
    // Site-wide components > Development model > Show on these program pages (unset: all).
    showDev: !settings.devShowOn || settings.devShowOn.includes(p.key),
    // The timeline axis runs Aug (0) to Jul (11); `to` is the end of the last month.
    phases: p.phases.map((ph) => ({ from: ph.startMonth, to: ph.endMonth + 1, label: ph.label, d: ph.d })),
    week: DAYS.map(([k, day]) => ({ day, items: p.week[k] ?? [] })),
    // Development model: each pillar's summary and photo, with its label, detail and focus areas
    // from the program where set, else the shared text (Site-wide components > Development model).
    development: PILLARS.map(([k, t]) => {
      const own = p.devPillars[k], shared = settings.development[k];
      return {
        t, d: own.summary,
        tag: tidy(own.tag) || shared.tag, deep: tidy(own.deep) || shared.deep,
        focus: own.focus?.length ? own.focus : shared.focus,
        photo: img(own.photo, W.section),
      };
    }),
    devCopy: {
      heading: tidy(p.devPillars?.heading) || settings.development.heading || byDefault('We develop the', 'componentDevelopment', 'componentDevelopment', 'development.heading'),
      headingAccent: tidy(p.devPillars?.headingAccent) || settings.development.headingAccent || byDefault('complete player.', 'componentDevelopment', 'componentDevelopment', 'development.headingAccent'),
      intro: tidy(p.devPillars?.intro) || settings.development.intro || byDefault('Four principles, developed together. Every session, at every level and in every region, is planned around building a complete player, not just a good one.', 'componentDevelopment', 'componentDevelopment', 'development.intro'),
    },
    compare: {
      training: p.compare.training, coaching: p.compare.coaching, competition: p.compare.competition,
      yearRound: p.compare.yearRound ?? null, evaluations: p.compare.evaluations ?? null, strength: p.compare.strength ?? null,
      film: p.compare.film ?? null, mental: p.compare.mental ?? null, next: p.compare.next,
    },
    // Map pins: each placed at its found place, or at its town's coordinates (src/data/locations.ts).
    mapHubs: p.mapHubs.flatMap((h) => {
      // A place found in the Studio, else the town picked from the list.
      const town = CITIES.find(([name]) => name === h.town);
      const ll: [number, number] | null = h.place?.location ? [h.place.location.lng, h.place.location.lat] : town ? [town[1], town[2]] : null;
      return ll ? [{ id: h._key, label: h.label, city: h.shownAs || h.place?.name || h.town || '', ll, side: h.side === 'left' ? -1 : 1, serves: h.serves }] : [];
    }),
    // Counties shaded on the map; empty uses the Wasatch Front (SERVICE_COUNTIES in src/data/locations.ts).
    mapCounties: p.mapCounties,
    formats: p.formats?.divisions.length ? p.formats : null,
    seo: seoOf(p.seo, {
      title: `${p.name}: ${p.kicker} Youth Soccer in Utah | Utah Athletic`,
      description: p.tagline, image: shareImageUrl(p.img),
    }),
    leadership: staff(p.leadership), leadershipHeading: p.leadershipHeading || byDefault('Program leadership', p._id, 'program', 'leadershipHeading'), leadershipIntro: p.leadershipIntro,
    joinCopy: p.joinCopy, cta: p.cta, sessionLabel: p.sessionLabel,
    // Futures: per-player savings for several sessions at once (studio/shared/futuresPricing.ts).
    bundles: p.bundles,
    // Age group choices on the forms, from the program's ages (US Soccer's Aug 1 age groups).
    ageGroups: ageGroupsFrom(p.ages),
    regions: { north: regionFor(p, 'north'), south: regionFor(p, 'south'), west: regionFor(p, 'west') },
  }));

  // Adult leagues (UPSL, Adult Recreation): one page each under /adult/. Photos are optional and
  // fall back to club photos from the home collage.
  const adult = ADULT.flatMap(({ key, slug, form }, i) => {
    const a = c.adultLeague.find((x) => x.key === key);
    if (!a) return [];
    const stand = (n: number) => img(settings.collage[(i * 3 + n) % settings.collage.length], W.section)!;
    return [{
      id: key, slug, form, href: `/adult/${slug}/`, hide: a.hide, order: a.sectionOrder, ...(() => { const e: Edit = { id: a._id, type: 'adultLeague', kind: 'adult', order: 'sectionOrder', blocks: 'blocks', hide: 'hide' }; return { blocks: blocksOf(a.blocks, e), ...editOf(e) }; })(),
      name: a.name, tier: a.tier, ages: a.ages, homeLine: a.homeLine, tagline: a.tagline, stats: a.stats,
      forHead: a.forHead, intro: a.intro, expect: a.expect, placeholderNote: tidy(a.placeholderNote) || undefined,
      leagues: a.leagues.map(({ logo, ...l }) => ({ ...l, logo: img(logo, W.logo, 80) })),
      join: a.join,
      phases: a.phases.map((ph) => ({ from: ph.startMonth, to: ph.endMonth + 1, label: ph.label, d: ph.d })),
      week: DAYS.map(([k, day]) => ({ day, items: (a.week as Record<string, { time: string; label: string; kind: string }[]>)[k] ?? [] })),
      commitNote: a.commitNote,
      cost: a.cost ?? null, unit: a.unit, costNote: a.costNote, includes: a.includes,
      leadership: staff(a.leadership),
      venues: a.venues.map((v) => venue(v._ref)),
      faqs: a.faqs,
      img: img(a.img, W.hero) ?? img(settings.collage[(i * 3) % settings.collage.length], W.hero)!,
      seo: seoOf(a.seo, { title: `${a.name}: Adult Soccer in Utah | Utah Athletic`, description: a.tagline, image: shareImageUrl(a.img) }),
      photos: { who: img(a.who, W.section) ?? stand(1), cta: img(a.cta, W.section) ?? stand(2) },
    }];
  });

  // Each region's leaders across every program that runs there (each person once, program order,
  // with their Staff title), for /contact and /tryouts.
  const regions = [...c.region].sort((a, b) => a.order - b.order).map((r) => {
    const leaders = new Map<string, Person>();
    for (const p of programs) if (p.regions[r.key].status !== 'none') for (const l of p.regions[r.key].leaders) if (!leaders.has(l.id)) leaders.set(l.id, { ...l, role: people.get(l.id)!.title });
    // /contact: the leaders not marked "Leave off the Contact page" (in every program they lead
    // here), then anyone else listed under this region on the Contact page.
    const shown = new Set<string>();
    for (const p of programs) if (p.regions[r.key].status !== 'none') for (const l of p.regions[r.key].leaders) if (!l.offContact) shown.add(l.id);
    const listed = [...leaders.values()].filter((l) => shown.has(l.id));
    const contacts = [...listed, ...staff(settings.contactPeople?.[r.key] ?? []).filter((x) => !shown.has(x.id))];
    return { id: r.key, label: r.label, area: r.area, leaders: [...leaders.values()], contacts };
  });

  // Tryouts: a named tryout (e.g. "2027 Academy Tryouts") per program and region, with age groups,
  // each with its own days (date, venue, times). Older documents were one age group each. `date`
  // and `end` span every group; which days are still to come is worked out on the visitor's date
  // (tryoutsFor in schedule.ts).
  const tryouts = c.tryoutSession
    .map((t) => {
      const url = t.registerUrl ?? programDoc(t.program).registerUrl;
      const raw = t.groups?.length ? t.groups : [{ minAge: t.minAge!, maxAge: t.maxAge!, gender: t.gender!, days: t.days!, registerUrl: undefined }];
      const groups = raw.map((g, n) => {
        const days = [...g.days].sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)).map((d) => {
          const v = venue(d.venue._ref);
          return { date: d.date, time: fmtTimeRange(d.startTime, d.endTime), startTime: d.startTime, venue: v.id, venueName: v.name, mapUrl: v.mapUrl };
        });
        // This group's own Ollie link, else the tryout's, else the program's.
        return { key: `${idOf(t._id)}-${n}`, age: fmtAges(g.minAge, g.maxAge), minAge: g.minAge, maxAge: g.maxAge, gender: g.gender, url: g.registerUrl ?? url ?? null, days };
      }).sort((a, b) => a.minAge - b.minAge || a.gender.localeCompare(b.gender));
      const all = groups.flatMap((g) => g.days.map((d) => d.date)).sort();
      return {
        id: idOf(t._id), program: t.program, region: t.region, url, groups, date: all[0], end: all.at(-1)!,
        name: tidy(t.name) || `${all[0].slice(0, 4)} ${programDoc(t.program).name} Tryouts`,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));

  // Tournaments: what cards and the contact form need (`events`, every page), and for hosted events
  // their page content (`eventPages`, only the event pages load it; see loadEventPages).
  const events = c.event.map((ev) => {
    const page = ev.page === 'hosted' && ev.slug ? `/events/${ev.slug.current}/` : null;
    return {
      id: idOf(ev._id), name: ev.name, tagline: ev.tagline, brand: ev.brand, logo: img(ev.logo, W.section, 80),
      // The card opens the hosted page, else the event's own site.
      href: page ?? ev.url!, hosted: !!page, slug: ev.slug?.current ?? null,
      sessions: ev.sessions.map((s) => ({
        key: s._key, label: s.label || s.start.slice(0, 4), start: s.start, end: s.end, regOpen: s.regOpen, regClose: s.regClose, full: s.full,
        dates: fmtRange(s.start, s.end), location: s.location, format: s.format || ev.format, ages: s.ages || ev.ages,
        // Directions: to the place found in the Studio, else a search for the Location text.
        mapUrl: directions(s.place?.location ? s.place : { address: s.location }).href, geo: s.place?.location ?? null,
        fees: s.fees, note: s.note || null,
        registerUrl: s.registerUrl || null, scheduleUrl: s.scheduleUrl || null, resultsUrl: s.resultsUrl || null,
      })),
    };
  });
  // Hosted event pages (an event's Page and Rules tabs).
  const eventPages = c.event.filter((ev) => ev.page === 'hosted' && ev.slug).map((ev) => {
    const card = events.find((e) => e.id === idOf(ev._id))!;
    const about = tidy(ev.about.body) || ev.tagline;
    return {
      ...card, slug: ev.slug!.current, hide: ev.hide, order: ev.sectionOrder, ...(() => { const e: Edit = { id: ev._id, type: 'event', kind: 'eventPage', order: 'sectionOrder', blocks: 'blocks', hide: 'hide' }; return { blocks: blocksOf(ev.blocks, e), ...editOf(e) }; })(),
      // Each session's card shows its own logo, else the event's (the Page logo, else the card logo).
      sessions: card.sessions.map((s, i) => ({ ...s, logo: img(ev.sessions[i]?.logo ?? ev.hero.logo ?? ev.logo, W.logo, 90) ?? null })),
      hero: { ...ev.hero, logo: img(ev.hero.logo, W.section, 90), photo: img(ev.hero.photo, W.hero, 70), video: fileUrl(ev.hero.video) ?? null },
      about: { heading: ev.about.heading, body: ev.about.body, photo: img(ev.about.photo, W.section, 75) ?? null, video: fileUrl(ev.about.video) ?? null }, video: { ...ev.video, embed: embedUrl(ev.video.url) },
      highlights: { heading: ev.highlights.heading, photos: ev.highlights.photos.map((p) => ({ ...img(p, W.section, 70)!, caption: p.caption })) },
      sponsors: { ...ev.sponsors, list: ev.sponsors.list.map((x) => ({ ...x, logo: img(x.logo, W.logo, 85) })) },
      sessionsHeading: tidy(ev.sessionsHeading) || byDefault('Upcoming events', ev._id, 'event', 'sessionsHeading'), stats: ev.stats, travel: ev.travel, faqs: ev.faqs, after: ev.after,
      rules: ev.rules.filter((r) => r.items.length), rulesIntro: ev.rulesIntro, rulesFile: fileUrl(ev.rulesFile) ?? null,
      seo: seoOf(ev.seo, { title: `${ev.name}: Youth Soccer Tournament in Utah | Utah Athletic`, description: about, image: shareImageUrl(ev.hero.photo) ?? shareImageUrl(ev.logo) }),
    };
  });

  // "{count}" / "{Count}" in tournament copy become the number of events as a word ("three" / "Three"),
  // so headings like "Four events." can't go stale when an event is added or removed.
  const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  const word = WORDS[events.length] ?? String(events.length);
  const counted = <T,>(v: T): T => (typeof v === 'string' ? v.replaceAll('{count}', word).replaceAll('{Count}', word[0].toUpperCase() + word.slice(1))
    : Array.isArray(v) ? v.map(counted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, counted(x)])) : v) as T;

  // Section headings (Site-wide components > Section headings): every page type's fixed section labels,
  // headings, teal parts and intros, the editor's wording else today's (studio/shared/sectionHeadings.ts).
  // On the preview site the built-in wording opens its empty field.
  const heads = Object.fromEntries((Object.keys(SECTION_HEADINGS) as HeadingPage[]).map((page) => {
    const field = headingsField(page);
    const saved = (settings as Record<string, unknown>)[field] as Record<string, Record<string, string | undefined>> | undefined;
    return [page, Object.fromEntries(Object.entries(SECTION_HEADINGS[page].sections).map(([sec, s]) => [sec, Object.fromEntries(Object.entries(s.def).map(([f, d]) => [
      f, tidy(saved?.[sec]?.[f]) || (d ? byDefault(d as string, 'componentSectionHeadings', 'componentSectionHeadings', `${field}.${sec}.${f}`) : ''),
    ]))]))];
  })) as { [P in HeadingPage]: { [S in keyof (typeof SECTION_HEADINGS)[P]['sections']]: Record<string, string> } };

  // Home page and Professional tier copy (Site settings), and the Network page.
  const note = (s?: string) => tidy(s) || undefined;
  const { homeHero, homeAdult, homeTryouts, homeEvents, homePathway, homeInside, homePlay, proTier } = settings;
  const home = {
    hide: settings.homeHide, order: settings.homeSectionOrder, ...(() => { const e: Edit = { id: 'pageHome', type: 'pageHome', kind: 'home', order: 'homeSectionOrder', blocks: 'homeBlocks', hide: 'homeHide' }; return { blocks: blocksOf(settings.homeBlocks, e), ...editOf(e) }; })(), hero: homeHero, adult: adult.length ? { kicker: homeAdult?.kicker ?? 'Adult pathways', items: adult.map((a) => ({ name: a.name, details: a.homeLine, href: a.href })) } : null, tryouts: homeTryouts, events: counted(homeEvents), inside: homeInside, play: homePlay,
    pathway: {
      ...homePathway, placeholderNote: note(homePathway.placeholderNote),
      cards: homePathway.cards.map(({ crest, ...card }) => ({ ...card, crest: card.useClubLogo ? undefined : img(crest, W.logo) })),
    },
  };
  const n = c.networkPage[0];
  const network = {
    hide: n.hide, order: n.sectionOrder, ...(() => { const e: Edit = { id: n._id, type: 'networkPage', kind: 'network', order: 'sectionOrder', blocks: 'blocks', hide: 'hide' }; return { blocks: blocksOf(n.blocks, e), ...editOf(e) }; })(),
    hero: { ...n.hero, placeholderNote: note(n.hero.placeholderNote), photo: img(n.hero.photo, W.hero) ?? null, ...heroField('networkPage', 'hero.photo') },
    network: n.network,
    means: { ...n.means, placeholderNote: note(n.means.placeholderNote) },
    club: { ...n.club, placeholderNote: note(n.club.placeholderNote), crest: img(n.club.crest, W.logo), photo: img(n.club.photo, W.section) },
    closing: n.closing,
    // The affiliate card beside the map and the Affiliate inquiry form; empty fields keep this wording.
    affiliate: {
      cardTag: n.affiliate?.cardTag || byDefault('Join the network', n._id, 'networkPage', 'affiliate.cardTag'),
      cardText: n.affiliate?.cardText || byDefault('Want to find out more about becoming an Athletic affiliate?', n._id, 'networkPage', 'affiliate.cardText'),
      cardButton: n.affiliate?.cardButton || byDefault('Become an affiliate', n._id, 'networkPage', 'affiliate.cardButton'),
      kicker: n.affiliate?.kicker || byDefault('Affiliate inquiry', n._id, 'networkPage', 'affiliate.kicker'),
      heading: n.affiliate?.heading || byDefault('Bring your club into the network.', n._id, 'networkPage', 'affiliate.heading'),
      intro: n.affiliate?.intro || byDefault('Tell us about your club and where you play. Our team will get back to you within 48 hours.', n._id, 'networkPage', 'affiliate.intro'),
    },
  };

  // Site banners (studio/schemaTypes/banner.ts): what each needs to decide on the visitor's date whether
  // it shows and what it says (src/lib/banners.ts). A banner promoting something that's gone is dropped.
  const regionLabel = (k: string) => regions.find((r) => r.id === k)?.label ?? k;
  const banners = c.banner.filter((b) => b.on).flatMap((b) => {
    const ref = b.item?._ref ? idOf(b.item._ref) : null;
    const base = {
      id: idOf(b._id), rev: b._rev, tone: b.tone, pages: b.pages, regions: b.regions, starts: b.startsOn ?? null, ends: b.endsOn ?? null,
      message: tidy(b.message) || null, linkLabel: tidy(b.linkLabel) || null, link: tidy(b.link) || null,
    };
    if (!ref) return base.message ? [{ ...base, item: null }] : [];
    const s = sessions.find((x) => x.id === ref);
    if (s) return [{ ...base, item: {
      kind: 'session' as const, name: s.name, program: s.program, programName: programs.find((p) => p.id === s.program)?.name ?? s.program, region: s.region, regionLabel: regionLabel(s.region),
      cost: s.cost, earlyCost: s.earlyCost, earlyEnds: s.earlyEnds, opens: s.opens, closes: s.closes, start: s.start, end: s.end, status: s.status, dates: s.dates, url: s.url,
    } }];
    const t = tryouts.find((x) => x.id === ref);
    if (t) return [{ ...base, item: {
      kind: 'tryout' as const, name: t.name, program: t.program, programName: programs.find((p) => p.id === t.program)?.name ?? t.program, region: t.region, regionLabel: regionLabel(t.region),
      days: [...new Set(t.groups.flatMap((g) => g.days.map((d) => d.date)))].sort(),
    } }];
    const e = events.find((x) => x.id === ref);
    if (e) return [{ ...base, item: { kind: 'event' as const, name: e.name, href: e.href, runs: e.sessions.map((r) => ({ start: r.start, end: r.end, regOpen: r.regOpen, regClose: r.regClose, full: r.full, dates: r.dates, registerUrl: r.registerUrl })) } }];
    return [];
  });

  const site = {
    // pyramidShort: the word inside the pyramid's top triangle ("Pro" unless the editor set one).
    home, pro: { ...proTier, pyramidShort: tidy(proTier.pyramidShort) || 'Pro' }, network,
    // Search and sharing for the main pages (programs, regions and adult leagues carry their own).
    seo: {
      shareDefault,
      home: seoOf(settings.homeSeo, { title: 'Utah Athletic | Youth Soccer Academy, Club and Rec in Utah', description: `${homeHero.heading} ${homeHero.headingAccent} ${homeHero.intro}` }),
      tryouts: seoOf(settings.tryoutsSeo, { title: `${settings.tryoutsLabel}: Youth Soccer Tryouts in Utah | Utah Athletic`, description: settings.tryoutsPage.intro }),
      // Empty description: the Events page lists the current events instead.
      events: seoOf(settings.eventsSeo, { title: 'Youth Soccer Tournaments in Utah | Utah Athletic', description: '' }),
      contact: seoOf(settings.contactSeo, { title: 'Contact Utah Athletic Soccer Club', description: settings.contactPage.intro }),
      network: seoOf(c.networkPage[0].seo, { title: 'Athletic Global Network | Utah Athletic', description: 'Utah Athletic is part of Athletic Global, a network of affiliate academies and professional clubs with a route to the professional game.' }),
    },
    // Page copy for /tryouts, /events, /contact and the Futures registration pages.
    // Each with the sections hidden on it (Hide sections, studio/shared/sections.ts).
    pages: {
      tryouts: { ...settings.tryoutsPage, heroPhoto: img(settings.tryoutsHeroPhoto, W.hero) ?? null, ...heroField('pageTryouts', 'tryoutsHeroPhoto'), hide: settings.tryoutsHide, order: settings.tryoutsSectionOrder, ...(() => { const e: Edit = { id: 'pageTryouts', type: 'pageTryouts', kind: 'tryouts', order: 'tryoutsSectionOrder', blocks: 'tryoutsBlocks', hide: 'tryoutsHide' }; return { blocks: blocksOf(settings.tryoutsBlocks, e), ...editOf(e) }; })() }, events: { ...counted(settings.eventsPage), heroPhoto: img(settings.eventsHeroPhoto, W.hero) ?? null, ...heroField('pageEvents', 'eventsHeroPhoto'), hide: settings.eventsHide, order: settings.eventsSectionOrder, ...(() => { const e: Edit = { id: 'pageEvents', type: 'pageEvents', kind: 'events', order: 'eventsSectionOrder', blocks: 'eventsBlocks', hide: 'eventsHide' }; return { blocks: blocksOf(settings.eventsBlocks, e), ...editOf(e) }; })() },
      contact: { ...settings.contactPage, hide: settings.contactHide }, futures: settings.futuresPages,
    },
    programs, adult, regions, venues, tryouts, sessions, events, banners, heads,
    // lg: a larger copy for the phone hero, which shows one photo full screen instead of the collage.
    collage: settings.collage.map((x) => ({ ...img(x, W.section, 66)!, lg: imageUrl(x, W.phoneHero, 66)! })),
    videos: settings.videos.map((v) => ({ title: v.title, len: v.len, url: v.url, img: img(v.thumbnail, W.video)! })),
    settings: {
      mainEmail: settings.mainEmail,
      siteName: 'Utah Athletic',
      tryoutsLabel: settings.tryoutsLabel,
      social: settings.social,
      tryoutBring: settings.tryoutBring,
      eventReel: settings.eventReel.map((r) => ({ photo: img(r.photo, W.section, 66)!, event: r.event, caption: r.caption })),
    },
    // Waivers (Settings > Waivers), by title; each registration form shows the ones required for it.
    waivers: [...c.waiver].sort((a, b) => a.title.localeCompare(b.title)).map((w) => ({
      id: w._id, title: w.title, text: w.text, requiredFor: w.requiredFor, checkboxLabel: tidy(w.checkboxLabel) || null,
    })),
    // Tracking (Site settings > Marketing). Each ID must match its format exactly, since it goes into
    // a script: anything else is ignored rather than risk breaking (or injecting into) the page.
    marketing: (() => {
      const m = settings.marketing ?? {};
      const ok = (v: string | undefined, re: RegExp) => (v && re.test(tidy(v)) ? tidy(v) : null);
      const label = (v?: string) => ok(v, /^[\w-]{4,40}$/);
      const out = {
        ga4: ok(m.ga4, /^G-[A-Z0-9]{4,20}$/), pixel: ok(m.metaPixel, /^\d{10,20}$/), ads: ok(m.googleAds, /^AW-\d{6,15}$/), gtm: ok(m.gtm, /^GTM-[A-Z0-9]{4,12}$/),
        labels: { futures: label(m.adsLabels?.futures), trial: label(m.adsLabels?.trial), interest: label(m.adsLabels?.interest), contact: label(m.adsLabels?.contact), ollie: label(m.adsLabels?.ollie) },
        // Sites a "Register" click leaves for (Ollie): every outside registration link in the content.
        registerHosts: [...new Set([...c.program.flatMap((p) => [p.registerUrl, p.north.registerUrl, p.south.registerUrl, p.west.registerUrl]), ...c.recSession.map((s) => s.registerUrl), ...c.tryoutSession.map((t) => t.registerUrl)]
          .filter((u): u is string => !!u && /^https?:/.test(u)).map((u) => new URL(u).hostname))],
      };
      return out.ga4 || out.pixel || out.ads || out.gtm ? out : null;
    })(),
    // The header logo (Site settings > Logo and icon), else the logo file in public/.
    logo: logoUrl(settings.logo, 80) ?? A.logo,
    // A PNG logo for structured data, and the favicon sizes; null keeps public/ files (Base.astro).
    brand: {
      logoPng: logoUrl(settings.logo, 160, true) ?? 'https://cdn.sanity.io/images/03wnsd9x/production/7136068a606a4a8c18b238e508f4eda1a27b6a96-166x77.png',
      icons: settings.favicon ? { icon32: iconUrl(settings.favicon, 32)!, icon192: iconUrl(settings.favicon, 192)!, apple: iconUrl(settings.favicon, 180)! } : null,
    },
    // Today at build time. Islands swap in the visitor's date after they load.
    builtOn,
  };
  return { site, eventPages };
}
