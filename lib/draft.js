'use strict';
// Checks and tidies a card sent from the browser, so only sensible values are ever signed.
const crypto = require('crypto');

const OCCASIONS = {
  christmas: 'Merry Christmas',
  birthday: 'Happy Birthday',
  hanukkah: 'Happy Hanukkah'
};
const THEMES = ['deep', 'forest', 'pine', 'berry', 'wine', 'midnight', 'black', 'blush', 'mint'];

function text(v, max) {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

// Returns a clean card, or throws with a message the maker can read.
function clean(d) {
  if (!d || typeof d !== 'object') throw httpError(400, 'Your card could not be read. Please try again.');
  const card = {
    occ: OCCASIONS[d.occ] ? d.occ : 'christmas',
    to: text(d.to, 24),
    from: text(d.from, 24),
    theme: THEMES.includes(d.theme) ? d.theme : 'deep',
    last: text(d.last, 40),
    comps: (Array.isArray(d.comps) ? d.comps : []).map(c => text(c, 60)).filter(Boolean).slice(0, 30)
  };
  if (!card.to) throw httpError(400, 'Add who the card is for, then try again.');
  if (!card.comps.length) throw httpError(400, 'Add at least one kind word, then try again.');
  return card;
}

// The same card always gives the same fingerprint; the payment is tied to it.
function fingerprint(card) {
  return crypto.createHash('sha256').update(JSON.stringify(card)).digest('hex');
}

function title(card) {
  return OCCASIONS[card.occ] + ', ' + card.to;
}

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

module.exports = { clean, fingerprint, title, httpError, OCCASIONS };
