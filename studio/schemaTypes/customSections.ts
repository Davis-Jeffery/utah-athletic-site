// Added sections (shared/customSections.ts): ready-made section types an editor adds to a page under
// "Added sections" and places with the page's Page layout. Each type is drawn on the site by
// src/components/CustomSection.jsx in the club's design, so there are no colors or sizes to pick here,
// only a few safe options (photo side, a panel behind it). A new type needs: an entry in
// CUSTOM_SECTIONS, its fields here, its Zod schema in src/lib/sanity.ts, its mapping in content.ts
// (blocksOf), its drawing in CustomSection.jsx, and a picture in studio/static/sections/<type>.png.
import { defineArrayMember, defineField, defineType } from 'sanity';
import { CUSTOM_SECTIONS, CUSTOM_SECTION_TITLE, type CustomSectionType } from '../shared/customSections';
import { photo, REGION_OPTIONS, sizedDescription, sizeRule, str, txt } from './helpers';
import { GUIDE_MODAL, SectionGuideInput } from '../components/SectionGuideInput';

const siteLink = (name: string, title: string, description?: string) =>
  defineField({
    name, title, type: 'string', description: description ?? 'A page on this site (e.g. /rec/west/) or a full link starting with https://.',
    validation: (r) => r.custom((v: string | undefined) => (!v || /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(v) ? true : 'Start with / for a page on this site, or https://')),
  });

/** A button: its words and where it goes, both or neither (required: both). */
const button = (name = 'button', title = 'Button', required = false) =>
  defineField({
    name, title, type: 'object', options: { columns: 2 },
    description: required ? 'The arrow is added for you.' : 'Optional. The arrow is added for you.',
    fields: [str('label', 'Words', { description: 'e.g. "Sign up" or "Learn more".' }), siteLink('href', 'Link')],
    validation: (r) => r.custom((v: { label?: string; href?: string } | undefined) => {
      if (required && (!v?.label || !v?.href)) return 'Add the button\'s words and link.';
      if (v && !!v.label !== !!v.href) return 'Add both the words and the link, or neither.';
      return true;
    }),
  });

const kicker = () => str('kicker', 'Small heading', { description: 'Optional. The small teal line above the heading, e.g. "Summer camps".' });
const panel = () => defineField({ name: 'panel', title: 'Show on a panel', type: 'boolean', initialValue: false, description: 'A subtle raised background, to set it apart from the sections around it.' });

/** Studio list preview: the heading (or a fallback field), the type's name and its photo. */
const preview = (type: CustomSectionType, title = 'heading', media?: string) => ({
  select: { title, fallback: 'kicker', ...(media ? { media } : {}) },
  prepare: (s: { title?: string; fallback?: string; media?: unknown }) => ({ title: s.title || s.fallback || CUSTOM_SECTION_TITLE[type], subtitle: CUSTOM_SECTION_TITLE[type], media: s.media as never }),
});

const desc = (type: CustomSectionType) => CUSTOM_SECTIONS.find(([t]) => t === type)![2];

const SHAPES = { list: [{ title: 'Wide strip (21:9)', value: 'wide' }, { title: 'Standard (16:9)', value: 'standard' }, { title: 'As uploaded', value: 'natural' }], layout: 'radio' as const, direction: 'horizontal' as const };

export const secImage = defineType({
  name: 'secImage', title: CUSTOM_SECTION_TITLE.secImage, type: 'object', description: desc('secImage'), components: { input: SectionGuideInput }, options: GUIDE_MODAL,
  fields: [
    kicker(), str('heading', 'Heading', { description: 'Optional. Shown above the photo.' }), str('headingAccent', 'Heading, teal part', { description: 'Optional.' }),
    photo('photo', 'Photo', { size: 'largePhoto', required: true }),
    defineField({ name: 'shape', title: 'Shape', type: 'string', initialValue: 'wide', options: SHAPES, description: 'Wide and Standard crop around the hotspot; As uploaded shows the whole photo.' }),
    str('caption', 'Caption', { description: 'Optional. A line under the photo.' }),
    button(),
  ],
  preview: preview('secImage', 'heading', 'photo'),
});

