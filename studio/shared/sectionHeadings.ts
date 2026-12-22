// Section headings: the small label (kicker), heading, teal part and intro of the fixed sections on each
// kind of page, edited in Studio > Site-wide components > Section headings (componentSectionHeadings).
// Shared by the Studio (the fields, with today's wording as their placeholder) and the site (content.ts
// uses a field's value, else the wording here). Program pages share one set for all four programs.
// Keys are saved in Sanity: rename a title or the wording freely, never a key.

export type HeadDef = { kicker?: string; heading?: string; headingAccent?: string; intro?: string };
type Page = { title: string; note: string; sections: Record<string, { title: string; def: HeadDef }> };

const h = (title: string, def: HeadDef) => ({ title, def: def.heading !== undefined && def.headingAccent === undefined ? { ...def, headingAccent: '' } : def });

export const SECTION_HEADINGS = {
  program: {
    title: 'Program pages',
    note: 'Shared by Academy, Club, Recreation and Futures. Section numbers (01, 02…) are added for you.',
    sections: {
      who: h('Who it\'s for', { kicker: 'Who it\'s for' }),
      cta: h('"Do you have what it takes?" banner', { heading: 'Do you have', headingAccent: 'what it takes?' }),
      dev: h('Development model', { kicker: 'Development model' }),
      pathway: h('Pathway position', { kicker: 'Pathway position' }),
      leagues: h('Where we play', { kicker: 'Competition', heading: 'Where we play' }),
      formats: h('How we play (Recreation)', { kicker: 'Competition', heading: 'How we play' }),
      season: h('Season overview', { kicker: 'The year', heading: 'Season overview' }),
      week: h('A typical week', { kicker: 'Commitment', heading: 'A typical week' }),
      compare: h('Compare programs', { kicker: 'Compare programs', heading: 'What\'s included at', headingAccent: 'every level' }),
      fees: h('What your fee covers', { kicker: 'What\'s included', heading: 'What your fee', headingAccent: 'covers' }),
      staff: h('Leadership (heading and intro are on each program)', { kicker: 'Leadership' }),
      regions: h('Choose your region', { kicker: 'Regions', heading: 'Choose your region', intro: 'Tryouts, staff, locations and registration are run by region. Pick yours and we\'ll remember it across every program.' }),
      explore: h('Explore the pathway', { heading: 'Explore the pathway' }),
    },
  },
  region: {
    title: 'Region tabs',
    note: 'Every program\'s North, South and West tabs. Write {program} and {region} for their names, e.g. "Who runs {region} {program}".',
    sections: {
      lead: h('Regional leadership', { kicker: 'Regional leadership', heading: 'Who runs {region} {program}' }),
      coach: h('Coaching staff', { kicker: 'Coaching staff', heading: '{region} {program} coaches' }),
      tryouts: h('Tryouts (Academy and Club)', { kicker: 'Tryouts', heading: 'Next tryouts in {region}' }),
      trial: h('Player trial application (before tryout registration opens)', { heading: 'Player trial application' }),
      signup: h('Sign up (Recreation and Futures)', { kicker: 'Sign up', heading: 'Sign up in {region}' }),
      fee: h('Fees', { kicker: 'Fees' }),
      contact: h('Want to contact our leaders?', { kicker: 'Contact', heading: 'Want to contact our leaders?', intro: 'Reach the {region} {program} leadership team directly.' }),
    },
  },
  adult: {
    title: 'Adult league pages',
    note: 'Shared by UPSL and Adult Recreation. Write {league} for the league\'s name.',
    sections: {
      who: h('Who it\'s for', { kicker: 'Who it\'s for' }),
      leagues: h('Where we play', { kicker: 'Competition', heading: 'Where we play' }),
      season: h('Season overview', { kicker: 'The year', heading: 'Season overview' }),
      week: h('A typical week', { kicker: 'Commitment', heading: 'A typical week' }),
      cost: h('What it costs', { kicker: 'Cost', heading: 'What it costs' }),
      fields: h('Home fields', { kicker: 'Home fields', heading: 'Where you\'ll play' }),
      staff: h('Staff', { kicker: 'Staff', heading: 'Who runs {league}' }),
      faq: h('Questions', { kicker: 'Questions', heading: 'Good to know' }),
      join: h('Join form', { kicker: 'Join' }),
    },
  },
  event: {
    title: 'Tournament pages',
    note: 'Every tournament hosted on this site. A tournament\'s own heading, where it has one, wins. Write {event} for its name.',
    sections: {
      sessions: h('Dates and pricing', { kicker: 'Dates and pricing' }),
      about: h('About', { kicker: 'About', heading: 'About {event}' }),
      video: h('Video', { kicker: 'Watch', heading: '{event} on film' }),
      highlights: h('Highlights', { kicker: 'Highlights', heading: 'Best moments' }),
      rules: h('Rules and format', { kicker: 'Rules and format', heading: 'How it\'s played' }),
      sponsors: h('Sponsors', { kicker: 'Partners', heading: 'Our sponsors' }),
      travel: h('Where to stay', { kicker: 'Travel', heading: 'Where to stay' }),
      faq: h('Questions', { kicker: 'Questions', heading: 'Good to know' }),
      contact: h('Contact the directors', { kicker: 'Contact', heading: 'Questions about {event}?' }),
      rulesPage: h('Rules page (top)', { heading: 'Rules and', headingAccent: 'format' }),
    },
  },
  tryouts: {
    title: 'Tryouts page',
    note: 'The headings the Tryouts page always shows. Messages that depend on what\'s posted stay automatic.',
    sections: {
      invite: h('Request an invitation to trial', { heading: 'Request an invitation to trial' }),
    },
  },
  contact: {
    title: 'Contact page',
    note: 'The Contact page\'s two headings.',
    sections: {
      leaders: h('Regional leadership list', { heading: 'Regional leadership' }),
      form: h('Contact form', { heading: 'Send a message' }),
    },
  },
} as const satisfies Record<string, Page>;

export type HeadingPage = keyof typeof SECTION_HEADINGS;
/** The Sanity field holding a page type's headings, e.g. headsProgram. */
export const headingsField = (page: HeadingPage) => `heads${page[0].toUpperCase()}${page.slice(1)}`;

/** Fills {program}, {region}, {league} and {event} in a heading. */
export const fillHead = (text: string | undefined, v: Record<string, string | undefined>) =>
  (text ?? '').replace(/\{(program|region|league|event)\}/g, (m, k: string) => v[k] ?? m);
