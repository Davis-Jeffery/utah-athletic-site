// Stands in for @sanity/visual-editing on the live site (alias in astro.config.mjs), so none of the
// visual editor's code or styles can end up in its files. The preview site uses the real package.
export const enableVisualEditing = () => () => {};
