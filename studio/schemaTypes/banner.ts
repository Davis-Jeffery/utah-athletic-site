// Site banners: the slim bar above the header that promotes something site-wide or on some pages
// (Studio > Site-wide components > Banners). A banner can promote a Recreation or Futures session, a
// tryout or a tournament (its name, price, dates and countdown fill in, and it ends on its own when
// registration closes), or be free-form (a camp, an announcement) with its own message, link and
// dates. Where several apply to a page they rotate; visitors can close one. The website's rules are
// in src/lib/banners.ts.
import { defineField, defineType } from 'sanity';
import { BellIcon } from '@sanity/icons/Bell';
import { REGION_OPTIONS } from './helpers';

export const BANNER_PAGES = [
  { title: 'Home', value: 'home' },
  { title: 'Academy', value: 'academy' },
  { title: 'Club', value: 'club' },
  { title: 'Recreation', value: 'rec' },
  { title: 'Futures', value: 'futures' },
  { title: 'Adult leagues', value: 'adult' },
  { title: 'Tryouts', value: 'tryouts' },
  { title: 'Tournaments & Events', value: 'events' },
  { title: 'Network', value: 'network' },
  { title: 'Contact', value: 'contact' },
];

export const BANNER_FIELDS = ['{name}', '{program}', '{region}', '{price}', '{regular price}', '{early bird ends}', '{registration opens}', '{registration closes}', '{dates}'];

const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export const banner = defineType({
  name: 'banner',
  title: 'Banner',
  type: 'document',
  icon: BellIcon,
  fields: [
    defineField({ name: 'title', title: 'Name', type: 'string', description: 'For the Studio only, e.g. "Rec West early bird".', validation: (r) => r.required() }),
    defineField({ name: 'on', title: 'Show on the website', type: 'boolean', initialValue: true, description: 'Turn off to pause it without deleting it.' }),
    defineField({
      name: 'item', title: 'What it promotes', type: 'reference',
      to: [{ type: 'recSession' }, { type: 'futuresSession' }, { type: 'tryoutSession' }, { type: 'event' }],
      description: 'Optional. Pick a Recreation or Futures session, a tryout or a tournament and the banner fills in its name, price, dates and countdown, links to it and ends on its own when registration closes (or the tryout has passed). Leave empty for a free-form banner, e.g. a camp.',
    }),
    defineField({
      name: 'message', title: 'Message', type: 'string',
      description: `Keep it to one short line. Leave empty when promoting something to use the automatic wording (e.g. "Recreation West, Spring 2027: $85 early bird until Dec 31, then $100"). You can use ${BANNER_FIELDS.join(', ')}.`,
      validation: (r) => r.max(140).custom((v, ctx: any) => (!v?.trim() && !ctx.document?.item ? 'Write a message, or pick what it promotes.' : true)),
    }),
    defineField({ name: 'linkLabel', title: 'Button words', type: 'string', description: 'Optional, e.g. "Sign up" or "Learn more". The arrow is added for you.', validation: (r) => r.max(30) }),
    defineField({
      name: 'link', title: 'Link', type: 'string',
      description: 'A page on this site (e.g. /rec/west/) or a full link starting with https://. Leave empty when promoting something to link to it.',
      validation: (r) => r.custom((v: string | undefined) => (!v || /^(https?:\/\/|\/(?!\/))/i.test(v) ? true : 'Start with / for a page on this site, or https://')),
    }),
    defineField({
      name: 'pages', title: 'Show on', type: 'array', of: [{ type: 'string' }],
      options: { list: BANNER_PAGES, layout: 'grid' },
      description: 'Leave all unticked to show it on every page. A program includes its region pages (and Futures its registration page).',
    }),
    defineField({
      name: 'regions', title: 'Only for regions', type: 'array', of: [{ type: 'string' }],
      options: { list: REGION_OPTIONS, layout: 'grid' },
      description: 'Optional. Hidden on another region\'s pages, and for visitors who picked another region. Visitors who haven\'t picked a region still see it.',
    }),
    defineField({ name: 'startsOn', title: 'Start showing', type: 'date', options: { dateFormat: 'MMM D, YYYY' }, description: 'Optional. Empty shows it now.' }),
    defineField({
      name: 'endsOn', title: 'Stop showing after', type: 'date', options: { dateFormat: 'MMM D, YYYY' },
      description: 'Optional. When promoting something it also stops on its own once registration closes.',
      validation: (r) => r.custom((v, ctx: any) => (v && ctx.document?.startsOn && v < ctx.document.startsOn ? 'Must be on or after the start date.' : true)),
    }),
    defineField({
      name: 'tone', title: 'Style', type: 'string', initialValue: 'accent',
      options: { list: [{ title: 'Highlight (club teal)', value: 'accent' }, { title: 'Urgent (red)', value: 'alert' }], layout: 'radio', direction: 'horizontal' },
    }),
  ],
  orderings: [{ title: 'Name', name: 'title', by: [{ field: 'title', direction: 'asc' }] }],
  preview: {
    select: { title: 'title', on: 'on', pages: 'pages', startsOn: 'startsOn', endsOn: 'endsOn', item: 'item.name', message: 'message' },
    prepare: ({ title, on, pages, startsOn, endsOn, item, message }: any) => {
      const today = isoToday();
      const state = on === false ? 'Off' : startsOn && startsOn > today ? `Starts ${startsOn}` : endsOn && endsOn < today ? 'Ended' : 'On';
      const list: string[] = Array.isArray(pages) ? pages : Object.values(pages ?? {});
      const where = list.length ? list.map((p: string) => BANNER_PAGES.find((x) => x.value === p)?.title ?? p).join(', ') : 'Every page';
      return { title, subtitle: [state, where, item ? `Promotes ${item}` : message].filter(Boolean).join(' · ') };
    },
  },
});
