// Bakes the painted art into src/assets/art/*.webp and writes src/ui/atlas.ts.
//   npm run art                 bake everything
//   npm run art -- lantern wisp only preview these (PNG sheets in .art-preview/, nothing else written)
// Uses the installed Chrome (CHROME=...) with WebGL2; the game itself only ever draws the baked images.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shader } from './lib.mjs';
import { SPRITES, SHEETS } from './sprites.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const only = process.argv.slice(2);
const preview = only.length > 0;
const OUT = join(ROOT, 'src', 'assets', 'art');
const PREV = join(ROOT, '.art-preview');
mkdirSync(preview ? PREV : OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
page.on('console', (m) => m.type() === 'error' && console.error('page:', m.text()));
const font = readFileSync(join(ROOT, 'src', 'assets', 'cinzel.ttf')).toString('base64');
await page.setContent(`<style>@font-face{font-family:Cinzel;src:url(data:font/ttf;base64,${font});font-weight:400 900}</style><body style="font-family:Cinzel">x</body>`);
await page.evaluate(() => document.fonts.load('900 40px Cinzel'));

await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
  if (!gl) throw new Error('no webgl2');
  const vs = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(vs, '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0,1);}');
  gl.compileShader(vs);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  /** renders one frame of a sprite shader into a new 2D canvas */
  window.paint = (src, box, w, h, frame, variant) => {
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, src);
    gl.compileShader(fs);
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(fs));
    const pr = gl.createProgram();
    gl.attachShader(pr, vs);
    gl.attachShader(pr, fs);
    gl.bindAttribLocation(pr, 0, 'a');
    gl.linkProgram(pr);
    gl.useProgram(pr);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const o = out.getContext('2d');
    // big images are rendered in tiles so a single draw call never runs long enough to reset the GPU
    const T = 512;
    gl.canvas.width = Math.min(w, T);
    gl.canvas.height = Math.min(h, T);
    for (let ty = 0; ty < h; ty += T)
      for (let tx = 0; tx < w; tx += T) {
        const tw = Math.min(T, w - tx);
        const th = Math.min(T, h - ty);
        gl.viewport(0, 0, tw, th);
        const bx = [box[0] + ((box[2] - box[0]) * tx) / w, box[1] + ((box[3] - box[1]) * ty) / h, box[0] + ((box[2] - box[0]) * (tx + tw)) / w, box[1] + ((box[3] - box[1]) * (ty + th)) / h];
        gl.uniform2f(gl.getUniformLocation(pr, 'RES'), tw, th);
        gl.uniform4f(gl.getUniformLocation(pr, 'BOX'), bx[0], bx[1], bx[2], bx[3]);
        gl.uniform1f(gl.getUniformLocation(pr, 'F'), frame);
        gl.uniform1f(gl.getUniformLocation(pr, 'V'), variant);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const px = new Uint8ClampedArray(tw * th * 4);
        gl.readPixels(0, 0, tw, th, gl.RGBA, gl.UNSIGNED_BYTE, px);
        // readPixels is bottom-up
        const img = new ImageData(tw, th);
        for (let y = 0; y < th; y++) img.data.set(px.subarray((th - 1 - y) * tw * 4, (th - y) * tw * 4), y * tw * 4);
        o.putImageData(img, tx, ty);
      }
    gl.deleteProgram(pr);
    gl.deleteShader(fs);
    return out;
  };
  window.cells = {};
});

const want = (n) => !preview || only.includes(n);

// ---------------------------------------------------------------- sprites -> atlas
const atlasCells = [];
for (const s of SPRITES) {
  if (!want(s.name)) continue;
  const frames = s.frames ?? 1;
  const variants = s.variants ?? [0];
  const k = s.scale ?? 2;
  const w = Math.ceil((s.box[2] - s.box[0]) * k);
  const h = Math.ceil((s.box[3] - s.box[1]) * k);
  const src = shader(s.glsl);
  for (const v of variants)
    for (let f = 0; f < frames; f++) {
      const id = `${s.name}|${v}|${f}`;
      const t0 = Date.now();
      await page.evaluate(({ id, src, box, w, h, f, v, post }) => {
        const c = window.paint(src, box, w, h, f, v);
        if (post) new Function('c', 'k', 'v', 'f', post)(c, w / (box[2] - box[0]), v, f);
        window.cells[id] = c;
      }, { id, src, box: s.box, w, h, f, v, post: s.post ?? null });
      atlasCells.push({ id, name: s.name, v, f, w, h });
      if (Date.now() - t0 > 2000) console.log(`  ${id} ${Date.now() - t0} ms`);
    }
}

