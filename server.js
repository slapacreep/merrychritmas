'use strict';
// Run it on your own computer:  ALLOW_FREE=1 LINK_SECRET=<32+ random characters> node server.js
// Then open http://localhost:3000. With ALLOW_FREE=1 and no Stripe key, payment is skipped.
const http = require('http');
const fs = require('fs');
const path = require('path');

const routes = {
  '/api/checkout': require('./api/checkout'),
  '/api/link': require('./api/link'),
  '/api/place': require('./api/place'),
  '/api/audio': require('./api/audio')
};
const keepsake = require('./api/keepsake');
const manifest = require('./api/manifest');
const TYPES = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain', '.js': 'text/javascript; charset=utf-8' };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (routes[url.pathname]) return routes[url.pathname](req, res);
  const app = url.pathname.match(/^\/k\/([^/]+)\/app\.webmanifest$/);
  if (app) { req.query = { t: decodeURIComponent(app[1]) }; return manifest(req, res); }
  if (url.pathname.startsWith('/k/')) {
    req.query = { t: decodeURIComponent(url.pathname.slice(3)) };
    return keepsake(req, res);
  }
  const file = path.join(__dirname, 'public', url.pathname === '/' ? 'index.html' : path.normalize(url.pathname).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(path.join(__dirname, 'public'))) { res.statusCode = 403; return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.statusCode = 404; return res.end('Not found'); }
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.end(data);
  });
}).listen(process.env.PORT || 3000, () => console.log('The Nice List is running on http://localhost:' + (process.env.PORT || 3000)));
