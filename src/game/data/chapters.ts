import type { BossKind, EnemyKind } from './enemies';
import { ENEMIES } from './enemies';

export interface SpawnEntry {
  kind: EnemyKind;
  /** seconds after the wave started */
  at: number;
}

export interface WaveDef {
  spawns: SpawnEntry[];
  boss?: BossKind;
}

export interface ChapterDef {
  id: number;
  waves: WaveDef[];
  boss?: BossKind;
  pylons: boolean;
  /** new mechanic introduced at this chapter */
  unlock?: 'ember' | 'aether' | 'endless';
  /** global speed / hp multiplier */
  tier: number;
}

export const CHAPTER_COUNT = 15;

/** Tiny seeded RNG so every player sees the same hand-tuned chapter. */
function rng(seed: number): () => number {
  let s = seed * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

const POOLS: [number, EnemyKind[]][] = [
  [1, ['wisp', 'spitter']],
  [2, ['wisp', 'spitter', 'lancer']],
  [3, ['wisp', 'spitter', 'lancer', 'weaver']],
  [4, ['wisp', 'spitter', 'lancer', 'weaver', 'nullifier']],
  [6, ['wisp', 'spitter', 'lancer', 'weaver', 'nullifier', 'mirror']],
];

export function poolFor(ch: number): EnemyKind[] {
  let pool = POOLS[0][1];
  for (const [from, p] of POOLS) if (ch >= from) pool = p;
  return pool;
}

/** Build one wave by spending a budget on the chapter's enemy pool. */
export function buildWave(ch: number, wave: number, budget: number, seed: number, newest?: EnemyKind): WaveDef {
  const r = rng(seed);
  const pool = poolFor(ch);
  const spawns: SpawnEntry[] = [];
  let t = 0.6;
  const gap = Math.max(0.5, 1.3 - ch * 0.035 - wave * 0.05);
  // the newest enemy type always shows up early so the chapter teaches it
  if (newest) {
    spawns.push({ kind: newest, at: t });
    budget -= ENEMIES[newest].cost;
    t += gap * 1.6;
  }
  let guard = 0;
  while (budget > 0 && guard++ < 400) {
    const kind = pool[Math.floor(r() * pool.length)];
    const cost = ENEMIES[kind].cost;
    if (cost > budget && kind !== 'wisp') continue;
    if (kind === 'wisp') {
      // wisps arrive in small flocks
      const n = Math.min(Math.max(1, Math.floor(budget)), 2 + Math.floor(r() * 3));
      for (let i = 0; i < n; i++) spawns.push({ kind, at: t + i * 0.16 });
      budget -= n;
    } else {
      spawns.push({ kind, at: t });
      budget -= cost;
    }
    t += gap * (0.7 + r() * 0.8);
    // a breather every few spawns
    if (r() < 0.12) t += 2.2;
  }
  return { spawns };
}

const NEWEST: Partial<Record<number, EnemyKind>> = { 2: 'lancer', 3: 'weaver', 4: 'nullifier', 6: 'mirror' };

function makeChapter(id: number): ChapterDef {
  const boss: BossKind | undefined = id === 5 ? 'serpent' : id === 10 ? 'moth' : id === 15 ? 'eraser' : undefined;
  const waveCount = id <= 2 ? 3 : 4;
  const waves: WaveDef[] = [];
  for (let w = 0; w < waveCount; w++) {
    if (boss && w === waveCount - 1) {
      waves.push({ spawns: [], boss });
      continue;
    }
    const budget = 8 + id * 3.4 + w * 4.5;
    waves.push(buildWave(id, w, budget, id * 31 + w * 7, w === 0 ? NEWEST[id] : undefined));
  }
  if (id === 1) {
    // Chapter 01 is the tutorial: one slow spitter, then a flock to seal, then a short mix.
    waves[0] = { spawns: [{ kind: 'spitter', at: 0 }] };
    waves[1] = {
      spawns: [
        ...[0, 0.15, 0.3, 0.45, 0.6, 0.75].map((at) => ({ kind: 'wisp' as const, at })),
        { kind: 'spitter', at: 4.5 },
        ...[6, 6.2, 6.4].map((at) => ({ kind: 'wisp' as const, at })),
      ],
    };
  }
  return {
    id,
    waves,
    boss,
    pylons: id >= 6,
    unlock: id === 3 ? 'ember' : id === 6 ? 'aether' : undefined,
    tier: 1 + (id - 1) * 0.055,
  };
}

export const CHAPTERS: ChapterDef[] = Array.from({ length: CHAPTER_COUNT }, (_, i) => makeChapter(i + 1));

/** Endless Scroll: an ever-growing wave built from the full roster. */
export function endlessWave(n: number): WaveDef {
  const boss: BossKind | undefined = n > 0 && n % 6 === 0 ? (['serpent', 'moth', 'eraser'] as BossKind[])[(n / 6 - 1) % 3] : undefined;
  if (boss) return { spawns: [], boss };
  return buildWave(15, Math.min(6, n), 30 + n * 7, 1000 + n * 13);
}

export const inkUnlocked = (ink: 'obsidian' | 'ember' | 'aether', chapter: number, endless: boolean): boolean =>
  endless || ink === 'obsidian' || (ink === 'ember' && chapter >= 3) || (ink === 'aether' && chapter >= 6);
