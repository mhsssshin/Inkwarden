/**
 * Lightweight 2D geometry for the drawing engine: polyline sampling constants,
 * segment intersection, swept circle-vs-segment tests, mirror reflection and
 * closed-loop (sealing circle) polygon helpers. Allocation-free on hot paths.
 */

/** minimum pointer travel before a new vertex is committed */
export const MIN_SEG_LEN = 12;
/** hard cap on live ink segments (keeps collision + rendering at 60 FPS) */
export const MAX_SEGMENTS = 240;
/** default ink lifetime in seconds */
export const INK_TTL = 5.0;
/** a reflection within this window after the segment was drawn is a perfect parry */
export const PERFECT_WINDOW = 0.25;
/** loop must close against a segment at least this many vertices back */
export const SEAL_MIN_VERTS = 6;
/** minimum enclosed area for a sealing circle (px^2) */
export const SEAL_MIN_AREA = 2500;

export interface Hit {
  t: number;
  u: number;
  x: number;
  y: number;
}

const _hit: Hit = { t: 0, u: 0, x: 0, y: 0 };

/**
 * Intersection of segment AB with segment CD. Returns a shared Hit object
 * (t along AB, u along CD) or null. Copy the values if you need to keep them.
 */
export function segIntersect(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): Hit | null {
  const rX = bx - ax;
  const rY = by - ay;
  const sX = dx - cx;
  const sY = dy - cy;
  const den = rX * sY - rY * sX;
  if (Math.abs(den) < 1e-9) return null;
  const qpX = cx - ax;
  const qpY = cy - ay;
  const t = (qpX * sY - qpY * sX) / den;
  const u = (qpX * rY - qpY * rX) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  _hit.t = t;
  _hit.u = u;
  _hit.x = ax + rX * t;
  _hit.y = ay + rY * t;
  return _hit;
}

/** Squared distance from P to segment AB; also writes the closest point to `out`. */
export function distPointSeg2(
  px: number, py: number, ax: number, ay: number, bx: number, by: number,
  out?: { x: number; y: number; t: number },
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby;
  let t = len2 > 0 ? ((px - ax) * abx + (py - ay) * aby) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  if (out) {
    out.x = cx;
    out.y = cy;
    out.t = t;
  }
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

/** v' = v - 2 (v . n) n  with n a unit normal. Writes into `out`. */
export function reflect(vx: number, vy: number, nx: number, ny: number, out: { x: number; y: number }): void {
  const d = vx * nx + vy * ny;
  out.x = vx - 2 * d * nx;
  out.y = vy - 2 * d * ny;
}

/** Shoelace area (absolute) of a polygon given as flat [x0,y0,x1,y1,...]. */
export function polygonArea(pts: number[]): number {
  let a = 0;
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    a += pts[i * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[i * 2 + 1];
  }
  return Math.abs(a) / 2;
}

/** Ray-casting point-in-polygon test. */
export function pointInPolygon(x: number, y: number, pts: number[]): boolean {
  let inside = false;
  const n = pts.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[i * 2];
    const yi = pts[i * 2 + 1];
    const xj = pts[j * 2];
    const yj = pts[j * 2 + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function polygonCentroid(pts: number[]): { x: number; y: number } {
  let x = 0;
  let y = 0;
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    x += pts[i * 2];
    y += pts[i * 2 + 1];
  }
  return { x: x / n, y: y / n };
}

/** Stroke width from pointer speed: fast = thin sharp tip, slow = thick sturdy line. */
export function widthForSpeed(speed: number, min = 5, max = 16): number {
  const w = 18 - speed * 0.008;
  return w < min ? min : w > max ? max : w;
}
