import { defineConfig } from 'astro/config';

import react from '@astrojs/react';
import vercel from '@astrojs/vercel';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Security headers on every response, pages and API alike. The Vercel adapter writes its own routing
// config (.vercel/output/config.json) and ignores vercel.json headers, so they're added to it after
// the build: no framing (clickjacking), no MIME sniffing, a tight referrer and no device permissions.
// The preview site (src/lib/preview.ts: a second Vercel project with SANITY_VISUAL_EDITING=1) renders
// every page when it's opened, and may be framed by the Studio's visual editor, never by anyone else.
const PREVIEW = process.env.SANITY_VISUAL_EDITING === '1';
// The Studio, and Sanity's dashboard (sanity.io), which shows the Studio inside its own frame: browsers
// check every page in the chain, so both must be allowed.
const STUDIO = 'https://utah-athletic.sanity.studio https://www.sanity.io https://sanity.io';
const SECURITY_HEADERS = PREVIEW ? {
  'Content-Security-Policy': `frame-ancestors 'self' ${STUDIO} http://localhost:3333; base-uri 'self'; object-src 'none'`,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'X-Robots-Tag': 'noindex, nofollow',
} : {
  'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};
// Whole sections of the old Wix site (news posts, member profiles, pricing plans) have no page here:
// any address under them goes to the home page. Added to Vercel's routing config with the headers.
const WIX_SECTIONS = [{ src: '^/(?:post|news|profile|member-profiles|pricing-plans|blog)(?:/.*)?$', headers: { Location: '/' }, status: 301 }];
const securityHeaders = {
  name: 'security-headers',
  hooks: {
    'astro:build:done': () => {
      const file = new URL('./.vercel/output/config.json', import.meta.url);
      let config;
      try { config = JSON.parse(readFileSync(file, 'utf8')); } catch { return; } // not a Vercel build
      config.routes = [{ src: '/(.*)', headers: SECURITY_HEADERS, continue: true }, ...WIX_SECTIONS, ...config.routes.filter((r) => !r.headers?.['Content-Security-Policy'] && !WIX_SECTIONS.some((w) => w.src === r.src))];
      writeFileSync(file, JSON.stringify(config, null, 2));
    },
  },
};

export default defineConfig({
  // The live domain: canonical links, link previews, the sitemap and structured data all use it.
  site: process.env.SITE_URL || 'https://utathletic.com',
  trailingSlash: 'always',
  integrations: [react(), securityHeaders],
  // Pages stay static. Only the form and payment routes in src/pages/api/ run on the server.
  // The preview site renders every page when it's opened, so it always shows the latest drafts.
  output: PREVIEW ? 'server' : 'static',
  adapter: vercel(),
  // Same check, done in src/middleware.ts so the Studio can call /api/broadcast/.
  security: { checkOrigin: false },
  // The live site swaps the visual editor's package for an empty stand-in (src/lib/no-visual-editing.js).
  vite: PREVIEW ? {} : { resolve: { alias: [{ find: /^@sanity\/visual-editing(\/react)?$/, replacement: fileURLToPath(new URL('./src/lib/no-visual-editing.js', import.meta.url)) }] } },
  redirects: {
    // Program pages moved from /programs/<key>/ to /<key>/.
    '/programs/academy': '/academy/',
    '/programs/club': '/club/',
    '/programs/rec': '/rec/',
    '/programs/futures': '/futures/',
    // Pages from the old Wix site (utathletic-academy.com), so saved links and search results still land.
    '/apply-to-academy': '/academy/',
    '/tryouts2026': '/tryouts/',
    '/youthregistration': '/rec/',
    '/juniors': '/futures/',
    '/adultregistration': '/adult/recreation/',
    '/upsl-tryouts': '/adult/upsl/',
    '/copaathletic2025': '/events/copa-athletic/',
    '/about': '/contact/',
    '/about-5': '/contact/',
    '/our-team': '/contact/',
    '/1v1series': '/events/',
    '/copy-of-1v1-series': '/events/',
    '/shooting-finishing-series': '/events/',
    '/nephi-winter-camp': '/events/',
    '/open-play': '/events/',
    '/pay-fees-2025': '/',
    '/book-online': '/',
    '/book-mental-session': '/',
  },
});
