import type { BossKind, EnemyKind } from './data/enemies';

/** 0 = Obsidian (barrier / mirror / seal), 1 = Ember (fuse), 2 = Aether (conductor) */
export type InkType = 0 | 1 | 2;
export const INK_NAMES = ['obsidian', 'ember', 'aether'] as const;

export interface Stroke {
  id: number;
  ink: InkType;
  /** centerline vertices, flat [x0,y0,x1,y1,...] */
  pts: number[];
  /** live segments that belong to this stroke, in drawing order */
  segs: Seg[];
  cost: number;
  /** aether: pylon index the stroke started on (-1 none) */
  pylonA: number;
  pylonB: number;
  connected: boolean;
  finished: boolean;
  /** aether arc flicker seed */
  seed: number;
}

export interface Seg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** unit normal */
  nx: number;
  ny: number;
  len: number;
  /** brush width in px */
  w: number;
  /** width at the start vertex (for tapered rendering) */
  w0: number;
  born: number;
  expire: number;
  hp: number;
  maxHp: number;
  ink: InkType;
  stroke: Stroke;
  /** centerline segment index inside the stroke */
  idx: number;
  /** ember: seconds since ignition, -1 = not burning */
  burn: number;
  spread: boolean;
  dead: boolean;
  /** twin-nib offset line */
  twin: boolean;
  /** 0 = centre line, 1 / -1 = twin-nib offset sides */
  side: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind | 'boss';
  boss?: BossKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  speed: number;
  /** generic timers */
  t: number;
  cd: number;
  cd2: number;
  state: number;
  aimX: number;
  aimY: number;
  slow: number;
  flash: number;
  blocked: boolean;
  dead: boolean;
  /** deflected lancer: flies as a missile and kills what it hits */
  deflected: boolean;
  mirrorReady: number;
  seed: number;
  spawnT: number;
  /** boss-only extra state */
  trail?: { x: number; y: number }[];
  phase?: number;
  hitsTaken?: number;
}

export interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** true once reflected by the player */
  friendly: boolean;
  dmg: number;
  fire: boolean;
  /** eraser shard / moth flame / spit: visual flavour */
  style: 0 | 1 | 2;
  life: number;
  bounces: number;
  dead: boolean;
  slowmo: boolean;
  /** last segment it bounced off (avoid double hits) */
  lastSeg: Seg | null;
  /** reflected shots gently home on the shade they were aimed at */
  target: Enemy | null;
  trail: number[];
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: 0 | 1 | 2 | 3 | 4; // 0 droplet, 1 spark, 2 smoke, 3 flame, 4 gold flake
  drag: number;
  grav: number;
  rot: number;
}

export interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  max: number;
  size: number;
  vy: number;
}

export interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  max: number;
  color: string;
  width: number;
}

export interface SealFx {
  pts: number[];
  cx: number;
  cy: number;
  life: number;
  max: number;
  kills: number;
}

export interface Pylon {
  x: number;
  y: number;
  /** seconds of active linkage remaining (visual glow) */
  live: number;
  pulse: number;
}
