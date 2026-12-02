'use strict';
// The maker's own audio for a card, kept under the card's id.
//   POST   /api/audio?id=..&key=..   body: the audio file itself (up to 4 MB)  ->  { ok: true }
//   DELETE /api/audio?id=..&key=..                                             ->  { ok: true }
//   GET    /api/audio?id=..          ->  the audio itself
// Only the buyer's browser holds the key that changes it.
const fs = require('fs');
const { keyMatches, saveAudio, findAudio, MAX_AUDIO } = require('../lib/places');
const { httpError } = require('../lib/draft');
const { send, fail } = require('../lib/http');

async function readRaw(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_AUDIO) throw httpError(413, 'That file is over 4 MB. Try a shorter clip.');
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

module.exports = async function (req, res) {
  try {
    const q = new URL(req.url, 'http://x').searchParams;
    const id = (req.query && req.query.id) || q.get('id');
    const key = (req.query && req.query.key) || q.get('key');
    if (req.method === 'GET') {
      const found = await findAudio(id);
      if (!found) return send(res, 404, { error: 'No audio.' });
      res.setHeader('Cache-Control', 'public, max-age=60');
      // Served from this site's own address, so the card (and a phone keeping it offline) never depends on another one.
      if (found.url) {
        const r = await fetch(found.url + '?v=' + Date.now(), { cache: 'no-store' });
        if (!r.ok) return send(res, 404, { error: 'No audio.' });
        res.statusCode = 200;
        res.setHeader('Content-Type', found.type || r.headers.get('content-type') || 'audio/mpeg');
        return res.end(Buffer.from(await r.arrayBuffer()));
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', found.type);
      return fs.createReadStream(found.file).pipe(res);
    }
    if (req.method !== 'POST' && req.method !== 'DELETE') return send(res, 405, { error: 'Use POST or DELETE.' });
    if (!keyMatches(id, key)) throw httpError(403, "Only the buyer's browser can change this.");
    if (req.method === 'DELETE') { await saveAudio(id, null); return send(res, 200, { ok: true }); }
    const buf = await readRaw(req);
    if (!buf.length) throw httpError(400, 'That file is empty.');
    await saveAudio(id, buf, req.headers['content-type']);
    send(res, 200, { ok: true });
  } catch (err) {
    fail(res, err);
  }
};
