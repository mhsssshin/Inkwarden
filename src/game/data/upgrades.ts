export type UpgradeId = 'capacity' | 'flow' | 'reflect' | 'seal' | 'ward';

export interface UpgradeDef {
  id: UpgradeId;
  max: number;
  base: number;
  exp: number;
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'capacity', max: 8, base: 60, exp: 1.4 },
  { id: 'flow', max: 8, base: 70, exp: 1.45 },
  { id: 'reflect', max: 6, base: 80, exp: 1.45 },
  { id: 'seal', max: 6, base: 90, exp: 1.5 },
  { id: 'ward', max: 6, base: 65, exp: 1.4 },
];

export const upgradeCost = (u: UpgradeDef, lv: number): number => Math.round(u.base * Math.pow(lv + 1, u.exp));

export type BrushId = 'calligrapher' | 'twin' | 'phoenix';

export interface BrushDef {
  id: BrushId;
  cost: number;
}

export const BRUSHES: BrushDef[] = [
  { id: 'calligrapher', cost: 0 },
  { id: 'twin', cost: 500 },
  { id: 'phoenix', cost: 1200 },
];

export const BLESSING_COST = 100;
export const REKINDLE_COST = 120;

/** derived stats from save levels */
export function statsFor(levels: Record<UpgradeId, number>) {
  return {
    inkMax: 100 * (1 + 0.15 * levels.capacity),
    inkRegen: 11 * (1 + 0.12 * levels.flow),
    reflectMul: 1 + 0.15 * levels.reflect,
    sealMul: 1 + 0.2 * levels.seal,
    lanternMax: 100 + 20 * levels.ward,
  };
}
