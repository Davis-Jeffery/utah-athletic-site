// Wraps the whole Studio to add a few style touches Sanity has no setting for.
// The Added sections menu (schemaTypes/customSections.ts) shows a picture of each section type, but
// Sanity draws its tiles at about 118 px, too small to tell the types apart. This makes that one grid's
// tiles about 260 px and up (2 or 3 to a row), found by its pictures (/static/sections/), so no other
// menu changes. If a Sanity update renames the grid, the menu simply falls back to its usual size.
import type { LayoutProps } from 'sanity';

const CSS = `
[data-ui="Grid"]:has(img[src*="/static/sections/"]) {
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)) !important;
  gap: 12px !important;
  padding: 4px;
}
`;

export function StudioLayout(props: LayoutProps) {
  return (
    <>
      <style>{CSS}</style>
      {props.renderDefault(props)}
    </>
  );
}
