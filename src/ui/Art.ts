import paperUrl from '../assets/art/paper.webp';
import sigilUrl from '../assets/art/sigil.webp';
import logoUrl from '../assets/art/logo.webp';
import spritesUrl from '../assets/art/sprites.webp';
import { SHEETS, SPRITES, type SpriteName } from './atlas';

/**
 * The painted art baked by scripts/art/bake.mjs: one sprite atlas plus full sheets.
 * Everything is drawn from these images; `flash` is a pale copy of the atlas for hit flashes.
 */
export const art = {
  paper: null as unknown as HTMLImageElement,
  sigil: null as unknown as HTMLImageElement,
  logo: null as unknown as HTMLImageElement,
  atlas: null as unknown as HTMLImageElement,
  flash: null as unknown as HTMLCanvasElement,
  logoUrl,
  paperUrl,
};

function load(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('could not load ' + url));
    img.src = url;
  });
}

export async function loadArt(): Promise<void> {
  const [paper, sigil, logo, atlas] = await Promise.all([load(paperUrl), load(sigilUrl), load(logoUrl), load(spritesUrl)]);
  Object.assign(art, { paper, sigil, logo, atlas });
  // the hit flash: every sprite as a flat, warm paper-white silhouette
  const f = document.createElement('canvas');
  f.width = atlas.width;
  f.height = atlas.height;
  const g = f.getContext('2d')!;
  g.drawImage(atlas, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#fff4dc';
  g.fillRect(0, 0, f.width, f.height);
  art.flash = f;
  publishCss();
}

/** hands painted icons to the DOM layer as CSS variables (--well0..2, --leaf, --swash, --swash-red) */
function publishCss(): void {
  const root = document.documentElement.style;
  const url = (c: HTMLCanvasElement) => `url(${c.toDataURL('image/webp', 0.92)})`;
  for (let i = 0; i < 3; i++) root.setProperty(`--well${i}`, url(sprCanvas('well', i)));
  root.setProperty('--leaf', url(sprCanvas('leaf')));
  const sw = sprCanvas('swash');
  root.setProperty('--swash', url(sw));
  const red = document.createElement('canvas');
  red.width = sw.width;
  red.height = sw.height;
  const g = red.getContext('2d')!;
  g.drawImage(sw, 0, 0);
  g.globalCompositeOperation = 'source-in';
  const gr = g.createLinearGradient(0, 0, red.width, 0);
  gr.addColorStop(0, '#b91c1c');
  gr.addColorStop(0.6, '#ea580c');
  gr.addColorStop(1, '#fbbf24');
  g.fillStyle = gr;
  g.fillRect(0, 0, red.width, red.height);
  root.setProperty('--swash-red', url(red));
}

/** frame count of a sprite variant */
export function frames(name: SpriteName, v = 0): number {
  const def = SPRITES[name] as { v: Record<number, readonly unknown[]> };
  return (def.v[v] ?? def.v[0]).length;
}

/**
 * Draws a sprite with its origin at (x, y). The context's current transform, alpha and
 * composite mode apply; rot turns it, k scales it.
 */
export function spr(ctx: CanvasRenderingContext2D, name: SpriteName, x: number, y: number, rot = 0, k = 1, v = 0, f = 0, flash = false): void {
  const def = SPRITES[name] as { box: readonly number[]; v: Record<number, readonly (readonly number[])[]> };
  const list = def.v[v] ?? def.v[0];
  const r = list[((f % list.length) + list.length) % list.length];
  const [x0, y0, x1, y1] = def.box;
  const src = flash ? art.flash : art.atlas;
  if (rot === 0 && k === 1) {
    ctx.drawImage(src, r[0], r[1], r[2], r[3], x + x0, y + y0, x1 - x0, y1 - y0);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  if (k !== 1) ctx.scale(k, k);
  ctx.drawImage(src, r[0], r[1], r[2], r[3], x0, y0, x1 - x0, y1 - y0);
  ctx.restore();
}

/** a sprite cut out as its own small canvas (for DOM icons) */
export function sprCanvas(name: SpriteName, v = 0, f = 0): HTMLCanvasElement {
  const def = SPRITES[name] as { v: Record<number, readonly (readonly number[])[]> };
  const r = (def.v[v] ?? def.v[0])[f];
  const c = document.createElement('canvas');
  c.width = r[2];
  c.height = r[3];
  c.getContext('2d')!.drawImage(art.atlas, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
  return c;
}

export const SIGIL_BOX = SHEETS.sigil.box;

/** shade / boss keys a portrait can show */
export type PortraitKey = 'wisp' | 'spitter' | 'lancer' | 'weaver' | 'nullifier' | 'mirror' | 'serpent' | 'moth' | 'eraser';

/**
 * Draws a shade or boss centred on (x, y), fitted inside a size×size box: used by the
 * first-sighting callout and the field guide. Bosses made of parts are assembled here.
 */
export function portrait(ctx: CanvasRenderingContext2D, key: PortraitKey, x: number, y: number, size: number, f = 0): void {
  const fit = (name: SpriteName, scale = 1) => {
    const b = (SPRITES[name] as { box: readonly number[] }).box;
    const k = (size / Math.max(b[2] - b[0], b[3] - b[1])) * scale;
    spr(ctx, name, x - ((b[0] + b[2]) / 2) * k, y - ((b[1] + b[3]) / 2) * k, 0, k, 0, f);
  };
  if (key === 'serpent') {
    // a few scales trailing behind the head
    const k = size / 150;
    for (let i = 3; i >= 1; i--) spr(ctx, 'serpentSeg', x - 26 * k - i * 30 * k, y + Math.sin(i * 1.3) * 10 * k, 0, k * (1 - i * 0.08), 0, f);
    spr(ctx, 'serpentHead', x + 10 * k, y, 0, k, 0, f);
    return;
  }
  if (key === 'moth') {
    const k = size / 250;
    ctx.save();
    ctx.translate(x, y + 10 * k);
    ctx.scale(k, k);
    for (const s of [1, -1]) {
      ctx.save();
      ctx.scale(s, 1);
      ctx.rotate(-0.15);
      spr(ctx, 'mothWingL', 2, 2);
      spr(ctx, 'mothWingU', 2, -2);
      ctx.restore();
    }
    spr(ctx, 'mothBody', 0, 0);
    ctx.restore();
    return;
  }
  fit(key, key === 'wisp' ? 0.8 : 1);
}

/** a portrait as a data URL (for DOM pages), cached */
const portraitCache = new Map<string, string>();
export function portraitUrl(key: PortraitKey, px = 112): string {
  const id = `${key}:${px}`;
  let u = portraitCache.get(id);
  if (!u) {
    const c = document.createElement('canvas');
    c.width = c.height = px * 2;
    portrait(c.getContext('2d')!, key, px, px, px * 1.8);
    u = c.toDataURL('image/png');
    portraitCache.set(id, u);
  }
  return u;
}
