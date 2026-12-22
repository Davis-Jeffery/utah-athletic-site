// Added sections: ready-made section types editors can add to a page (Studio > the page > Added
// sections) and place anywhere in its Page layout. Shared by the Studio (schemaTypes/customSections.ts,
// the Page layout list) and the site (src/components/CustomSection.jsx draws each type).
// Type names are saved in Sanity: rename a title freely, never a name.

export const CUSTOM_SECTIONS = [
  ['secImage', 'Large photo', 'One big photo across the whole section, with an optional heading and caption.'],
  ['secVideoLarge', 'Large video', 'One big video across the whole section: a YouTube or Vimeo link, or an uploaded clip that can play silently on a loop.'],
  ['secPhotoText', 'Photo and text', 'A heading, a paragraph and a button beside a photo. For announcements, camps or an "about" blurb. For one big photo on its own, use Large photo.'],
  ['secCta', 'Call to action banner', 'A bold banner with a heading and a button, on a club photo. "Registration opens March 1".'],
  ['secCards', 'Cards', 'Two to four cards side by side, each with a photo, text and a link. Camps, clinics, partner programs.'],
  ['secFaq', 'Questions', 'Questions and answers that open when clicked.'],
  ['secVideo', 'Video with text', 'A YouTube or Vimeo video beside a heading and text. For one big video on its own, use Large video.'],
  ['secGallery', 'Photo gallery', 'A grid of photos with optional captions.'],
  ['secStats', 'Stats', 'Big numbers in a row, e.g. "300+ players".'],
  ['secQuote', 'Quote', 'A quote from a parent, player or coach.'],
  ['secLogos', 'Logo strip', 'Sponsor or partner logos in a row, each optionally linked.'],
] as const;

export type CustomSectionType = (typeof CUSTOM_SECTIONS)[number][0];
export const CUSTOM_SECTION_TITLE = Object.fromEntries(CUSTOM_SECTIONS.map(([t, title]) => [t, title])) as Record<CustomSectionType, string>;

/** An added section's key in a page's layout and hide lists: "block:<its _key>". */
export const blockKey = (key: string) => `block:${key}`;
export const isBlockKey = (k: string) => k.startsWith('block:');

/** The fields numbered on each type's reference picture in the Studio (studio/static/sections/guide/<type>.png,
 *  made from the site's markup: CustomSection.jsx marks each part with data-field) and listed beside it, in
 *  this order. Remake the pictures after changing a type's look or this list. */
export const GUIDE_FIELDS: Record<CustomSectionType, string[]> = {
  secImage: ['kicker', 'heading', 'headingAccent', 'photo', 'caption', 'button'],
  secVideoLarge: ['kicker', 'heading', 'headingAccent', 'url', 'caption', 'button'],
  secPhotoText: ['kicker', 'heading', 'headingAccent', 'body', 'button', 'photo'],
  secCta: ['kicker', 'heading', 'headingAccent', 'body', 'button', 'secondButton', 'photo'],
  secCards: ['kicker', 'heading', 'intro', 'cards'],
  secFaq: ['kicker', 'heading', 'items'],
  secVideo: ['kicker', 'heading', 'body', 'url', 'button'],
  secGallery: ['kicker', 'heading', 'photos'],
  secStats: ['kicker', 'heading', 'stats'],
  secQuote: ['quote', 'name', 'role', 'photo'],
  secLogos: ['kicker', 'heading', 'logos'],
};