// shelf packing, tallest first
const PAD = 2;
const MAXW = 2048;
const sorted = [...atlasCells].sort((a, b) => b.h - a.h || b.w - a.w);
let x = PAD;
let y = PAD;
let row = 0;
let W = 0;
for (const c of sorted) {
  if (x + c.w + PAD > MAXW) {
    x = PAD;
    y += row + PAD;
    row = 0;
  }
  c.x = x;
  c.y = y;
  x += c.w + PAD;
  row = Math.max(row, c.h);
  W = Math.max(W, x);
}
const H = y + row + PAD;

async function save(name, dataUrl) {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const file = join(preview ? PREV : OUT, name);
  writeFileSync(file, Buffer.from(b64, 'base64'));
  console.log(`${name}  ${(b64.length * 0.75 / 1024).toFixed(0)} KB`);
}

if (atlasCells.length) {
  const url = await page.evaluate(({ cells, W, H, preview }) => {
    const a = document.createElement('canvas');
    a.width = W;
    a.height = H;
    const g = a.getContext('2d');
    if (preview) {
      g.fillStyle = '#efe5cf';
      g.fillRect(0, 0, W, H);
    }
    for (const c of cells) g.drawImage(window.cells[c.id], c.x, c.y);
    return preview ? a.toDataURL('image/png') : a.toDataURL('image/webp', 0.9);
  }, { cells: sorted.map(({ id, x, y }) => ({ id, x, y })), W, H, preview });
  await save(preview ? 'sprites.png' : 'sprites.webp', url);
}

// ---------------------------------------------------------------- full sheets (paper, sigil, logo ...)
const sheetMeta = {};
for (const s of SHEETS) {
  if (!want(s.name)) continue;
  const k = s.scale ?? 1.5;
  const w = Math.ceil((s.box[2] - s.box[0]) * k);
  const h = Math.ceil((s.box[3] - s.box[1]) * k);
  const t0 = Date.now();
  const url = await page.evaluate(({ src, box, w, h, post, preview, q, bg }) => {
    const c = window.paint(src, box, w, h, 0, 0);
    if (post) new Function('c', 'k', 'v', 'f', post)(c, w / (box[2] - box[0]), 0, 0);
    if (preview && bg) {
      const p = document.createElement('canvas');
      p.width = w;
      p.height = h;
      const g = p.getContext('2d');
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.drawImage(c, 0, 0);
      return p.toDataURL('image/png');
    }
    return preview ? c.toDataURL('image/png') : c.toDataURL('image/webp', q);
  }, { src: shader(s.glsl), box: s.box, w, h, post: s.post ?? null, preview, q: s.quality ?? 0.86, bg: s.previewBg ?? '#efe5cf' });
  console.log(`  ${s.name} ${Date.now() - t0} ms`);
  await save(`${s.name}.${preview ? 'png' : 'webp'}`, url);
  sheetMeta[s.name] = { box: s.box, w, h };
}
await browser.close();
if (preview) process.exit(0);

// ---------------------------------------------------------------- atlas.ts
const map = {};
for (const c of atlasCells) {
  const s = SPRITES.find((q) => q.name === c.name);
  const e = (map[c.name] ??= { box: s.box, v: {} });
  (e.v[c.v] ??= [])[c.f] = [c.x, c.y, c.w, c.h];
}
const ts = `// Generated by scripts/art/bake.mjs - do not edit.
// box: the logical area each frame covers around the sprite's origin; frames: [sx, sy, sw, sh] in sprites.webp.
export interface SpriteDef {
  box: readonly [number, number, number, number];
  v: Readonly<Record<number, readonly (readonly [number, number, number, number])[]>>;
}
export const SPRITES = ${JSON.stringify(map)} as const satisfies Record<string, SpriteDef>;
export type SpriteName = keyof typeof SPRITES;
export const SHEETS = ${JSON.stringify(sheetMeta)} as const;
`;
writeFileSync(join(ROOT, 'src', 'ui', 'atlas.ts'), ts);
console.log(`atlas ${W}x${H}, ${atlasCells.length} frames`);
