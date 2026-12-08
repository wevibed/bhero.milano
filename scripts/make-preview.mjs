// node scripts\make-preview.mjs  ->  bheromilano-motion-preview.html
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
const mcss = fs.readFileSync('motion.css', 'utf8');
const mjs = fs.readFileSync('motion.js', 'utf8');
const three = fs.readFileSync('vendor/three.min.js', 'utf8');
html = html
  .replace(/(src|href)="(assets\/[^"]+)"/g, (m, attr, p) => (assets[p] ? `${attr}="${assets[p]}"` : m))
  .replace('<link rel="stylesheet" href="styles.css">', () => `<style>${css}</style>`)
  .replace('<script src="products.js"></script>', () => `<script>window.__ASSETS=${safe(JSON.stringify(assets))};</script>\n<script>${safe(products)}</script>`)
  .replace('<link rel="stylesheet" href="motion.css">', () => `<style>${mcss}</style>`)
  .replace('<script src="script.js"></script>', () => `<script>${safe(js)}</script>`)
  .replace('<script src="vendor/three.min.js"></script>', () => `<script>${safe(three)}</script>`)
  .replace('<script src="motion.js"></script>', () => `<script>${safe(mjs)}</script>`);
fs.writeFileSync('bheromilano-motion-preview.html', html);
console.log('Wrote bheromilano-motion-preview.html', (fs.statSync('bheromilano-motion-preview.html').size / 1048576).toFixed(1) + ' MB');
