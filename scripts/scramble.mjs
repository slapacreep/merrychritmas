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
