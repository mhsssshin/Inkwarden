import type { CrazyGamesAdapter } from '../sdk/CrazyGamesAdapter';
import { CHAPTER_COUNT } from '../game/data/chapters';
import { BRUSHES, UPGRADES, type BrushId, type UpgradeId } from '../game/data/upgrades';

export const SAVE_KEY = 'inkwarden_save_v1';

export interface SaveData {
  version: 1;
  /** highest chapter cleared (0 = none) */
  cleared: number;
  gold: number;
  levels: Record<UpgradeId, number>;
  brushes: BrushId[];
  brush: BrushId;
  endlessBest: number;
  bestScore: number;
  /** per-chapter star rating 0..3 (index = chapter - 1) */
  stars: number[];
  muted: boolean;
  musicOn: boolean;
  shake: boolean;
  tutorialDone: boolean;
  plays: number;
  /** shade and boss kinds met so far (drives the first-sighting callout and the field guide) */
  seen: string[];
  /** one-time tips already shown */
  tips: string[];
}

function defaults(): SaveData {
  return {
    version: 1,
    cleared: 0,
    gold: 0,
    levels: { capacity: 0, flow: 0, reflect: 0, seal: 0, ward: 0 },
    brushes: ['calligrapher'],
    brush: 'calligrapher',
    endlessBest: 0,
    bestScore: 0,
    stars: new Array(CHAPTER_COUNT).fill(0),
    muted: false,
    musicOn: true,
    shake: true,
    tutorialDone: false,
    plays: 0,
    seen: [],
    tips: [],
  };
}

export class SaveManager {
  data: SaveData = defaults();

  constructor(private adapter: CrazyGamesAdapter) {}

  load(): SaveData {
    const raw = this.adapter.dataGet(SAVE_KEY);
    if (!raw) return (this.data = defaults());
    try {
      const p = JSON.parse(raw) as Record<string, unknown>;
      if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('save is not an object');
      const base = defaults();
      // every field is type-checked so a damaged save can never inject NaN / strings
      const num = (v: unknown, def: number, max = Number.MAX_SAFE_INTEGER) =>
        typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : def;
      const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
      const strs = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string' && x.length < 24))].slice(0, 64);
      const lv = (p.levels && typeof p.levels === 'object' ? p.levels : {}) as Record<string, unknown>;
      const levels = { ...base.levels };
      for (const u of UPGRADES) levels[u.id] = num(lv[u.id], 0, u.max);
      const validBrush = new Set<string>(BRUSHES.map((b) => b.id));
      const brushes = (Array.isArray(p.brushes) ? p.brushes : []).filter(
        (b): b is BrushId => typeof b === 'string' && validBrush.has(b),
      );
      if (!brushes.includes('calligrapher')) brushes.unshift('calligrapher');
      const stars = base.stars.map((_, i) => num(Array.isArray(p.stars) ? p.stars[i] : 0, 0, 3));
      const brush = typeof p.brush === 'string' && brushes.includes(p.brush as BrushId) ? (p.brush as BrushId) : 'calligrapher';
      this.data = {
        version: 1,
        cleared: num(p.cleared, 0, CHAPTER_COUNT),
        gold: num(p.gold, 0, 9_999_999),
        levels,
        brushes: [...new Set(brushes)],
        brush,
        endlessBest: num(p.endlessBest, 0),
        bestScore: num(p.bestScore, 0),
        stars,
        muted: bool(p.muted, false),
        musicOn: bool(p.musicOn, true),
        shake: bool(p.shake, true),
        tutorialDone: bool(p.tutorialDone, false),
        plays: num(p.plays, 0),
        seen: strs(p.seen),
        tips: strs(p.tips),
      };
    } catch (e) {
      console.warn('[Inkwarden] save data unreadable, starting fresh', e);
      this.data = defaults();
    }
    return this.data;
  }

  save(): void {
    try {
      this.adapter.dataSet(SAVE_KEY, JSON.stringify(this.data));
    } catch (e) {
      console.warn('[Inkwarden] save failed', e);
    }
  }

  reset(): void {
    this.data = defaults();
    this.save();
  }
}
