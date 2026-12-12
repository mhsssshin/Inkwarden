import { dist2 } from '../core/math';
import type { Game } from './Game';
import {
  INK_TTL,
  MAX_SEGMENTS,
  MIN_SEG_LEN,
  SEAL_MIN_AREA,
  SEAL_MIN_VERTS,
  distPointSeg2,
  pointInPolygon,
  polygonArea,
  segIntersect,
  widthForSpeed,
} from './InkGeometry';
import type { InkType, Seg, Stroke } from './types';

/** ink cost per pixel of stroke */
export const INK_COST = [0.05, 0.065, 0.1];
const TWIN_GAP = 11;
const PYLON_SNAP = 52;
const AETHER_TTL = 6;
const BURN_SPREAD_AT = 0.018;
const BURN_LIFE = 0.42;

/**
 * Owns every ink stroke on the parchment: sampling pointer motion into
 * variable-width segments, ink spending, lifetime, sealing-circle detection,
 * ember fuse propagation and aether pylon links.
 */
export class InkSystem {
  segs: Seg[] = [];
  strokes: Stroke[] = [];
  current: Stroke | null = null;
  private nextId = 1;
  private lastX = 0;
  private lastY = 0;
  private lastT = 0;
  private curW = 12;
  /** pointer is down but the stroke was closed (aether linked / ink ran out) */
  locked = false;
  /** latest pointer speed for brush audio */
  speed = 0;
  private speedT = 0;

  constructor(private game: Game) {}

  get drawing(): boolean {
    return !!this.current;
  }

  begin(x: number, y: number, t: number, ink: InkType): void {
    this.end();
    this.locked = false;
    const g = this.game;
    if (g.ink < 2) {
      g.onInkEmpty();
      this.locked = true;
      return;
    }
    const s: Stroke = {
      id: this.nextId++,
      ink,
      pts: [x, y],
      segs: [],
      cost: 0,
      pylonA: -1,
      pylonB: -1,
      connected: false,
      finished: false,
      seed: Math.random() * 1000,
    };
    if (ink === 2) s.pylonA = this.pylonNear(x, y, -1);
    this.strokes.push(s);
    this.current = s;
    this.lastX = x;
    this.lastY = y;
    this.lastT = t;
    this.curW = 13;
    g.fx.dropletBurst(x, y, ink, 4);
  }

  extend(x: number, y: number, t: number): void {
    const s = this.current;
    if (!s) return;
    const dx = x - this.lastX;
    const dy = y - this.lastY;
    const d = Math.hypot(dx, dy);
    if (d < MIN_SEG_LEN) return;
    const dtMs = Math.max(1, t - this.lastT);
    const speed = (d / dtMs) * 1000;
    this.speed = speed;
    this.speedT = 0.08;
    // long jumps (fast flicks / dropped frames) are split into ~16px pieces
    const pieces = Math.max(1, Math.ceil(d / 18));
    const target = widthForSpeed(speed);
    const g = this.game;
    const sx = this.lastX;
    const sy = this.lastY;
    for (let i = 1; i <= pieces; i++) {
      const px = sx + (dx * i) / pieces;
      const py = sy + (dy * i) / pieces;
      const segLen = d / pieces;
      const cost = segLen * INK_COST[s.ink] * (g.brush === 'twin' && s.ink === 0 ? 1.35 : 1);
      if (!g.spendInk(cost)) {
        this.end();
        this.locked = true;
        g.onInkEmpty();
        return;
      }
      s.cost += cost;
      const w0 = this.curW;
      this.curW += (target - this.curW) * 0.45;
      this.addCenterSeg(s, px, py, w0, this.curW);
      if (!this.current) return; // sealed or linked
    }
    // sharp turns fling a few ink droplets
    const n = s.pts.length;
    if (n >= 6) {
      const ax = s.pts[n - 4] - s.pts[n - 6];
      const ay = s.pts[n - 3] - s.pts[n - 5];
      const bx = s.pts[n - 2] - s.pts[n - 4];
      const by = s.pts[n - 1] - s.pts[n - 3];
      const cos = (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1);
      if (cos < 0.55) g.fx.dropletBurst(s.pts[n - 4], s.pts[n - 3], s.ink, 3 + Math.round((1 - cos) * 3));
    }
    this.lastT = t;
  }

