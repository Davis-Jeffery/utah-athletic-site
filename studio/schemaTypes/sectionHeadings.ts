// Section headings (Studio > Site-wide components > Section headings): the small labels, headings, teal
// parts and intros of the fixed sections on program pages (one set for all four), region tabs, adult league
// pages, tournament pages, the Tryouts page and the Contact page. Which sections and today's wording are in
// studio/shared/sectionHeadings.ts; empty fields keep that wording (shown as each field's placeholder).
import { defineField, defineType } from 'sanity';
import { TextIcon } from '@sanity/icons/Text';
import { SECTION_HEADINGS, headingsField, type HeadingPage } from '../shared/sectionHeadings';
import { noEmDash } from './helpers';

const LABELS = { kicker: 'Small heading', heading: 'Heading', headingAccent: 'Heading, teal part', intro: 'Intro' } as const;

const pages = Object.entries(SECTION_HEADINGS) as [HeadingPage, (typeof SECTION_HEADINGS)[HeadingPage]][];

export const componentSectionHeadings = defineType({
  name: 'componentSectionHeadings',
  title: 'Section headings',
  type: 'document',
  icon: TextIcon,
  groups: pages.map(([page, p], i) => ({ name: page, title: p.title, default: i === 0 })),
  // Each page type is its own field (headsProgram, headsRegion, ...): these are merged into Site settings
  // for the site (src/lib/sanity.ts), so the names must not clash with other settings.
  fields: pages.map(([page, p]) => defineField({
    name: headingsField(page), title: p.title, type: 'object', group: page, description: p.note,
    options: { collapsible: false },
    fields: Object.entries(p.sections).map(([key, s]) => defineField({
      name: key, title: s.title, type: 'object', options: { collapsible: true, collapsed: false, columns: s.def.heading !== undefined ? 2 : 1 },
      fields: (Object.keys(s.def) as (keyof typeof LABELS)[]).map((f) => defineField({
        name: f, title: LABELS[f], type: f === 'intro' ? 'text' : 'string', rows: f === 'intro' ? 2 : undefined,
        placeholder: (s.def as Record<string, string>)[f] || (f === 'headingAccent' ? 'None' : undefined),
        description: f === 'kicker' ? 'The number is added for you.' : f === 'headingAccent' ? 'Optional. Shown in teal after the heading.' : undefined,
        validation: (r: any) => r.custom(noEmDash),
      } as any)),
    })),
  })),
  preview: { prepare: () => ({ title: 'Section headings' }) },
});
