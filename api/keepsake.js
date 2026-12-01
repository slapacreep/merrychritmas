'use strict';
// GET /k/<token>  ->  the card itself, with its title in the link preview.
const fs = require('fs');
const path = require('path');
const { verify } = require('../lib/token');
const { title, OCCASIONS } = require('../lib/draft');
const { origin, send } = require('../lib/http');

let template = null;
function page() {
  if (!template) {
    // The home page's own description and preview tags make way for the card's.
    template = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8')
      .replace(/\n?<meta (name="description"|property="og:[a-z:]+")[^>]*>/g, '');
  }
  return template;
}
const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function notFound() {
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>This card could not be opened</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#12291f;color:#f6ecd2;' +
    'font-family:Georgia,serif;text-align:center;padding:24px}h1{font-weight:500;font-style:italic;font-size:2rem;margin:0 0 12px}p{font-family:system-ui,sans-serif;opacity:.85;max-width:30ch;margin:0 auto}</style>' +
    '</head><body><div><h1>This card could not be opened</h1><p>The link may have been cut short when it was copied. Ask the sender to send it again.</p></div></body></html>';
}

module.exports = function (req, res) {
  const token = (req.query && req.query.t) || new URL(req.url, 'http://x').searchParams.get('t') || '';
  const card = verify(token);
  if (!card || !OCCASIONS[card.occ]) return send(res, 404, notFound(), 'text/html; charset=utf-8');
  const site = origin(req);
  const heading = title(card);
  const desc = card.from ? 'With love from ' + card.from + '. Open it to see what is inside.' : 'Open it to see what is inside.';
  const meta = [
    '<title>' + attr(heading) + '</title>',
    '<meta name="description" content="' + attr(desc) + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:title" content="' + attr(heading) + '">',
    '<meta property="og:description" content="' + attr(desc) + '">',
    '<meta property="og:url" content="' + attr(site + '/k/' + token) + '">',
    '<meta property="og:image" content="' + attr(site + '/preview-' + card.occ + '.png') + '">',
    '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="robots" content="noindex">'
  ].join('\n');
  // The card's settings go in before the page's own script, which then opens straight onto it.
  const baked = '<script>window.NL_BAKED = ' + JSON.stringify(card).replace(/</g, '\\u003c') + ';</script>\n';
  const html = page()
    .replace(/<title>[^<]*<\/title>/, meta)
    .replace('<script id="nl-main">', baked + '<script id="nl-main">');
  res.setHeader('Cache-Control', 'public, max-age=300');
  send(res, 200, html, 'text/html; charset=utf-8');
};
