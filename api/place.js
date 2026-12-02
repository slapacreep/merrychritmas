'use strict';
// POST /api/place  { id, key, place }  ->  { ok: true }
// Changes (or removes, with place: null) the photo or video behind a card that was already paid for.
// The link stays the same; it looks for the new picture from then on.
const { keyMatches, cleanPlace, savePlace } = require('../lib/places');
const { httpError } = require('../lib/draft');
const { readJson, send, fail } = require('../lib/http');

module.exports = async function (req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
  try {
    const body = await readJson(req);
    if (!keyMatches(body.id, body.key)) throw httpError(403, "Only the buyer's browser can change this.");
    await savePlace(body.id, cleanPlace(body.place));
    send(res, 200, { ok: true });
  } catch (err) {
    fail(res, err);
  }
};
