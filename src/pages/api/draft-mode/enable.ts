// /api/draft-mode/enable/: where the Studio's Presentation tool (visual editor) opens the preview site.
// It checks the one-time secret the Studio adds to the address (Sanity's preview URL secret, read with
// the Viewer token), then starts an 8-hour preview session (src/lib/server/preview.ts) and goes to the
// page the Studio asked for. Only on the preview site (src/lib/preview.ts); a 404 on the live site.
import type { APIRoute } from 'astro';
import { createClient } from '@sanity/client';
import { validatePreviewUrl } from '@sanity/preview-url-secret';
import { PREVIEW } from '../../../lib/preview';
import { env } from '../../../lib/server';
import { PREVIEW_COOKIE, PREVIEW_MAX_AGE, PREVIEW_PARAM, previewToken } from '../../../lib/server/preview';

export const prerender = false;

export const GET: APIRoute = async ({ request, cookies }) => {
  if (!PREVIEW) return new Response('Not found', { status: 404 });
  const client = createClient({ projectId: '03wnsd9x', dataset: 'production', apiVersion: '2025-10-01', useCdn: false, token: env('SANITY_READ_TOKEN') });
  const { isValid, redirectTo = '/' } = await validatePreviewUrl(client, request.url);
  if (!isValid) return new Response('This preview link has expired. Open the page again from the Studio.', { status: 401 });
  const token = previewToken();
  // Inside the Studio's frame the cookie is a third-party cookie: SameSite=None and Partitioned so
  // browsers that allow it keep it; the ?pv= copy covers those that don't.
  cookies.set(PREVIEW_COOKIE, token, { path: '/', httpOnly: true, secure: true, sameSite: 'none', maxAge: PREVIEW_MAX_AGE, partitioned: true });
  const to = new URL(redirectTo.startsWith('/') ? redirectTo : '/', request.url);
  to.searchParams.set(PREVIEW_PARAM, token);
  return new Response(null, { status: 307, headers: { Location: to.pathname + to.search, 'Cache-Control': 'no-store' } });
};
