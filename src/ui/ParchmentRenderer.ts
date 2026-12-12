import { TAU, VIEW_H, VIEW_W, clamp, seeded } from '../core/math';
import type { Game } from '../game/Game';
import { serpentNodes } from '../game/Enemies';
import type { Enemy, Seg, Shot, Stroke } from '../game/types';

export const FONT_DISPLAY = 'Cinzel, "Trajan Pro", Georgia, "Times New Roman", serif';
export const FONT_BODY = '"Segoe UI", "Noto Sans", "Noto Sans KR", "Apple SD Gothic Neo", Arial, sans-serif';

const INK = '#1C1917';
const GOLD = '#D97706';
const VERMILION = '#DC2626';
const COBALT = '#2563EB';

interface Banner {
  text: string;
  sub?: string;
  color: string;
  t: number;
  dur: number;
}

/**
 * All canvas drawing: procedural parchment, variable-width calligraphy
 * strokes, sumi-e ink shades, the soul lantern, particles and the canvas HUD.
 */
export class ParchmentRenderer {
  private bg: HTMLCanvasElement;
  private sigil: HTMLCanvasElement;
  private grain: CanvasPattern | null = null;
  banner: Banner | null = null;
  /** QA / store capture: hide HUD + hints */
  cinematic = false;
  /** store capture: draw a brush at the pointer so viewers see the strokes being painted */
  cursor = false;

  constructor(private game: Game, private ctx: CanvasRenderingContext2D) {
    this.bg = this.makeParchment();
    this.sigil = this.makeSigil();
    this.grain = this.makeGrain();
  }

  showBanner(text: string, sub?: string, color = INK): void {
    this.banner = { text, sub, color, t: 0, dur: 2.3 };
  }

