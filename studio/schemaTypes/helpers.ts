// Shared field builders and validation rules. Every text field goes through these, so the
// writing rules (no em dashes) and placeholder checks apply everywhere without repeating them.
import { defineField, type ImageRule, type StringRule, type TextRule, type UrlRule } from 'sanity';
import { SECTIONS, type PageKind } from '../shared/sections';
import { SectionLayoutInput } from '../components/SectionLayoutInput';
import { MarkTextInput } from '../components/MarkTextInput';
import { sizeLine, sizeWarning, type ImageSizeKey } from '../shared/imageSizes';

type Opts = { description?: string; required?: boolean; group?: string; fieldset?: string; hidden?: any; readOnly?: boolean; rows?: number; plain?: boolean };

export const noEmDash = (v: unknown) =>
  typeof v === 'string' && v.includes('—') ? 'No em dashes. Use a period, comma or colon instead.' : true;

/** One-line text. */
export const str = (name: string, title: string, o: Opts = {}) =>
  defineField({
    name, title, type: 'string', description: o.description, group: o.group, fieldset: o.fieldset, hidden: o.hidden, readOnly: o.readOnly,
    validation: (r: StringRule) => (o.required ? r.required() : r).custom(noEmDash),
  });

/** Multi-line text, with the formatting editor (bold, italic, links, lists; MarkTextInput.tsx, saved as simple
 *  marks, studio/shared/markText.ts) unless `plain`: search descriptions, emails, waivers. */
export const txt = (name: string, title: string, o: Opts = {}) =>
  defineField({
    name, title, type: 'text', rows: o.rows ?? 3, description: o.description, group: o.group, fieldset: o.fieldset, hidden: o.hidden,
    ...(o.plain ? {} : { components: { input: MarkTextInput as never } }),
    validation: (r: TextRule) => (o.required ? r.required() : r).custom(noEmDash),
  });

/** Web link. Flags leftover placeholder links (example.com) as a warning, not an error. */
export const link = (name: string, title: string, o: Opts = {}) =>
  defineField({
    name, title, type: 'url', description: o.description, group: o.group, fieldset: o.fieldset,
    validation: (r: UrlRule) => [
      (o.required ? r.required() : r).uri({ scheme: ['http', 'https', 'mailto'] }),
      r.custom((v) => (typeof v === 'string' && /example\.(com|org)|ollie\.example/.test(v) ? 'This is still a placeholder link.' : true)).warning(),
    ],
  });

/** An image field's best size (studio/shared/imageSizes.ts) before its own description. */
export const sizedDescription = (size: ImageSizeKey, description?: string) => [sizeLine(size), description].filter(Boolean).join(' ');
/** Warns, without blocking publishing, when an upload is too small or the wrong shape for where it shows. */
export const sizeRule = (size: ImageSizeKey) => (r: ImageRule) => r.custom((v) => sizeWarning(size, v as any)).warning();

/** Photo with hotspot, so crops keep the important part of the picture at every size. `size` says
 *  where it shows (studio/shared/imageSizes.ts): the best size goes in the description and smaller uploads get a warning. */
export const photo = (name: string, title: string, o: Opts & { size: ImageSizeKey }) =>
  defineField({
    name, title, type: 'image', options: { hotspot: true }, description: sizedDescription(o.size, o.description), group: o.group, fieldset: o.fieldset, hidden: o.hidden,
    fields: [defineField({ name: 'alt', title: 'Describe the photo', type: 'string', description: 'For screen readers, e.g. "U12 girls celebrating a goal".' })],
    validation: (r: ImageRule) => [o.required ? r.required() : r, sizeRule(o.size)(r)],
  });

/**
 * A page section: one top-level object field, so it can sit in a tab (only top-level fields can).
 * Fields inside it must not set a group.
 */
export const section = (name: string, title: string, group: string | undefined, fields: ReturnType<typeof defineField>[], description?: string) =>
  defineField({ name, title, type: 'object', group, description, options: { collapsible: true, collapsed: false }, fields });

/** A heading whose second part shows in teal, e.g. "Every level." + "One standard." */
export const headingPair = () => [
  str('heading', 'Heading', { required: true }),
  str('headingAccent', 'Heading, teal part', { description: 'Shown after the heading, in teal. Optional.' }),
];

/** Optional dashed tag marking copy that's still a stand-in. Clear it once the real copy is in. */
export const placeholderNote = () =>
  str('placeholderNote', 'Placeholder note', { description: 'Shows a small dashed tag under this section, e.g. "Placeholder · copy to be supplied". Clear it once the real copy is in.' });

