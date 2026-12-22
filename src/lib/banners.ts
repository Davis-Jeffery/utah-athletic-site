// Site banners (Studio > Site-wide components > Banners): which apply to a page and what each says on
// the visitor's own date. Shown by SiteBanner.jsx in the bar above the header on every page.
//
// A banner promoting a session shows while registration is coming or open (not Full or closed), a
// tryout while it has days left and a tournament while registration is coming or open, besides any
// Start showing / Stop showing dates. Its message is the editor's, else automatic wording, with
// {fields} filled in; a countdown chip appears in the last week of an early bird or registration.
import { eventStatus, fmtDate, fmtDay, fmtRange, money, priceOn, sessionStatus } from './schedule';
import { countdown } from '../../studio/shared/seasonStatus';
import { SPACE } from '../../studio/shared/tidy';

export type Banner = SiteBanners[number];
type SiteBanners = Awaited<ReturnType<typeof import('./content').loadSite>>['banners'];
export type Shown = { id: string; key: string; tone: 'accent' | 'alert'; text: string; chip: string | null; href: string | null; label: string; external: boolean };

/** The page a path belongs to, as in the Studio's "Show on" list. */
export function pageOf(path: string) {
  const first = path.split('/').filter(Boolean)[0] ?? '';
  if (!first) return 'home';
  return ['academy', 'club', 'rec', 'futures', 'adult', 'tryouts', 'events', 'network', 'contact'].includes(first) ? first : 'other';
}
/** The region a program page is about (/rec/west/), else null. */
export const regionOfPath = (path: string) => {
  const [first, second] = path.split('/').filter(Boolean);
  return ['academy', 'club', 'rec', 'futures'].includes(first) && ['north', 'south', 'west'].includes(second) ? second : null;
};

const fill = (text: string, v: Record<string, string | null | undefined>) =>
  text.replace(/\{([a-z ]+)\}/gi, (m, k: string) => (k.toLowerCase() in v ? v[k.toLowerCase()] ?? '' : m)).replace(new RegExp(`${SPACE}+([,.:])`, 'g'), '$1').replace(new RegExp(`${SPACE}{2,}`, 'g'), ' ').replace(/^[^\S\uFEFF]+|[^\S\uFEFF]+$/g, '');
// (SPACE and tidy leave the visual editor's invisible markers alone: studio/shared/tidy.ts.)

/** What a banner says today, or null when it isn't showing today. */
export function resolveBanner(b: Banner, today: string): Shown | null {
  if (b.starts && today < b.starts) return null;
  if (b.ends && today > b.ends) return null;
  const key = `${b.id}:${b.rev}`;
  const out = (auto: string, values: Record<string, string | null | undefined>, href: string | null, label: string, chip: string | null = null): Shown => {
    const link = b.link || href;
    return { id: b.id, key, tone: b.tone, text: fill(b.message || auto, values), chip, href: link, label: b.linkLabel || label, external: !!link && /^https?:/.test(link) };
  };
  const it = b.item;
  if (!it) return b.message ? out(b.message, {}, null, 'Learn more') : null;

  if (it.kind === 'session') {
    const st = sessionStatus(it, today);
    if (st !== 'open' && st !== 'upcoming') return null;
    const p = priceOn({ cost: it.cost, earlyCost: it.earlyCost, earlyEnds: it.earlyEnds }, today);
    const values = {
      name: it.name, program: it.programName, region: it.regionLabel, price: money(p.cost), 'regular price': money(it.cost),
      'early bird ends': it.earlyEnds ? fmtDay(it.earlyEnds) : null, 'registration opens': fmtDay(it.opens), 'registration closes': fmtDay(it.closes), dates: it.dates,
    };
    const who = `${it.programName} ${it.regionLabel}, ${it.name}`;
    const page = `/${it.program}/${it.region}/`;
    if (st === 'upcoming') return out(`${who}: registration opens {registration opens}`, values, page, 'Learn more');
    const earlyLeft = p.ends ? countdown(p.ends, today) : null;
    const closeLeft = it.status === 'auto' ? countdown(it.closes, today) : null;
    const chip = earlyLeft ? `Early bird ends ${earlyLeft}` : closeLeft ? `Registration closes ${closeLeft}` : null;
    const auto = p.ends ? `${who}: {price} early bird until {early bird ends}, then {regular price}` : `${who}: registration open until {registration closes}`;
    return out(auto, values, it.url || page, it.url ? (it.program === 'futures' ? 'Register' : 'Sign up') : 'Learn more', chip);
  }

  if (it.kind === 'tryout') {
    const left = it.days.filter((d) => d >= today);
    if (!left.length) return null;
    const dates = left.length === 1 ? fmtDate(left[0]) : fmtRange(left[0], left.at(-1)!);
    const soon = countdown(left[0], today);
    return out(`${it.programName} ${it.regionLabel}, ${it.name}: {dates}`, { name: it.name, program: it.programName, region: it.regionLabel, dates },
      `/tryouts/?region=${it.region}&level=${it.program}`, 'See tryouts', soon ? `Next tryout ${soon}` : null);
  }

  // A tournament: its first running with registration coming or open.
  const run = [...it.runs].sort((a, c) => a.start.localeCompare(c.start)).find((r) => ['coming', 'open'].includes(eventStatus(r, today)));
  if (!run) return null;
  const st = eventStatus(run, today);
  const values = { name: it.name, dates: run.dates, 'registration opens': fmtDay(run.regOpen), 'registration closes': fmtDay(run.regClose) };
  const soon = st === 'open' ? countdown(run.regClose, today) : null;
  return st === 'open'
    ? out('{name}, {dates}: registration open until {registration closes}', values, it.href, 'Register', soon ? `Registration closes ${soon}` : null)
    : out('{name}, {dates}: registration opens {registration opens}', values, it.href, 'Learn more');
}

/** The banners showing on a page today, less ones this visitor closed. */
export function bannersFor(list: Banner[], o: { path: string; region: string | null; today: string; closed: string[] }) {
  const page = pageOf(o.path);
  const region = regionOfPath(o.path) ?? o.region;
  return list
    .filter((b) => !b.pages.length || b.pages.includes(page))
    .filter((b) => !b.regions.length || !region || b.regions.includes(region as 'north'))
    .map((b) => resolveBanner(b, o.today))
    .filter((x): x is Shown => !!x && !o.closed.includes(x.key));
}
