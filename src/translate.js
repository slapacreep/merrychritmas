// Translating what the sender wrote, when they turn their card into another language.
// Each line is put through two online translators, and each answer is checked by translating it back again: the
// answer that comes back closest to what was written wins. It is said to be checked when the two translators broadly
// agree and the round trip comes back close. Nothing is kept: the words pass through and are forgotten.
import { httpError } from './card.js';

export const LANGS = ['en', 'ar', 'bn', 'es', 'fr', 'hi', 'id', 'pt', 'ru', 'tr', 'ur', 'zh', 'de', 'fa', 'he', 'it', 'ja', 'ko', 'nl', 'pl', 'sw', 'ta', 'th', 'vi'];
const code = l => (l === 'zh' ? 'zh-CN' : l);
const MAX_LINES = 60, MAX_LINE = 400, MAX_ALL = 9000;

async function google(text, from, to) {
  const u = 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=' + code(from) + '&tl=' + code(to) + '&q=' + encodeURIComponent(text);
  const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!r.ok) throw new Error('google ' + r.status);
  const j = await r.json();
  const out = (Array.isArray(j) && Array.isArray(j[0]) ? j[0] : []).map(s => (Array.isArray(s) ? s[0] : '') || '').join('');
  if (!out) throw new Error('google empty');
  return out;
}
async function memory(text, from, to) {
  const u = 'https://api.mymemory.translated.net/get?langpair=' + code(from) + '|' + code(to) + '&q=' + encodeURIComponent(text);
  const r = await fetch(u);
  if (!r.ok) throw new Error('memory ' + r.status);
  const j = await r.json(), out = j && j.responseData && j.responseData.translatedText;
  if (!out || (j.responseStatus && +j.responseStatus !== 200) || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(out)) throw new Error('memory empty');
  return String(out);
}
// How alike two lines are (0 to 1): words in common, and letter pairs in common, so it works for every script.
export function alike(a, b) {
  const norm = s => String(s || '').toLowerCase().normalize('NFKC').replace(/[\p{P}\p{S}]+/gu, ' ').replace(/\s+/g, ' ').trim();
  a = norm(a); b = norm(b); if (!a || !b) return 0; if (a === b) return 1;
  const words = s => new Set(s.split(' ')), wa = words(a), wb = words(b); let wi = 0; wa.forEach(w => { if (wb.has(w)) wi++; });
  const pairs = s => { const m = new Map(), t = s.replace(/ /g, ''); for (let i = 0; i < t.length - 1; i++) { const p = t.slice(i, i + 2); m.set(p, (m.get(p) || 0) + 1); } return m; };
  const pa = pairs(a), pb = pairs(b); let pi = 0, na = 0, nb = 0; pa.forEach(v => { na += v; }); pb.forEach(v => { nb += v; }); pa.forEach((v, k) => { pi += Math.min(v, pb.get(k) || 0); });
  const wd = (2 * wi) / (wa.size + wb.size), pd = na + nb ? (2 * pi) / (na + nb) : 0;
  return Math.max(0, Math.min(1, 0.4 * wd + 0.6 * pd));
}
async function one(text, from, to) {
  const tries = await Promise.allSettled([google(text, from, to), memory(text, from, to)]);
  const cands = [...new Set(tries.filter(t => t.status === 'fulfilled').map(t => t.value.trim()).filter(Boolean))];
  if (!cands.length) return { t: '', ok: false, checks: 0 };
  // Every answer translated back, by both, and compared with what was written.
  const scored = await Promise.all(cands.map(async c => {
    const back = await Promise.allSettled([google(c, to, from), memory(c, to, from)]);
    const s = back.filter(b => b.status === 'fulfilled').map(b => alike(b.value, text));
    return { c, s: s.length ? Math.max(...s) : 0, n: s.filter(v => v >= 0.6).length };
  }));
  scored.sort((x, y) => y.s - x.s);
  const best = scored[0], agree = cands.length > 1 && alike(cands[0], cands[1]) >= 0.55;
  const checks = (best.s >= 0.6 ? 1 : 0) + (best.n > 1 ? 1 : 0) + (agree ? 1 : 0);
  return { t: best.c, ok: best.s >= 0.6 && checks >= 2, checks, score: Math.round(best.s * 100) / 100 };
}
export async function translate(env, body) {
  const from = String(body && body.from || ''), to = String(body && body.to || ''), texts = body && body.texts;
  if (!LANGS.includes(from) || !LANGS.includes(to) || from === to || !Array.isArray(texts) || texts.length > MAX_LINES) throw httpError(400, 'That could not be translated.');
  let all = 0;
  for (const t of texts) { if (typeof t !== 'string' || t.length > MAX_LINE) throw httpError(400, 'A line is too long to translate.'); all += t.length; }
  if (all > MAX_ALL) throw httpError(413, 'There is too much to translate at once.');
  const out = [];
  // A few at a time, so the translators are not flooded.
  for (let i = 0; i < texts.length; i += 6) out.push(...await Promise.all(texts.slice(i, i + 6).map(t => t.trim() ? one(t, from, to).catch(() => ({ t: '', ok: false, checks: 0 })) : { t: '', ok: true, checks: 3 })));
  return { lines: out };
}
