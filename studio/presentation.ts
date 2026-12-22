// The visual editor (Sanity's Presentation tool): the website beside the editor, showing drafts, where
// clicking text opens its field. The site it shows is the preview site (src/lib/preview.ts in the site:
// a second Vercel project with SANITY_VISUAL_EDITING=1), at SANITY_STUDIO_PREVIEW_URL.
//
// `locations` lists the pages each kind of document appears on (shown at the top of a document, and
// used to open it in the visual editor); `mainDocuments` says which document a page is mainly about,
// so opening a page shows that document's fields.
import { defineDocuments, defineLocations, presentationTool, type DocumentLocation } from 'sanity/presentation';

export const PREVIEW_URL = process.env.SANITY_STUDIO_PREVIEW_URL || 'https://preview.utathletic.com';

const PROGRAMS: Record<string, string> = { academy: 'Academy', club: 'Club', rec: 'Recreation', futures: 'Futures' };
const REGIONS: Record<string, string> = { north: 'North', south: 'South', west: 'West' };
const ADULT: Record<string, { slug: string; name: string }> = { upsl: { slug: 'upsl', name: 'UPSL' }, rec: { slug: 'recreation', name: 'Adult Recreation' } };
const at = (title: string, href: string): DocumentLocation => ({ title, href });
const one = (title: string, href: string) => defineLocations({ locations: [at(title, href)] });

/** A program's region page and the Tryouts page, for sessions and tryouts. */
const regionPage = (program: string) =>
  defineLocations({
    select: { region: 'region', name: 'name' },
    resolve: (d) => ({
      locations: [
        ...(d?.region ? [at(`${REGIONS[d.region] ?? d.region} ${PROGRAMS[program]}`, `/${program}/${d.region}/`)] : []),
        at(PROGRAMS[program], `/${program}/`),
        at('Tryouts page', '/tryouts/'),
      ],
    }),
  });

export const visualEditor = presentationTool({
  title: 'Visual editor',
  previewUrl: {
    origin: PREVIEW_URL,
    previewMode: { enable: '/api/draft-mode/enable/', disable: '/api/draft-mode/disable/' },
  },
  allowOrigins: [PREVIEW_URL, 'http://localhost:*'],
  resolve: {
    locations: {
      pageHome: one('Home page', '/'),
      pageTryouts: one('Tryouts page', '/tryouts/'),
      pageEvents: one('Tournaments & Events page', '/events/'),
      pageContact: one('Contact page', '/contact/'),
      pageFutures: one('Futures registration page', '/futures/register/'),
      networkPage: one('Network page', '/network/'),
      siteSettings: defineLocations({ message: 'Used on every page', tone: 'caution', locations: [at('Home page', '/'), at('Contact page', '/contact/')] }),
      componentSectionHeadings: defineLocations({ message: 'Headings on every program, region, adult league and tournament page', tone: 'caution', locations: [at('Academy', '/academy/'), at('North Academy', '/academy/north/'), at('UPSL', '/adult/upsl/'), at('Tryouts page', '/tryouts/'), at('Contact page', '/contact/')] }),
      componentDevelopment: defineLocations({ message: 'Shown on every program page', tone: 'caution', locations: Object.entries(PROGRAMS).map(([k, n]) => at(n, `/${k}/`)) }),
      program: defineLocations({
        select: { key: 'key', name: 'name' },
        resolve: (d) => (d?.key ? { locations: [at(d.name || PROGRAMS[d.key], `/${d.key}/`), ...Object.entries(REGIONS).map(([r, n]) => at(`${n} ${d.name || PROGRAMS[d.key]}`, `/${d.key}/${r}/`))] } : null),
      }),
      adultLeague: defineLocations({
        select: { key: 'key' },
        resolve: (d) => (d?.key && ADULT[d.key] ? { locations: [at(ADULT[d.key].name, `/adult/${ADULT[d.key].slug}/`)] } : null),
      }),
      event: defineLocations({
        select: { name: 'name', page: 'page', slug: 'slug.current' },
        resolve: (d) => ({
          locations: [
            ...(d?.page === 'hosted' && d.slug ? [at(d.name || 'Event page', `/events/${d.slug}/`)] : []),
            at('Tournaments & Events page', '/events/'),
          ],
        }),
      }),
      tryoutSession: defineLocations({
        select: { program: 'program', region: 'region' },
        resolve: (d) => ({
          locations: [
            at('Tryouts page', '/tryouts/'),
            ...(d?.program && d.region ? [at(`${REGIONS[d.region] ?? d.region} ${PROGRAMS[d.program] ?? d.program}`, `/${d.program}/${d.region}/`)] : []),
          ],
        }),
      }),
      recSession: regionPage('rec'),
      futuresSession: regionPage('futures'),
      banner: defineLocations({ message: 'Shown on the pages it\'s set to show on', locations: [at('Home page', '/')] }),
    },
    mainDocuments: defineDocuments([
      { route: '/', filter: '_id == "pageHome"' },
      { route: '/tryouts/', filter: '_id == "pageTryouts"' },
      { route: '/events/', filter: '_id == "pageEvents"' },
      { route: '/contact/', filter: '_id == "pageContact"' },
      { route: '/futures/register/', filter: '_id == "pageFutures"' },
      { route: '/network/', filter: '_type == "networkPage"' },
      { route: '/adult/upsl/', filter: '_type == "adultLeague" && key == "upsl"' },
      { route: '/adult/recreation/', filter: '_type == "adultLeague" && key == "rec"' },
      { route: '/events/:slug/', filter: '_type == "event" && slug.current == $slug' },
      { route: '/events/:slug/rules/', filter: '_type == "event" && slug.current == $slug' },
      { route: '/:program/', filter: '_type == "program" && key == $program' },
      { route: '/:program/:region/', filter: '_type == "program" && key == $program' },
    ]),
  },
});
