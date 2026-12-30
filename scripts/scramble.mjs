// Scrambles the shipped page: the script is squeezed and its names replaced with single letters, comments are removed,
// and the styles are squeezed too. It makes the page much harder to read or copy. It cannot make it impossible:
// a browser has to be given the code in order to run it.
import fs from 'node:fs';
import { minify } from 'terser';
import CleanCSS from 'clean-css';
// Reads source/index.html (the readable page, never served) and writes public/index.html (the one visitors get).
const from = new URL('../source/index.html', import.meta.url), to = new URL('../public/index.html', import.meta.url);
{
  let s = fs.readFileSync(from, 'utf8'); const before = s.length;
  // LIGHT PAGE: the page carries English alone. Every other language is a file of its own in public/lang, fetched only by the reader who chooses it.
  // (In the readable source eleven languages still sit in one table, I18N, in the order LIDX gives; here each becomes a pack like the rest.)
  {
    const at = s.indexOf('  var I18N = '), end = s.indexOf('\n', at), table = JSON.parse(s.slice(at + 13, end).replace(/;\s*$/, '')), li = /\n  var LIDX = (\[[^\]]*\]);/.exec(s), lz = /\n  var LAZY = (\[[^\]]*\]), PACKS = \{\};/.exec(s), wl = /\n  var WORDS_L = (\{.*\});\n/.exec(s);
    if (at < 0 || !li || !lz || !wl) throw new Error('the language table was not found');
    const built = JSON.parse(li[1]), lazy = JSON.parse(lz[1]), words = JSON.parse(wl[1]), dir = new URL('../public/lang/', import.meta.url); fs.mkdirSync(dir, { recursive: true });
    built.forEach((l, i) => { const r = {}; for (const [k, row] of Object.entries(table)) if (row[i]) r[k] = row[i]; if (Object.keys(r).length < 2000) throw new Error('too few phrases for ' + l); fs.writeFileSync(new URL(l + '.json', dir), JSON.stringify({ r, w: words[l] || [] })); delete words[l]; });
    s = s.slice(0, at) + '  var I18N = {};' + s.slice(end); s = s.replace(li[0], () => '\n  var LIDX = [];').replace(lz[0], () => '\n  var LAZY = ' + JSON.stringify(built.concat(lazy)) + ', PACKS = {};').replace(wl[0], () => '\n  var WORDS_L = ' + JSON.stringify(words) + ';\n');
  }
  const scripts = [...s.matchAll(/<script( id="(?:nl-main|nl-config)")?>([\s\S]*?)<\/script>/g)];
  for (const m of scripts) {
    if (!m[2].trim()) continue;
    const out = await minify(m[2], { compress: { passes: 2, drop_debugger: true }, mangle: { toplevel: false }, format: { comments: false, ascii_only: false } });
    if (!out.code) throw new Error('could not scramble a script');
    s = s.replace(m[0], () => '<script' + (m[1] || '') + '>' + out.code.replace(/<\/script/gi, '<\\/script') + '</script>');
  }
  s = s.replace(/<style( id="[^"]*")?>([\s\S]*?)<\/style>/g, (all, id, css) => /@font-face/.test(css) && css.length > 20000 ? all : '<style' + (id || '') + '>' + new CleanCSS({ level: 1 }).minify(css).styles + '</style>');
  s = s.replace(/<!--(?!\[)[\s\S]*?-->\n?/g, '');
  fs.writeFileSync(to, s);
  console.log('scrambled: ' + before + ' -> ' + s.length + ' characters');
}
