import { TAU, rand } from '../core/math';
import type { FloatText, InkType, Particle, Ring, SealFx } from './types';

export const INK_COLORS = ['#1C1917', '#DC2626', '#2563EB'];
const DROP_COLORS = [
  ['#1C1917', '#292524', '#44403c'],
  ['#DC2626', '#b91c1c', '#f97316'],
  ['#2563EB', '#1d4ed8', '#60a5fa'],
];

const MAX_PARTICLES = 700;

/** Particle / text / ring pools for the "game juice" layer. */
export class Fx {
  particles: Particle[] = [];
  texts: FloatText[] = [];
  rings: Ring[] = [];
  seals: SealFx[] = [];
  /** full-screen flash (gold for perfect parries, red for lantern hits) */
  flash = 0;
  flashColor = '#ffd27a';
  /** brief vignette pulse when the lantern is hurt */
  hurt = 0;
  lowFx = false;

  private add(p: Particle): void {
    if (this.particles.length >= (this.lowFx ? MAX_PARTICLES / 2 : MAX_PARTICLES)) this.particles.shift();
    this.particles.push(p);
  }

  particle(x: number, y: number, vx: number, vy: number, life: number, size: number, color: string, kind: Particle['kind'], drag = 3, grav = 0): void {
    this.add({ x, y, vx, vy, life, max: life, size, color, kind, drag, grav, rot: Math.random() * TAU });
  }

  dropletBurst(x: number, y: number, ink: InkType, n: number, speed = 160): void {
    const cols = DROP_COLORS[ink];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const s = rand(0.3, 1) * speed;
      this.particle(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.35, 0.8), rand(1.5, 4.2), cols[i % cols.length], 0, 5, 0);
    }
  }

  sparks(x: number, y: number, color: string, n: number, speed = 320, life = 0.4): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const s = rand(0.35, 1) * speed;
      this.particle(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(life * 0.5, life), rand(1.2, 2.6), color, 1, 4);
    }
  }

  directional(x: number, y: number, dx: number, dy: number, color: string, n: number, spread = 0.7, speed = 380): void {
    const base = Math.atan2(dy, dx);
    for (let i = 0; i < n; i++) {
      const a = base + rand(-spread, spread);
      const s = rand(0.4, 1) * speed;
      this.particle(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.2, 0.45), rand(1.2, 2.4), color, 1, 5);
    }
  }

  smoke(x: number, y: number, n: number, color = 'rgba(28,25,23,0.5)', size = 14): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const s = rand(10, 60);
      this.particle(x + rand(-6, 6), y + rand(-6, 6), Math.cos(a) * s, Math.sin(a) * s - 20, rand(0.6, 1.2), rand(size * 0.6, size * 1.3), color, 2, 1.5);
    }
  }

  flames(x: number, y: number, n: number, power = 1): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const s = rand(30, 140) * power;
      this.particle(x, y, Math.cos(a) * s, Math.sin(a) * s - 40, rand(0.3, 0.65), rand(4, 10) * power, i % 3 === 0 ? '#fbbf24' : i % 3 === 1 ? '#f97316' : '#DC2626', 3, 2.5, -60);
    }
  }

  goldFlakes(x: number, y: number, n: number, speed = 200): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const s = rand(0.3, 1) * speed;
      this.particle(x, y, Math.cos(a) * s, Math.sin(a) * s - 40, rand(0.7, 1.3), rand(2.5, 5), i % 2 ? '#D97706' : '#fbbf24', 4, 2.2, 140);
    }
  }

  floatText(x: number, y: number, text: string, color: string, size = 18, life = 0.9): void {
    if (this.texts.length > 40) this.texts.shift();
    this.texts.push({ x, y, text, color, life, max: life, size, vy: -46 });
  }

  ring(x: number, y: number, r0: number, r1: number, color: string, life = 0.4, width = 3): void {
    if (this.rings.length > 40) this.rings.shift();
    this.rings.push({ x, y, r0, r1, life, max: life, color, width });
  }

  seal(pts: number[], cx: number, cy: number, kills: number): void {
    this.seals.push({ pts, cx, cy, life: 0.75, max: 0.75, kills });
  }

  update(dt: number): void {
    for (const p of this.particles) {
      p.life -= dt;
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k;
      p.vy = p.vy * k + p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += dt * 3;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const t of this.texts) {
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= 1 - 2.2 * dt;
    }
    this.texts = this.texts.filter((t) => t.life > 0);
    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const s of this.seals) s.life -= dt;
    this.seals = this.seals.filter((s) => s.life > 0);
    this.flash = Math.max(0, this.flash - dt * 3.5);
    this.hurt = Math.max(0, this.hurt - dt * 2.2);
  }

  clear(): void {
    this.particles = [];
    this.texts = [];
    this.rings = [];
    this.seals = [];
    this.flash = 0;
    this.hurt = 0;
  }
}
