'use strict';
// POST /api/checkout  { draft }  ->  { url }  (or { free: true } in test mode)
const { clean, fingerprint, title } = require('../lib/draft');
const { createCheckout } = require('../lib/payments');
const { readJson, origin, send, fail } = require('../lib/http');

module.exports = async function (req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
  try {
    const card = clean((await readJson(req)).draft);
    send(res, 200, await createCheckout({ fingerprint: fingerprint(card), title: title(card), origin: origin(req) }));
  } catch (err) {
    fail(res, err);
  }
};
