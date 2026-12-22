// /api/draft-mode/disable/: ends a preview session (src/lib/server/preview.ts). Preview site only.
import type { APIRoute } from 'astro';
import { PREVIEW } from '../../../lib/preview';
import { PREVIEW_COOKIE } from '../../../lib/server/preview';

export const prerender = false;

export const GET: APIRoute = ({ cookies }) => {
  if (!PREVIEW) return new Response('Not found', { status: 404 });
  cookies.delete(PREVIEW_COOKIE, { path: '/' });
  return new Response(null, { status: 307, headers: { Location: '/', 'Cache-Control': 'no-store' } });
};
