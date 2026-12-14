// Security headers for every response: defence in depth around the card's privacy.
// The same rules are in public/_headers for files Cloudflare serves without running this Worker;
// npm test checks the two match.
//
// The Content-Security-Policy is the important one: even if something unexpected ran in the page,
// it could only talk to this site (and Meta's Pixel, which only loads on the shop after consent),
// so a card's words, place or photos could not be sent anywhere else.
// Scripts: only files from this site (and Meta's Pixel), and the page's own inline scripts, each named by its SHA-256
// fingerprint (src/csp-hashes.js, written by the build). Browsers that understand fingerprints ignore 'unsafe-inline',
// which stays only so that very old browsers still work; in every current browser an injected script cannot run.
import { SCRIPT_HASHES } from './csp-hashes.js';
const scriptSrc = extra => "script-src 'self' " + SCRIPT_HASHES.concat(extra || []).join(' ') + " 'unsafe-inline' https://connect.facebook.net";
const rest = [
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://www.facebook.com",
  "font-src 'self' data:",
  "media-src 'self' data: blob: mediastream:",
  "connect-src 'self' data: blob: https://www.facebook.com https://connect.facebook.net",
  "worker-src 'self' blob: data:",
  "manifest-src 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "upgrade-insecure-requests"
];
export const CSP = ["default-src 'self'", scriptSrc()].concat(rest).join('; ');
// A page that adds a script of its own (the card page adds the public signing keys) lists that script's fingerprint too.
export const cspWith = extra => ["default-src 'self'", scriptSrc(extra)].concat(rest).join('; ');

export const HEADERS = {
  'Content-Security-Policy': CSP,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(self), geolocation=(self), microphone=(self), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  // Other sites cannot load this site's files into their own pages, and old plug-ins get no cross-site rules.
  'Cross-Origin-Resource-Policy': 'same-site',
  'X-Permitted-Cross-Domain-Policies': 'none'
};

export function secure(response) {
  const r = new Response(response.body, response);
  for (const [k, v] of Object.entries(HEADERS)) if (!r.headers.has(k)) r.headers.set(k, v);
  return r;
}
