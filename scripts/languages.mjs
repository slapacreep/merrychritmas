// The rule for languages: whatever the page says in one language it says in all of them. A language that is added must bring every phrase,
// and a phrase that is added must come in every language. This runs with npm test, and stops it when anything is missing.
//   node scripts/languages.mjs          (add  --list  to see the English left out on purpose)
import { readFileSync, existsSync } from 'node:fs';
const ROOT = new URL('..', import.meta.url).pathname, h = readFileSync(ROOT + 'source/index.html', 'utf8');
const json = at => { let i = h.indexOf(at) + at.length, d = 0, q = false, s = i; for (; i < h.length; i++) { const c = h[i]; if (q) { if (c === '\\') i++; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '{' || c === '[') d++; else if (c === '}' || c === ']') { if (!--d) return JSON.parse(h.slice(s, i + 1)); } } };
const I18N = json('var I18N = '), NAMES = json('var LNAMES = '), LAZY = json('var LAZY = '), inside = Object.keys(NAMES).filter(l => l !== 'en' && !LAZY.includes(l)), packs = {}, bad = [];
for (const l of LAZY) { const f = ROOT + 'public/lang/' + l + '.json'; if (!existsSync(f)) bad.push(l + ': has no file of phrases'); else packs[l] = JSON.parse(readFileSync(f, 'utf8')).r; }
const start = h.indexOf('var I18N = '), end = h.indexOf('\n', start), rest = h.slice(0, start) + h.slice(end), code = rest.replace(/\\u2019/g, '’').replace(/\\u2026/g, '…').replace(/\\(['"])/g, '$1').replace(/^  var MSG = .*$/m, ''), said = k => ['\'', '"', '>', '`'].some(q => code.includes(q + k + (q === '>' ? '<' : q)));
let n = 0; for (const [k, v] of Object.entries(I18N)) { const base = k.replace(/#\w+$/, ''); if (!said(base)) continue; n++;
  if (!k.includes('#') && (v.length !== inside.length || v.some(x => !x))) bad.push('"' + k + '" is not in all of ' + inside.join(' ')); for (const l of Object.keys(packs)) if (!packs[l][k]) bad.push(l + ': "' + k + '"'); }
// Every name the page shows: sets of stars, categories, scenes, keepsakes, invitations, shades, and the words of the cards that are put into other languages.
const cut = (a, b) => { const i = h.indexOf(a); return i < 0 ? '' : h.slice(i, h.indexOf(b, i)); }, need = new Set(), un = s => JSON.parse('"' + s.replace(/\\'/g, "'").replace(/(^|[^\\])"/g, '$1\\"') + '"'), all = (t, re, g = 1) => { for (const m of t.matchAll(re)) try { need.add(un(m[g])); } catch (e) {} };
all(cut('var ART_SETS = {', '\n  };'), /: \['((?:[^'\\]|\\.)+)', \[/g); all(cut('var FX_CATS = [', '\n'), /\['([A-Z][^']*)', '/g); all(cut('var SCN = {', '\n  };'), /n: '([^']*)'/g); all(cut('  var OCC = {', '\n  };'), /name: '((?:[^'\\]|\\.)*)'/g); all(cut('  var OCC = {', '\n  };'), /title: '((?:[^'\\]|\\.)*)'/g); all(cut('var OCC_PURP = {', '};'), /\w+: "((?:[^"\\]|\\.)*)"/g); all(rest, /\bT\('((?:[^'\\]|\\.)*)'\)/g); all(rest, /\bT\("((?:[^"\\]|\\.)*)"\)/g);
const words = cut('var WORDS = {', '\n  };'); for (const k of (/var T_WORDS = \[([^\]]*)\]/.exec(h) || ['', ''])[1].match(/\w+/g) || []) { const m = new RegExp('^    ' + k + ': (\\[.*\\]),?$', 'm').exec(words); if (m) Function('return ' + m[1])().forEach(x => need.add(x)); }
const left = new Set(readFileSync(ROOT + 'scripts/english-only.txt', 'utf8').split('\n').filter(x => x && x[0] !== '#')), miss = [...need].filter(x => /[A-Za-z]{2}/.test(x) && !I18N[x] && !left.has(x));
miss.forEach(x => bad.push('in English only: "' + x + '"'));
if (process.argv.includes('--list')) console.log([...left].join('\n'));
if (process.argv.includes('--write')) console.log(miss.join('\n'));
else if (bad.length) { console.error('languages: ' + bad.length + ' missing\n  ' + bad.slice(0, 40).join('\n  ')); process.exit(1); } else console.log('languages ok: ' + n + ' phrases in ' + (inside.length + LAZY.length) + ' languages beside English');
