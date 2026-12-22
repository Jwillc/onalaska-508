// Run before each push: puts a fingerprint of every script and the stylesheet into index.html,
// so browsers fetch a changed file straight away instead of keeping their saved copy.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const at = (p) => new URL(p, import.meta.url), tag = (p) => `${p}?v=${createHash('sha256').update(readFileSync(at(p))).digest('hex').slice(0, 8)}`;
let html = readFileSync(at('index.html'), 'utf8');
const map = JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/s)[1]), imports = { three: map.imports.three };
for (const f of readdirSync(at('js')).filter((f) => f.endsWith('.js') && f !== 'main.js').sort()) imports[`./js/${f}`] = './' + tag(`js/${f}`);
html = html.replace(/<script type="importmap">.*?<\/script>/s, `<script type="importmap">${JSON.stringify({ imports })}</script>`)
  .replace(/src="js\/main\.js[^"]*"/, `src="${tag('js/main.js')}"`).replace(/href="style\.css[^"]*"/, `href="${tag('style.css')}"`);
writeFileSync(at('index.html'), html);
