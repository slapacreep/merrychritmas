'use strict';
// A card travels inside its own link, compressed and signed, so no database is needed.
// Only the server knows LINK_SECRET, so only a paid-for card can produce a link that opens.
const crypto = require('crypto');
const zlib = require('zlib');

function secret() {
  const s = process.env.LINK_SECRET;
  if (!s || s.length < 32) throw new Error('LINK_SECRET must be set to a random string of at least 32 characters.');
  return s;
}
const toB64u = buf => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = str => Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
const mac = payload => toB64u(crypto.createHmac('sha256', secret()).update(payload).digest()).slice(0, 27);

function sign(card) {
  const payload = toB64u(zlib.deflateRawSync(Buffer.from(JSON.stringify(card)), { level: 9 }));
  return payload + '.' + mac(payload);
}

// Returns the card, or null for a link that was changed, cut short or never signed.
function verify(token) {
  if (typeof token !== 'string' || token.length > 12000) return null;
  const dot = token.lastIndexOf('.');
  if (dot < 1) return null;
  const payload = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  const want = Buffer.from(mac(payload));
  if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) return null;
  try {
    return JSON.parse(zlib.inflateRawSync(fromB64u(payload)).toString('utf8'));
  } catch (err) {
    return null;
  }
}

module.exports = { sign, verify };
