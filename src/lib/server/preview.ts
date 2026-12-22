// Preview sessions (src/lib/preview.ts): a signed expiry time, set by /api/draft-mode/enable/ after the
// Studio proves who it is, and checked by src/middleware.ts on every preview page. Sent as a cookie and,
// for browsers that block cookies inside the Studio's frame (Safari), as ?pv= on the address.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from './index';

export const PREVIEW_COOKIE = 'ua_preview';
export const PREVIEW_PARAM = 'pv';
const HOURS = 8;

const secret = () => env('PREVIEW_SECRET') || env('SANITY_READ_TOKEN');
const sign = (exp: string) => createHmac('sha256', secret()).update(`preview:${exp}`).digest('base64url');

/** A new session token, good for 8 hours. */
export function previewToken() {
  const exp = String(Date.now() + HOURS * 3600_000);
  return `${exp}.${sign(exp)}`;
}
export const PREVIEW_MAX_AGE = HOURS * 3600;

export function validPreviewToken(token: string | null | undefined) {
  if (!token || !secret()) return false;
  const [exp, sig] = token.split('.');
  if (!exp || !sig || !(Number(exp) > Date.now())) return false;
  const a = Buffer.from(sig), b = Buffer.from(sign(exp));
  return a.length === b.length && timingSafeEqual(a, b);
}
