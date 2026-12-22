// The best size for each place an image shows on the website, from how big it appears there
// (measured on desktop and phone, doubled for sharp phone and Retina screens). Used for each image
// field's description, the too-small warning on upload, and the Image sizes table on Start here.
// If a component changes how big an image shows, update its entry here.

export type Shape = 'landscape' | 'portrait' | 'square' | 'any';
export type ImageSize = {
  /** Where it shows, for the Start here table. */
  where: string;
  /** Best size in pixels, [width, height]. */
  best: [number, number];
  /** Smaller than this (after the editor's crop) gets a warning. */
  min: [number, number];
  shape: Shape;
  /** A logo or crest: transparent PNG or SVG; no blurry warning for SVGs. */
  logo?: boolean;
  /** Extra advice after the size, e.g. where to put the hotspot. */
  tip?: string;
};

const HOTSPOT = 'Set the hotspot on the subject: it\'s cropped differently on phones.';

export const IMAGE_SIZES = {
  hero: { where: 'Page heroes: programs, adult leagues, tournament background', best: [2400, 1600], min: [2000, 1000], shape: 'landscape', tip: 'Full width on computers, a tall crop on phones. ' + HOTSPOT },
  section: { where: 'Program and adult league section photos (Who it\'s for, Core, Join)', best: [1600, 1067], min: [1200, 600], shape: 'landscape', tip: HOTSPOT },
  pillar: { where: 'Development model pop-up photos', best: [1600, 1067], min: [1200, 600], shape: 'landscape', tip: HOTSPOT },
  collage: { where: 'Home page collage', best: [2400, 1600], min: [1600, 1000], shape: 'any', tip: 'Tiles are tall, square and wide, and the phone version fills the screen, so use large photos. ' + HOTSPOT },
  video: { where: 'Inside Utah Athletic video thumbnails', best: [1280, 720], min: [960, 540], shape: 'landscape', tip: 'Shown at 16:9, like a YouTube thumbnail.' },
  reel: { where: 'Events page highlight reel and tournament highlights', best: [1200, 1500], min: [800, 1000], shape: 'portrait', tip: 'Shown as tall 4:5 cards. ' + HOTSPOT },
  eventCard: { where: 'Tournament card logo (Events page and home)', best: [1600, 1000], min: [900, 560], shape: 'landscape', tip: 'Fills the top of the card edge to edge at 16:10. Keep the logo away from the edges.' },
  eventPageLogo: { where: 'Tournament page logo (top of its page)', best: [1600, 800], min: [800, 300], shape: 'any', logo: true, tip: 'Trimmed close to the logo, no empty border.' },
  sessionLogo: { where: 'Tournament running logo (its card on the event page)', best: [1280, 720], min: [800, 450], shape: 'landscape', tip: 'Shown at 16:9.' },
  eventAbout: { where: 'Tournament page About photo', best: [1600, 1200], min: [1200, 900], shape: 'landscape', tip: 'Shown at 4:3. ' + HOTSPOT },
  sponsor: { where: 'Sponsor logos', best: [600, 300], min: [300, 100], shape: 'any', logo: true, tip: 'On a transparent or dark background.' },
  league: { where: 'League and competition logos', best: [300, 300], min: [150, 150], shape: 'any', logo: true, tip: 'Shown about 72 px tall.' },
  headshot: { where: 'Staff headshots', best: [800, 1000], min: [600, 750], shape: 'portrait', tip: 'Shown as a 4:5 portrait, larger in the profile pop-up. Set the hotspot on their face.' },
  crest: { where: 'Club crests (Network page and home pathway)', best: [600, 600], min: [300, 300], shape: 'square', logo: true, tip: 'Shown in a circle, so keep the crest centered with a little space around it.' },
  networkPhoto: { where: 'Network page club photo', best: [1600, 1100], min: [1200, 800], shape: 'landscape', tip: HOTSPOT },
  // Added sections (shared/customSections.ts).
  largePhoto: { where: 'Added sections: Large photo, and the Large video\'s first frame', best: [2800, 1600], min: [2000, 860], shape: 'landscape', tip: 'Spans the whole page width. ' + HOTSPOT },
  photoText: { where: 'Added section: Photo and text', best: [1600, 1200], min: [1000, 700], shape: 'landscape', tip: 'Shown at 4:3 beside the text, full width on phones. ' + HOTSPOT },
  banner: { where: 'Added section: Call to action banner background', best: [2400, 1000], min: [1600, 600], shape: 'landscape', tip: 'A wide, short strip behind the heading, shown darkened. ' + HOTSPOT },
  card: { where: 'Added section: Cards', best: [1200, 800], min: [800, 500], shape: 'landscape', tip: 'Shown at 3:2 at the top of each card. ' + HOTSPOT },
  gallery: { where: 'Added section: Photo gallery', best: [1600, 1200], min: [1000, 750], shape: 'any', tip: 'Shown as 4:3 tiles, so very tall or very wide photos are cropped. ' + HOTSPOT },
  quote: { where: 'Added section: Quote (photo of the person)', best: [400, 400], min: [200, 200], shape: 'square', tip: 'Shown in a small circle. Set the hotspot on their face.' },
  share: { where: 'Share images (link previews in texts and on Facebook)', best: [1200, 630], min: [1200, 630], shape: 'landscape', tip: 'Cropped to 1200 × 630 around the hotspot.' },
  siteLogo: { where: 'Site logo (header and emails)', best: [800, 400], min: [400, 100], shape: 'any', logo: true, tip: 'The light version, with a transparent background.' },
  favicon: { where: 'Browser and home-screen icon', best: [512, 512], min: [512, 512], shape: 'square', tip: 'Solid background: iPhones show transparent areas as black.' },
} satisfies Record<string, ImageSize>;

