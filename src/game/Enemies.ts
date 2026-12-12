import { TAU, VIEW_H, VIEW_W, clamp, dist2, rand } from '../core/math';
import type { Game } from './Game';
import { distPointSeg2 } from './InkGeometry';
import type { Enemy } from './types';

export const LANTERN_R = 34;

/** Per-kind enemy brains. Movement is in px/s and every timer runs on the fixed step. */
export function updateEnemy(g: Game, e: Enemy, dt: number): void {
  e.t += dt;
  e.spawnT = Math.min(1, e.spawnT + dt * 2.5);
  if (e.flash > 0) e.flash -= dt;
  if (e.slow > 0) e.slow -= dt;
  if (e.mirrorReady > 0) e.mirrorReady -= dt;
  if (e.kind === 'boss') {
    updateBoss(g, e, dt);
    return;
  }
  const L = g.lantern;
  const dx = L.x - e.x;
  const dy = L.y - e.y;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  const sp = e.speed * (e.slow > 0 ? 0.38 : 1) * g.timeScale;
  const step = dt * g.timeScale;

  if (e.deflected) {
    e.x += e.vx * step;
    e.y += e.vy * step;
    e.cd -= step;
    g.fx.particle(e.x, e.y, rand(-20, 20), rand(-20, 20), 0.3, rand(3, 6), 'rgba(28,25,23,0.6)', 2, 2);
    if (e.cd <= 0 || e.x < -40 || e.x > VIEW_W + 40 || e.y < -40 || e.y > VIEW_H + 40) g.killEnemy(e, 'impact');
    return;
  }

  let mvx = ux * sp;
  let mvy = uy * sp;

  switch (e.kind) {
    case 'spitter':
    case 'mirror': {
      // lingering waves tighten the ring so the last shooters come within sealing reach
      const keep = (g.lingering ? 190 : 300) + (e.seed % 1) * 50;
      if (d < keep) {
        // strafe around the lantern at range
        const dir = e.seed > 0.5 ? 1 : -1;
        mvx = -uy * sp * 0.45 * dir + (d < keep - 30 ? -ux * sp * 0.6 : 0);
        mvy = ux * sp * 0.45 * dir + (d < keep - 30 ? -uy * sp * 0.6 : 0);
      }
      // never hover behind the bottom inkwell HUD or the screen edges
      if (e.y > 560) mvy -= sp * 0.9;
      if (e.y < 70) mvy += sp * 0.6;
      if (e.x < 60) mvx += sp * 0.6;
      if (e.x > VIEW_W - 60) mvx -= sp * 0.6;
      const onScreen = e.x > 30 && e.x < VIEW_W - 30 && e.y > 30 && e.y < VIEW_H - 30;
      if (onScreen && d < keep + 140) {
        e.cd -= step;
        if (e.cd <= 0.45 && e.state === 0) {
          e.state = 1; // wind-up (mouth glows)
        }
        if (e.cd <= 0) {
          e.state = 0;
          e.cd = g.tutorial ? 3.4 : e.kind === 'mirror' ? 3.1 : 2.6 / Math.sqrt(g.tier);
          const speed = g.tutorial ? 125 : 165 * Math.sqrt(g.tier);
          g.fireShot(e.x + ux * e.r, e.y + uy * e.r, L.x, L.y, speed, 2, false);
        }
      }
      break;
    }
    case 'lancer': {
      if (e.state === 0) {
        e.cd -= step;
        const onScreen = e.x > 40 && e.x < VIEW_W - 40 && e.y > 40 && e.y < VIEW_H - 40;
        if (d < 400 && onScreen && e.cd <= 0) {
          e.state = 1;
          e.cd2 = 1.0;
          e.aimX = ux;
          e.aimY = uy;
          g.audio.play('charge');
        }
      } else if (e.state === 1) {
        mvx = mvy = 0;
        e.cd2 -= step;
        // keep tracking for the first half of the aim, then lock
        if (e.cd2 > 0.5) {
          e.aimX = ux;
          e.aimY = uy;
        }
        if (e.cd2 <= 0) {
          e.state = 2;
          e.vx = e.aimX * 560;
          e.vy = e.aimY * 560;
          e.cd2 = 1.6;
        }
      } else {
        mvx = e.vx * (e.slow > 0 ? 0.5 : 1) * g.timeScale;
        mvy = e.vy * (e.slow > 0 ? 0.5 : 1) * g.timeScale;
        e.cd2 -= step;
        if (Math.random() < 0.5) g.fx.particle(e.x, e.y, rand(-15, 15), rand(-15, 15), 0.35, rand(3, 6), 'rgba(28,25,23,0.45)', 2, 2);
        if (e.cd2 <= 0 || e.x < -60 || e.x > VIEW_W + 60 || e.y < -60 || e.y > VIEW_H + 60) {
          e.state = 0;
          e.cd = 1.4;
        }
      }
      break;
    }
    case 'weaver': {
      e.cd -= step;
      // each weaver has a limited brood so a missed weaver never floods the page
      if (e.cd <= 0 && e.state < 8 && e.x > 0 && e.x < VIEW_W && e.y > 0 && e.y < VIEW_H) {
        e.cd = 5.2;
        e.state += 2;
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * TAU;
          g.spawnEnemy('wisp', e.x + Math.cos(a) * 26, e.y + Math.sin(a) * 26);
        }
        g.fx.dropletBurst(e.x, e.y, 0, 10, 140);
      }
      // weavers drift in a slow spiral instead of beelining
      mvx += -uy * sp * 0.6;
      mvy += ux * sp * 0.6;
      break;
    }
    case 'nullifier': {
      if (e.state === 0) {
        e.cd -= step;
        if (e.cd <= 0 && d < 470) {
          e.state = 1;
          e.cd2 = 0.85;
        }
      } else {
        mvx = mvy = 0;
        e.cd2 -= step;
        if (e.cd2 <= 0) {
          e.state = 0;
          e.cd = 4.2;
          g.nullShock(e.x, e.y, 175);
        }
      }
      break;
    }
    default:
      break;
  }

  e.x += mvx * dt;
  e.y += mvy * dt;

  // contact with the lantern
  if (d < e.r + LANTERN_R) {
    g.damageLantern(g.contactDamage(e), e.x, e.y);
    g.killEnemy(e, 'lantern');
  }
}

