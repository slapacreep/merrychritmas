// Exchange rates and the dictionary. Both are fetched here, not by the visitor's browser, so those services never see who
// is asking, and an answer is kept at the edge so each is asked for rarely.
import { httpError } from './card.js';

const kept = async (key, seconds, make) => {
  const cache = globalThis.caches && caches.default, req = new Request('https://kept.alwaysyours.io/' + key);
  if (cache) { const hit = await cache.match(req).catch(() => null); if (hit) return hit.json(); }
  const out = await make();
  if (cache) await cache.put(req, new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + seconds } })).catch(() => {});
  return out;
};
// Rates By Exchange Rate API (https://www.exchangerate-api.com), once a day, credited beside the figures.
export const rates = () => kept('rates', 3600, async () => {
  const r = await fetch('https://open.er-api.com/v6/latest/USD').catch(() => null);
  const j = r && r.ok ? await r.json().catch(() => null) : null;
  if (!j || j.result !== 'success' || !j.rates || !(j.rates.GBP > 0)) throw httpError(502, 'The rates could not be fetched.');
  const out = {}; for (const k of Object.keys(j.rates)) if (/^[A-Z]{3}$/.test(k) && j.rates[k] > 0) out[k] = j.rates[k];
  return { rates: out, updated: +j.time_last_update_unix || 0 };
});
// English words from Wiktionary, by way of the Free Dictionary API.
export async function define(word) {
  const w = String(word || '').normalize('NFC').trim().toLowerCase();
  if (!/^[\p{L}][\p{L} '\u2019-]{0,59}$/u.test(w)) throw httpError(400, 'Write one word.');
  return kept('define/' + encodeURIComponent(w), 604800, async () => {
    const r = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(w)).catch(() => null);
    if (r && r.status === 404) throw httpError(404, 'That word was not found.');
    const j = r && r.ok ? await r.json().catch(() => null) : null;
    if (!Array.isArray(j) || !j.length) throw httpError(502, 'The dictionary could not be reached.');
    const by = new Map();
    for (const e of j) for (const m of e.meanings || []) { const l = by.get(m.partOfSpeech) || []; for (const d of m.definitions || []) if (l.length < 4 && d.definition) l.push({ d: String(d.definition).slice(0, 400), ...(d.example ? { e: String(d.example).slice(0, 300) } : {}) }); by.set(m.partOfSpeech, l); }
    const m = [...by].filter(x => x[1].length).slice(0, 5).map(([p, d]) => ({ p: String(p || '').replace(/^./, c => c.toUpperCase()), d }));
    if (!m.length) throw httpError(404, 'That word was not found.');
    return { word: String(j[0].word || w), ph: String(j[0].phonetic || ((j[0].phonetics || []).find(p => p.text) || {}).text || ''), m };
  });
}