export type ImageSizeKey = keyof typeof IMAGE_SIZES;

const SHAPE_WORD: Record<Shape, string> = { landscape: 'landscape', portrait: 'portrait', square: 'square', any: '' };

/** "Best size: 2400 × 1600 px or larger, landscape. Under 2000 × 1000 may look blurry." */
export function sizeLine(k: ImageSizeKey) {
  const s: ImageSize = IMAGE_SIZES[k];
  const shape = SHAPE_WORD[s.shape] ? `, ${SHAPE_WORD[s.shape]}` : '';
  const kind = s.logo ? ' PNG or SVG with a transparent background.' : '';
  return `Best size: ${s.best[0]} × ${s.best[1]} px or larger${shape}.${kind} ${s.tip ?? ''}`.trim();
}

type ImageValue = { asset?: { _ref?: string }; crop?: { top?: number; bottom?: number; left?: number; right?: number } } | undefined;

/** A warning when the uploaded image (after the editor's crop) is smaller than the place needs, or the wrong shape. */
export function sizeWarning(k: ImageSizeKey, v: ImageValue): true | string {
  const m = v?.asset?._ref?.match(/^image-[a-f0-9]+-(\d+)x(\d+)-(\w+)$/);
  if (!m) return true;
  const s: ImageSize = IMAGE_SIZES[k];
  if (m[3] === 'svg') return true; // vector, sharp at any size
  const c = v?.crop ?? {};
  const w = Math.round(Number(m[1]) * (1 - (c.left ?? 0) - (c.right ?? 0)));
  const h = Math.round(Number(m[2]) * (1 - (c.top ?? 0) - (c.bottom ?? 0)));
  const notes: string[] = [];
  if (w < s.min[0] || h < s.min[1]) notes.push(`This image is ${w} × ${h} px, so it may look blurry here. ${s.best[0]} × ${s.best[1]} or larger is best.`);
  const ratio = w / h;
  if (s.shape === 'landscape' && ratio < 1) notes.push('This is a portrait (tall) image; this spot is wide, so most of it will be cropped off. A landscape photo works better.');
  if (s.shape === 'portrait' && ratio > 1.05) notes.push('This is a landscape (wide) image; this spot is tall, so the sides will be cropped off. A portrait photo works better.');
  if (s.shape === 'square' && (ratio > 1.25 || ratio < 0.8)) notes.push('This spot is square, so a square image works best.');
  return notes.length ? notes.join(' ') : true;
}