  private addCenterSeg(s: Stroke, x: number, y: number, w0: number, w: number): void {
    const g = this.game;
    const n = s.pts.length;
    const ax = s.pts[n - 2];
    const ay = s.pts[n - 1];
    s.pts.push(x, y);
    const idx = s.pts.length / 2 - 2;
    this.lastX = x;
    this.lastY = y;
    if (g.brush === 'twin' && s.ink === 0) {
      const len = Math.hypot(x - ax, y - ay) || 1;
      const nx = -(y - ay) / len;
      const ny = (x - ax) / len;
      const tw = Math.max(4, w * 0.62);
      this.pushSeg(s, ax + nx * TWIN_GAP, ay + ny * TWIN_GAP, x + nx * TWIN_GAP, y + ny * TWIN_GAP, w0 * 0.62, tw, idx, 1);
      this.pushSeg(s, ax - nx * TWIN_GAP, ay - ny * TWIN_GAP, x - nx * TWIN_GAP, y - ny * TWIN_GAP, w0 * 0.62, tw, idx, -1);
    } else {
      this.pushSeg(s, ax, ay, x, y, w0, w, idx, 0);
    }
    if (s.ink === 0) this.checkSeal(s);
    else if (s.ink === 2) this.checkLink(s, x, y);
  }

  private pushSeg(s: Stroke, ax: number, ay: number, bx: number, by: number, w0: number, w: number, idx: number, side: number): void {
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const now = this.game.time;
    const hp = s.ink === 0 ? 14 + w * 2.6 : 30;
    const seg: Seg = {
      ax,
      ay,
      bx,
      by,
      nx: -(by - ay) / len,
      ny: (bx - ax) / len,
      len,
      w,
      w0,
      born: now,
      expire: now + (s.ink === 2 ? 1.6 : INK_TTL),
      hp,
      maxHp: hp,
      ink: s.ink,
      stroke: s,
      idx,
      burn: -1,
      spread: false,
      dead: false,
      twin: side !== 0,
      side,
    };
    s.segs.push(seg);
    this.segs.push(seg);
    // cap: retire the oldest segments first
    let live = 0;
    for (const sg of this.segs) if (!sg.dead) live++;
    if (live > MAX_SEGMENTS) {
      for (const sg of this.segs) {
        if (!sg.dead && sg.stroke !== s) {
          sg.dead = true;
          if (--live <= MAX_SEGMENTS) break;
        }
      }
    }
  }

  /** Closed-loop detection: the newest centerline segment crossing an older one of the same stroke. */
  private checkSeal(s: Stroke): void {
    const p = s.pts;
    const k = p.length / 2 - 2; // newest segment index
    if (k < SEAL_MIN_VERTS) return;
    const ax = p[k * 2];
    const ay = p[k * 2 + 1];
    const bx = p[k * 2 + 2];
    const by = p[k * 2 + 3];
    for (let j = k - SEAL_MIN_VERTS; j >= 0; j--) {
      const h = segIntersect(ax, ay, bx, by, p[j * 2], p[j * 2 + 1], p[j * 2 + 2], p[j * 2 + 3]);
      if (!h) continue;
      const hx = h.x;
      const hy = h.y;
      const poly: number[] = [hx, hy];
      for (let i = j + 1; i <= k; i++) poly.push(p[i * 2], p[i * 2 + 1]);
      if (polygonArea(poly) < SEAL_MIN_AREA) return;
      // consume the loop: its segments flare into the seal; keep the tail before the crossing
      for (const sg of s.segs) if (sg.idx > j) sg.dead = true;
      s.segs = s.segs.filter((sg) => !sg.dead);
      s.pts.length = (j + 2) * 2;
      s.finished = true;
      this.current = null;
      this.game.onSeal(poly);
      // keep drawing seamlessly from the crossing point
      const t = this.lastT;
      this.begin(hx, hy, t, s.ink);
      this.lastX = hx;
      this.lastY = hy;
      return;
    }
  }

