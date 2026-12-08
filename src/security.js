// Security headers for every response: defence in depth around the card's privacy.
// The same rules are in public/_headers for files Cloudflare serves without running this Worker;
// npm test checks the two match.
//
// The Content-Security-Policy is the important one: even if something unexpected ran in the page,
// it could only talk to this site (and Meta's Pixel, which only loads on the shop after consent),
// so a card's words, place or photos could not be sent anywhere else.
export const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://connect.facebook.net",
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
  "form-action 'self'"
].join('; ');

export const HEADERS = {
  'Content-Security-Policy': CSP,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(self), geolocation=(self), microphone=(self), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains'
};

export function secure(response) {
  const r = new Response(response.body, response);
  for (const [k, v] of Object.entries(HEADERS)) if (!r.headers.has(k)) r.headers.set(k, v);
  return r;
}
