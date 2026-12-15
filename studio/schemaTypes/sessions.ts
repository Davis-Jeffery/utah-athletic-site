// Recreation and Futures sessions: one document per session in one region. Everyone who signs up
// plays (no tryouts). The two programs are separate, so each has its own type and sidebar list.
import { defineArrayMember, defineField, defineType } from 'sanity';
import { ClockIcon } from '@sanity/icons/Clock';
import { SunIcon } from '@sanity/icons/Sun';
import { AGE_OPTIONS, REGION_OPTIONS, TIME_OPTIONS, earlyBird, fmtTime, link, str } from './helpers';
import { SessionStatusNow } from '../components/SessionStatusNow';
import { sessionSummary } from '../shared/seasonStatus';

const label = (opts: { title: string; value: unknown }[], v: unknown) => opts.find((o) => o.value === v)?.title ?? '';
type Check = (v: string, doc: Record<string, unknown>) => true | string;
const date = (name: string, title: string, description?: string, after?: [string, string], check?: Check) =>
  defineField({
    name, title, type: 'date', description, options: { dateFormat: 'MMM D, YYYY' },
    validation: (r) => r.required().custom((v, ctx) => {
      if (typeof v !== 'string') return true;
      const doc = (ctx.document ?? {}) as Record<string, unknown>;
      const prev = after ? doc[after[0]] : null;
      if (after && typeof prev === 'string' && v < prev) return `Must be on or after the ${after[1]}.`;
      return check ? check(v, doc) : true;
    }),
  });
