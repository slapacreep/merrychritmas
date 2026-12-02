'use strict';
// npm test : checks that links are signed, that changed links are refused, that cards are tidied, and that places are guarded.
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

// Every endpoint loads: a typo in one would otherwise only show up on the live site.
['checkout', 'link', 'place', 'keepsake', 'manifest', 'audio'].forEach(n => assert.strictEqual(typeof require('../api/' + n), 'function', n));

// The special place: only small JPEG pictures are kept, and only the buyer's key can change them.
const { newId, validId, editKey, keyMatches, cleanPlace } = require('../lib/places');
const id = newId();
assert.ok(validId(id), 'place ids have the expected shape');
assert.ok(keyMatches(id, editKey(id)), "the buyer's key works");
assert.ok(!keyMatches(id, editKey(newId())), "another card's key does not");
assert.strictEqual(cleanPlace(null), null);
const pic = 'data:image/jpeg;base64,' + Buffer.from('picture').toString('base64');
assert.deepStrictEqual(cleanPlace({ kind: 'video', imgs: [pic, pic, pic, pic], clue: '  Our   corner ' }), { kind: 'video', imgs: [pic, pic, pic], clue: 'Our corner', loc: null });
assert.deepStrictEqual(cleanPlace({ loc: { lat: 51.500712345, lng: -0.124611 } }), { kind: null, imgs: [], clue: '', loc: { lat: 51.50071, lng: -0.12461 } });
assert.throws(() => cleanPlace({ loc: { lat: 99, lng: 0 } }), /location/);
assert.strictEqual(cleanPlace({ kind: null, imgs: [], loc: null }), null);
assert.throws(() => cleanPlace({ kind: 'photo', imgs: ['data:image/svg+xml;base64,AAAA'] }), /could not be read/);
assert.throws(() => cleanPlace({ kind: 'gif', imgs: [pic] }), /could not be read/);

// Something else: the maker's own greeting, which also titles the link.
const own = clean({ occ: 'other', greet: '  Happy  Anniversary ', to: 'Zain', comps: ['x'] });
assert.strictEqual(own.greet, 'Happy Anniversary');
assert.strictEqual(title(own), 'Happy Anniversary, Zain');
assert.strictEqual(clean({ occ: 'other', to: 'Zain', comps: ['x'] }).greet, 'With love');
assert.strictEqual(title(clean({ occ: 'christmas', greet: 'Happy Christmas', to: 'Zain', comps: ['x'] })), 'Happy Christmas, Zain');

const full = clean({ to: 'Zain', from: 'Sam', comps: Array.from({ length: 30 }, (_, i) => 'Compliment number ' + i + ' is a fairly long kind sentence.') });
console.log('All checks passed. A card with 30 kind words makes a link of ' + sign(full).length + ' characters.');