export const secVideoLarge = defineType({
  name: 'secVideoLarge', title: CUSTOM_SECTION_TITLE.secVideoLarge, type: 'object', description: desc('secVideoLarge'), components: { input: SectionGuideInput }, options: GUIDE_MODAL,
  fields: [
    kicker(), str('heading', 'Heading', { description: 'Optional. Shown above the video.' }), str('headingAccent', 'Heading, teal part', { description: 'Optional.' }),
    defineField({
      name: 'url', title: 'YouTube or Vimeo link', type: 'url',
      description: 'A video with sound and play controls. Or leave empty and upload a clip below.',
      validation: (r) => r.uri({ scheme: ['https'] }).custom((v: string | undefined, ctx: any) => {
        if (v && ctx.parent?.file) return 'Use a link or an uploaded clip, not both.';
        if (!v && !ctx.parent?.file) return 'Add a YouTube or Vimeo link, or upload a clip.';
        return !v || /(youtube\.com\/(watch\?(.*&)?v=|shorts\/|embed\/)|youtu\.be\/)[\w-]{11}|vimeo\.com\/\d+/.test(v) ? true : 'Use a YouTube or Vimeo video link.';
      }),
    }),
    defineField({
      name: 'file', title: 'Or upload a clip', type: 'file', options: { accept: 'video/mp4,video/webm' },
      description: 'MP4, under about 30 MB. Short clips load fastest.',
      hidden: ({ parent }: any) => !!parent?.url,
    }),
    defineField({
      name: 'loop', title: 'Play silently on a loop', type: 'boolean', initialValue: true,
      description: 'On: starts by itself, muted, and repeats, like a moving photo. Off: shows play controls and has sound.',
      hidden: ({ parent }: any) => !parent?.file,
    }),
    photo('poster', 'First frame', { size: 'largePhoto', description: 'Optional. Shown while the clip loads, and instead of a looping clip for visitors who have turned off motion on their device.', hidden: ({ parent }: any) => !parent?.file }),
    defineField({ name: 'shape', title: 'Shape', type: 'string', initialValue: 'standard', options: { ...SHAPES, list: SHAPES.list.slice(0, 2) }, description: 'YouTube and Vimeo videos are always Standard (16:9).', hidden: ({ parent }: any) => !parent?.file }),
    str('caption', 'Caption', { description: 'Optional. A line under the video.' }),
    button(),
  ],
  preview: preview('secVideoLarge', 'heading', 'poster'),
});

export const secPhotoText = defineType({
  name: 'secPhotoText', title: CUSTOM_SECTION_TITLE.secPhotoText, type: 'object', description: desc('secPhotoText'), components: { input: SectionGuideInput }, options: GUIDE_MODAL,
  fields: [
    kicker(), str('heading', 'Heading', { required: true }), str('headingAccent', 'Heading, teal part', { description: 'Optional. Shown in teal after the heading.' }),
    txt('body', 'Text', { required: true, rows: 5, description: 'A blank line starts a new paragraph.' }),
    button(),
    photo('photo', 'Photo', { size: 'photoText', required: true }),
    defineField({ name: 'photoSide', title: 'Photo on the', type: 'string', initialValue: 'right', options: { list: [{ title: 'Right', value: 'right' }, { title: 'Left', value: 'left' }], layout: 'radio', direction: 'horizontal' } }),
    panel(),
  ],
  preview: preview('secPhotoText', 'heading', 'photo'),
});

export const secCta = defineType({
  name: 'secCta', title: CUSTOM_SECTION_TITLE.secCta, type: 'object', description: desc('secCta'), components: { input: SectionGuideInput }, options: GUIDE_MODAL,
  fields: [
    kicker(), str('heading', 'Heading', { required: true }), str('headingAccent', 'Heading, teal part', { description: 'Optional. Shown in teal after the heading.' }),
    txt('body', 'Text', { rows: 2, description: 'Optional. One or two short lines.' }),
    button('button', 'Button', true),
    button('secondButton', 'Second button'),
    photo('photo', 'Background photo', { size: 'banner', description: 'Optional. Empty shows a plain teal-tinted panel.' }),
  ],
  preview: preview('secCta', 'heading', 'photo'),
});

