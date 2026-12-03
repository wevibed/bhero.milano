// node scripts\make-preview.mjs  ->  bheromilano-preview.html
// One self-contained file (photos embedded) that opens anywhere, no server needed. Good for WhatsApp.
import fs from 'node:fs';
import path from 'node:path';

const mime = { '.jpg': 'image/jpeg', '.png': 'image/png' };
const assets = {};
const add = (dir, skipLarge) => {
  for (const f of fs.readdirSync(dir)) {
    if (skipLarge && f.endsWith('-lg.jpg')) continue; // the preview uses the smaller photos everywhere
    const p = path.posix.join(dir.replace(/\\/g, '/'), f);
    assets[p] = `data:${mime[path.extname(f)]};base64,` + fs.readFileSync(path.join(dir, f)).toString('base64');
  }
};
add('assets/img/p', true);
add('assets/img/brand', false);

// Function replacements everywhere: code contains $ characters a plain string replace would expand.
const safe = (code) => code.replace(/<\/script/gi, '<\\/script');
let html = fs.readFileSync('index.html', 'utf8');
const css = fs.readFileSync('styles.css', 'utf8');
const products = fs.readFileSync('products.js', 'utf8');
const js = fs.readFileSync('script.js', 'utf8');
html = html
  .replace(/(src|href)="(assets\/[^"]+)"/g, (m, attr, p) => (assets[p] ? `${attr}="${assets[p]}"` : m))
  .replace('<link rel="stylesheet" href="styles.css">', () => `<style>${css}</style>`)
  .replace('<script src="products.js"></script>', () => `<script>window.__ASSETS=${safe(JSON.stringify(assets))};</script>\n<script>${safe(products)}</script>`)
  .replace('<script src="script.js"></script>', () => `<script>${safe(js)}</script>`);
fs.writeFileSync('bheromilano-preview.html', html);
console.log('Wrote bheromilano-preview.html', (fs.statSync('bheromilano-preview.html').size / 1048576).toFixed(1) + ' MB');
