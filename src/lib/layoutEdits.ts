// The page-layout changes the on-page section controls make (SectionEditor.jsx, preview site only), as
// plain functions of a page document's draft, so they can be checked without the Studio. `ctx` names the
// page's kind and its layout, Added sections and hide fields (content.ts `edit`).
import { orderOf, type PageKind } from '../../studio/shared/sections';

export type LayoutCtx = { kind: PageKind; order: string; blocks: string; hide: string; defaults?: string[] };
type Doc = Record<string, unknown> & { [k: string]: any };

/** The page's full section order from the draft: saved order, then any section not in it yet. */
export const fullOrder = (ctx: LayoutCtx, doc: Doc) =>
  orderOf(ctx.kind, doc?.[ctx.order]?.length ? doc[ctx.order] : ctx.defaults ?? [], (doc?.[ctx.blocks] ?? []).map((b: { _key: string }) => `block:${b._key}`));

/** The order with a new section's key placed after `after` (else before `before`, else at the end). */
export function orderWithNew(ctx: LayoutCtx, doc: Doc, key: string, after: string | null, before: string | null) {
  const order = fullOrder(ctx, doc).filter((k) => k !== `block:${key}`);
  const i = after && order.includes(after) ? order.indexOf(after) + 1 : before && order.includes(before) ? order.indexOf(before) : order.length;
  order.splice(i, 0, `block:${key}`);
  return order;
}

/** The order with a section moved before the section shown above it (dir -1) or after the one below (1). */
export function orderMoved(ctx: LayoutCtx, doc: Doc, key: string, dir: -1 | 1, neighbour: string | null) {
  const k = `block:${key}`, order = fullOrder(ctx, doc).filter((x) => x !== k);
  const i = neighbour ? order.indexOf(neighbour) : -1;
  order.splice(i < 0 ? (dir < 0 ? 0 : order.length) : dir < 0 ? i : i + 1, 0, k);
  return order;
}

/** The order (and hide list, when it changes) without a removed section. */
export function withoutSection(ctx: LayoutCtx, doc: Doc, key: string) {
  const k = `block:${key}`;
  const hide: string[] = doc?.[ctx.hide] ?? [];
  return { order: fullOrder(ctx, doc).filter((x) => x !== k), hide: hide.includes(k) ? hide.filter((x) => x !== k) : null };
}