export const secCards = defineType({
  name: 'secCards', title: CUSTOM_SECTION_TITLE.secCards, type: 'object', description: desc('secCards'), components: { input: SectionGuideInput }, options: GUIDE_MODAL,
  fields: [
    kicker(), str('heading', 'Heading'), txt('intro', 'Intro', { rows: 2, description: 'Optional. A line under the heading.' }),
    defineField({
      name: 'cards', title: 'Cards', type: 'array', validation: (r) => r.required().min(1).max(4),
      description: 'One to four. Drag to reorder.',
      of: [defineArrayMember({
        type: 'object', name: 'secCard',
        fields: [
          photo('photo', 'Photo', { size: 'card', description: 'Optional.' }),
          str('kicker', 'Small heading', { description: 'Optional, e.g. "June 9 to 12".' }),
          str('title', 'Title', { required: true }),
          txt('body', 'Text', { rows: 3 }),
          button(),
        ],
        preview: { select: { title: 'title', subtitle: 'kicker', media: 'photo' } },
      })],
    }),
  ],
  preview: preview('secCards', 'heading', 'cards.0.photo'),
});

export const secFaq = defineType({
  name: 'secFaq', title: CUSTOM_SECTION_TITLE.secFaq, type: 'object', description: desc('secFaq'), components: { input: SectionGuideInput }, options: GUIDE_MODAL,
  fields: [
    kicker(), str('heading', 'Heading', { required: true, description: 'e.g. "Good to know".' }),
    defineField({
      name: 'items', title: 'Questions', type: 'array', validation: (r) => r.required().min(1),
      of: [defineArrayMember({
        type: 'object', name: 'secFaqItem',
        fields: [str('q', 'Question', { required: true }), txt('a', 'Answer', { required: true, rows: 3 })],
        preview: { select: { title: 'q', subtitle: 'a' } },
      })],
    }),
    panel(),
  ],
  preview: preview('secFaq'),
});

export const secVideo = defineType({
  name: 'secVideo', title: CUSTOM_SECTION_TITLE.secVideo, type: 'object', description: desc('secVideo'), components: { input: SectionGuideInput }, options: GUIDE_MODAL,
  fields: [
    kicker(), str('heading', 'Heading'),
    txt('body', 'Text', { rows: 4, description: 'Optional. Shown beside the video; empty makes the video wider.' }),
    defineField({
      name: 'url', title: 'YouTube or Vimeo link', type: 'url',
      description: 'The video\'s address, e.g. https://www.youtube.com/watch?v=... or https://vimeo.com/....',
      validation: (r) => r.required().uri({ scheme: ['https'] }).custom((v?: string) =>
        !v || /(youtube\.com\/(watch\?(.*&)?v=|shorts\/|embed\/)|youtu\.be\/)[\w-]{11}|vimeo\.com\/\d+/.test(v) ? true : 'Use a YouTube or Vimeo video link.'),
    }),
    button(),
  ],
  preview: preview('secVideo', 'heading'),
});

export const secGallery = defineType({
  name: 'secGallery', title: CUSTOM_SECTION_TITLE.secGallery, type: 'object', description: desc('secGallery'), components: { input: SectionGuideInput }, options: GUIDE_MODAL,
  fields: [
    kicker(), str('heading', 'Heading'),
    defineField({
      name: 'photos', title: 'Photos', type: 'array', options: { layout: 'grid' }, validation: (r) => r.required().min(2),
      description: sizedDescription('gallery', 'Two or more. Drag to reorder.'),
      of: [defineArrayMember({
        type: 'image', options: { hotspot: true }, validation: sizeRule('gallery'),
        fields: [str('caption', 'Caption', { description: 'Optional. Shown under the photo.' }), defineField({ name: 'alt', title: 'Describe the photo', type: 'string', description: 'For screen readers, e.g. "U12 girls celebrating a goal".' })],
      })],
    }),
  ],
  preview: preview('secGallery', 'heading', 'photos.0'),
});

