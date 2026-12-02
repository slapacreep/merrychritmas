'use strict';
// POST /api/link  { draft, session_id, place }  ->  { url, title, from, placeId, placeKey }
// Gives back the card's own link, but only once its payment has gone through.
// Every link gets a place id, so a photo or video can be added or changed later without a new link.
const { clean, fingerprint, title, httpError } = require('../lib/draft');
const { isPaid } = require('../lib/payments');
const { sign } = require('../lib/token');
const { readJson, origin, send, fail } = require('../lib/http');
const { newId, editKey, cleanPlace, savePlace } = require('../lib/places');

module.exports = async function (req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
  try {
    const body = await readJson(req);
    const card = clean(body.draft);
    if (!(await isPaid({ sessionId: body.session_id, fingerprint: fingerprint(card) }))) {
      throw httpError(402, 'We could not confirm the payment for this card. If you were charged, reply to your receipt and we will sort it out.');
    }
    const place = cleanPlace(body.place);
    const placeId = newId();
    if (place) await savePlace(placeId, place);
    send(res, 200, {
      url: origin(req) + '/k/' + sign(Object.assign({}, card, { p: placeId })),
      title: title(card), from: card.from, placeId, placeKey: editKey(placeId)
    });
  } catch (err) {
    fail(res, err);
  }
};
