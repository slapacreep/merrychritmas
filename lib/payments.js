'use strict';
// THE PAYWALL. Stripe Checkout works out of the box once STRIPE_SECRET_KEY is set.
// To use another provider, replace these two functions and keep what they return.
//
//   createCheckout -> { url }  : the payment page to send the buyer to
//                  -> { free } : only in test mode (ALLOW_FREE=1, no Stripe key)
//   isPaid         -> true when that payment went through for exactly this card
const { httpError } = require('./draft');

const STRIPE = 'https://api.stripe.com/v1';

function stripeKey() {
  return process.env.STRIPE_SECRET_KEY || '';
}
function testMode() {
  return !stripeKey() && process.env.ALLOW_FREE === '1';
}

// Stripe takes form fields, with nested names like line_items[0][quantity].
function form(obj, prefix, out) {
  out = out || [];
  Object.keys(obj).forEach(k => {
    const key = prefix ? prefix + '[' + k + ']' : k;
    const v = obj[k];
    if (v !== null && typeof v === 'object') form(v, key, out);
    else if (v !== undefined) out.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(v)));
  });
  return out.join('&');
}

async function stripe(method, path, body) {
  const res = await fetch(STRIPE + path, {
    method,
    headers: { Authorization: 'Bearer ' + stripeKey(), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body ? form(body) : undefined
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('Stripe error', res.status, json && json.error && json.error.message);
    throw httpError(502, 'The payment page could not be reached. Please try again in a moment.');
  }
  return json;
}

async function createCheckout({ fingerprint, title, origin }) {
  if (testMode()) return { free: true };
  if (!stripeKey()) throw httpError(503, 'Payments are not switched on yet.');
  const item = process.env.STRIPE_PRICE_ID
    ? { price: process.env.STRIPE_PRICE_ID, quantity: 1 }
    : {
        quantity: 1,
        price_data: {
          currency: (process.env.CURRENCY || 'gbp').toLowerCase(),
          unit_amount: parseInt(process.env.PRICE_PENCE || '2000', 10),
          product_data: { name: process.env.PRODUCT_NAME || 'The Nice List keepsake', description: title }
        }
      };
  const session = await stripe('POST', '/checkout/sessions', {
    mode: 'payment',
    line_items: [item],
    success_url: origin + '/?paid={CHECKOUT_SESSION_ID}',
    cancel_url: origin + '/?cancelled=1',
    metadata: { card: fingerprint },
    payment_intent_data: { metadata: { card: fingerprint } }
  });
  return { url: session.url };
}

async function isPaid({ sessionId, fingerprint }) {
  if (testMode()) return true;
  if (!stripeKey() || typeof sessionId !== 'string' || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return false;
  const session = await stripe('GET', '/checkout/sessions/' + encodeURIComponent(sessionId));
  return session.payment_status === 'paid' && session.metadata && session.metadata.card === fingerprint;
}

module.exports = { createCheckout, isPaid };
