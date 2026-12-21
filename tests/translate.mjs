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
console.log('translate ok');