export const PROGRAM_OPTIONS = [
  { title: 'Academy', value: 'academy' },
  { title: 'Club', value: 'club' },
  { title: 'Recreation', value: 'rec' },
  { title: 'Futures', value: 'futures' },
];
export const TRYOUT_PROGRAM_OPTIONS = PROGRAM_OPTIONS.filter((p) => p.value === 'academy' || p.value === 'club');
export const REGION_OPTIONS = [
  { title: 'North', value: 'north' },
  { title: 'South', value: 'south' },
  { title: 'West', value: 'west' },
];

/** U3 to U19. Stored as numbers so the site formats "U9 to U11" consistently and sorts correctly. */
export const AGE_OPTIONS = Array.from({ length: 17 }, (_, i) => ({ title: `U${i + 3}`, value: i + 3 }));

/** 6:00 AM to 10:00 PM in 15 minute steps, stored as 24h "HH:MM" so it sorts and formats cleanly. */
export const TIME_OPTIONS = Array.from({ length: (22 - 6) * 4 + 1 }, (_, i) => {
  const mins = 6 * 60 + i * 15;
  const h = Math.floor(mins / 60), m = mins % 60;
  const value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const title = `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  return { title, value };
});

/** Season timeline months. The site's axis runs August to July. */
export const MONTH_OPTIONS = ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'].map((title, value) => ({ title, value }));

export const fmtTime = (v?: string) => TIME_OPTIONS.find((t) => t.value === v)?.title ?? v ?? '';

/**
 * How a page shows in Google and when it's shared (link previews in texts and social posts).
 * Everything is optional: empty fields use the site's defaults, so editors only fill in what they
 * want to tune.
 */
export const seo = (name = 'seo', group?: string, title = 'Search and sharing') =>
  defineField({
    name, title, type: 'object', group, options: { collapsible: true, collapsed: true },
    description: 'Optional. How this page appears in Google and in link previews. Leave empty to use the defaults.',
    fields: [
      str('title', 'Page title', { description: 'About 50 to 60 characters, e.g. "Elite Youth Soccer Academy in Utah". " | Utah Athletic" is added for you.' }),
      txt('description', 'Description', { rows: 2, plain: true, description: 'The line under the title in Google, about 140 to 160 characters.' }),
      photo('image', 'Share image', { size: 'share', description: 'Shown when the page is shared.' }),
    ],
  });

/**
 * "Hide sections": a checkbox per section of a kind of page (studio/shared/sections.ts). A ticked
 * section disappears from the website on the next publish; untick it to bring it back. The hero
 * at the top always shows. Section numbers on the page (01, 02 ...) close up around hidden ones.
 */
export const hideSections = (name: string, kind: PageKind, o: { group?: string | string[]; title?: string; description?: string } = {}) =>
  defineField({
    name, title: o.title ?? 'Hide sections', type: 'array', group: o.group,
    description: o.description ?? 'Tick a section to hide it on the website. Untick it to show it again. The top of the page (hero) always shows.',
    of: [{ type: 'string' }],
    options: { list: SECTIONS[kind].map(([value, title]) => ({ value, title })), layout: 'grid' },
  });

/**
 * "Page layout": a page's sections in order, with ↑ ↓ and a Show switch each (studio/components/
 * SectionLayoutInput.tsx). Saves the order here; the switches write `hideField` (the page's Hide
 * sections list, kept hidden). Empty is the usual order.
 */
export const pageLayout = (name: string, kind: PageKind, hideField: string, o: { group?: string; title?: string; description?: string; blocksField?: string } = {}) =>
  defineField({
    name, title: o.title ?? 'Page layout', type: 'array', group: o.group,
    description: o.description ?? 'Move sections up or down, or switch them off. Publish to update the website.',
    of: [{ type: 'string' }],
    components: { input: SectionLayoutInput as never },
    options: { kind, hideField, blocksField: o.blocksField } as object,
  });

/**
 * Early bird price and the day it ends (Recreation fees and sessions), next to a `cost` field on the same
 * object. The site shows the early bird price through that day, then the regular price. Both or neither.
 */
export const earlyBird = () => [
  defineField({
    name: 'earlyCost', title: 'Early bird price ($)', type: 'number',
    description: 'Optional. Shown with the regular price struck through until the early bird ends.',
    validation: (r) => r.min(0).custom((v, ctx: any) => {
      if (v == null) return ctx.parent?.earlyEnds ? 'Add the early bird price, or clear the end date.' : true;
      return typeof ctx.parent?.cost === 'number' && v >= ctx.parent.cost ? 'Must be less than the regular price.' : true;
    }),
  }),
  defineField({
    name: 'earlyEnds', title: 'Early bird ends', type: 'date', options: { dateFormat: 'MMM D, YYYY' },
    description: 'The last day of the early bird price.',
    validation: (r) => r.custom((v, ctx: any) => (v == null && ctx.parent?.earlyCost != null ? 'Pick the last day of the early bird price.' : true)),
  }),
];