// --------------------------------------------------------------------- bosses

function serpentPath(th: number): { x: number; y: number } {
  return {
    x: VIEW_W / 2 + 545 * Math.cos(th),
    y: 352 + 238 * Math.sin(th) + 70 * Math.sin(th * 3),
  };
}

export function serpentNodes(e: Enemy): { x: number; y: number }[] {
  const tr = e.trail ?? [];
  const out: { x: number; y: number }[] = [];
  for (let i = 9; i < tr.length && out.length < 16; i += 9) out.push(tr[i]);
  return out;
}

function updateBoss(g: Game, e: Enemy, dt: number): void {
  const L = g.lantern;
  const step = dt * g.timeScale;
  if (e.boss === 'serpent') {
    const speed = (0.23 + (e.hitsTaken ?? 0) * 0.035) * (e.slow > 0 ? 0.5 : 1);
    e.aimX += step * speed * (e.seed > 0.5 ? 1 : -1);
    const p = serpentPath(e.aimX);
    e.vx = (p.x - e.x) / Math.max(dt, 1e-4);
    e.vy = (p.y - e.y) / Math.max(dt, 1e-4);
    e.x = p.x;
    e.y = p.y;
    const tr = (e.trail ??= []);
    tr.unshift({ x: e.x, y: e.y });
    if (tr.length > 160) tr.length = 160;
    e.cd -= step;
    if (e.cd <= 0) {
      e.cd = 1.55 - (e.hitsTaken ?? 0) * 0.12;
      const n = (e.hitsTaken ?? 0) >= 2 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * 0.22;
        const a = Math.atan2(L.y - e.y, L.x - e.x) + off;
        g.fireShot(e.x, e.y, e.x + Math.cos(a) * 100, e.y + Math.sin(a) * 100, 175, 2, false);
      }
    }
    e.cd2 -= step;
    if (e.cd2 <= 0) {
      e.cd2 = 7;
      const tail = tr[tr.length - 1];
      if (tail) for (let i = 0; i < 2; i++) g.spawnEnemy('wisp', tail.x + rand(-20, 20), tail.y + rand(-20, 20));
    }
    // the body chews through ink it slithers across
    if (Math.floor(e.t * 60) % 3 === 0) {
      const nodes = serpentNodes(e);
      for (const sg of g.inks.segs) {
        if (sg.dead || sg.ink === 2) continue;
        for (const n of nodes) {
          if (distPointSeg2(n.x, n.y, sg.ax, sg.ay, sg.bx, sg.by) < 24 * 24) {
            sg.hp -= 60 * dt * 3;
            break;
          }
        }
      }
    }
    return;
  }

  if (e.boss === 'moth') {
    // drift to a hover point, fire fans, sometimes a full ring
    if (e.state === 0 || dist2(e.x, e.y, e.aimX, e.aimY) < 30 * 30) {
      e.state = 1;
      const a = rand(-Math.PI * 0.92, -Math.PI * 0.08) + (Math.random() < 0.3 ? Math.PI : 0) * 0.2;
      const r = rand(270, 330);
      e.aimX = clamp(L.x + Math.cos(a) * r * 1.5, 120, VIEW_W - 120);
      e.aimY = clamp(L.y + Math.sin(a) * r, 175, VIEW_H - 210);
    }
    const k = 1 - Math.pow(0.35, step);
    e.x += (e.aimX - e.x) * k * (e.slow > 0 ? 0.5 : 1);
    e.y += (e.aimY - e.y) * k * (e.slow > 0 ? 0.5 : 1) + Math.sin(e.t * 3) * 0.4;
    e.cd -= step;
    if (e.cd <= 0) {
      e.phase = (e.phase ?? 0) + 1;
      const enraged = e.hp < e.maxHp * 0.5;
      e.cd = enraged ? 1.9 : 2.4;
      const base = Math.atan2(L.y - e.y, L.x - e.x);
      if (e.phase % 3 === 0) {
        const n = enraged ? 16 : 12;
        for (let i = 0; i < n; i++) {
          const a = base + (i / n) * TAU;
          g.fireShot(e.x, e.y, e.x + Math.cos(a), e.y + Math.sin(a), 150, 1, true);
        }
      } else {
        const n = enraged ? 7 : 5;
        const spread = 0.95;
        for (let i = 0; i < n; i++) {
          const a = base + (i / (n - 1) - 0.5) * spread;
          g.fireShot(e.x, e.y, e.x + Math.cos(a), e.y + Math.sin(a), 175, 1, true);
        }
      }
      g.audio.play('ignite');
    }
    if (e.hp < e.maxHp * 0.5) {
      e.cd2 -= step;
      if (e.cd2 <= 0) {
        e.cd2 = 11;
        g.spawnEnemy('spitter', e.x - 60, e.y);
        g.spawnEnemy('spitter', e.x + 60, e.y);
      }
    }
    return;
  }

  // The Great Eraser: descends slowly, erases nearby ink, fires shard rings.
  const stopY = L.y - 228;
  if (e.y < stopY) e.y += (e.y < 60 ? 70 : 24) * step * (e.slow > 0 ? 0.5 : 1);
  e.x = VIEW_W / 2 + Math.sin(e.t * 0.35) * 260;
  const ER = 105;
  for (const sg of g.inks.segs) {
    // a live lightning wall cannot be rubbed out
    if (sg.dead || (sg.ink === 2 && sg.stroke.connected)) continue;
    if (distPointSeg2(e.x, e.y, sg.ax, sg.ay, sg.bx, sg.by) < ER * ER) {
      sg.dead = true;
      if (Math.random() < 0.5) g.fx.particle((sg.ax + sg.bx) / 2, (sg.ay + sg.by) / 2, rand(-40, 40), rand(-60, -10), 0.6, rand(2, 4), '#e7d8b8', 0, 2, 80);
    }
  }
  e.cd -= step;
  if (e.cd <= 0) {
    const enraged = e.hp < e.maxHp * 0.34;
    e.cd = enraged ? 2.1 : 2.8;
    const n = enraged ? 12 : 9;
    const off = Math.random() * TAU;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * TAU;
      g.fireShot(e.x + Math.cos(a) * 60, e.y + Math.sin(a) * 50, e.x + Math.cos(a) * 200, e.y + Math.sin(a) * 200, 150, 0, false);
    }
    // plus one aimed shard straight at the lantern
    g.fireShot(e.x, e.y + 60, L.x, L.y, 190, 0, false);
  }
  e.cd2 -= step;
  if (e.cd2 <= 0) {
    e.cd2 = 9;
    if (Math.random() < 0.5) {
      g.spawnEnemy('nullifier', 60, rand(120, 500));
      g.spawnEnemy('nullifier', VIEW_W - 60, rand(120, 500));
    } else for (let i = 0; i < 5; i++) g.spawnEnemy('wisp', rand(100, VIEW_W - 100), -20);
  }
  // phase breaks at 66% / 33%: recoil upwards with a shockwave
  const ph = e.phase ?? 0;
  const ratio = e.hp / e.maxHp;
  if ((ph === 0 && ratio < 0.66) || (ph === 1 && ratio < 0.33)) {
    e.phase = ph + 1;
    e.y = Math.max(-40, e.y - 150);
    g.fx.ring(e.x, e.y, 30, 260, '#1C1917', 0.6, 6);
    g.engine.shake(10, 0.4);
    g.audio.play('bossHit');
    for (let i = 0; i < 6; i++) g.spawnEnemy('wisp', e.x + rand(-80, 80), e.y + rand(-30, 30));
  }
}
