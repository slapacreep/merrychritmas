'use strict';
// npm test : checks that links are signed, that changed links are refused, and that cards are tidied.
process.env.LINK_SECRET = process.env.LINK_SECRET || 'test-secret-that-is-long-enough-to-pass-0123456789';
const assert = require('assert');
const { sign, verify } = require('../lib/token');
const { clean, fingerprint, title } = require('../lib/draft');

const card = clean({ occ: 'birthday', to: ' Zain ', from: 'Sam', theme: 'berry', last: "You're my Universe.", comps: ['You are kind.', '', 'You are brave.'] });
assert.deepStrictEqual(card.comps, ['You are kind.', 'You are brave.']);
assert.strictEqual(card.to, 'Zain');
assert.strictEqual(title(card), 'Happy Birthday, Zain');

const token = sign(card);
assert.deepStrictEqual(verify(token), card, 'a signed link opens');
const flipped = token.slice(0, 5) + (token[5] === 'A' ? 'B' : 'A') + token.slice(6);
assert.strictEqual(verify(flipped), null, 'a changed link is refused');
assert.strictEqual(verify(token.slice(0, -3)), null, 'a cut-short link is refused');
assert.strictEqual(verify('nonsense'), null);

assert.strictEqual(clean({ occ: 'halloween', to: 'A', comps: ['x'], theme: 'neon' }).occ, 'christmas');
assert.notStrictEqual(fingerprint(card), fingerprint(Object.assign({}, card, { to: 'Zara' })), 'each card has its own fingerprint');
assert.throws(() => clean({ to: '', comps: ['x'] }), /who the card is for/);
assert.throws(() => clean({ to: 'A', comps: [] }), /kind word/);

const full = clean({ to: 'Zain', from: 'Sam', comps: Array.from({ length: 30 }, (_, i) => 'Compliment number ' + i + ' is a fairly long kind sentence.') });
console.log('All checks passed. A card with 30 kind words makes a link of ' + sign(full).length + ' characters.');
