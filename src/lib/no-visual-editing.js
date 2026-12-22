// Stands in for @sanity/visual-editing (and its /react entry) on the live site (alias in astro.config.mjs),
// so none of the visual editor's code or styles can end up in its files. The preview site uses the real package.
export const enableVisualEditing = () => () => {};
export const useDocuments = () => ({ getDocument: () => { throw new Error('Visual editing is off'); }, mutateDocument: () => {} });
