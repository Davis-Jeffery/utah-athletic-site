// Trims spaces and line breaks from the ends of text, like String.trim(), except U+FEFF. The visual
// editor's invisible markers (src/lib/sanity.ts, preview site only) end in that character, and trim()
// counts it as a space, so trimming text from Sanity with it cuts the marker and the text stops being
// clickable. Published text has no markers, so on the live site this does exactly what trim() does.
const ENDS = /^[^\S﻿]+|[^\S﻿]+$/g;
export function tidy(s: string): string;
export function tidy(s: string | undefined | null): string | undefined;
export function tidy(s: string | undefined | null) {
  return s == null ? undefined : s.replace(ENDS, '');
}
/** Spaces only (not U+FEFF), for collapsing or tidying runs of spaces inside text. */
export const SPACE = '[^\\S\\uFEFF]';
