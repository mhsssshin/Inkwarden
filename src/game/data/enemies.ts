export type EnemyKind = 'wisp' | 'spitter' | 'lancer' | 'weaver' | 'nullifier' | 'mirror';
export type BossKind = 'serpent' | 'moth' | 'eraser';

export interface EnemyDef {
  hp: number;
  speed: number;
  radius: number;
  /** damage dealt to the lantern on contact */
  contact: number;
  gold: number;
  score: number;
  /** spawn budget cost used by the director */
  cost: number;
  /** ink-gnawing damage per second while pressed against a barrier */
  gnaw: number;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  wisp: { hp: 10, speed: 72, radius: 11, contact: 4, gold: 1, score: 10, cost: 1, gnaw: 22 },
  spitter: { hp: 24, speed: 44, radius: 17, contact: 8, gold: 3, score: 30, cost: 3, gnaw: 10 },
  lancer: { hp: 34, speed: 36, radius: 16, contact: 16, gold: 4, score: 40, cost: 4, gnaw: 10 },
  weaver: { hp: 64, speed: 28, radius: 22, contact: 12, gold: 6, score: 60, cost: 6, gnaw: 14 },
  nullifier: { hp: 54, speed: 36, radius: 20, contact: 12, gold: 6, score: 60, cost: 6, gnaw: 14 },
  mirror: { hp: 44, speed: 40, radius: 18, contact: 10, gold: 6, score: 60, cost: 5, gnaw: 10 },
};

export interface BossDef {
  hp: number;
  gold: number;
  score: number;
}

export const BOSSES: Record<BossKind, BossDef> = {
  // the serpent is defeated by head hits (4), hp is the hit count
  serpent: { hp: 4, gold: 120, score: 1500 },
  moth: { hp: 900, gold: 220, score: 3000 },
  eraser: { hp: 1200, gold: 400, score: 6000 },
};

/** damage an enemy projectile deals to the lantern */
export const SHOT_DAMAGE = 8;
/** base damage of a projectile once reflected (x2.5 of its 12 base) */
export const REFLECT_DAMAGE = 30;