// Recreation with game days: the season starts on the first and ends on the last.
const matchGame = (v: string, doc: Record<string, unknown>, at: 0 | -1): true | string => {
  const days = ((doc.gameDays as { date?: string }[] | undefined) ?? []).map((g) => g.date).filter((d): d is string => !!d).sort();
  const want = days.at(at);
  if (!want || v === want) return true;
  const nice = new Date(want + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return `Set this to ${nice}, the ${at === 0 ? 'first' : 'last'} game day.`;
};
// A class's end time must be after its start time (both on the same class).
const afterStart = (end: unknown, ctx: { parent?: unknown }) => {
  const start = (ctx.parent as { startTime?: string } | undefined)?.startTime;
  return start && typeof end === 'string' && end <= start ? 'Must be after the start time.' : true;
};

const STATUS_HELP = 'Leave on Automatic and the site works it out from the dates: "Registration opens …" before the open date, open through the close date (counting down in its last week), then closed, "In season" from the start date, and "Season complete" after the end date (Recreation keeps its latest season, with View schedule, until a newer one is posted in the region; Futures drops off). Pick another option only to override that, e.g. Full.';

function sessionType(o: { name: string; title: string; program: string; icon: typeof ClockIcon; statuses: { title: string; value: string }[]; classes?: boolean }) {
  return defineType({
    name: o.name,
    title: o.title,
    type: 'document',
    icon: o.icon,
    fields: [
      // Shows only (saves nothing): what the website shows for this session today.
      defineField({ name: 'websiteNow', title: 'On the website today', type: 'string', readOnly: true, components: { field: SessionStatusNow } }),
      str('name', 'Name', { required: true, description: o.classes ? 'e.g. "Spring 2027, Saturday mornings".' : 'e.g. "Spring 2027".' }),
      defineField({ name: 'region', title: 'Region', type: 'string', options: { list: REGION_OPTIONS, layout: 'radio', direction: 'horizontal' }, validation: (r) => r.required() }),
      defineField({ name: 'venue', title: 'Venue', type: 'reference', to: [{ type: 'venue' }], description: 'Not listed? Add it under Venues first.', validation: (r) => r.required() }),
      defineField({ name: 'minAge', title: 'Youngest age group', type: 'number', options: { list: AGE_OPTIONS }, description: `Optional. Leave both empty to show the program's ages.` }),
      defineField({
        name: 'maxAge', title: 'Oldest age group', type: 'number', options: { list: AGE_OPTIONS },
        validation: (r) => r.custom((max, ctx) => {
          const min = (ctx.document as { minAge?: number })?.minAge;
          if (typeof min === 'number' && typeof max !== 'number') return 'Pick the oldest age group too (the same as the youngest for one age group).';
          return typeof min === 'number' && typeof max === 'number' && max < min ? 'Must be the same as or older than the youngest.' : true;
        }),
      }),
      // Recreation: one price (with an optional early bird) and a registration link elsewhere.
      ...(o.classes ? [] : [
        defineField({ name: 'cost', title: 'Regular price ($)', type: 'number', validation: (r) => r.required().min(0) }),
        ...earlyBird(),
      ]),
      date('registrationOpens', 'Registration opens'),
      date('registrationCloses', 'Registration closes', o.classes ? undefined : 'The last day to sign up, usually the day before the season starts. The Sign up button then becomes View schedule.', ['registrationOpens', 'open date']),
      o.classes
        ? date('start', 'First class', 'The first class in any age group.')
        : date('start', 'Season starts', 'With game days listed: the first game day.', undefined, (v, d) => matchGame(v, d, 0)),
      o.classes
        ? date('end', 'Last class', 'The last class in any age group. The session drops off the site after this day.', ['start', 'start date'])
        : date('end', 'Season ends', 'With game days listed: the last game day. After this day it shows as Season complete (with View schedule) until a newer session is posted in this region.', ['start', 'start date'], (v, d) => matchGame(v, d, -1)),
      // Recreation: the season's game days, shown on the session's card.
      ...(o.classes ? [] : [defineField({
        name: 'gameDays', title: 'Game days', type: 'array',
        description: 'Optional. Every game day of the season, shown on the website grouped by month (e.g. April 3, 10, 17, 24). The season start and end dates must be the first and last of these.',
        of: [defineArrayMember({
          type: 'object', name: 'gameDay',
          fields: [
            defineField({ name: 'date', title: 'Date', type: 'date', options: { dateFormat: 'ddd, MMM D, YYYY' }, validation: (r) => r.required() }),
            str('note', 'Note', { description: 'Optional, e.g. "Picture day".' }),
          ],
          preview: { select: { date: 'date', note: 'note' }, prepare: ({ date, note }) => ({ title: date ?? 'Pick a date', subtitle: note }) },
        })],
        validation: (r) => r.custom((rows: any) => {
          const ds = (rows ?? []).map((x: any) => x?.date).filter(Boolean);
          return new Set(ds).size < ds.length ? 'The same date is listed twice.' : true;
        }),
      })]),
      defineField({
        name: 'status', title: 'Registration status', type: 'string', initialValue: 'auto', description: STATUS_HELP,
        options: { list: [{ title: 'Automatic', value: 'auto' }, ...o.statuses], layout: 'radio', direction: 'horizontal' },
        validation: (r) => r.required(),
      }),
      ...(o.classes
        // Futures registers on the site with Stripe (studio/shared/futuresPricing.ts).
        ? [defineField({
          name: 'groups', title: 'Age groups', type: 'array',
          description: 'One or more groups, each with its own ages, price, spots and class times, e.g. U4 to U5 on Wednesdays at 4:00 and U6 to U8 at 5:15. A session for everyone is one group with no ages. The registration form puts each player in their group from their birth date.',
          validation: (r) => r.required().min(1).custom((rows: any) => {
            const list = (rows ?? []).filter((x: any) => typeof x?.minAge === 'number' && typeof x?.maxAge === 'number');
            if ((rows ?? []).length > 1 && list.length < rows.length) return 'With more than one group, give every group its ages.';
            for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
              if (list[i].minAge <= list[j].maxAge && list[j].minAge <= list[i].maxAge) return 'Two groups cover the same age group.';
            }
            return true;
          }),
          of: [defineArrayMember({
            type: 'object', name: 'group',
            fields: [
              defineField({ name: 'minAge', title: 'Youngest', type: 'number', options: { list: AGE_OPTIONS }, description: 'Leave both empty for everyone the session takes.' }),
              defineField({ name: 'maxAge', title: 'Oldest', type: 'number', options: { list: AGE_OPTIONS }, validation: (r) => r.custom((max, ctx) => {
                const min = (ctx.parent as { minAge?: number } | undefined)?.minAge;
                if ((typeof min === 'number') !== (typeof max === 'number')) return 'Pick both ages, or neither.';
                return typeof min === 'number' && typeof max === 'number' && max < min ? 'Must be the same as or older than the youngest.' : true;
              }) }),
              defineField({ name: 'cost', title: 'Price ($)', type: 'number', validation: (r) => r.required().min(0) }),
              defineField({ name: 'capacity', title: 'Spots', type: 'number', description: 'Optional. When this many players have paid, this group switches to Full by itself. Leave empty for no limit.', validation: (r) => r.min(1).integer() }),
              defineField({ name: 'full', title: 'Full', type: 'boolean', initialValue: false, description: 'Set by the website when the spots are taken. Turn it on or off to override.' }),
              defineField({
                name: 'classes', title: 'Classes', type: 'array', validation: (r) => r.required().min(1),
                description: "This group's classes. They show in date order.",
                of: [defineArrayMember({
                  type: 'object', name: 'class',
                  fields: [
                    defineField({ name: 'date', title: 'Date', type: 'date', options: { dateFormat: 'ddd, MMM D, YYYY' }, validation: (r) => r.required() }),
                    defineField({ name: 'startTime', title: 'Starts', type: 'string', options: { list: TIME_OPTIONS }, validation: (r) => r.required() }),
                    defineField({ name: 'endTime', title: 'Ends', type: 'string', options: { list: TIME_OPTIONS }, validation: (r) => r.required().custom(afterStart) }),
                    str('note', 'Note', { description: 'Optional, e.g. "Picture day" or "No class: Thanksgiving".' }),
                  ],
                  preview: {
                    select: { date: 'date', start: 'startTime', end: 'endTime', note: 'note' },
                    prepare: ({ date, start, end, note }) => ({ title: date ?? 'Pick a date', subtitle: [start && `${fmtTime(start)} to ${fmtTime(end)}`, note].filter(Boolean).join(' · ') }),
                  },
                })],
              }),
            ],
            preview: {
              select: { min: 'minAge', max: 'maxAge', cost: 'cost', capacity: 'capacity', full: 'full', classes: 'classes' },
              prepare: ({ min, max, cost, capacity, full, classes }: any) => ({
                title: typeof min === 'number' && typeof max === 'number' ? (min === max ? `U${min}` : `U${min} to U${max}`) : 'Everyone',
                subtitle: [typeof cost === 'number' ? `$${cost}` : 'No price', `${classes?.length ?? 0} classes`, capacity && `${capacity} spots`, full && 'Full'].filter(Boolean).join(' · '),
              }),
            },
          })],
        })]
        // Recreation still registers on its region's own site (Ollie).
        : [
          link('registerUrl', 'Registration link', { description: `Optional. Leave empty to use the ${o.program} program's Default Ollie link.` }),
          defineField({ name: 'schedulePdf', title: 'Schedule (PDF)', type: 'file', options: { accept: 'application/pdf' }, description: 'Once registration closes (or the session is Full), the Sign up button becomes View schedule and opens this. Until one is added it says "Schedule coming soon".' }),
          link('scheduleUrl', 'Or a schedule link', { description: 'Used when no PDF is uploaded, e.g. a Google Drive or league page link.' }),
        ]),
    ],
    orderings: [{ title: 'Start date', name: 'start', by: [{ field: 'start', direction: 'asc' }] }],
    preview: {
      select: {
        name: 'name', region: 'region', start: 'start', end: 'end', cost: 'cost', g0: 'groups.0.cost', venue: 'venue.name', _type: '_type',
        registrationOpens: 'registrationOpens', registrationCloses: 'registrationCloses', status: 'status', earlyCost: 'earlyCost', earlyEnds: 'earlyEnds', groups: 'groups', scheduleUrl: 'scheduleUrl', schedulePdf: 'schedulePdf',
      },
      // Region, then what the website shows today ("Registration open until Mar 11 · $85 early bird until Dec 31, then $100").
      prepare: (d: any) => {
        const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const sum = sessionSummary(d, today);
        return {
          title: d.name,
          subtitle: [label(REGION_OPTIONS, d.region), sum?.short ?? (d.start && `${d.start} to ${d.end ?? '?'}`), d.venue].filter(Boolean).join(' · '),
        };
      },
    },
  });
}

export const recSession = sessionType({
  name: 'recSession', title: 'Recreation session', program: 'Recreation', icon: ClockIcon,
  statuses: [{ title: 'Open', value: 'open' }, { title: 'Closed', value: 'closed' }, { title: 'Full', value: 'full' }],
});

export const futuresSession = sessionType({
  name: 'futuresSession', title: 'Futures session', program: 'Futures', icon: SunIcon, classes: true,
  statuses: [{ title: 'Open', value: 'open' }, { title: 'In season', value: 'inseason' }, { title: 'Closed', value: 'closed' }, { title: 'Full', value: 'full' }],
});
