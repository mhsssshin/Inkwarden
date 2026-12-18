#!/usr/bin/env node
/**
 * Builds release/inkwarden-local.html: the whole game in one file that opens by double-click
 * (no server, no SDK; the game falls back to local saves and shows ads as unavailable).
 * Run `npm run build` first. The file is for local testing only and is not committed.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';

const root = process.cwd();
const dist = join(root, 'dist');
const assets = join(dist, 'assets');
if (!existsSync(join(dist, 'index.html'))) {
  console.error('dist/ not found. Run `npm run build` first.');
  process.exit(1);
}
const MIME = { '.webp': 'image/webp', '.png': 'image/png', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const names = readdirSync(assets);
const data = {};
for (const n of names) {
  const m = MIME[extname(n)];
  if (m) data[n] = `data:${m};base64,${readFileSync(join(assets, n)).toString('base64')}`;
}
/** swaps every reference to a hashed asset file for its data URI */
const inline = (text) => {
  for (const [n, uri] of Object.entries(data)) text = text.split(`./${n}`).join(uri).split(n).join(uri);
  return text;
};

let html = readFileSync(join(dist, 'index.html'), 'utf8');
html = html.replace(/\s*<!--[^>]*SDK[^>]*-->\s*<script src="https:\/\/sdk\.crazygames\.com[^"]*"><\/script>/, '');
html = html.replace(/<script type="module" crossorigin src="\.\/assets\/([^"]+)"><\/script>/, (_, f) => {
  const js = inline(readFileSync(join(assets, f), 'utf8')).replace(/<\/script/g, '<\\/script');
  return `<script type="module">${js}</script>`;
});
html = html.replace(/<link rel="stylesheet" crossorigin href="\.\/assets\/([^"]+)">/, (_, f) => `<style>${inline(readFileSync(join(assets, f), 'utf8'))}</style>`);
if (/sdk\.crazygames|\.\/assets\//.test(html)) {
  console.error('an external reference is left in the page');
  process.exit(1);
}
mkdirSync(join(root, 'release'), { recursive: true });
const out = join(root, 'release', 'inkwarden-local.html');
writeFileSync(out, html);
console.log(`${out}  ${(html.length / 1024).toFixed(0)} KB`);
