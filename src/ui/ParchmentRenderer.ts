import { TAU, VIEW_H, VIEW_W, clamp, seeded } from '../core/math';
import type { Game } from '../game/Game';
import { serpentNodes } from '../game/Enemies';
import type { Enemy, Seg, Shot, Stroke } from '../game/types';
import { SIGIL_BOX, art, portrait, spr } from './Art';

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
  private grain: CanvasPattern | null = null;
  banner: Banner | null = null;
  private calloutY = 0;
  /** QA / store capture: hide HUD + hints */
  cinematic = false;
  /** store capture: draw a brush at the pointer so viewers see the strokes being painted */
  cursor = false;

  constructor(private game: Game, private ctx: CanvasRenderingContext2D) {
    this.grain = this.makeGrain();
  }

  showBanner(text: string, sub?: string, color = INK): void {
    this.banner = { text, sub, color, t: 0, dur: 2.3 };
  }

  // ================================================================ textures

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
    ctx.drawImage(art.paper, -12, -12, VIEW_W + 24, VIEW_H + 24);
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
    if (!this.cinematic && !g.debugHideHud && (g.state === 'playing' || g.state === 'paused')) this.drawCallout();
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
    ctx.globalAlpha = 0.1 + 0.12 * hp;
    const [x0, y0, x1, y1] = SIGIL_BOX;
    ctx.drawImage(art.sigil, x0, y0, x1 - x0, y1 - y0);
    ctx.restore();
  }

  private drawStains(): void {
    const ctx = this.ctx;
    for (const s of this.game.stains) {
      const a = clamp(s.life / 4, 0, 1) * 0.32;
      if (a <= 0.005) continue;
      const n = Math.floor(s.seed);
      // dead shades leave an ink blot; burning fuses leave a scorch mark
      const v = s.color === '28,25,23' ? n % 6 : 6 + (n % 2);
      ctx.globalAlpha = a;
      spr(this.ctx, 'splat', s.x, s.y, s.seed % 6.283, s.r / 24, v);
    }
    ctx.globalAlpha = 1;
  }

  private drawPylons(): void {
    const ctx = this.ctx;
    const g = this.game;
    for (const p of g.pylons) {
      const live = p.live > 0;
      const pulse = 0.5 + 0.5 * Math.sin(p.pulse * 3);
      ctx.strokeStyle = `rgba(37,99,235,${live ? 0.55 : 0.25})`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 5]);
      ctx.lineDashOffset = -p.pulse * 6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 52, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const R = live ? 74 : 46;
      const gr = ctx.createRadialGradient(p.x, p.y - 8, 2, p.x, p.y - 8, R);
      gr.addColorStop(0, `rgba(96,165,250,${live ? 0.5 : 0.14 + pulse * 0.1})`);
      gr.addColorStop(1, 'rgba(96,165,250,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 8, R, 0, TAU);
      ctx.fill();
      ctx.restore();
      spr(ctx, 'pylon', p.x, p.y, 0, 1, live ? 1 : 0);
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
            ctx.strokeStyle = `rgba(214,140,40,${0.42 * a})`;
            ctx.lineWidth = w + 4.5;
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
    // pass 3: brush texture. Obsidian gets a wet gloss and dry-brush streaks where the bristles
    // split; ember keeps its crawling gold fuse dashes.
    for (const st of strokes) {
      if (st.ink === 2) continue;
      for (const side of [0, 1, -1]) {
        if (st.ink === 0) {
          this.offsetRun(st, side, now, -0.24, (a, w) => {
            ctx.strokeStyle = `rgba(255,250,238,${0.2 * a})`;
            ctx.lineWidth = Math.max(1, w * 0.12);
          });
          for (const [k, seed] of [[0.3, 3], [-0.05, 7], [0.14, 11]] as const) {
            this.offsetRun(st, side, now, k, (a, w) => {
              const r = seeded(st.seed + seed);
              ctx.strokeStyle = `rgba(238,228,206,${0.5 * a})`;
              ctx.lineWidth = Math.max(0.8, w * 0.07);
              ctx.setLineDash([10 + r() * 26, 4 + r() * 12, 4 + r() * 10, 18 + r() * 30]);
              ctx.lineDashOffset = r() * 40;
            });
          }
          ctx.setLineDash([]);
        } else {
          this.runPaths(st, side, now, (a, w, burning) => {
            ctx.strokeStyle = burning ? 'rgba(0,0,0,0)' : `rgba(251,191,36,${0.8 * a})`;
            ctx.lineWidth = 2;
            ctx.setLineDash([3, 6]);
            ctx.lineDashOffset = -g.ambient * 20;
          });
          ctx.setLineDash([]);
        }
      }
      // where the brush first touched, the ink pools into a round blot
      const s0 = st.segs[0];
      if (st.ink === 0 && s0 && !s0.dead) {
        const a = this.segAlpha(s0, now);
        ctx.fillStyle = mixInk(clamp(1 - (s0.expire - now) / 1.4, 0, 1), a);
        ctx.beginPath();
        ctx.ellipse(s0.ax, s0.ay, s0.w * 0.62, s0.w * 0.55, Math.atan2(s0.by - s0.ay, s0.bx - s0.ax), 0, TAU);
        ctx.fill();
      }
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

  /**
   * Like runPaths, but along a line offset from the centre by k x the brush width,
   * so streaks and highlights follow the stroke's own curve.
   */
  private offsetRun(st: Stroke, side: number, now: number, k: number, style: (a: number, w: number) => void): void {
    const ctx = this.ctx;
    let open = false;
    let bucket = -1;
    let wSum = 0;
    let n = 0;
    let px = NaN;
    let py = NaN;
    const flush = () => {
      if (!open) return;
      style(bucket / 8, wSum / Math.max(1, n));
      ctx.stroke();
      open = false;
    };
    for (const s of st.segs) {
      if (s.dead || s.side !== side || s.burn >= 0) continue;
      const b = Math.max(1, Math.round(this.segAlpha(s, now) * 8));
      const gap = Math.abs(s.ax - px) > 0.5 || Math.abs(s.ay - py) > 0.5;
      if (!open || b !== bucket || gap) {
        flush();
        ctx.beginPath();
        ctx.moveTo(s.ax + s.nx * s.w0 * k, s.ay + s.ny * s.w0 * k);
        open = true;
        bucket = b;
        wSum = 0;
        n = 0;
      }
      ctx.lineTo(s.bx + s.nx * s.w * k, s.by + s.ny * s.w * k);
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
    const ratio = g.state === 'title' || g.state === 'menu' ? 1 : clamp(L.hp / L.max, 0, 1);
    const t = g.ambient;
    const flick = 0.9 + 0.06 * Math.sin(t * 13) + 0.04 * Math.sin(t * 29);
    // warm light pool on the paper
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const R = (130 + 90 * ratio) * flick;
    const gr = ctx.createRadialGradient(L.x, L.y, 10, L.x, L.y, R);
    gr.addColorStop(0, `rgba(255,190,90,${0.4 * (0.35 + ratio * 0.65)})`);
    gr.addColorStop(0.45, `rgba(250,160,60,${0.14 * (0.35 + ratio * 0.65)})`);
    gr.addColorStop(1, 'rgba(250,160,60,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(L.x, L.y, R, 0, TAU);
    ctx.fill();
    ctx.restore();

    // HP halo: a gold brush ring that turns vermilion when low
    if (g.state !== 'title' && g.state !== 'menu') {
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(28,25,23,0.16)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(L.x, L.y, 60, 0, TAU);
      ctx.stroke();
      const low = ratio <= 0.35;
      ctx.strokeStyle = low ? VERMILION : GOLD;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(L.x, L.y, 60, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
      ctx.stroke();
      ctx.strokeStyle = low ? 'rgba(254,202,202,0.7)' : 'rgba(253,230,138,0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(L.x, L.y, 61, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
      ctx.stroke();
    }

    const hurt = L.hurtT > 0 ? L.hurtT / 0.5 : 0;
    const sway = Math.sin(t * 1.4) * 0.04;
    ctx.save();
    ctx.translate(L.x + (hurt ? (Math.random() - 0.5) * 6 * hurt : 0), L.y);
    ctx.rotate(sway);
    // tassel under the lantern
    ctx.strokeStyle = '#9f1d14';
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.2;
    const tx = Math.sin(t * 2.2) * 5;
    ctx.beginPath();
    ctx.moveTo(0, 41);
    ctx.quadraticCurveTo(Math.sin(t * 2) * 3, 48, tx * 0.6, 53);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(tx * 0.6, 54, 2.6, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = VERMILION;
    ctx.lineWidth = 1.4;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(tx * 0.6 + i * 0.8, 56);
      ctx.quadraticCurveTo(tx * 0.8 + i * 1.4, 62, tx + i * 1.8, 70);
      ctx.stroke();
    }
    // the paper lantern: dark body, lit body faded in by the lantern's health
    spr(ctx, 'lantern', 0, 0, 0, 1, 1);
    ctx.globalAlpha = clamp(ratio * (0.92 + 0.08 * flick), 0, 1);
    spr(ctx, 'lantern', 0, 0, 0, 1, 0);
    ctx.globalAlpha = 1;
    if (hurt > 0) {
      ctx.globalAlpha = hurt * 0.55;
      spr(ctx, 'lantern', 0, 0, 0, 1, 0, 0, true);
      ctx.globalAlpha = 1;
    }
    // candle flame flickering behind the paper
    ctx.globalCompositeOperation = 'lighter';
    const fr = ctx.createRadialGradient(0, 6, 1, 0, 6, 20 * flick);
    fr.addColorStop(0, `rgba(255,240,200,${0.5 * ratio + 0.06})`);
    fr.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = fr;
    ctx.beginPath();
    ctx.arc(0, 6, 20 * flick, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }

  // ================================================================ enemies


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
    // hand-drawn "boil": the ink shape changes a few times a second
    const fr = Math.floor(g.ambient * 7 + e.seed * 13) & 3;
    const flash = e.flash > 0;
    // ground shadow
    ctx.fillStyle = 'rgba(60,40,20,0.12)';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + e.r * 0.95, e.r * 1.05 * sc, e.r * 0.33 * sc, 0, 0, TAU);
    ctx.fill();
    // wisps of ink trailing behind
    for (let i = 1; i <= 3; i++) {
      ctx.globalAlpha = 0.26 - i * 0.05;
      const d = e.r * (0.7 + i * 0.55);
      spr(ctx, 'puff', e.x - fx * d, e.y - fy * d + Math.sin(t * 4 + i) * 2, t * 0.4 + i, (e.r * (0.62 - i * 0.12) * sc) / 9, i % 3);
    }
    ctx.globalAlpha = 1;
    let ang = face;
    if (e.kind === 'lancer') {
      ang = e.state === 2 ? Math.atan2(e.vy, e.vx) : e.state === 1 ? Math.atan2(e.aimY, e.aimX) : face;
      if (e.state === 1 && !e.deflected) {
        // aim telegraph
        ctx.save();
        ctx.translate(e.x, e.y);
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
      if (e.deflected) ang = Math.atan2(e.vy, e.vx);
    } else if (e.kind === 'nullifier') {
      ang = t * 0.35;
      if (e.state === 1) {
        const k = 1 - e.cd2 / 0.85;
        ctx.strokeStyle = `rgba(220,38,38,${0.25 + 0.5 * k})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(e.x, e.y, 175 * k * sc, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    spr(ctx, e.kind, e.x, e.y, ang, sc, 0, fr);
    if (flash) {
      ctx.globalAlpha = 0.8;
      spr(ctx, e.kind, e.x, e.y, ang, sc, 0, fr, true);
      ctx.globalAlpha = 1;
    }
    // live details on top of the painted body
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(ang);
    ctx.scale(sc, sc);
    if (e.kind === 'spitter' && e.state === 1) {
      ctx.globalCompositeOperation = 'lighter';
      const gr = ctx.createRadialGradient(11, 0, 0, 11, 0, 12);
      gr.addColorStop(0, 'rgba(255,200,90,0.95)');
      gr.addColorStop(0.5, 'rgba(249,115,22,0.55)');
      gr.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(11, 0, 12, 0, TAU);
      ctx.fill();
    } else if (e.kind === 'lancer') {
      ctx.strokeStyle = e.deflected ? '#fbbf24' : VERMILION;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(29, 0);
      ctx.quadraticCurveTo(14, -1, 0, 0);
      ctx.stroke();
    } else if (e.kind === 'nullifier' && e.state === 1) {
      ctx.strokeStyle = VERMILION;
      ctx.lineWidth = 2;
      for (const rr of [7, 13]) {
        ctx.beginPath();
        ctx.arc(0, 0, rr, 0, TAU);
        ctx.stroke();
      }
    } else if (e.kind === 'mirror') {
      // the gold mirror it holds up toward the lantern
      const ready = e.mirrorReady <= 0;
      const mg = ctx.createLinearGradient(e.r - 6, -12, e.r + 10, 12);
      mg.addColorStop(0, ready ? '#fff3c4' : '#a8916a');
      mg.addColorStop(0.5, ready ? '#f2b33d' : '#8b7650');
      mg.addColorStop(1, ready ? '#a35f0c' : '#5d4c33');
      ctx.fillStyle = mg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(e.r + 10, 0);
      ctx.lineTo(e.r + 2, -13);
      ctx.lineTo(e.r - 6, 0);
      ctx.lineTo(e.r + 2, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (ready) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(e.r + 1, -6 + Math.sin(t * 4) * 3, 2.5, 5);
      }
    }
    ctx.restore();
    // HP sliver for tougher shades once hurt
    if (e.hp < e.maxHp && e.maxHp > 20) {
      const w = e.r * 2;
      ctx.fillStyle = 'rgba(28,25,23,0.55)';
      roundRect(ctx, e.x - w / 2 - 1, e.y - e.r - 15, w + 2, 6, 3);
      ctx.fill();
      ctx.fillStyle = VERMILION;
      roundRect(ctx, e.x - w / 2, e.y - e.r - 14, Math.max(2, (w * Math.max(0, e.hp)) / e.maxHp), 4, 2);
      ctx.fill();
    }
  }

  private drawBoss(e: Enemy): void {
    const ctx = this.ctx;
    const g = this.game;
    const t = g.ambient;
    const flash = e.flash > 0;
    const fr = Math.floor(t * 6) & 3;
    const both = (name: Parameters<typeof spr>[1], x: number, y: number, rot = 0, k = 1, f = 0) => {
      spr(ctx, name, x, y, rot, k, 0, f);
      if (flash) {
        ctx.globalAlpha = 0.75;
        spr(ctx, name, x, y, rot, k, 0, f, true);
        ctx.globalAlpha = 1;
      }
    };
    if (e.boss === 'serpent') {
      const nodes = serpentNodes(e);
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        const r = 22 - i * 0.7;
        ctx.fillStyle = 'rgba(60,40,20,0.12)';
        ctx.beginPath();
        ctx.ellipse(n.x, n.y + r * 0.9, r, r * 0.35, 0, 0, TAU);
        ctx.fill();
        const prev = i > 0 ? nodes[i - 1] : { x: e.x, y: e.y };
        both('serpentSeg', n.x, n.y, Math.atan2(prev.y - n.y, prev.x - n.x), r / 21, (fr + i) & 3);
      }
      const a = Math.atan2(e.vy, e.vx);
      both('serpentHead', e.x, e.y, a, 1, fr);
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(a);
      if (e.cd < 0.4) {
        ctx.globalCompositeOperation = 'lighter';
        const gr = ctx.createRadialGradient(38, 0, 0, 38, 0, 16);
        gr.addColorStop(0, 'rgba(255,200,90,0.95)');
        gr.addColorStop(1, 'rgba(249,115,22,0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(38, 0, 16, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
      // weak point marker
      ctx.strokeStyle = `rgba(217,119,6,${0.5 + 0.4 * Math.sin(t * 6)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(8, 0, 44, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }
    if (e.boss === 'moth') {
      const flap = Math.sin(t * 9);
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.globalCompositeOperation = 'lighter';
      const gr = ctx.createRadialGradient(0, 0, 10, 0, 0, 140);
      gr.addColorStop(0, 'rgba(249,115,22,0.32)');
      gr.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(0, 0, 140, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.scale(s, 1);
        ctx.rotate(-0.15 + flap * 0.22);
        both('mothWingL', 2, 2);
        both('mothWingU', 2, -2);
        ctx.restore();
      }
      both('mothBody', 0, 0);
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
    ctx.arc(0, 0, 108, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    both('eraser', 0, 0, Math.sin(t * 0.8) * 0.12);
    ctx.restore();
  }

  // ================================================================ shots
  private drawShots(): void {
    const ctx = this.ctx;
    for (const s of this.game.shots) {
      if (s.dead) continue;
      this.drawShotTrail(s);
      const a = Math.atan2(s.vy, s.vx);
      if (s.friendly) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const gr = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, s.r * 3.4);
        gr.addColorStop(0, s.fire ? 'rgba(255,180,80,0.85)' : 'rgba(255,215,120,0.8)');
        gr.addColorStop(1, 'rgba(217,119,6,0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * 3.4, 0, TAU);
        ctx.fill();
        ctx.restore();
        spr(ctx, 'orb', s.x, s.y, 0, s.r / 7, s.fire ? 1 : 0);
      } else if (s.style === 0) {
        spr(ctx, 'shard', s.x, s.y, a, s.r / 8);
      } else {
        if (s.style === 1) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(249,115,22,0.32)';
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 2.4, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
        spr(ctx, 'drop', s.x, s.y, a, s.r / 7.5, s.style === 1 ? 1 : 0);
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
        ctx.globalAlpha = k * 0.75 * colorAlpha(p.color);
        spr(ctx, 'puff', p.x, p.y, p.rot, (p.size * (1.6 - k * 0.6)) / 9, Math.floor(p.rot * 10) % 3);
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
    else if (h.kind === 'text' || h.kind === 'pylons') {
      y = 108;
      // step aside for a first-sighting card on the left
      if (g.callout) x = 790;
    }
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = `700 ${h.kind === 'text' || h.kind === 'pylons' ? 22 : 30}px ${FONT_DISPLAY}`;
    let w = ctx.measureText(text).width;
    if (sub) {
      ctx.save();
      ctx.font = `600 18px ${FONT_BODY}`;
      w = Math.max(w, ctx.measureText(sub).width);
      ctx.restore();
    }
    x = clamp(x, w / 2 + 30, VIEW_W - w / 2 - 30);
    this.hudPanel(x - w / 2 - 18, y - 24, w + 36, sub ? 70 : 48);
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

  // ================================================================ first-sighting card
  /** "NEW SHADE": portrait, name and how to beat it, with a ring and leader line to the shade */
  private drawCallout(): void {
    const g = this.game;
    const c = g.callout;
    if (!c) return;
    const ctx = this.ctx;
    const a = clamp(c.t * 4, 0, 1) * clamp((c.dur - c.t) / 0.5, 0, 1);
    const slide = (1 - clamp(c.t * 4, 0, 1)) * -30;
    const x = 22 + slide;
    const w = 420;
    const h = 118;
    // sit under the HP panel, or drop lower when the shade it points at is right there
    const t0 = c.target;
    if (c.t < 0.05 || this.calloutY === 0) this.calloutY = t0 && !t0.dead && t0.x < w + 80 && t0.y < 104 + h + 90 ? 452 : 104;
    const y = this.calloutY;
    const name = g.t((c.boss ? `boss_${c.key}` : `shade_${c.key}`) as never);
    const tip = g.t(`c_${c.key}` as never);
    ctx.save();
    ctx.globalAlpha = a;
    // ring + leader line to the shade it introduces
    const e = c.target;
    if (e && !e.dead && e.x > -40 && e.x < VIEW_W + 40 && e.y > -40 && e.y < VIEW_H + 40) {
      const pulse = 0.5 + 0.5 * Math.sin(g.ambient * 7);
      const r = e.r + 16 + pulse * 6;
      ctx.strokeStyle = c.boss ? 'rgba(185,28,28,0.75)' : 'rgba(180,83,9,0.85)';
      ctx.lineWidth = 3;
      ctx.setLineDash([9, 7]);
      ctx.lineDashOffset = -g.ambient * 30;
      ctx.beginPath();
      ctx.arc(e.x, e.y, r, 0, TAU);
      ctx.stroke();
      const sx = x + w;
      const sy = y + h / 2;
      const dx = e.x - sx;
      const dy = e.y - sy;
      const d = Math.hypot(dx, dy);
      if (d > r + 30) {
        ctx.globalAlpha = a * 0.6;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(e.x - (dx / d) * r, e.y - (dy / d) * r);
        ctx.stroke();
        ctx.globalAlpha = a;
      }
      ctx.setLineDash([]);
    }
    this.hudPanel(x, y, w, h, c.boss);
    // portrait in an ink-wash roundel
    const px = x + 62;
    const py = y + h / 2;
    const rg = ctx.createRadialGradient(px, py, 6, px, py, 50);
    rg.addColorStop(0, 'rgba(255,248,230,0.95)');
    rg.addColorStop(1, 'rgba(214,196,160,0.55)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(px, py, 48, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = c.boss ? VERMILION : 'rgba(180,120,30,0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    portrait(ctx, c.key, px, py, 84, Math.floor(g.ambient * 7) & 3);
    // text
    const tx = x + 124;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `800 14px ${FONT_BODY}`;
    ctx.fillStyle = c.boss ? VERMILION : '#B45309';
    ctx.fillText(g.t(c.boss ? 'c_boss' : 'c_newShade'), tx, y + 28);
    ctx.font = `700 25px ${FONT_DISPLAY}`;
    ctx.fillStyle = INK;
    ctx.fillText(name, tx, y + 57);
    ctx.font = `600 16px ${FONT_BODY}`;
    ctx.fillStyle = '#44403c';
    const lines = wrapText(ctx, tip, w - 140);
    lines.slice(0, 2).forEach((ln, i) => ctx.fillText(ln, tx, y + 82 + i * 21));
    // time left
    ctx.fillStyle = 'rgba(180,83,9,0.5)';
    ctx.fillRect(x + 14, y + h - 7, (w - 28) * clamp(1 - c.t / c.dur, 0, 1), 2);
    ctx.restore();
  }

  private drawBrushIcon(x: number, y: number, a: number): void {
    const ctx = this.ctx;
    ctx.globalAlpha = a;
    spr(ctx, 'brush', x, y + 2, -0.7);
    ctx.globalAlpha = 1;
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
    this.hudPanel(x - 8, y - 8, 330, 70);
    // lantern icon
    ctx.save();
    ctx.translate(x + 14, y + 17);
    ctx.scale(0.36, 0.36);
    spr(ctx, 'lantern', 0, 0, 0, 1, L.hp / L.max > 0.35 ? 0 : 1);
    ctx.restore();
    // brush-stroke hp bar
    const bw = 250;
    const ratio = clamp(L.hp / L.max, 0, 1);
    ctx.fillStyle = 'rgba(28,25,23,0.15)';
    roundRect(ctx, x + 36, y + 8, bw, 16, 8);
    ctx.fill();
    const hg = ctx.createLinearGradient(x + 36, 0, x + 36 + bw, 0);
    hg.addColorStop(0, ratio > 0.35 ? '#9a3412' : '#7f1d1d');
    hg.addColorStop(1, ratio > 0.35 ? '#f59e0b' : VERMILION);
    ctx.fillStyle = hg;
    if (ratio > 0) {
      roundRect(ctx, x + 36, y + 8, Math.max(16, bw * ratio), 16, 8);
      ctx.fill();
      // glossy top half
      ctx.fillStyle = 'rgba(255,240,210,0.28)';
      roundRect(ctx, x + 40, y + 10, Math.max(8, bw * ratio - 8), 5, 2.5);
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
    this.hudPanel(gx - 120, 22, 120, 44);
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
    this.hudPanel(ix - 10, iy - 9, iw + 20, 26, g.inkFlash > 0);
    ctx.fillStyle = 'rgba(28,25,23,0.16)';
    roundRect(ctx, ix, iy - 1, iw, 10, 5);
    ctx.fill();
    const col = g.selectedInk === 0 ? INK : g.selectedInk === 1 ? VERMILION : COBALT;
    const ig = ctx.createLinearGradient(ix, 0, ix + iw, 0);
    ig.addColorStop(0, col);
    ig.addColorStop(1, g.selectedInk === 0 ? '#57534e' : g.selectedInk === 1 ? '#f97316' : '#60a5fa');
    ctx.fillStyle = ig;
    if (ir > 0.01) {
      roundRect(ctx, ix, iy - 1, iw * ir, 10, 5);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      roundRect(ctx, ix + 3, iy, Math.max(4, iw * ir - 6), 3, 1.5);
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
      this.hudPanel(bx - 12, 18, w + 24, 50);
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

  /** a mounted paper card: soft shadow, warm paper, ink border with a gold hairline inside */
  private hudPanel(x: number, y: number, w: number, h: number, alarm = false): void {
    const ctx = this.ctx;
    const r = Math.min(12, h / 2);
    ctx.save();
    ctx.shadowColor = 'rgba(60,35,10,0.28)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    const pg = ctx.createLinearGradient(0, y, 0, y + h);
    pg.addColorStop(0, 'rgba(253,249,238,0.94)');
    pg.addColorStop(1, 'rgba(240,228,203,0.94)');
    ctx.fillStyle = pg;
    roundRect(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.restore();
    if (this.grain) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = this.grain;
      roundRect(ctx, x, y, w, h, r);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = alarm ? VERMILION : 'rgba(40,28,18,0.78)';
    ctx.lineWidth = alarm ? 2.6 : 1.8;
    roundRect(ctx, x, y, w, h, r);
    ctx.stroke();
    if (h > 30) {
      ctx.strokeStyle = 'rgba(200,140,40,0.55)';
      ctx.lineWidth = 1;
      roundRect(ctx, x + 3.5, y + 3.5, w - 7, h - 7, Math.max(2, r - 3));
      ctx.stroke();
    }
  }

  goldLeafIcon(x: number, y: number, r: number): void {
    spr(this.ctx, 'leaf', x, y, 0, r / 11);
  }

  private drawBanner(b: Banner): void {
    const ctx = this.ctx;
    const k = b.t / b.dur;
    const a = k < 0.12 ? k / 0.12 : k > 0.8 ? (1 - k) / 0.2 : 1;
    const y = 200;
    ctx.save();
    ctx.globalAlpha = a;
    // the swash is painted from left to right as the banner arrives
    const sw = Math.min(1, b.t * 3.2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(VIEW_W / 2 - 290, y - 60, 580 * sw, 120);
    ctx.clip();
    spr(ctx, 'swash', VIEW_W / 2, y + 2, 0, 1.02);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 34px ${FONT_DISPLAY}`;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillText(b.text, VIEW_W / 2, y + 4);
    const tg = ctx.createLinearGradient(0, y - 16, 0, y + 18);
    tg.addColorStop(0, '#fff6dc');
    tg.addColorStop(0.55, '#f6e2b0');
    tg.addColorStop(1, '#e0b25e');
    ctx.fillStyle = tg;
    ctx.fillText(b.text, VIEW_W / 2, y + 2);
    if (b.sub) {
      ctx.font = `700 19px ${FONT_DISPLAY}`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(250,244,230,0.92)';
      ctx.strokeText(b.sub, VIEW_W / 2, y + 48);
      ctx.fillStyle = b.color === INK ? '#92400e' : b.color;
      ctx.fillText(b.sub, VIEW_W / 2, y + 48);
    }
    ctx.restore();
  }
}

const alphaCache = new Map<string, number>();
/** the alpha of an rgba() colour string (1 for anything else) */
function colorAlpha(c: string): number {
  let a = alphaCache.get(c);
  if (a === undefined) {
    const m = /rgba\([^)]*,\s*([\d.]+)\s*\)/.exec(c);
    a = m ? parseFloat(m[1]) : 1;
    alphaCache.set(c, a);
  }
  return a;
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

/** greedy word wrap (falls back to per-character for text without spaces) */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.includes(' ') ? text.split(' ') : [...text];
  const sep = text.includes(' ') ? ' ' : '';
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? cur + sep + w : w;
    if (ctx.measureText(next).width > maxW && cur) {
      out.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}
