// /robots.txt: crawl everything except the server routes, and point to the sitemap.
import type { APIRoute } from 'astro';
import { PREVIEW } from '../lib/preview';

// The preview site (src/lib/preview.ts) is kept out of search entirely.
export const GET: APIRoute = ({ site }) =>
  new Response(PREVIEW ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${new URL('/sitemap.xml', site).href}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