export const secStats = defineType({
  name: 'secStats', title: CUSTOM_SECTION_TITLE.secStats, type: 'object', description: desc('secStats'), components: { input: SectionGuideInput }, options: GUIDE_MODAL,
  fields: [
    kicker(), str('heading', 'Heading'),
    defineField({
      name: 'stats', title: 'Numbers', type: 'array', validation: (r) => r.required().min(2).max(6),
      description: 'Two to six.',
      of: [defineArrayMember({
        type: 'object', name: 'secStat',
        fields: [
          defineField({ name: 'value', title: 'Number', type: 'string', description: 'Short, e.g. "300+", "3" or "12".', validation: (r) => r.required().max(10) }),
          str('label', 'Label', { required: true, description: 'e.g. "Players this season".' }),
        ],
        preview: { select: { title: 'value', subtitle: 'label' } },
      })],
    }),
    panel(),
  ],
  preview: { select: { a: 'stats.0.value', b: 'stats.0.label', heading: 'heading' }, prepare: (s: { a?: string; b?: string; heading?: string }) => ({ title: s.heading || [s.a, s.b].filter(Boolean).join(' ') || CUSTOM_SECTION_TITLE.secStats, subtitle: CUSTOM_SECTION_TITLE.secStats }) },
});

export const secQuote = defineType({
  name: 'secQuote', title: CUSTOM_SECTION_TITLE.secQuote, type: 'object', description: desc('secQuote'), components: { input: SectionGuideInput }, options: GUIDE_MODAL,
  fields: [
    txt('quote', 'Quote', { required: true, rows: 4, description: 'Without quotation marks; they\'re added for you.' }),
    str('name', 'Name', { required: true }),
    str('role', 'Who they are', { description: 'Optional, e.g. "Parent, U11 Club" or "Academy graduate".' }),
    photo('photo', 'Photo', { size: 'quote', description: 'Optional.' }),
    panel(),
  ],
  preview: preview('secQuote', 'name', 'photo'),
});

export const secLogos = defineType({
  name: 'secLogos', title: CUSTOM_SECTION_TITLE.secLogos, type: 'object', description: desc('secLogos'), components: { input: SectionGuideInput }, options: GUIDE_MODAL,
  fields: [
    kicker(), str('heading', 'Heading', { description: 'Optional, e.g. "Our partners".' }),
    defineField({
      name: 'logos', title: 'Logos', type: 'array', validation: (r) => r.required().min(1),
      of: [defineArrayMember({
        type: 'object', name: 'secLogo',
        fields: [photo('logo', 'Logo', { size: 'sponsor', required: true }), str('name', 'Name', { required: true, description: 'Read by screen readers, and shown if the logo can\'t load.' }), siteLink('url', 'Link', 'Optional. Their website.')],
        preview: { select: { title: 'name', media: 'logo' } },
      })],
    }),
  ],
  preview: preview('secLogos', 'heading', 'logos.0.logo'),
});

/** On a program's region tabs only (Added sections on region tabs): which regions show the section. */
const onlyRegions = defineField({
  name: 'regions', title: 'Only on these region tabs', type: 'array', of: [{ type: 'string' }],
  options: { list: REGION_OPTIONS, layout: 'grid' },
  description: 'Leave all unticked to show it on every region tab.',
  hidden: ({ path }: any) => path?.[0] !== 'regionBlocks',
});

export const customSectionTypes = [secImage, secVideoLarge, secPhotoText, secCta, secCards, secFaq, secVideo, secGallery, secStats, secQuote, secLogos];
// Every type gets the region choice (shown only on region tabs).
for (const t of customSectionTypes) (t.fields as unknown[]).push(onlyRegions);

/** A page's Added sections: pick a type from the menu (with a picture of each), fill it in, then place it with Page layout. */
export const addedSections = (name: string, o: { group?: string; title?: string; description?: string } = {}) =>
  defineField({
    name, title: o.title ?? 'Added sections', type: 'array', group: o.group,
    description: o.description ?? 'Extra sections in the club\'s design. Add one, fill it in, then move it into place under Page layout (new ones start at the bottom). Publish to update the website.',
    of: CUSTOM_SECTIONS.map(([type]) => defineArrayMember({ type })),
    options: { insertMenu: { views: [{ name: 'grid', previewImageUrl: (type: string) => `/static/sections/${type}.png` }, { name: 'list' }] } } as object,
  });
