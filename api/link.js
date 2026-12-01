'use strict';
// POST /api/link  { draft, session_id }  ->  { url, title, from }
// Gives back the card's own link, but only once its payment has gone through.
const { clean, fingerprint, title, httpError } = require('../lib/draft');
const { isPaid } = require('../lib/payments');
const { sign } = require('../lib/token');
const { readJson, origin, send, fail } = require('../lib/http');

module.exports = async function (req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
  try {
    const body = await readJson(req);
    const card = clean(body.draft);
    if (!(await isPaid({ sessionId: body.session_id, fingerprint: fingerprint(card) }))) {
      throw httpError(402, 'We could not confirm the payment for this card. If you were charged, reply to your receipt and we will sort it out.');
    }
    send(res, 200, { url: origin(req) + '/k/' + sign(card), title: title(card), from: card.from });
  } catch (err) {
    fail(res, err);
  }
};
