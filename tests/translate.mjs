const dict = { 'en>fr': { 'You light up my life': 'Tu illumines ma vie', 'Hello': 'Bonjour' }, 'fr>en': { 'Tu illumines ma vie': 'You light up my life', 'Bonjour': 'Hello', 'Tu éclaires ma vie': 'You brighten my life' } };
globalThis.fetch = async (u) => {
  const url = new URL(u); let from, to, q;
  if (url.host.includes('googleapis')) { from = url.searchParams.get('sl'); to = url.searchParams.get('tl'); q = url.searchParams.get('q'); const t = (dict[from + '>' + to] || {})[q] || q; return { ok: true, json: async () => [[[t, q]]] }; }
  [from, to] = url.searchParams.get('langpair').split('|'); q = url.searchParams.get('q');
  const t = q === 'You light up my life' ? 'Tu éclaires ma vie' : (dict[from + '>' + to] || {})[q] || q; return { ok: true, json: async () => ({ responseStatus: 200, responseData: { translatedText: t } }) };
};
const m = await import(new URL('../src/translate.js', import.meta.url));
console.log(JSON.stringify(await m.translate({}, { from: 'en', to: 'fr', texts: ['You light up my life', 'Hello', ''] })));
try { await m.translate({}, { from: 'en', to: 'xx', texts: ['a'] }); } catch (e) { console.log('refused', e.message); }

import assert from 'node:assert/strict';
const r = await m.translate({}, { from: 'en', to: 'fr', texts: ['You light up my life'] });
assert.equal(r.lines[0].t, 'Tu illumines ma vie'); assert.equal(r.lines[0].ok, true);
// Filipino goes out under the code both translators know (tl), and a long card stays inside a Worker's limit of calls out
// with every line still translated (this is what lost lines in Filipino and Kiswahili).
{ const real = globalThis.fetch; let calls = 0; const seen = new Set();
  globalThis.fetch = async (u) => { calls++; const url = new URL(u); seen.add(url.searchParams.get('tl') || (url.searchParams.get('langpair') || '').split('|')[1]); const q = url.searchParams.get('q'); const g = url.host.includes('googleapis');
    const t = g ? 'G:' + q : 'M:' + q + ' x'; return g ? { ok: true, json: async () => [[[t]]] } : { ok: true, json: async () => ({ responseStatus: 200, responseData: { translatedText: t } }) }; };
  const one = await m.translate({}, { from: 'fr', to: 'fil', texts: ['Bonjour'] }); assert.ok(seen.has('tl') && !seen.has('fil'), 'Filipino is asked for as tl'); assert.ok(one.lines[0].t, 'a line into Filipino comes back');
  for (const n of [9, 20, 46, 60]) { calls = 0; const r2 = await m.translate({}, { from: 'en', to: 'sw', texts: Array.from({ length: n }, (_, i) => 'Line number ' + i) }); assert.ok(calls <= 50, n + ' lines made ' + calls + ' calls'); const got = r2.lines.filter(l => l.t).length; assert.ok(got >= Math.min(n, 46), n + ' lines: ' + got + ' translated'); }
  globalThis.fetch = real; }
// Every language the site offers goes out under a code the translators list (Google's published language codes).
{ const real = globalThis.fetch, sent = new Set(), KNOWN = new Set('en ar bn es fr hi id pt ru tr ur zh-CN zh-TW de fa he it ja ko nl pl sw ta th vi ms tl ro uk el'.split(' '));
  globalThis.fetch = async (u) => { const url = new URL(u), g = url.host.includes('googleapis'); (g ? [url.searchParams.get('sl'), url.searchParams.get('tl')] : url.searchParams.get('langpair').split('|')).forEach(c => sent.add(c)); const q = url.searchParams.get('q'); return g ? { ok: true, json: async () => [[[q]]] } : { ok: true, json: async () => ({ responseStatus: 200, responseData: { translatedText: q } }) }; };
  for (const l of m.LANGS) if (l !== 'en') { const a = await m.translate({}, { from: 'en', to: l, texts: ['Hello there'] }), b2 = await m.translate({}, { from: l, to: l === 'fr' ? 'sw' : 'fr', texts: ['Hello there'] }); assert.ok(a.lines[0].t && b2.lines[0].t, l + ' comes back both ways'); }
  const odd = [...sent].filter(c => !KNOWN.has(c)); assert.deepEqual(odd, [], 'no code the translators do not list: ' + odd.join(',')); assert.equal(m.LANGS.length, 31);
  globalThis.fetch = real; }
console.log('translate ok');
