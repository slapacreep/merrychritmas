'use strict';
// GET /k/<token>/app.webmanifest  ->  what a phone needs to keep this one card on its Home Screen:
// its name, its own icon, the shade behind it, and that it opens full screen on its own link.
const { verify } = require('../lib/token');
const { title, OCCASIONS } = require('../lib/draft');
const { send } = require('../lib/http');

// The background of each shade, so the app opens on the card's own colour.
const SHADES = {
  deep: '#12291f', forest: '#173a2b', pine: '#1f4a37', berry: '#5a0f28', wine: '#350914',
  midnight: '#0e1a2f', black: '#0b0b0d', blush: '#f6dcdd', mint: '#d6eee1'
};

module.exports = function (req, res) {
  const token = (req.query && req.query.t) || new URL(req.url, 'http://x').searchParams.get('t') || '';
  const card = verify(token);
  if (!card || !Object.prototype.hasOwnProperty.call(OCCASIONS, card.occ)) return send(res, 404, { error: 'Unknown card.' });
  const bg = SHADES[card.theme] || SHADES.deep;
  const start = '/k/' + token;
  res.setHeader('Cache-Control', 'public, max-age=3600');
  send(res, 200, JSON.stringify({
    name: title(card),
    short_name: card.to.slice(0, 12) || 'The Nice List',
    id: start,
    start_url: start,
    scope: start,
    display: 'standalone',
    background_color: bg,
    theme_color: bg,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
    ]
  }), 'application/manifest+json');
};