  // ================================================================ textures
  private makeParchment(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = VIEW_W;
    c.height = VIEW_H;
    const g = c.getContext('2d')!;
    const r = seeded(7);
    const grad = g.createRadialGradient(VIEW_W / 2, VIEW_H * 0.46, 80, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.72);
    grad.addColorStop(0, '#FBF6EA');
    grad.addColorStop(0.55, '#F5EFE0');
    grad.addColorStop(1, '#E3D3B0');
    g.fillStyle = grad;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    // large soft age blotches
    for (let i = 0; i < 26; i++) {
      const x = r() * VIEW_W;
      const y = r() * VIEW_H;
      const rad = 60 + r() * 220;
      const bl = g.createRadialGradient(x, y, 0, x, y, rad);
      const tone = r() < 0.5 ? '160,120,60' : '200,170,110';
      bl.addColorStop(0, `rgba(${tone},${0.03 + r() * 0.05})`);
      bl.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = bl;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // a couple of tea rings
    for (let i = 0; i < 3; i++) {
      const x = 120 + r() * (VIEW_W - 240);
      const y = 90 + r() * (VIEW_H - 180);
      const rad = 30 + r() * 40;
      g.strokeStyle = `rgba(150,105,50,${0.06 + r() * 0.05})`;
      g.lineWidth = 2 + r() * 3;
      g.beginPath();
      g.arc(x, y, rad, r() * TAU, r() * TAU + TAU * (0.6 + r() * 0.4));
      g.stroke();
    }
    // paper fibres
    for (let i = 0; i < 2200; i++) {
      const x = r() * VIEW_W;
      const y = r() * VIEW_H;
      const len = 4 + r() * 18;
      const a = r() * TAU;
      g.strokeStyle = r() < 0.6 ? `rgba(120,90,50,${0.04 + r() * 0.07})` : `rgba(255,255,245,${0.1 + r() * 0.15})`;
      g.lineWidth = 0.5 + r() * 0.9;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a + 0.6) * len * 0.5, y + Math.sin(a + 0.6) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
    }
    // per-pixel grain
    const img = g.getImageData(0, 0, VIEW_W, VIEW_H);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (r() - 0.5) * 14;
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n * 0.8;
    }
    g.putImageData(img, 0, 0);
    // faint calligraphy guide grid (like practice paper)
    g.strokeStyle = 'rgba(160,110,60,0.07)';
    g.lineWidth = 1;
    for (let x = 80; x < VIEW_W; x += 80) {
      g.beginPath();
      g.moveTo(x, 40);
      g.lineTo(x, VIEW_H - 40);
      g.stroke();
    }
    // ornamental double border
    g.strokeStyle = 'rgba(146,96,40,0.38)';
    g.lineWidth = 2;
    g.strokeRect(16, 16, VIEW_W - 32, VIEW_H - 32);
    g.strokeStyle = 'rgba(146,96,40,0.22)';
    g.lineWidth = 1;
    g.strokeRect(24, 24, VIEW_W - 48, VIEW_H - 48);
    const corner = (x: number, y: number, sx: number, sy: number) => {
      g.save();
      g.translate(x, y);
      g.scale(sx, sy);
      g.strokeStyle = 'rgba(146,96,40,0.42)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(0, 46);
      g.bezierCurveTo(0, 14, 14, 0, 46, 0);
      g.moveTo(8, 34);
      g.bezierCurveTo(10, 18, 18, 10, 34, 8);
      g.stroke();
      g.fillStyle = 'rgba(180,83,9,0.45)';
      g.beginPath();
      g.arc(12, 12, 3, 0, TAU);
      g.fill();
      g.restore();
    };
    corner(24, 24, 1, 1);
    corner(VIEW_W - 24, 24, -1, 1);
    corner(24, VIEW_H - 24, 1, -1);
    corner(VIEW_W - 24, VIEW_H - 24, -1, -1);
    // burnt, deckled edge vignette
    const vg = g.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.45, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.68);
    vg.addColorStop(0, 'rgba(90,55,20,0)');
    vg.addColorStop(0.75, 'rgba(110,70,30,0.16)');
    vg.addColorStop(1, 'rgba(70,40,15,0.5)');
    g.fillStyle = vg;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.fillStyle = 'rgba(60,35,15,0.55)';
    for (let i = 0; i < 900; i++) {
      const side = Math.floor(r() * 4);
      const t = r();
      const depth = Math.pow(r(), 3) * 9;
      const x = side === 0 ? t * VIEW_W : side === 1 ? VIEW_W - depth : side === 2 ? t * VIEW_W : depth;
      const y = side === 0 ? depth : side === 1 ? t * VIEW_H : side === 2 ? VIEW_H - depth : t * VIEW_H;
      g.beginPath();
      g.arc(x, y, 1 + r() * 3, 0, TAU);
      g.fill();
    }
    return c;
  }

  /** the faint protective sigil that circles the lantern */
  private makeSigil(): HTMLCanvasElement {
    const S = 560;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const g = c.getContext('2d')!;
    g.translate(S / 2, S / 2);
    g.strokeStyle = 'rgba(146,96,40,0.5)';
    g.fillStyle = 'rgba(146,96,40,0.5)';
    const ring = (r: number, w: number) => {
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.stroke();
    };
    ring(250, 2);
    ring(240, 0.8);
    ring(150, 1.2);
    ring(96, 0.8);
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU;
      const l = i % 6 === 0 ? 14 : 6;
      g.lineWidth = i % 6 === 0 ? 1.6 : 0.8;
      g.beginPath();
      g.moveTo(Math.cos(a) * 240, Math.sin(a) * 240);
      g.lineTo(Math.cos(a) * (240 - l), Math.sin(a) * (240 - l));
      g.stroke();
    }
    // eight rune glyphs between rings
    const r = seeded(42);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      g.save();
      g.translate(Math.cos(a) * 196, Math.sin(a) * 196);
      g.rotate(a + Math.PI / 2);
      g.lineWidth = 1.6;
      g.beginPath();
      for (let k = 0; k < 4; k++) {
        const x0 = (r() - 0.5) * 22;
        const y0 = (r() - 0.5) * 22;
        g.moveTo(x0, y0);
        g.quadraticCurveTo((r() - 0.5) * 30, (r() - 0.5) * 30, (r() - 0.5) * 22, (r() - 0.5) * 22);
      }
      g.stroke();
      g.restore();
    }
    // star polygon
    g.lineWidth = 0.9;
    g.beginPath();
    for (let i = 0; i <= 8; i++) {
      const a = ((i * 3) / 8) * TAU - Math.PI / 2;
      const x = Math.cos(a) * 150;
      const y = Math.sin(a) * 150;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    return c;
  }

  private makeGrain(): CanvasPattern | null {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d')!;
    const r = seeded(99);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(255,240,210,${r() * 0.18})`;
      g.fillRect(r() * 64, r() * 64, 1 + r() * 1.5, 1 + r() * 1.5);
    }
    return this.ctx.createPattern(c, 'repeat');
  }

  // ================================================================ frame
  render(frameDt: number): void {
    const g = this.game;
    const ctx = this.ctx;
    const eng = g.engine;
    ctx.save();
    ctx.translate(eng.shakeX, eng.shakeY);
    ctx.drawImage(this.bg, -12, -12, VIEW_W + 24, VIEW_H + 24);
    this.drawSigil();
    this.drawStains();
    this.drawPylons();
    this.drawStrokes();
    this.drawHint(false);
    this.drawLantern();
    for (const e of g.enemies) if (!e.dead) this.drawEnemy(e);
    this.drawShots();
    this.drawParticles();
    this.drawSeals();
    this.drawRings();
    if (!this.cinematic) this.drawTexts();
    this.drawHint(true);
    ctx.restore();
    this.drawScreenFx();
    if (!this.cinematic && !g.debugHideHud && (g.state === 'playing' || g.state === 'paused' || g.state === 'revive')) this.drawHud();
    if (this.cursor && g.input) {
      ctx.save();
      ctx.translate(g.input.x, g.input.y);
      ctx.scale(1.6, 1.6);
      this.drawBrushIcon(-2, -3, 1);
      ctx.restore();
    }
    if (this.banner) {
      this.banner.t += frameDt;
      if (this.banner.t > this.banner.dur) this.banner = null;
      else if (!this.cinematic) this.drawBanner(this.banner);
    }
  }

  private drawSigil(): void {
    const g = this.game;
    const ctx = this.ctx;
    const L = g.lantern;
    ctx.save();
    ctx.translate(L.x, L.y);
    ctx.rotate(g.ambient * 0.03);
    const hp = g.state === 'title' || g.state === 'menu' ? 1 : L.hp / L.max;
    ctx.globalAlpha = 0.22 + 0.16 * hp;
    ctx.drawImage(this.sigil, -280, -280);
    ctx.restore();
  }

  private drawStains(): void {
    const ctx = this.ctx;
    for (const s of this.game.stains) {
      const a = clamp(s.life / 4, 0, 1) * 0.16;
      if (a <= 0.005) continue;
      const r = seeded(Math.floor(s.seed));
      ctx.fillStyle = `rgba(${s.color},${a})`;
      for (let i = 0; i < 5; i++) {
        const ox = (r() - 0.5) * s.r;
        const oy = (r() - 0.5) * s.r;
        ctx.beginPath();
        ctx.arc(s.x + ox, s.y + oy, s.r * (0.3 + r() * 0.5), 0, TAU);
        ctx.fill();
      }
      for (let i = 0; i < 6; i++) {
        const ang = r() * TAU;
        const dd = s.r * (0.9 + r() * 1.1);
        ctx.beginPath();
        ctx.arc(s.x + Math.cos(ang) * dd, s.y + Math.sin(ang) * dd, 1.5 + r() * 3, 0, TAU);
        ctx.fill();
      }
    }
  }

  private drawPylons(): void {
    const ctx = this.ctx;
    const g = this.game;
    for (const p of g.pylons) {
      const live = p.live > 0;
      const pulse = 0.5 + 0.5 * Math.sin(p.pulse * 3);
      // sigil disc
      ctx.strokeStyle = `rgba(37,99,235,${live ? 0.6 : 0.28})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 20, 34, 12, 0, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 52, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      // glow
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gr = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, live ? 70 : 42);
      gr.addColorStop(0, `rgba(96,165,250,${live ? 0.55 : 0.18 + pulse * 0.1})`);
      gr.addColorStop(1, 'rgba(96,165,250,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(p.x, p.y, live ? 70 : 42, 0, TAU);
      ctx.fill();
      ctx.restore();
      // crystal
      const bob = Math.sin(p.pulse * 2) * 3;
      ctx.save();
      ctx.translate(p.x, p.y - 4 + bob);
      ctx.fillStyle = live ? '#3b82f6' : '#1e40af';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(12, -4);
      ctx.lineTo(6, 18);
      ctx.lineTo(-6, 18);
      ctx.lineTo(-12, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(219,234,254,0.85)';
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(4, -4);
      ctx.lineTo(0, 16);
      ctx.lineTo(-5, -4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // ================================================================ strokes
  private drawStrokes(): void {
    const g = this.game;
    const ctx = this.ctx;
    const now = g.time;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const strokes = g.inks.strokes;
    // pass 1: continuous under-glow per stroke side (no overlapping alpha = no beading)
    for (const st of strokes) {
      for (const side of [0, 1, -1]) {
        this.runPaths(st, side, now, (a, w, burning) => {
          if (st.ink === 0) {
            ctx.strokeStyle = `rgba(217,119,6,${0.4 * a})`;
            ctx.lineWidth = w + 5;
          } else if (st.ink === 1) {
            ctx.strokeStyle = burning ? 'rgba(251,191,36,0.75)' : `rgba(249,115,22,${0.25 * a})`;
            ctx.lineWidth = w + (burning ? 16 : 6);
          } else {
            ctx.strokeStyle = st.connected ? `rgba(96,165,250,${0.42 * a})` : `rgba(96,165,250,${0.2 * a})`;
            ctx.lineWidth = w + (st.connected ? 12 : 4);
          }
        });
      }
    }
    // pass 2: the ink body, tapered width per segment, opaque (fading blends toward paper)
    for (const st of strokes) {
      for (const s of st.segs) {
        if (s.dead) continue;
        const a = this.segAlpha(s, now);
        const age = now - s.born;
        if (s.ink === 0) {
          const left = s.expire - now;
          const soak = clamp(1 - left / 1.4, 0, 1);
          ctx.strokeStyle = mixInk(soak, a);
          ctx.lineWidth = s.w * (age < 0.08 ? 0.6 + age * 5 : 1) * (s.hp < s.maxHp * 0.4 ? 0.72 : 1);
        } else if (s.ink === 1) {
          ctx.strokeStyle = s.burn >= 0 ? `rgb(255,${Math.round(237 - s.burn * 300)},${Math.round(180 - s.burn * 400)})` : mixColor(220, 38, 38, a);
          ctx.lineWidth = s.w * (s.burn >= 0 ? 1.2 * (1 - s.burn / 0.5) : 0.78);
        } else {
          ctx.strokeStyle = mixColor(37, 99, 235, st.connected ? a : a * 0.6);
          ctx.lineWidth = s.w * 0.62;
        }
        this.segPath(s);
      }
    }
    // pass 3: details as continuous paths
    for (const st of strokes) {
      if (st.ink === 2) continue;
      for (const side of [0, 1, -1]) {
        this.runPaths(st, side, now, (a, w, burning) => {
          if (st.ink === 0) {
            ctx.strokeStyle = `rgba(255,248,230,${0.13 * a})`;
            ctx.lineWidth = Math.max(1, w * 0.16);
            ctx.setLineDash([]);
          } else {
            ctx.strokeStyle = burning ? 'rgba(0,0,0,0)' : `rgba(251,191,36,${0.8 * a})`;
            ctx.lineWidth = 2;
            ctx.setLineDash([3, 6]);
            ctx.lineDashOffset = -g.ambient * 20;
          }
        });
      }
      ctx.setLineDash([]);
    }
    // aether lightning arcs along linked conductors
    for (const st of strokes) if (st.ink === 2 && st.connected && st.segs.length) this.drawLightning(st);
    // spark flames off burning fuses
    if (g.state === 'playing') {
      for (const s of g.inks.segs) {
        if (!s.dead && s.burn >= 0 && Math.random() < 0.5) g.fx.flames((s.ax + s.bx) / 2, (s.ay + s.by) / 2, 1, 0.8);
      }
    }
  }

  /**
   * Walk one side of a stroke as continuous polylines, splitting where the
   * alpha bucket / burn state changes or the line has a gap, and stroke each run
   * after `style(alpha, avgWidth, burning)` sets the context.
   */
  private runPaths(st: Stroke, side: number, now: number, style: (a: number, w: number, burning: boolean) => void): void {
    const ctx = this.ctx;
    let open = false;
    let bucket = -1;
    let burnState = false;
    let wSum = 0;
    let n = 0;
    let px = NaN;
    let py = NaN;
    const flush = () => {
      if (!open) return;
      style(bucket / 8, wSum / Math.max(1, n), burnState);
      ctx.stroke();
      open = false;
    };
    for (const s of st.segs) {
      if (s.dead || s.side !== side) continue;
      const b = Math.max(1, Math.round(this.segAlpha(s, now) * 8));
      const burning = s.burn >= 0;
      const gap = Math.abs(s.ax - px) > 0.5 || Math.abs(s.ay - py) > 0.5;
      if (!open || b !== bucket || burning !== burnState || gap) {
        flush();
        ctx.beginPath();
        ctx.moveTo(s.ax, s.ay);
        open = true;
        bucket = b;
        burnState = burning;
        wSum = 0;
        n = 0;
      }
      ctx.lineTo(s.bx, s.by);
      wSum += s.w;
      n++;
      px = s.bx;
      py = s.by;
    }
    flush();
  }

  private segAlpha(s: Seg, now: number): number {
    const left = s.expire - now;
    const fade = s.ink === 2 && !s.stroke.connected ? 0.6 : 1.0;
    return clamp(left / fade, 0, 1);
  }

  private segPath(s: Seg): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(s.ax, s.ay);
    ctx.lineTo(s.bx, s.by);
    ctx.stroke();
  }

  private drawLightning(st: Stroke): void {
    const ctx = this.ctx;
    const g = this.game;
    const segs = st.segs;
    const left = segs[0].expire - g.time;
    const a = clamp(left / 0.6, 0, 1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 2; k++) {
      ctx.strokeStyle = k === 0 ? `rgba(147,197,253,${0.9 * a})` : `rgba(255,255,255,${0.8 * a})`;
      ctx.lineWidth = k === 0 ? 3 : 1.4;
      ctx.beginPath();
      const seed = Math.floor(g.ambient * 24) + k * 31 + st.seed;
      const r = seeded(seed);
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        const j = (r() - 0.5) * 12;
        if (i === 0) ctx.moveTo(s.ax + s.nx * j, s.ay + s.ny * j);
        ctx.lineTo(s.bx + s.nx * (r() - 0.5) * 12, s.by + s.ny * (r() - 0.5) * 12);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // ================================================================ lantern
  private drawLantern(): void {
    const g = this.game;
    const ctx = this.ctx;
    const L = g.lantern;
    const ratio = g.state === 'title' || g.state === 'menu' ? 1 : L.hp / L.max;
    const t = g.ambient;
    const flick = 0.9 + 0.06 * Math.sin(t * 13) + 0.04 * Math.sin(t * 29);
    // warm light pool
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const R = (120 + 80 * ratio) * flick;
    const gr = ctx.createRadialGradient(L.x, L.y, 10, L.x, L.y, R);
    gr.addColorStop(0, `rgba(255,190,90,${0.38 * (0.4 + ratio * 0.6)})`);
    gr.addColorStop(0.5, `rgba(250,160,60,${0.14 * (0.4 + ratio * 0.6)})`);
    gr.addColorStop(1, 'rgba(250,160,60,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(L.x, L.y, R, 0, TAU);
    ctx.fill();
    ctx.restore();

    // HP halo ring
    if (g.state !== 'title' && g.state !== 'menu') {
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(28,25,23,0.18)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(L.x, L.y, 58, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = ratio > 0.35 ? GOLD : VERMILION;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(L.x, L.y, 58, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
      ctx.stroke();
    }

    const hurt = L.hurtT > 0 ? L.hurtT / 0.5 : 0;
    const sway = Math.sin(t * 1.4) * 0.04;
    ctx.save();
    ctx.translate(L.x + (hurt ? (Math.random() - 0.5) * 6 * hurt : 0), L.y);
    ctx.rotate(sway);
    // hanging cord
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -52);
    ctx.lineTo(0, -40);
    ctx.stroke();
    // top cap
    ctx.fillStyle = INK;
    roundRect(ctx, -18, -42, 36, 9, 3);
    ctx.fill();
    // paper body
    const body = ctx.createRadialGradient(0, 2, 3, 0, 0, 34);
    const lit = 0.35 + 0.65 * ratio;
    body.addColorStop(0, `rgba(255,${Math.round(236 * lit + 10)},${Math.round(170 * lit)},1)`);
    body.addColorStop(0.6, `rgba(${Math.round(250 * lit + 5)},${Math.round(150 * lit + 20)},${Math.round(60 * lit + 20)},1)`);
    body.addColorStop(1, hurt > 0 ? '#7f1d1d' : `rgba(${Math.round(185 * lit + 40)},${Math.round(60 * lit + 30)},30,1)`);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 34, 0, 0, TAU);
    ctx.fill();
    // ribs
    ctx.strokeStyle = 'rgba(28,25,23,0.55)';
    ctx.lineWidth = 1.4;
    for (const k of [-0.62, -0.25, 0.25, 0.62]) {
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.abs(k) * 30, 34, 0, k < 0 ? Math.PI / 2 : -Math.PI / 2, k < 0 ? (Math.PI * 3) / 2 : Math.PI / 2);
      ctx.stroke();
    }
    for (const y of [-22, 0, 22]) {
      const w = Math.sqrt(Math.max(0, 1 - (y / 34) ** 2)) * 30;
      ctx.beginPath();
      ctx.moveTo(-w, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 34, 0, 0, TAU);
    ctx.stroke();
    // character mark
    ctx.fillStyle = `rgba(185,28,28,${0.55 + 0.3 * ratio})`;
    ctx.font = `700 20px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('I', 0, 1);
    // flame core
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fr = ctx.createRadialGradient(0, 4, 1, 0, 4, 18 * flick);
    fr.addColorStop(0, `rgba(255,250,220,${0.75 * ratio + 0.1})`);
    fr.addColorStop(1, 'rgba(255,200,80,0)');
    ctx.fillStyle = fr;
    ctx.beginPath();
    ctx.arc(0, 4, 18 * flick, 0, TAU);
    ctx.fill();
    ctx.restore();
    // bottom cap + tassel
    ctx.fillStyle = INK;
    roundRect(ctx, -15, 32, 30, 8, 3);
    ctx.fill();
    ctx.strokeStyle = VERMILION;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 40);
    ctx.quadraticCurveTo(Math.sin(t * 2) * 4, 52, Math.sin(t * 2.2) * 5, 62);
    ctx.stroke();
    ctx.restore();
  }

  // ================================================================ enemies
  private blob(x: number, y: number, r: number, t: number, seed: number, wob = 0.14, pts = 10): void {
    const ctx = this.ctx;
    ctx.beginPath();
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * TAU;
      const k = 1 + Math.sin(a * 3 + t * 5 + seed * 10) * wob + Math.sin(a * 5 - t * 3.3 + seed * 4) * wob * 0.6;
      const px = x + Math.cos(a) * r * k;
      const py = y + Math.sin(a) * r * k;
      if (i === 0) ctx.moveTo(px, py);
      else {
        const pa = ((i - 0.5) / pts) * TAU;
        const pk = 1 + Math.sin(pa * 3 + t * 5 + seed * 10) * wob * 1.3;
        ctx.quadraticCurveTo(x + Math.cos(pa) * r * pk * 1.04, y + Math.sin(pa) * r * pk * 1.04, px, py);
      }
    }
    ctx.closePath();
  }

  private eye(x: number, y: number, r: number, glow = 1): void {
    const ctx = this.ctx;
    ctx.fillStyle = `rgba(220,38,38,${0.9 * glow})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,230,200,0.9)';
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, TAU);
    ctx.fill();
  }

  private drawEnemy(e: Enemy): void {
    const ctx = this.ctx;
    const g = this.game;
    if (e.kind === 'boss') {
      this.drawBoss(e);
      return;
    }
    const t = g.ambient + e.seed * 10;
    const sc = 0.4 + 0.6 * Math.min(1, e.spawnT);
    const L = g.lantern;
    const face = Math.atan2(L.y - e.y, L.x - e.x);
    const fx = Math.cos(face);
    const fy = Math.sin(face);
    const fill = e.flash > 0 ? '#8a7d70' : INK;
    // ground shadow
    ctx.fillStyle = 'rgba(60,40,20,0.13)';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + e.r * 0.9, e.r * 1.05 * sc, e.r * 0.35 * sc, 0, 0, TAU);
    ctx.fill();
    // wispy ink trail
    ctx.fillStyle = 'rgba(28,25,23,0.18)';
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(e.x - fx * e.r * (0.6 + i * 0.5), e.y - fy * e.r * (0.6 + i * 0.5) + Math.sin(t * 4 + i) * 2, e.r * (0.5 - i * 0.1) * sc, 0, TAU);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(sc, sc);
    switch (e.kind) {
      case 'wisp': {
        ctx.fillStyle = fill;
        this.blob(0, 0, e.r, t, e.seed, 0.18, 8);
        ctx.fill();
        this.eye(fx * 3, fy * 3 - 1, 3.2);
        break;
      }
      case 'spitter': {
        ctx.fillStyle = fill;
        this.blob(0, 0, e.r, t, e.seed, 0.12);
        ctx.fill();
        // spikes
        ctx.strokeStyle = fill;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        for (let i = 0; i < 5; i++) {
          const a = face + Math.PI + (i - 2) * 0.45;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * e.r * 0.8, Math.sin(a) * e.r * 0.8);
          ctx.lineTo(Math.cos(a) * e.r * 1.45, Math.sin(a) * e.r * 1.45);
          ctx.stroke();
        }
        // mouth: glows during wind-up
        const wind = e.state === 1 ? 1 : 0;
        ctx.fillStyle = wind ? '#f97316' : '#7f1d1d';
        ctx.beginPath();
        ctx.ellipse(fx * e.r * 0.62, fy * e.r * 0.62, 5 + wind * 3, 4 + wind * 3, face, 0, TAU);
        ctx.fill();
        this.eye(fx * 4 - fy * 6, fy * 4 + fx * 6, 3);
        this.eye(fx * 4 + fy * 6, fy * 4 - fx * 6, 3);
        break;
      }
      case 'lancer': {
        const ang = e.state === 2 ? Math.atan2(e.vy, e.vx) : e.state === 1 ? Math.atan2(e.aimY, e.aimX) : face;
        if (e.state === 1 && !e.deflected) {
          // aim telegraph
          ctx.save();
          ctx.rotate(ang);
          ctx.strokeStyle = `rgba(220,38,38,${0.35 + 0.4 * (1 - e.cd2)})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 8]);
          ctx.lineDashOffset = -g.ambient * 60;
          ctx.beginPath();
          ctx.moveTo(e.r, 0);
          ctx.lineTo(520, 0);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
        const a2 = e.deflected ? Math.atan2(e.vy, e.vx) : ang;
        ctx.rotate(a2);
        ctx.fillStyle = e.deflected ? '#44403c' : fill;
        ctx.beginPath();
        ctx.moveTo(e.r * 1.9, 0);
        ctx.quadraticCurveTo(0, e.r * 0.9, -e.r * 1.1, e.r * 0.5);
        ctx.lineTo(-e.r * 0.7, 0);
        ctx.lineTo(-e.r * 1.1, -e.r * 0.5);
        ctx.quadraticCurveTo(0, -e.r * 0.9, e.r * 1.9, 0);
        ctx.fill();
        ctx.strokeStyle = e.deflected ? GOLD : VERMILION;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(e.r * 1.8, 0);
        ctx.lineTo(e.r * 0.2, 0);
        ctx.stroke();
        this.eye(e.r * 0.3, 0, 3.4, e.state === 1 ? 1 : 0.8);
        break;
      }
      case 'weaver': {
        ctx.strokeStyle = fill;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + Math.sin(t * 3 + i) * 0.25;
          const k = e.r * 1.9;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(Math.cos(a + 0.4) * k * 0.7, Math.sin(a + 0.4) * k * 0.7, Math.cos(a) * k, Math.sin(a) * k + Math.sin(t * 6 + i) * 3);
          ctx.stroke();
        }
        ctx.fillStyle = fill;
        this.blob(0, 0, e.r, t, e.seed, 0.1);
        ctx.fill();
        ctx.strokeStyle = 'rgba(217,119,6,0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.55, t, t + Math.PI * 1.4);
        ctx.stroke();
        this.eye(-5, -3, 3);
        this.eye(5, -3, 3);
        this.eye(0, 5, 2.4);
        break;
      }
      case 'nullifier': {
        if (e.state === 1) {
          const k = 1 - e.cd2 / 0.85;
          ctx.strokeStyle = `rgba(220,38,38,${0.25 + 0.5 * k})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.arc(0, 0, 175 * k, 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = fill;
        this.blob(0, 0, e.r, t, e.seed, 0.08, 12);
        ctx.fill();
        ctx.strokeStyle = e.state === 1 ? VERMILION : 'rgba(245,239,224,0.6)';
        ctx.lineWidth = 2;
        for (const rr of [0.35, 0.65]) {
          ctx.beginPath();
          ctx.arc(0, 0, e.r * rr, 0, TAU);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(-e.r * 0.65, 0);
        ctx.lineTo(e.r * 0.65, 0);
        ctx.stroke();
        this.eye(0, 0, 3.5);
        break;
      }
      case 'mirror': {
        ctx.fillStyle = fill;
        this.blob(0, 0, e.r, t, e.seed, 0.12);
        ctx.fill();
        // gold mirror facet held in front
        ctx.save();
        ctx.rotate(face);
        const ready = e.mirrorReady <= 0;
        ctx.fillStyle = ready ? '#fbbf24' : 'rgba(180,140,60,0.4)';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(e.r + 10, 0);
        ctx.lineTo(e.r + 2, -12);
        ctx.lineTo(e.r - 6, 0);
        ctx.lineTo(e.r + 2, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (ready) {
          ctx.fillStyle = 'rgba(255,255,255,0.8)';
          ctx.fillRect(e.r + 1, -6 + Math.sin(t * 4) * 3, 3, 4);
        }
        ctx.restore();
        this.eye(-fy * 5, fx * 5, 3);
        this.eye(fy * 5, -fx * 5, 3);
        break;
      }
    }
    ctx.restore();
    // HP sliver for tougher shades once hurt
    if (e.hp < e.maxHp && e.maxHp > 20) {
      const w = e.r * 2;
      ctx.fillStyle = 'rgba(28,25,23,0.35)';
      ctx.fillRect(e.x - w / 2, e.y - e.r - 12, w, 4);
      ctx.fillStyle = VERMILION;
      ctx.fillRect(e.x - w / 2, e.y - e.r - 12, (w * Math.max(0, e.hp)) / e.maxHp, 4);
    }
  }

  private drawBoss(e: Enemy): void {
    const ctx = this.ctx;
    const g = this.game;
    const t = g.ambient;
    const flash = e.flash > 0;
    if (e.boss === 'serpent') {
      const nodes = serpentNodes(e);
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        const r = 22 - i * 0.7;
        ctx.fillStyle = 'rgba(60,40,20,0.12)';
        ctx.beginPath();
        ctx.ellipse(n.x, n.y + r * 0.9, r, r * 0.35, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = flash ? '#6b6158' : INK;
        this.blob(n.x, n.y, r, t + i, i * 0.37, 0.07, 8);
        ctx.fill();
        // gold scale mark
        ctx.strokeStyle = 'rgba(217,119,6,0.65)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(n.x, n.y, r * 0.5, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      }
      const a = Math.atan2(e.vy, e.vx);
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(a);
      ctx.fillStyle = flash ? '#7c6f64' : INK;
      ctx.beginPath();
      ctx.moveTo(44, 0);
      ctx.quadraticCurveTo(30, 26, -18, 24);
      ctx.quadraticCurveTo(-34, 0, -18, -24);
      ctx.quadraticCurveTo(30, -26, 44, 0);
      ctx.fill();
      // horns
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(-6, s * 18);
        ctx.quadraticCurveTo(-22, s * 40, -40, s * 36);
        ctx.stroke();
      }
      // jaw glow when about to spit
      ctx.fillStyle = e.cd < 0.4 ? '#f97316' : '#7f1d1d';
      ctx.beginPath();
      ctx.ellipse(34, 0, 9, e.cd < 0.4 ? 7 : 4, 0, 0, TAU);
      ctx.fill();
      this.eye(14, -11, 5.5);
      this.eye(14, 11, 5.5);
      // weak point marker
      ctx.strokeStyle = `rgba(217,119,6,${0.5 + 0.4 * Math.sin(t * 6)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(8, 0, 40, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }
    if (e.boss === 'moth') {
      const flap = Math.sin(t * 9);
      ctx.save();
      ctx.translate(e.x, e.y);
      // heat aura
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gr = ctx.createRadialGradient(0, 0, 10, 0, 0, 130);
      gr.addColorStop(0, 'rgba(249,115,22,0.35)');
      gr.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(0, 0, 130, 0, TAU);
      ctx.fill();
      ctx.restore();
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.scale(s, 1);
        ctx.rotate(-0.15 + flap * 0.22);
        // upper wing
        const wg = ctx.createLinearGradient(0, 0, 110, -60);
        wg.addColorStop(0, flash ? '#7c6f64' : INK);
        wg.addColorStop(1, '#57534e');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(4, -6);
        ctx.bezierCurveTo(40, -90, 120, -80, 118, -26);
        ctx.bezierCurveTo(100, 0, 40, 4, 4, 2);
        ctx.fill();
        // lower wing
        ctx.beginPath();
        ctx.moveTo(4, 4);
        ctx.bezierCurveTo(60, 10, 96, 50, 66, 78);
        ctx.bezierCurveTo(36, 84, 14, 40, 4, 10);
        ctx.fill();
        // ember eye spots
        ctx.fillStyle = VERMILION;
        ctx.beginPath();
        ctx.arc(78, -38, 11, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(78, -38, 5, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(220,38,38,0.8)';
        ctx.beginPath();
        ctx.arc(52, 46, 7, 0, TAU);
        ctx.fill();
        // gold vein lines
        ctx.strokeStyle = 'rgba(217,119,6,0.6)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(8, -4);
        ctx.quadraticCurveTo(60, -50, 110, -30);
        ctx.moveTo(8, 6);
        ctx.quadraticCurveTo(50, 30, 64, 70);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = flash ? '#7c6f64' : INK;
      ctx.beginPath();
      ctx.ellipse(0, 6, 12, 34, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -28, 12, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * 5, -36);
        ctx.quadraticCurveTo(s * 20, -60, s * 30, -56);
        ctx.stroke();
      }
      this.eye(-5, -29, 3.5);
      this.eye(5, -29, 3.5);
      ctx.restore();
      if (Math.random() < 0.4 && g.state === 'playing') g.fx.flames(e.x + (Math.random() - 0.5) * 120, e.y + (Math.random() - 0.5) * 60, 1, 0.6);
      return;
    }
    // The Great Eraser
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.strokeStyle = 'rgba(28,25,23,0.25)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    ctx.lineDashOffset = t * 30;
    ctx.beginPath();
    ctx.arc(0, 0, 105, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(60,40,20,0.15)';
    ctx.beginPath();
    ctx.ellipse(0, 70, 100, 18, 0, 0, TAU);
    ctx.fill();
    ctx.rotate(Math.sin(t * 0.8) * 0.12);
    // rubber block
    ctx.fillStyle = flash ? '#fff7ed' : '#efe2cf';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    roundRect(ctx, -92, -50, 184, 100, 22);
    ctx.fill();
    ctx.stroke();
    // smudged erasing edge
    ctx.fillStyle = 'rgba(120,100,80,0.35)';
    roundRect(ctx, -92, 26, 184, 24, 12);
    ctx.fill();
    // ink sleeve with gold rune
    ctx.fillStyle = INK;
    ctx.fillRect(-36, -50, 72, 100);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -8, 18, 0, TAU);
    ctx.moveTo(-14, 22);
    ctx.lineTo(14, 22);
    ctx.moveTo(0, -26);
    ctx.lineTo(0, 10);
    ctx.stroke();
    this.eye(-58, -14, 7);
    this.eye(58, -14, 7);
    ctx.restore();
  }

  // ================================================================ shots
  private drawShots(): void {
    const ctx = this.ctx;
    for (const s of this.game.shots) {
      if (s.dead) continue;
      this.drawShotTrail(s);
      if (s.friendly) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const gr = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, s.r * 3.2);
        gr.addColorStop(0, s.fire ? 'rgba(255,200,90,0.9)' : 'rgba(255,215,120,0.9)');
        gr.addColorStop(1, 'rgba(217,119,6,0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * 3.2, 0, TAU);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = s.fire ? '#f97316' : GOLD;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff7d6';
        ctx.beginPath();
        ctx.arc(s.x - 2, s.y - 2, s.r * 0.35, 0, TAU);
        ctx.fill();
      } else if (s.style === 0) {
        const a = Math.atan2(s.vy, s.vx);
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(a);
        ctx.fillStyle = '#d6c7ad';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(s.r * 1.6, 0);
        ctx.lineTo(0, s.r * 0.8);
        ctx.lineTo(-s.r * 1.2, 0);
        ctx.lineTo(0, -s.r * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        if (s.style === 1) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(249,115,22,0.35)';
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 2.4, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
        // red ink droplet, teardrop facing travel
        const a = Math.atan2(s.vy, s.vx);
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(a);
        ctx.fillStyle = s.style === 1 ? '#f97316' : VERMILION;
        ctx.beginPath();
        ctx.moveTo(-s.r * 2.1, 0);
        ctx.quadraticCurveTo(-s.r * 0.4, -s.r * 1.05, s.r, 0);
        ctx.arc(0, 0, s.r, 0, Math.PI, false);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = s.style === 1 ? '#fde68a' : '#7f1d1d';
        ctx.beginPath();
        ctx.arc(1, 0, s.r * 0.45, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  private drawShotTrail(s: Shot): void {
    const ctx = this.ctx;
    const tr = s.trail;
    if (tr.length < 4) return;
    ctx.lineCap = 'round';
    for (let i = 2; i < tr.length; i += 2) {
      const k = i / tr.length;
      ctx.strokeStyle = s.friendly ? `rgba(217,119,6,${0.45 * k})` : s.style === 0 ? `rgba(120,100,80,${0.3 * k})` : `rgba(220,38,38,${0.35 * k})`;
      ctx.lineWidth = s.r * 1.4 * k;
      ctx.beginPath();
      ctx.moveTo(tr[i - 2], tr[i - 1]);
      ctx.lineTo(tr[i], tr[i + 1]);
      ctx.stroke();
    }
  }

  // ================================================================ fx
  private drawParticles(): void {
    const ctx = this.ctx;
    const ps = this.game.fx.particles;
    for (const p of ps) {
      const k = p.life / p.max;
      if (p.kind === 0) {
        ctx.globalAlpha = Math.min(1, k * 1.6);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.6 + 0.4 * k), 0, TAU);
        ctx.fill();
      } else if (p.kind === 1) {
        ctx.globalAlpha = k;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      } else if (p.kind === 2) {
        ctx.globalAlpha = k * 0.7;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - k * 0.6), 0, TAU);
        ctx.fill();
      } else if (p.kind === 4) {
        ctx.globalAlpha = Math.min(1, k * 2);
        ctx.fillStyle = p.color;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      }
    }
    // flames: normal blending keeps their colour on light paper (additive would wash out to white)
    ctx.save();
    for (const p of ps) {
      if (p.kind !== 3) continue;
      const k = p.life / p.max;
      ctx.globalAlpha = k * 0.75;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + k * 0.6), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private drawSeals(): void {
    const ctx = this.ctx;
    for (const s of this.game.fx.seals) {
      const k = 1 - s.life / s.max; // 0 -> 1
      const shrink = 1 - Math.pow(k, 2.2) * 0.85;
      ctx.save();
      ctx.translate(s.cx, s.cy);
      ctx.scale(shrink, shrink);
      ctx.translate(-s.cx, -s.cy);
      ctx.beginPath();
      for (let i = 0; i < s.pts.length; i += 2) {
        if (i === 0) ctx.moveTo(s.pts[i], s.pts[i + 1]);
        else ctx.lineTo(s.pts[i], s.pts[i + 1]);
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(251,191,36,${0.45 * (1 - k)})`;
      ctx.fill();
      ctx.save();
      ctx.clip();
      // golden sigil pattern inside the seal
      ctx.strokeStyle = `rgba(180,83,9,${0.8 * (1 - k)})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + k * 2;
        ctx.beginPath();
        ctx.moveTo(s.cx, s.cy);
        ctx.lineTo(s.cx + Math.cos(a) * 400, s.cy + Math.sin(a) * 400);
        ctx.stroke();
      }
      for (const r of [30, 60, 95, 140]) {
        ctx.beginPath();
        ctx.arc(s.cx, s.cy, r * (1 - k * 0.5), 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = `rgba(217,119,6,${1 - k})`;
      ctx.lineWidth = 6 * (1 - k) + 1;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawRings(): void {
    const ctx = this.ctx;
    for (const r of this.game.fx.rings) {
      const k = 1 - r.life / r.max;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (1 - k * 0.6);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - k, 3)), 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawTexts(): void {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.game.fx.texts) {
      const k = t.life / t.max;
      const pop = k > 0.85 ? 1 + (k - 0.85) * 2.4 : 1;
      ctx.globalAlpha = Math.min(1, k * 2.5);
      ctx.font = `700 ${Math.round(t.size * pop)}px ${FONT_DISPLAY}`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(250,244,230,0.92)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  // ================================================================ hints
  private drawHint(top: boolean): void {
    const g = this.game;
    const h = g.hint;
    if (!h || this.cinematic || g.state !== 'playing') return;
    const ctx = this.ctx;
    const a = clamp(h.t * 3, 0, 1) * (h.dur - h.t < 0.5 ? (h.dur - h.t) / 0.5 : 1);
    const L = g.lantern;
    if (!top) {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = 'rgba(28,25,23,0.5)';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 10]);
      ctx.lineDashOffset = -g.ambient * 40;
      if (h.kind === 'line') {
        ctx.beginPath();
        ctx.moveTo(800, L.y - 110);
        ctx.lineTo(800, L.y + 110);
        ctx.stroke();
        // brush cursor demonstrating the motion
        const k = (g.ambient * 0.8) % 1;
        const y = L.y - 110 + 220 * k;
        ctx.setLineDash([]);
        this.drawBrushIcon(812, y, a);
      } else if (h.kind === 'circle') {
        ctx.beginPath();
        ctx.arc(L.x, L.y, 160, 0, TAU);
        ctx.stroke();
        const ang = g.ambient * 1.6;
        ctx.setLineDash([]);
        this.drawBrushIcon(L.x + Math.cos(ang) * 160 + 10, L.y + Math.sin(ang) * 160, a);
      } else if (h.kind === 'pylons' && g.pylons.length >= 2) {
        ctx.strokeStyle = 'rgba(37,99,235,0.6)';
        const p0 = g.pylons[0];
        const p1 = g.pylons[2];
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
        ctx.setLineDash([]);
        for (const p of g.pylons) {
          ctx.strokeStyle = `rgba(37,99,235,${0.4 + 0.4 * Math.sin(g.ambient * 6)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 60 + Math.sin(g.ambient * 4) * 6, 0, TAU);
          ctx.stroke();
        }
        const k = (g.ambient * 0.6) % 1;
        this.drawBrushIcon(p0.x + (p1.x - p0.x) * k + 10, p0.y + (p1.y - p0.y) * k, a);
      }
      ctx.restore();
      return;
    }
    // label
    const text = g.t(h.key);
    const sub = h.sub ? g.t(h.sub) : '';
    let x = L.x;
    let y = L.y - 150;
    if (h.kind === 'line') {
      x = 800;
      y = L.y - 150;
    } else if (h.kind === 'circle') y = L.y - 205;
    else if (h.kind === 'text' || h.kind === 'pylons') y = 108;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = `700 ${h.kind === 'text' || h.kind === 'pylons' ? 22 : 30}px ${FONT_DISPLAY}`;
    const w = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(250,244,230,0.9)';
    roundRect(ctx, x - w / 2 - 18, y - 24, w + 36, sub ? 70 : 48, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(146,96,40,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = h.kind === 'pylons' ? COBALT : INK;
    ctx.fillText(text, x, y);
    if (sub) {
      ctx.font = `600 18px ${FONT_BODY}`;
      ctx.fillStyle = '#57534e';
      ctx.fillText(sub, x, y + 28);
    }
    ctx.restore();
  }

  private drawBrushIcon(x: number, y: number, a: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.rotate(-0.7);
    ctx.fillStyle = '#7c2d12';
    roundRect(ctx, -3, -44, 6, 30, 2);
    ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.fillRect(-4, -16, 8, 5);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(-4, -11);
    ctx.quadraticCurveTo(-5, -2, 0, 4);
    ctx.quadraticCurveTo(5, -2, 4, -11);
    ctx.fill();
    ctx.restore();
  }

  // ================================================================ screen fx
  private drawScreenFx(): void {
    const ctx = this.ctx;
    const fx = this.game.fx;
    if (fx.flash > 0) {
      ctx.globalAlpha = fx.flash * 0.5;
      ctx.fillStyle = fx.flashColor;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.globalAlpha = 1;
    }
    const g = this.game;
    const low = g.state === 'playing' ? 1 - g.lantern.hp / g.lantern.max : 0;
    const pulse = low > 0.65 ? (0.5 + 0.5 * Math.sin(g.ambient * 6)) * (low - 0.65) * 1.4 : 0;
    const hurt = Math.max(fx.hurt * 0.8, pulse);
    if (hurt > 0.01) {
      const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.35, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.65);
      vg.addColorStop(0, 'rgba(185,28,28,0)');
      vg.addColorStop(1, `rgba(185,28,28,${0.45 * hurt})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (this.grain) {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = this.grain;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.globalAlpha = 1;
    }
  }

  // ================================================================ HUD
  private drawHud(): void {
    const g = this.game;
    const ctx = this.ctx;
    const L = g.lantern;
    // ---- top-left: lantern HP + chapter / wave
    const x = 30;
    const y = 30;
    ctx.fillStyle = 'rgba(250,244,230,0.82)';
    roundRect(ctx, x - 8, y - 8, 330, 70, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(146,96,40,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // lantern icon
    ctx.fillStyle = L.hp / L.max > 0.35 ? '#f59e0b' : VERMILION;
    ctx.beginPath();
    ctx.ellipse(x + 14, y + 16, 10, 12, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillRect(x + 8, y + 1, 12, 4);
    ctx.fillRect(x + 9, y + 27, 10, 3);
    // brush-stroke hp bar
    const bw = 250;
    const ratio = clamp(L.hp / L.max, 0, 1);
    ctx.fillStyle = 'rgba(28,25,23,0.15)';
    roundRect(ctx, x + 36, y + 8, bw, 16, 8);
    ctx.fill();
    const hg = ctx.createLinearGradient(x + 36, 0, x + 36 + bw, 0);
    hg.addColorStop(0, ratio > 0.35 ? '#b45309' : '#991b1b');
    hg.addColorStop(1, ratio > 0.35 ? '#f59e0b' : VERMILION);
    ctx.fillStyle = hg;
    if (ratio > 0) {
      roundRect(ctx, x + 36, y + 8, Math.max(16, bw * ratio), 16, 8);
      ctx.fill();
    }
    ctx.font = `700 14px ${FONT_BODY}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = INK;
    ctx.fillText(`${Math.ceil(L.hp)}/${L.max}`, x + 36 + bw - 6, y + 16.5);
    ctx.textAlign = 'left';
    ctx.font = `700 19px ${FONT_DISPLAY}`;
    const dir = g.director;
    const label = g.endless
      ? `${g.t('endless')} — ${g.t('waveEndless', { w: dir.waveIdx + 1 })}`
      : `${g.t('chapter', { n: String(g.chapterNum).padStart(2, '0') })} — ${g.t('wave', { w: dir.waveIdx + 1, n: dir.waveCount })}`;
    ctx.fillText(label, x + 2, y + 44);

    // ---- top-right: gold leaf (DOM buttons sit to its right)
    const gx = VIEW_W - 150;
    ctx.fillStyle = 'rgba(250,244,230,0.82)';
    roundRect(ctx, gx - 120, 22, 120, 44, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(146,96,40,0.45)';
    ctx.stroke();
    this.goldLeafIcon(gx - 98, 44, 11);
    ctx.font = `700 21px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#92400e';
    ctx.textAlign = 'right';
    ctx.fillText(String(g.save.data.gold + g.run.gold), gx - 12, 45);
    if (g.blessing) {
      ctx.font = `600 13px ${FONT_BODY}`;
      ctx.fillStyle = '#b45309';
      ctx.fillText(`✦ ${g.t('blessingActive')}`, gx - 4, 82);
    }

    // ---- bottom: inkwell gauge (slot buttons are DOM)
    const iw = 360;
    const ix = VIEW_W / 2 - iw / 2;
    const iy = 610;
    const ir = clamp(g.ink / g.inkMax, 0, 1);
    ctx.fillStyle = 'rgba(250,244,230,0.85)';
    roundRect(ctx, ix - 10, iy - 9, iw + 20, 26, 13);
    ctx.fill();
    ctx.strokeStyle = g.inkFlash > 0 ? VERMILION : 'rgba(146,96,40,0.5)';
    ctx.lineWidth = g.inkFlash > 0 ? 2.5 : 1.5;
    ctx.stroke();
    const col = g.selectedInk === 0 ? INK : g.selectedInk === 1 ? VERMILION : COBALT;
    const ig = ctx.createLinearGradient(ix, 0, ix + iw, 0);
    ig.addColorStop(0, col);
    ig.addColorStop(1, g.selectedInk === 0 ? '#57534e' : g.selectedInk === 1 ? '#f97316' : '#60a5fa');
    ctx.fillStyle = ig;
    if (ir > 0.01) {
      roundRect(ctx, ix, iy - 1, iw * ir, 10, 5);
      ctx.fill();
    }
    // ink droplets ticks every 25
    ctx.strokeStyle = 'rgba(250,244,230,0.7)';
    ctx.lineWidth = 1;
    for (let k = 1; k < 4; k++) {
      ctx.beginPath();
      ctx.moveTo(ix + (iw * k) / 4, iy - 1);
      ctx.lineTo(ix + (iw * k) / 4, iy + 9);
      ctx.stroke();
    }

    // ---- boss bar (slim, top centre between the HUD panels)
    const b = g.bossRef;
    if (b && !b.dead) {
      const w = 420;
      const bx = VIEW_W / 2 - w / 2;
      const by = 50;
      ctx.fillStyle = 'rgba(250,244,230,0.72)';
      roundRect(ctx, bx - 12, 18, w + 24, 50, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(146,96,40,0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 17px ${FONT_DISPLAY}`;
      ctx.fillStyle = VERMILION;
      ctx.fillText(g.t(`boss_${b.boss}` as never), VIEW_W / 2, 33);
      if (b.boss === 'serpent') {
        for (let i = 0; i < 4; i++) {
          const filled = i < 4 - (b.hitsTaken ?? 0);
          const cx = VIEW_W / 2 + (i - 1.5) * 34;
          ctx.fillStyle = filled ? INK : 'rgba(28,25,23,0.15)';
          ctx.beginPath();
          ctx.arc(cx, by + 4, 7, 0, TAU);
          ctx.fill();
          if (filled) {
            ctx.fillStyle = VERMILION;
            ctx.beginPath();
            ctx.arc(cx, by + 4, 2.5, 0, TAU);
            ctx.fill();
          }
        }
      } else {
        ctx.fillStyle = 'rgba(28,25,23,0.18)';
        roundRect(ctx, bx, by, w, 10, 5);
        ctx.fill();
        ctx.fillStyle = INK;
        roundRect(ctx, bx, by, Math.max(10, (w * Math.max(0, b.hp)) / b.maxHp), 10, 5);
        ctx.fill();
        ctx.fillStyle = VERMILION;
        ctx.fillRect(bx + 4, by + 3.5, Math.max(0, (w * Math.max(0, b.hp)) / b.maxHp - 8), 3);
      }
    }
    // ---- combo meter
    if (g.run.combo >= 3 && g.run.comboT > 0) {
      ctx.textAlign = 'left';
      ctx.font = `700 ${18 + Math.min(10, g.run.combo)}px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#b45309';
      ctx.globalAlpha = clamp(g.run.comboT / 0.5, 0, 1);
      ctx.fillText(g.t('combo', { n: g.run.combo }), 32, 128);
      ctx.globalAlpha = 1;
    }
  }

  goldLeafIcon(x: number, y: number, r: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.5);
    const gr = ctx.createLinearGradient(-r, -r, r, r);
    gr.addColorStop(0, '#fde68a');
    gr.addColorStop(0.5, '#D97706');
    gr.addColorStop(1, '#fbbf24');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r, -r * 0.2, 0, r);
    ctx.quadraticCurveTo(-r, -r * 0.2, 0, -r);
    ctx.fill();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.7);
    ctx.lineTo(0, r * 0.8);
    ctx.stroke();
    ctx.restore();
  }

  private drawBanner(b: Banner): void {
    const ctx = this.ctx;
    const k = b.t / b.dur;
    const a = k < 0.12 ? k / 0.12 : k > 0.8 ? (1 - k) / 0.2 : 1;
    const y = 200;
    ctx.save();
    ctx.globalAlpha = a;
    // brush swash behind the title
    const sw = Math.min(1, b.t * 3.5);
    ctx.strokeStyle = 'rgba(28,25,23,0.85)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      ctx.lineWidth = 46 - i * 12;
      ctx.globalAlpha = a * (i === 0 ? 0.12 : i === 1 ? 0.18 : 0.9);
      ctx.beginPath();
      ctx.moveTo(VIEW_W / 2 - 260 * sw, y + 2 + i);
      ctx.quadraticCurveTo(VIEW_W / 2, y - 10, VIEW_W / 2 + 260 * sw, y + 6 - i);
      ctx.stroke();
    }
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 34px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#F5EFE0';
    ctx.fillText(b.text, VIEW_W / 2, y + 2);
    if (b.sub) {
      ctx.font = `700 19px ${FONT_DISPLAY}`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(250,244,230,0.9)';
      ctx.strokeText(b.sub, VIEW_W / 2, y + 44);
      ctx.fillStyle = b.color === INK ? '#92400e' : b.color;
      ctx.fillText(b.sub, VIEW_W / 2, y + 44);
    }
    ctx.restore();
  }
}

const PAPER = [242, 234, 216];
/** opaque blend of an ink colour toward the paper tone (a = 1 -> full ink) */
function mixColor(r: number, g: number, b: number, a: number): string {
  return `rgb(${Math.round(PAPER[0] + (r - PAPER[0]) * a)},${Math.round(PAPER[1] + (g - PAPER[1]) * a)},${Math.round(PAPER[2] + (b - PAPER[2]) * a)})`;
}
/** obsidian ink: wet black that browns as it soaks into the paper, then fades */
function mixInk(soak: number, a: number): string {
  return mixColor(28 + soak * 70, 25 + soak * 55, 23 + soak * 35, a);
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
