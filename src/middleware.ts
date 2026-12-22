// Blocks POSTs (and other writes) to the server routes from other websites, like Astro's built-in
// security.checkOrigin, which is switched off in astro.config.mjs because it can't make exceptions.
// The exceptions: the Studio sends group emails through /api/broadcast/ and removes or moves Futures
// players through /api/futures/remove/ and /api/futures/move/ from its own address.
// Stripe's webhook sends no Origin header, so it passes, as it did before.
import { defineMiddleware } from 'astro:middleware';
import { STUDIO_ORIGINS } from './lib/server/origins';
import { PREVIEW } from './lib/preview';
import { PREVIEW_COOKIE, PREVIEW_PARAM, validPreviewToken } from './lib/server/preview';

const SAFE = ['GET', 'HEAD', 'OPTIONS'];
const STUDIO_ROUTES = ['/api/broadcast/', '/api/futures/remove/', '/api/futures/move/', '/api/submissions/assigned/'];

// The preview site (src/lib/preview.ts) shows drafts, so it only serves people who opened it from the
// Studio: a valid preview session (cookie, or ?pv= where the Studio's frame blocks cookies). Its forms
// and payment routes are switched off, so nothing typed into a preview is saved or charged.
const NOT_FROM_STUDIO = `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Preview</title>
<body style="font:16px/1.6 system-ui,sans-serif;background:#111318;color:#e9e9ed;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px">
<div style="max-width:460px"><h1 style="font-size:22px">This is the Utah Athletic preview site</h1>
<p>It shows unpublished changes, so it opens only from the Studio: open <a style="color:#78b7b3" href="https://utah-athletic.sanity.studio/presentation">Visual editor</a> in the Studio. The public site is <a style="color:#78b7b3" href="https://utathletic.com">utathletic.com</a>.</p></div>
<script>
// Inside the Studio, a browser that blocks the session cookie may reload a page without the session on its
// address (e.g. the Studio's reload button). The session from earlier in this tab is kept for that.
try { var pv = sessionStorage.getItem('ua_pv'), u = new URL(location.href); if (pv && !u.searchParams.has('pv')) { u.searchParams.set('pv', pv); location.replace(u.href); } } catch (e) {}
</script>`;

function previewGate(request: Request, url: URL, token: string | undefined) {
  // The draft-mode routes start sessions; /_image (optimized photos) and other /_ files hold nothing private.
  if (url.pathname.startsWith('/api/draft-mode/') || url.pathname.startsWith('/_')) return null;
  if (url.pathname.startsWith('/api/')) return new Response('Forms are switched off on the preview site.', { status: 403 });
  if (validPreviewToken(token) || validPreviewToken(url.searchParams.get(PREVIEW_PARAM))) return null;
  return new Response(NOT_FROM_STUDIO, { status: 401, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

export const onRequest = defineMiddleware((context, next) => {
  const { request, url, isPrerendered } = context;
  if (PREVIEW && !isPrerendered) {
    const blocked = previewGate(request, url, context.cookies.get(PREVIEW_COOKIE)?.value);
    if (blocked) return blocked;
  }
  if (isPrerendered || SAFE.includes(request.method)) return next();
  const origin = request.headers.get('origin');
  const site = request.headers.get('sec-fetch-site');
  const crossSite = site ? !['same-origin', 'none'].includes(site) : !!origin && origin !== url.origin;
  if (crossSite && !(STUDIO_ROUTES.includes(url.pathname) && origin && STUDIO_ORIGINS.includes(origin))) {
    return new Response(`Cross-site ${request.method} requests are forbidden`, { status: 403 });
  }
  return next();
});
