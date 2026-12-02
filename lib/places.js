'use strict';
// The optional special place: one to three small pictures the camera looks for before the lights appear.
// They are too large to travel inside the link, so each card's pictures are stored under a random id.
// On Vercel they go to Vercel Blob (set BLOB_READ_WRITE_TOKEN); on your own computer, to a .data folder.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { httpError } = require('./draft');

const MAX_PICTURE = 300 * 1024; // characters of one picture's data URL
const LOCAL = path.join(__dirname, '..', '.data', 'places');

function newId() {
  return crypto.randomBytes(12).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
}
function validId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{16}$/.test(id);
}

// Only the buyer's browser holds this key, so only they can change the picture behind their link.
function editKey(id) {
  const s = process.env.LINK_SECRET;
  if (!s || s.length < 32) throw new Error('LINK_SECRET must be set to a random string of at least 32 characters.');
  return crypto.createHmac('sha256', s).update('place:' + id).digest('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 32);
}
function keyMatches(id, key) {
  if (!validId(id) || typeof key !== 'string') return false;
  const a = Buffer.from(key), b = Buffer.from(editKey(id));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Returns a tidy place, or null for none. Throws with a message the maker can read.
// A place has a location (lights appear as they get close), pictures of the exact spot, or both.
function cleanPlace(p) {
  if (p == null) return null;
  if (typeof p !== 'object') throw httpError(400, 'The special place could not be read. Please try again.');
  let imgs = Array.isArray(p.imgs) ? p.imgs.slice(0, 3) : [];
  if (!imgs.every(u => typeof u === 'string' && u.length <= MAX_PICTURE && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u))) {
    throw httpError(400, 'The photo or video could not be read. Please try another.');
  }
  const kind = p.kind === 'photo' || p.kind === 'video' ? p.kind : null;
  if (imgs.length && !kind) throw httpError(400, 'The photo or video could not be read. Please try another.');
  if (!kind) imgs = [];
  let loc = null;
  if (p.loc != null) {
    const lat = Number(p.loc.lat), lng = Number(p.loc.lng);
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw httpError(400, 'The location could not be read.');
    loc = { lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 };
  }
  if (!imgs.length && !loc) return null;
  const clue = typeof p.clue === 'string' ? p.clue.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  return { kind, imgs, clue, loc };
}

const usingBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;
const blobPath = id => 'places/' + id + '.json';

async function savePlace(id, place) {
  if (!validId(id)) throw httpError(400, 'Unknown card.');
  if (usingBlob()) {
    const { put, del } = require('@vercel/blob');
    if (!place) return del(blobPath(id)).catch(() => {});
    await put(blobPath(id), JSON.stringify(place), {
      access: 'public', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60
    });
    return;
  }
  fs.mkdirSync(LOCAL, { recursive: true });
  const file = path.join(LOCAL, id + '.json');
  if (!place) return fs.promises.rm(file, { force: true });
  await fs.promises.writeFile(file, JSON.stringify(place));
}

// The card's place, or null when it has none.
async function loadPlace(id) {
  if (!validId(id)) return null;
  try {
    if (usingBlob()) {
      const { head } = require('@vercel/blob');
      const meta = await head(blobPath(id));
      const r = await fetch(meta.url + '?v=' + Date.now(), { cache: 'no-store' });
      return r.ok ? cleanPlace(await r.json()) : null;
    }
    return cleanPlace(JSON.parse(await fs.promises.readFile(path.join(LOCAL, id + '.json'), 'utf8')));
  } catch (err) {
    return null;
  }
}

// The maker's own audio (a song or voice note), kept beside the place under the same id.
const MAX_AUDIO = 4 * 1024 * 1024;
const AUDIO_TYPES = /^(audio\/(mpeg|mp3|mp4|x-m4a|m4a|aac|wav|x-wav|wave|ogg|webm|flac|x-flac)|video\/mp4|application\/octet-stream)$/;
const audioPath = id => 'audio/' + id;
const LOCAL_AUDIO = path.join(__dirname, '..', '.data', 'audio');

async function saveAudio(id, buf, type) {
  if (!validId(id)) throw httpError(400, 'Unknown card.');
  if (buf && buf.length > MAX_AUDIO) throw httpError(413, 'That file is over 4 MB. Try a shorter clip.');
  if (buf && !AUDIO_TYPES.test(String(type || '').split(';')[0].trim())) throw httpError(415, 'That file is not audio. Try an MP3 or M4A.');
  if (usingBlob()) {
    const { put, del } = require('@vercel/blob');
    if (!buf) return del(audioPath(id)).catch(() => {});
    await put(audioPath(id), buf, { access: 'public', contentType: type, addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 });
    return;
  }
  fs.mkdirSync(LOCAL_AUDIO, { recursive: true });
  const file = path.join(LOCAL_AUDIO, id);
  if (!buf) { await fs.promises.rm(file, { force: true }); return fs.promises.rm(file + '.type', { force: true }); }
  await fs.promises.writeFile(file, buf);
  await fs.promises.writeFile(file + '.type', String(type));
}

// Where the card's audio can be fetched from: a Blob address, or the local file. Null when it has none.
async function findAudio(id) {
  if (!validId(id)) return null;
  try {
    if (usingBlob()) {
      const { head } = require('@vercel/blob');
      const meta = await head(audioPath(id));
      return { url: meta.url, type: meta.contentType };
    }
    const file = path.join(LOCAL_AUDIO, id);
    await fs.promises.access(file);
    return { file, type: (await fs.promises.readFile(file + '.type', 'utf8').catch(() => 'audio/mpeg')) };
  } catch (err) {
    return null;
  }
}

module.exports = { newId, validId, editKey, keyMatches, cleanPlace, savePlace, loadPlace, saveAudio, findAudio, MAX_AUDIO };