  private pylonNear(x: number, y: number, except: number): number {
    const ps = this.game.pylons;
    let best = -1;
    let bd = PYLON_SNAP * PYLON_SNAP;
    for (let i = 0; i < ps.length; i++) {
      if (i === except) continue;
      const d = dist2(x, y, ps[i].x, ps[i].y);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  }

  private checkLink(s: Stroke, x: number, y: number): void {
    if (s.pylonA < 0) {
      // allow starting the conductor slightly before reaching the first crystal
      if (s.pts.length <= 12) s.pylonA = this.pylonNear(x, y, -1);
      return;
    }
    const b = this.pylonNear(x, y, s.pylonA);
    if (b < 0) return;
    s.pylonB = b;
    s.connected = true;
    const now = this.game.time;
    for (const sg of s.segs) {
      sg.expire = now + AETHER_TTL;
      sg.born = now;
    }
    this.game.onAetherLinked(s);
    s.finished = true;
    this.current = null;
    this.locked = true;
  }

  end(): void {
    const s = this.current;
    if (!s) return;
    this.current = null;
    s.finished = true;
    if (s.segs.length === 0) {
      // a tap: no ink spent, nothing to keep
      this.strokes = this.strokes.filter((x) => x !== s);
      return;
    }
    if (s.ink === 2 && !s.connected) {
      // an unlinked conductor fizzles quickly and refunds half its ink
      const now = this.game.time;
      for (const sg of s.segs) sg.expire = Math.min(sg.expire, now + 0.6);
      this.game.refundInk(s.cost * 0.5);
      this.game.fx.floatText(this.lastX, this.lastY - 20, this.game.t('hintLinkFail'), '#2563EB', 15);
    }
  }

  /** Space / right-click / WIPE: dissolve every line and return 30% of its remaining ink. */
  wipe(): number {
    this.end();
    let refund = 0;
    const now = this.game.time;
    for (const sg of this.segs) {
      if (sg.dead) continue;
      const left = Math.max(0, (sg.expire - now) / Math.max(0.1, sg.expire - sg.born));
      refund += sg.len * INK_COST[sg.ink] * left * 0.3;
      sg.dead = true;
      if (Math.random() < 0.35) this.game.fx.dropletBurst((sg.ax + sg.bx) / 2, (sg.ay + sg.by) / 2, sg.ink, 1);
    }
    this.strokes = [];
    this.current = null;
    return refund;
  }

  /** ignite an ember segment (no-op for other inks / already burning) */
  ignite(seg: Seg): void {
    if (seg.ink !== 1 || seg.burn >= 0 || seg.dead) return;
    seg.burn = 0;
    this.game.onEmberIgnite(seg);
  }

  update(dt: number): void {
    const now = this.game.time;
    if (this.speedT > 0) {
      this.speedT -= dt;
      if (this.speedT <= 0) this.speed = 0;
    }
    let anyDead = false;
    for (const sg of this.segs) {
      if (sg.dead) {
        anyDead = true;
        continue;
      }
      if (sg.burn >= 0) {
        sg.burn += dt;
        if (!sg.spread && sg.burn >= BURN_SPREAD_AT) {
          sg.spread = true;
          this.spreadFire(sg);
        }
        if (sg.burn >= BURN_LIFE) sg.dead = true;
        continue;
      }
      if (sg.hp <= 0 || now >= sg.expire) {
        sg.dead = true;
        anyDead = true;
      }
    }
    if (anyDead || this.segs.length > MAX_SEGMENTS * 2) {
      this.segs = this.segs.filter((s) => !s.dead);
      for (const st of this.strokes) if (st.segs.some((s) => s.dead)) st.segs = st.segs.filter((s) => !s.dead);
      this.strokes = this.strokes.filter((st) => st.segs.length > 0 || st === this.current);
    }
  }

  private spreadFire(sg: Seg): void {
    const st = sg.stroke;
    // along its own fuse
    for (const o of st.segs) if (!o.dead && Math.abs(o.idx - sg.idx) === 1) this.ignite(o);
    // jump to any other ember line whose end touches this one
    const R = 20 * 20;
    for (const o of this.segs) {
      if (o.dead || o.ink !== 1 || o.burn >= 0 || o.stroke === st) continue;
      if (
        distPointSeg2(o.ax, o.ay, sg.ax, sg.ay, sg.bx, sg.by) < R ||
        distPointSeg2(o.bx, o.by, sg.ax, sg.ay, sg.bx, sg.by) < R ||
        distPointSeg2(sg.ax, sg.ay, o.ax, o.ay, o.bx, o.by) < R ||
        distPointSeg2(sg.bx, sg.by, o.ax, o.ay, o.bx, o.by) < R
      )
        this.ignite(o);
    }
  }

  /** ember segments inside a polygon (used by seals) */
  igniteInside(poly: number[]): void {
    for (const sg of this.segs) {
      if (sg.ink !== 1 || sg.dead || sg.burn >= 0) continue;
      if (pointInPolygon((sg.ax + sg.bx) / 2, (sg.ay + sg.by) / 2, poly)) this.ignite(sg);
    }
  }

  clear(): void {
    this.segs = [];
    this.strokes = [];
    this.current = null;
    this.locked = false;
  }

  liveCount(ink?: InkType): number {
    let n = 0;
    for (const s of this.segs) if (!s.dead && (ink === undefined || s.ink === ink)) n++;
    return n;
  }
}
