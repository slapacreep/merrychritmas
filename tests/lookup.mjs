// The rates and the dictionary: what those services answer is cut down to what is shown, and what is asked is checked.
import assert from 'node:assert/strict';
import { rates, define } from '../src/lookup.js';
let asked = '', reply = null; globalThis.fetch = async u => { asked = String(u); return reply; }; const js = (b, s) => new Response(JSON.stringify(b), { status: s || 200 });
reply = js({ result: 'success', time_last_update_unix: 5, rates: { USD: 1, GBP: 0.8, bad: 3, EUR: -1 } }); assert.deepEqual(await rates(), { rates: { USD: 1, GBP: 0.8 }, updated: 5 });
reply = js({ result: 'error' }); await assert.rejects(rates(), e => e.status === 502);
reply = js([{ word: 'run', phonetics: [{ text: '/r/' }], meanings: [{ partOfSpeech: 'verb', definitions: Array.from({ length: 9 }, (x, i) => ({ definition: 'd' + i, example: i ? undefined : 'e' })) }] }]); const d = await define(' Run '); assert.equal(asked, 'https://api.dictionaryapi.dev/api/v2/entries/en/run'); assert.deepEqual([d.word, d.ph, d.m[0].p, d.m[0].d.length, d.m[0].d[0].e], ['run', '/r/', 'Verb', 4, 'e']);
for (const w of ['', '../x', 'a?b=1', '<b>', 'x'.repeat(90)]) await assert.rejects(define(w), e => e.status === 400, w);
reply = js({}, 404); await assert.rejects(define('zzzq'), e => e.status === 404); console.log('lookup ok');
