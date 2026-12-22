// Preview mode: the site as the Studio's Presentation tool (visual editor) shows it. A second Vercel
// project builds the same code with SANITY_VISUAL_EDITING=1, which:
//   - renders every page when it's opened (output: 'server' in astro.config.mjs) instead of at build,
//   - reads drafts and adds invisible markers to visible text, so clicking it opens that field in the
//     Studio (src/lib/sanity.ts, stega), and loads the click-to-edit overlay (VisualEditing.astro),
//   - only serves people who opened it from the Studio (src/middleware.ts, /api/draft-mode/enable/),
//   - keeps search engines, analytics and forms out.
// The live site (utathletic.com) never sets the variable, so none of this reaches it.
// Also read in the browser (the overlay imports STUDIO_URL), where there is no `process`.
const env = (k: string) => (import.meta.env?.[k] as string | undefined) ?? (typeof process === 'undefined' ? undefined : process.env[k]);

export const PREVIEW = env('SANITY_VISUAL_EDITING') === '1';
/** The Studio the overlay opens fields in. */
export const STUDIO_URL = 'https://utah-athletic.sanity.studio';
