import type { AudioManager } from '../core/AudioManager';
import type { Engine } from '../core/Engine';
import { TAU, VIEW_H, VIEW_W, clamp, dist2, rand } from '../core/math';
import type { PointerInput } from '../core/PointerInput';
import type { SaveManager } from '../core/SaveManager';
import type { CrazyGamesAdapter } from '../sdk/CrazyGamesAdapter';
import { CombatDirector } from './CombatDirector';
import { CHAPTERS, CHAPTER_COUNT, inkUnlocked, type WaveDef } from './data/chapters';
import { BOSSES, ENEMIES, REFLECT_DAMAGE, SHOT_DAMAGE, type BossKind, type EnemyKind } from './data/enemies';
import { t as tr, type LocaleKey } from './data/locales';
import { BLESSING_COST, REKINDLE_COST, statsFor, type BrushId } from './data/upgrades';
import { LANTERN_R, serpentNodes, updateEnemy } from './Enemies';
import { Fx, INK_COLORS } from './Fx';
import { PERFECT_WINDOW, distPointSeg2, pointInPolygon, polygonCentroid, reflect, segIntersect } from './InkGeometry';
import { InkSystem } from './InkSystem';
import { INK_NAMES, type Enemy, type InkType, type Pylon, type Seg, type Shot, type Stroke } from './types';

export type GameState = 'title' | 'menu' | 'playing' | 'paused' | 'revive' | 'result';

export interface UIHooks {
  showTitle(): void;
  showPause(): void;
  hidePause(): void;
  showRevive(): void;
  showResult(kind: 'clear' | 'defeat' | 'endless' | 'victory'): void;
  refreshHud(): void;
  banner(text: string, sub?: string, color?: string): void;
  /** a centre banner is on screen (callouts wait for it) */
  bannerBusy(): boolean;
}

export interface Hint {
  key: LocaleKey;
  sub?: LocaleKey;
  kind: 'line' | 'circle' | 'pylons' | 'text';
  t: number;
  dur: number;
}

/** a first-sighting card: who just arrived and how to beat it */
export interface Callout {
  key: PortraitKey;
  boss: boolean;
  target: Enemy | null;
  t: number;
  dur: number;
}

export type PortraitKey = EnemyKind | BossKind;

export type TipKey = 'tipGnaw' | 'tipHurt' | 'tipInk' | 'tipPerfect';

export interface RunStats {
  kills: number;
  gold: number;
  score: number;
  perfects: number;
  seals: number;
  combo: number;
  bestCombo: number;
  comboT: number;
  reviveUsed: boolean;
  rewardedUsed: boolean;
  lanternLowest: number;
  waves: number;
}

const freshRun = (): RunStats => ({
  kills: 0,
  gold: 0,
  score: 0,
  perfects: 0,
  seals: 0,
  combo: 0,
  bestCombo: 0,
  comboT: 0,
  reviveUsed: false,
  rewardedUsed: false,
  lanternLowest: 1,
  waves: 0,
});

const _v = { x: 0, y: 0 };
const _c = { x: 0, y: 0, t: 0 };

export class Game {
  readonly engine: Engine;
  readonly audio: AudioManager;
  readonly sdk: CrazyGamesAdapter;
  readonly save: SaveManager;
  input!: PointerInput;
  ui: UIHooks | null = null;

  readonly inks: InkSystem;
  readonly director: CombatDirector;
  readonly fx = new Fx();

  state: GameState = 'title';
  /** simulation seconds (advances only while playing) */
  time = 0;
  /** ambient seconds (title animation etc.) */
  ambient = 0;
  timeScale = 1;
  lantern = { x: VIEW_W / 2, y: 352, hp: 100, max: 100, hurtT: 0 };
  enemies: Enemy[] = [];
  shots: Shot[] = [];
  pylons: Pylon[] = [];
  stains: { x: number; y: number; r: number; life: number; seed: number; color: string }[] = [];
  ink = 100;
  inkMax = 100;
  inkRegen = 11;
  inkFlash = 0;
  selectedInk: InkType = 0;
  brush: BrushId = 'calligrapher';
  reflectMul = 1;
  sealMul = 1;
  blessing = false;
  chapterNum = 1;
  endless = false;
  tutorial = false;
  tier = 1;
  /** true when a wave has had nothing left to spawn for a while: stragglers press in */
  lingering = false;
  hint: Hint | null = null;
  callout: Callout | null = null;
  private calloutQueue: Callout[] = [];
  private tipQueue: TipKey[] = [];
  private spawningBoss = false;
  run: RunStats = freshRun();
  lastResult: { reward: number; stars: number; newBest: boolean; kind: string; claimed: boolean } = {
    reward: 0,
    stars: 0,
    newBest: false,
    kind: 'clear',
    claimed: false,
  };
  chaptersSinceMidgame = 0;
  bossRef: Enemy | null = null;
  bossIntro = 0;
  private nextId = 1;
  private gameplayActive = false;
  private tutorialSealDone = false;
  /** QA */
  debugHideHud = false;
  debugInvincible = false;
  /** QA: keep scripted timing independent of first-sighting slow motion */
  debugNoSlowmo = false;

  constructor(opts: { engine: Engine; audio: AudioManager; sdk: CrazyGamesAdapter; save: SaveManager }) {
    this.engine = opts.engine;
    this.audio = opts.audio;
    this.sdk = opts.sdk;
    this.save = opts.save;
    this.inks = new InkSystem(this);
    this.director = new CombatDirector(this);
  }

  t(key: LocaleKey, vars?: Record<string, string | number>): string {
    return tr(key, vars);
  }

  // ------------------------------------------------------------------ setup
  applySettings(): void {
    const d = this.save.data;
    this.audio.setMuted(d.muted);
    this.audio.setMusic(d.musicOn);
    this.engine.shakeEnabled = d.shake;
  }

  /** progress used for ink unlocks: anything the player has reached once stays unlocked */
  get progress(): number {
    return Math.max(this.chapterNum, Math.min(CHAPTER_COUNT, this.save.data.cleared + 1));
  }

  inkAvailable(ink: InkType): boolean {
    return inkUnlocked(INK_NAMES[ink], this.progress, this.endless);
  }

  startChapter(ch: number | 'endless'): void {
    const d = this.save.data;
    const st = statsFor(d.levels);
    this.endless = ch === 'endless';
    this.chapterNum = this.endless ? CHAPTER_COUNT : (ch as number);
    this.tutorial = !this.endless && this.chapterNum === 1;
    this.tier = this.endless ? CHAPTERS[CHAPTER_COUNT - 1].tier : CHAPTERS[this.chapterNum - 1].tier;
    this.inkMax = st.inkMax;
    this.inkRegen = st.inkRegen * (this.blessing ? 1.3 : 1);
    this.reflectMul = st.reflectMul;
    this.sealMul = st.sealMul;
    this.brush = d.brush;
    this.lantern.max = st.lanternMax;
    this.lantern.hp = st.lanternMax;
    this.lantern.hurtT = 0;
    this.ink = this.inkMax;
    this.enemies = [];
    this.shots = [];
    this.stains = [];
    this.inks.clear();
    this.fx.clear();
    this.run = freshRun();
    this.time = 0;
    this.timeScale = 1;
    this.hint = null;
    this.callout = null;
    this.calloutQueue.length = 0;
    this.tipQueue.length = 0;
    this.bossRef = null;
    this.bossIntro = 0;
    this.tutorialSealDone = false;
    if (!this.inkAvailable(this.selectedInk)) this.selectedInk = 0;
    const usePylons = this.endless || CHAPTERS[this.chapterNum - 1].pylons;
    this.pylons = usePylons
      ? [
          { x: 300, y: 200, live: 0, pulse: 0 },
          { x: 980, y: 200, live: 0, pulse: 0 },
          { x: 300, y: 520, live: 0, pulse: 0 },
          { x: 980, y: 520, live: 0, pulse: 0 },
        ]
      : [];
    this.director.start(ch);
    d.plays++;
    this.save.save();
    this.setState('playing');
    this.audio.setMode('battle');
    this.ui?.banner(
      this.endless ? this.t('endless') : this.t('chapterTitle', { n: this.chapterNum }),
      this.endless ? undefined : this.chapterSubtitle(),
    );
    this.ui?.refreshHud();
  }

  private chapterSubtitle(): string | undefined {
    const c = CHAPTERS[this.chapterNum - 1];
    if (c.boss) return `${this.t('bossIncoming')} · ${this.t(`boss_${c.boss}` as LocaleKey)}`;
    if (c.unlock === 'ember') return `${this.t('newInk')} · ${this.t('ink_ember')}`;
    if (c.unlock === 'aether') return `${this.t('newInk')} · ${this.t('ink_aether')}`;
    return undefined;
  }

  setState(s: GameState): void {
    this.state = s;
    const active = s === 'playing';
    if (active !== this.gameplayActive) {
      this.gameplayActive = active;
      if (active) this.sdk.gameplayStart();
      else this.sdk.gameplayStop();
    }
    if (!active) {
      this.inks.end();
      this.audio.brush(0, 0);
    }
    if (s === 'title' || s === 'menu') this.audio.setMode('menu');
    this.ui?.refreshHud();
  }

  pause(): void {
    if (this.state !== 'playing') return;
    this.input?.release();
    this.setState('paused');
    this.engine.pause();
    this.ui?.showPause();
  }

  resume(): void {
    if (this.state !== 'paused') return;
    this.engine.resume();
    this.setState('playing');
    this.ui?.hidePause();
  }

  quitToMenu(): void {
    this.engine.resume();
    this.enemies = [];
    this.shots = [];
    this.inks.clear();
    this.director.phase = 'done';
    this.blessing = false;
    this.setState('menu');
  }

  toggleMute(): void {
    this.save.data.muted = !this.save.data.muted;
    this.audio.setMuted(this.save.data.muted);
    this.save.save();
    this.ui?.refreshHud();
  }

  selectInk(ink: InkType): void {
    if (!this.inkAvailable(ink)) {
      this.audio.play('empty');
      return;
    }
    if (this.selectedInk !== ink) {
      this.selectedInk = ink;
      this.audio.play('switch');
      // switching mid-stroke starts a new stroke in the new ink
      if (this.inks.current && this.input?.active) {
        const c = this.inks.current;
        const n = c.pts.length;
        this.inks.begin(c.pts[n - 2], c.pts[n - 1], performance.now(), ink);
      }
    }
    this.ui?.refreshHud();
  }

  cycleInk(dir: number): void {
    for (let i = 1; i <= 3; i++) {
      const k = (((this.selectedInk + dir * i) % 3) + 3) % 3;
      if (this.inkAvailable(k as InkType)) {
        this.selectInk(k as InkType);
        return;
      }
    }
  }

  wipe(): void {
    if (this.state !== 'playing') return;
    if (this.inks.liveCount() === 0) return;
    const refund = this.inks.wipe();
    this.refundInk(refund);
    this.audio.play('wipe');
    if (refund > 1) this.fx.floatText(VIEW_W / 2, 610, `+${Math.round(refund)}`, '#1C1917', 18);
  }

  // ------------------------------------------------------------------ input
  pointerDown(x: number, y: number, t: number): void {
    this.audio.resume();
    if (this.state !== 'playing') return;
    if (!this.inkAvailable(this.selectedInk)) this.selectedInk = 0;
    this.inks.begin(x, y, t, this.selectedInk);
  }

  pointerMove(x: number, y: number, t: number): void {
    if (this.state !== 'playing' || this.inks.locked) return;
    this.inks.extend(x, y, t);
  }

  pointerUp(): void {
    this.inks.end();
    this.inks.locked = false;
  }

  spendInk(n: number): boolean {
    if (this.ink < n) return false;
    this.ink -= n;
    return true;
  }

  refundInk(n: number): void {
    this.ink = Math.min(this.inkMax, this.ink + n);
  }

  onInkEmpty(): void {
    if (this.inkFlash <= 0) {
      this.audio.play('empty');
      this.fx.floatText(this.input?.x ?? VIEW_W / 2, (this.input?.y ?? 400) - 24, this.t('inkEmpty'), '#DC2626', 16);
    }
    this.inkFlash = 0.6;
    if (!this.tutorial || this.director.waveIdx >= 2) this.tip('tipInk');
  }

  // ------------------------------------------------------------------ spawning
  spawnEnemy(kind: EnemyKind, x: number, y: number): Enemy {
    const def = ENEMIES[kind];
    const hpMul = this.endless ? 1 + this.director.waveIdx * 0.06 : this.tier;
    const e: Enemy = {
      id: this.nextId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      r: def.radius,
      hp: def.hp * hpMul,
      maxHp: def.hp * hpMul,
      speed: def.speed * Math.min(1.3, Math.pow(this.tier, 0.35)) * rand(0.92, 1.08),
      t: 0,
      cd: kind === 'spitter' || kind === 'mirror' ? (this.tutorial ? 0.6 : rand(1.0, 1.8)) : kind === 'weaver' ? 2.5 : rand(0.5, 1.5),
      cd2: 0,
      state: 0,
      aimX: 0,
      aimY: 0,
      slow: 0,
      flash: 0,
      blocked: false,
      dead: false,
      deflected: false,
      mirrorReady: 0,
      seed: Math.random(),
      spawnT: 0,
    };
    if (this.tutorial && kind === 'spitter' && this.director.waveIdx === 0) e.speed = 60;
    this.enemies.push(e);
    if (!this.spawningBoss) this.meet(kind, e);
    return e;
  }

  spawnBoss(kind: BossKind, scale = 1): void {
    const def = BOSSES[kind];
    this.spawningBoss = true;
    const e = this.spawnEnemy('wisp', VIEW_W / 2, -80);
    this.spawningBoss = false;
    e.kind = 'boss';
    e.boss = kind;
    e.hp = e.maxHp = kind === 'serpent' ? def.hp : def.hp * scale;
    e.hitsTaken = 0;
    e.phase = 0;
    e.cd = 2.2;
    e.cd2 = 4;
    if (kind === 'serpent') {
      e.r = 30;
      e.aimX = Math.PI; // start on the left side of the orbit
      e.x = 100;
      e.y = 352;
      e.trail = [];
    } else if (kind === 'moth') {
      e.r = 46;
      e.x = VIEW_W / 2;
      e.y = -60;
      e.state = 0;
    } else {
      e.r = 70;
      e.x = VIEW_W / 2;
      e.y = -90;
      e.cd = 3;
    }
    this.bossRef = e;
    this.bossIntro = 2.4;
    this.audio.setMode('boss');
    this.audio.play('boss');
    this.engine.shake(8, 0.6);
    this.ui?.banner(this.t(`boss_${kind}` as LocaleKey), this.t('bossIncoming'), '#DC2626');
    this.meet(kind, e, true);
  }

  // ------------------------------------------------------------------ teaching
  /** first sighting of a shade (or every boss fight): queue a card that says how to beat it */
  meet(key: PortraitKey, target: Enemy, boss = false): void {
    const seen = this.save.data.seen;
    const first = !seen.includes(key);
    if (first) {
      seen.push(key);
      this.save.save();
    }
    if (!first && !boss) return;
    // the tutorial teaches wisps and spitters with its own hints
    if (this.tutorial && (key === 'wisp' || key === 'spitter')) return;
    if (this.calloutQueue.some((c) => c.key === key) || this.callout?.key === key) return;
    this.calloutQueue.push({ key, boss, target, t: 0, dur: boss ? 7 : 6 });
  }

  /** a one-time tip, shown when no lesson is on screen */
  tip(key: TipKey): void {
    const tips = this.save.data.tips;
    if (tips.includes(key) || this.tipQueue.includes(key)) return;
    tips.push(key);
    this.save.save();
    this.tipQueue.push(key);
  }

  private updateTeaching(dt: number): void {
    const c = this.callout;
    if (c) {
      c.t += dt;
      if (c.target?.dead && c.t < c.dur - 0.6) c.target = null;
      if (c.t > c.dur) this.callout = null;
    }
    if (!this.callout && this.calloutQueue.length && this.bossIntro <= 0.6 && !this.ui?.bannerBusy()) this.callout = this.calloutQueue.shift()!;
    const h = this.hint;
    if (this.tipQueue.length && (!h || (h.kind === 'text' && h.t > 2.5 && h.key.startsWith('tip')))) {
      const key = this.tipQueue.shift()!;
      this.hint = { key, sub: `${key}Sub` as LocaleKey, kind: 'text', t: 0, dur: 6 };
    }
  }

  fireShot(x: number, y: number, tx: number, ty: number, speed: number, style: Shot['style'], fire: boolean): void {
    const a = Math.atan2(ty - y, tx - x);
    if (this.shots.length > 260) return;
    this.shots.push({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      r: style === 0 ? 8 : 7,
      friendly: false,
      dmg: SHOT_DAMAGE,
      fire,
      style,
      life: 9,
      bounces: 0,
      dead: false,
      slowmo: false,
      lastSeg: null,
      target: null,
      trail: [],
    });
    this.audio.play('shoot');
  }

  contactDamage(e: Enemy): number {
    return e.kind === 'boss' ? 20 : ENEMIES[e.kind].contact;
  }

  liveEnemies(): number {
    let n = 0;
    for (const e of this.enemies) if (!e.dead) n++;
    return n;
  }

  // ------------------------------------------------------------------ damage
  damageEnemy(e: Enemy, dmg: number, src: 'reflect' | 'seal' | 'fire' | 'zap' | 'impact', hx?: number, hy?: number): void {
    if (e.dead) return;
    if (e.kind === 'boss' && e.boss === 'serpent') {
      // only head hits count; each source counts as one hit with a short grace window
      if ((e.flash ?? 0) > 0.05 || src === 'zap' || src === 'fire') return;
      e.hitsTaken = (e.hitsTaken ?? 0) + 1;
      e.hp = Math.max(0, e.maxHp - e.hitsTaken);
      e.flash = 0.6;
      this.engine.freeze(80);
      this.engine.shake(9, 0.4);
      this.audio.play('bossHit');
      this.fx.ring(e.x, e.y, 20, 120, '#D97706', 0.5, 5);
      this.fx.dropletBurst(e.x, e.y, 0, 24, 300);
      this.fx.floatText(e.x, e.y - 50, `${e.hitsTaken}/4`, '#D97706', 28, 1.1);
      if (e.hp <= 0) this.killEnemy(e, src);
      return;
    }
    e.hp -= dmg;
    e.flash = 0.12;
    if (dmg >= 25 && src !== 'zap') this.fx.floatText(hx ?? e.x, (hy ?? e.y) - e.r - 6, String(Math.round(dmg)), src === 'fire' ? '#DC2626' : '#1C1917', e.kind === 'boss' ? 22 : 16, 0.6);
    if (e.kind === 'boss' && src !== 'zap') this.audio.play('bossHit', 0.4);
    if (e.hp <= 0) this.killEnemy(e, src);
  }

  killEnemy(e: Enemy, cause: string): void {
    if (e.dead) return;
    e.dead = true;
    const viaLantern = cause === 'lantern';
    const color = '#1C1917';
    if (e.kind === 'boss') {
      const def = BOSSES[e.boss!];
      this.run.gold += def.gold;
      this.run.score += def.score;
      this.run.kills++;
      this.engine.freeze(160);
      this.engine.shake(18, 0.9);
      this.fx.flash = 1;
      this.fx.flashColor = '#ffe2a0';
      for (let i = 0; i < 6; i++) this.fx.ring(e.x, e.y, 20 + i * 10, 260 + i * 60, i % 2 ? '#D97706' : '#1C1917', 0.6 + i * 0.12, 6);
      this.fx.dropletBurst(e.x, e.y, 0, 70, 520);
      this.fx.goldFlakes(e.x, e.y, 60, 380);
      if (e.trail) for (const n of serpentNodes(e)) this.fx.dropletBurst(n.x, n.y, 0, 10, 240);
      this.addStain(e.x, e.y, e.r * 2.2);
      this.audio.play('victory');
      this.sdk.happytime();
      this.bossRef = null;
      this.audio.setMode('battle');
      // banish the rest of the boss's brood
      for (const o of this.enemies) if (!o.dead && o !== e) this.killEnemy(o, 'seal');
      for (const s of this.shots) if (!s.friendly) s.dead = true;
      this.ui?.banner(this.t('bossDefeated'), this.t(`boss_${e.boss}` as LocaleKey), '#D97706');
      return;
    }
    const def = ENEMIES[e.kind as EnemyKind];
    this.fx.dropletBurst(e.x, e.y, 0, viaLantern ? 6 : 14, viaLantern ? 120 : 240);
    this.fx.smoke(e.x, e.y, viaLantern ? 2 : 4);
    if (viaLantern) return;
    this.addStain(e.x, e.y, e.r * 1.4);
    // combo chain
    this.run.combo = this.run.comboT > 0 ? this.run.combo + 1 : 1;
    this.run.comboT = 1.5;
    this.run.bestCombo = Math.max(this.run.bestCombo, this.run.combo);
    const mult = 1 + Math.min(20, this.run.combo) * 0.05;
    this.run.kills++;
    this.run.score += Math.round(def.score * mult);
    this.run.gold += def.gold;
    this.fx.goldFlakes(e.x, e.y, 3 + def.gold, 140);
    this.fx.floatText(e.x, e.y - 10, `+${def.gold}`, '#B45309', 14, 0.7);
    if (this.run.combo >= 3 && this.run.combo % 1 === 0) this.fx.floatText(e.x, e.y - 34, this.t('combo', { n: this.run.combo }), '#D97706', 15 + Math.min(10, this.run.combo), 0.8);
    this.audio.play('kill');
    void color;
  }

  addStain(x: number, y: number, r: number, color = '28,25,23'): void {
    if (this.stains.length > 46) this.stains.shift();
    this.stains.push({ x, y, r, life: 14, seed: Math.random() * 1000, color });
  }

  damageLantern(n: number, fromX: number, fromY: number): void {
    if (this.state !== 'playing') return;
    if (this.debugInvincible) n = 0;
    this.lantern.hp = Math.max(0, this.lantern.hp - n);
    this.lantern.hurtT = 0.5;
    this.run.lanternLowest = Math.min(this.run.lanternLowest, this.lantern.hp / this.lantern.max);
    this.fx.hurt = 1;
    this.engine.shake(6 + n * 0.4, 0.3);
    this.audio.play('hurt');
    this.fx.directional(this.lantern.x, this.lantern.y, fromX - this.lantern.x, fromY - this.lantern.y, '#DC2626', 10, 0.6, 260);
    if (n > 0) this.fx.floatText(this.lantern.x, this.lantern.y - 60, `-${Math.round(n)}`, '#DC2626', 20, 0.8);
    if (n > 0) this.tip('tipHurt');
    if (this.lantern.hp <= 0) this.onLanternOut();
  }

  // ------------------------------------------------------------------ ink events
  onSeal(poly: number[]): void {
    const c = polygonCentroid(poly);
    let kills = 0;
    const dmgBoss = 140 * this.sealMul;
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.kind === 'boss') {
        // a boss must have its core inside the circle
        if (pointInPolygon(e.x, e.y, poly)) {
          this.damageEnemy(e, dmgBoss, 'seal');
          kills++;
        }
        continue;
      }
      if (pointInPolygon(e.x, e.y, poly)) {
        this.killEnemy(e, 'seal');
        kills++;
      }
    }
    for (const s of this.shots) {
      if (!s.dead && !s.friendly && pointInPolygon(s.x, s.y, poly)) {
        s.dead = true;
        this.fx.goldFlakes(s.x, s.y, 4, 120);
      }
    }
    this.inks.igniteInside(poly);
    const refund = this.inkMax * 0.1 * this.sealMul + kills * 4 * this.sealMul;
    this.refundInk(refund);
    this.run.seals++;
    this.run.score += 50 * kills * kills;
    this.fx.seal(poly, c.x, c.y, kills);
    this.fx.goldFlakes(c.x, c.y, 18 + kills * 4, 260);
    this.fx.ring(c.x, c.y, 10, 160, '#D97706', 0.55, 4);
    this.engine.shake(4 + Math.min(10, kills * 1.5), 0.35);
    if (kills >= 3) this.engine.freeze(60);
    this.audio.play('seal');
    this.fx.floatText(c.x, c.y - 10, kills > 0 ? this.t('sealed', { n: kills }) : this.t('sealedEmpty'), '#B45309', 22 + Math.min(12, kills * 2), 1.1);
    if (this.tutorial && this.director.waveIdx === 1) {
      this.tutorialSealDone = true;
      if (this.hint?.kind === 'circle') this.hint = null;
    }
  }

  onEmberIgnite(seg: Seg): void {
    const mx = (seg.ax + seg.bx) / 2;
    const my = (seg.ay + seg.by) / 2;
    const R = 50;
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (dist2(e.x, e.y, mx, my) < (R + e.r) * (R + e.r)) this.damageEnemy(e, 26, 'fire', mx, my);
    }
    for (const s of this.shots) if (!s.dead && !s.friendly && dist2(s.x, s.y, mx, my) < 30 * 30) s.dead = true;
    this.fx.flames(mx, my, 5, 1);
    if (Math.random() < 0.4) this.fx.smoke(mx, my, 1, 'rgba(60,40,30,0.35)', 12);
    if (Math.random() < 0.2) this.addStain(mx, my, 12, '120,40,20');
    this.audio.play('burn');
    this.engine.shake(1.5, 0.12);
  }

  onAetherLinked(s: Stroke): void {
    const a = this.pylons[s.pylonA];
    const b = this.pylons[s.pylonB];
    if (a) a.live = 6;
    if (b) b.live = 6;
    this.audio.play('connect');
    this.fx.sparks(b?.x ?? 0, b?.y ?? 0, '#60a5fa', 20, 300);
    this.fx.sparks(a?.x ?? 0, a?.y ?? 0, '#60a5fa', 20, 300);
    this.engine.shake(3, 0.2);
    if (this.hint?.kind === 'pylons') this.hint = null;
  }

  nullShock(x: number, y: number, r: number): void {
    let n = 0;
    for (const sg of this.inks.segs) {
      if (sg.dead || sg.ink !== 0) continue;
      if (distPointSeg2(x, y, sg.ax, sg.ay, sg.bx, sg.by) < r * r) {
        sg.dead = true;
        n++;
        if (n % 2 === 0) this.fx.dropletBurst((sg.ax + sg.bx) / 2, (sg.ay + sg.by) / 2, 0, 2, 200);
      }
    }
    this.fx.ring(x, y, 10, r, 'rgba(28,25,23,0.8)', 0.45, 5);
    this.fx.ring(x, y, 10, r * 0.8, 'rgba(220,38,38,0.6)', 0.35, 2);
    this.audio.play('shock');
    this.engine.shake(3, 0.2);
  }

  // ------------------------------------------------------------------ flow
  onWaveStart(idx: number, wave: WaveDef): void {
    this.run.waves = idx;
    if (idx > 0 || this.endless) {
      const n = this.director.waveCount;
      this.ui?.banner(this.endless ? this.t('waveEndless', { w: idx + 1 }) : this.t('wave', { w: idx + 1, n }));
      this.audio.play('wave');
    }
    // contextual teaching hints
    if (this.tutorial) {
      if (idx === 0) this.hint = { key: 'hintReflect', sub: 'hintReflectSub', kind: 'line', t: 0, dur: 999 };
      else if (idx === 1) this.hint = { key: 'hintSeal', sub: 'hintSealSub', kind: 'circle', t: 0, dur: 999 };
      else if (idx === 2) this.hint = { key: this.input?.lastType === 'touch' ? 'hintWipeTouch' : 'hintWipeDesk', sub: 'hintWipeSub', kind: 'text', t: 0, dur: 6 };
    } else if (!this.endless && idx === 0) {
      const c = CHAPTERS[this.chapterNum - 1];
      if (c.unlock === 'ember') {
        this.hint = { key: 'hintEmber', sub: 'hintEmberSub', kind: 'text', t: 0, dur: 8 };
        this.selectInk(1);
        this.audio.play('unlock');
      } else if (c.unlock === 'aether') {
        this.hint = { key: 'hintAether', sub: 'hintAetherSub', kind: 'pylons', t: 0, dur: 10 };
        this.selectInk(2);
        this.audio.play('unlock');
      }
    }
    void wave;
  }

  onWaveCleared(idx: number): void {
    this.run.waves = idx + 1;
    if (this.tutorial && this.hint && this.hint.kind !== 'text') this.hint = null;
    if (this.endless) {
      this.run.gold += 6 + idx * 2;
      this.run.score += 200 * (idx + 1);
    }
  }

  onChapterClear(): void {
    const d = this.save.data;
    const ratio = this.lantern.hp / this.lantern.max;
    const stars = this.run.reviveUsed ? 1 : ratio >= 0.7 ? 3 : ratio >= 0.35 ? 2 : 1;
    const bonus = 25 + this.chapterNum * 12 + stars * 10;
    this.run.gold += bonus;
    const firstClear = this.chapterNum > d.cleared;
    d.cleared = Math.max(d.cleared, this.chapterNum);
    d.stars[this.chapterNum - 1] = Math.max(d.stars[this.chapterNum - 1] ?? 0, stars);
    if (this.chapterNum === 1) d.tutorialDone = true;
    const newBest = this.run.score > d.bestScore;
    if (newBest) d.bestScore = this.run.score;
    this.save.save();
    this.blessing = false;
    this.lastResult = { reward: this.run.gold, stars, newBest, kind: 'clear', claimed: false };
    for (const s of this.shots) s.dead = true;
    this.inks.end();
    this.audio.play('victory');
    if (newBest && !CHAPTERS[this.chapterNum - 1].boss) this.sdk.happytime();
    this.chaptersSinceMidgame++;
    const victory = this.chapterNum === CHAPTER_COUNT && firstClear;
    // let the final kill breathe before the results card
    window.setTimeout(() => {
      if (this.state !== 'playing') return;
      this.setState('result');
      this.ui?.showResult(victory ? 'victory' : 'clear');
    }, 1300);
  }

  canRevive(): boolean {
    return !this.run.reviveUsed && this.director.waveIdx >= 2;
  }

  private onLanternOut(): void {
    this.inks.end();
    this.input?.release();
    this.fx.flash = 0.8;
    this.fx.flashColor = '#1C1917';
    this.engine.freeze(200);
    this.audio.play('defeat');
    if (this.canRevive()) {
      this.setState('revive');
      this.ui?.showRevive();
    } else {
      this.finishDefeat();
    }
  }

  rekindle(): void {
    this.run.reviveUsed = true;
    this.lantern.hp = Math.round(this.lantern.max * 0.5);
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.kind === 'boss') continue;
      if (dist2(e.x, e.y, this.lantern.x, this.lantern.y) < 330 * 330) this.killEnemy(e, 'seal');
    }
    for (const s of this.shots) if (!s.friendly) s.dead = true;
    this.fx.ring(this.lantern.x, this.lantern.y, 20, 340, '#D97706', 0.8, 8);
    this.fx.goldFlakes(this.lantern.x, this.lantern.y, 50, 360);
    this.audio.play('unlock');
    this.engine.resume();
    this.setState('playing');
  }

  rekindleWithGold(): boolean {
    if (this.save.data.gold < REKINDLE_COST) return false;
    this.save.data.gold -= REKINDLE_COST;
    this.save.save();
    this.rekindle();
    return true;
  }

  finishDefeat(): void {
    const d = this.save.data;
    let newBest = false;
    if (this.endless) {
      newBest = this.run.waves > d.endlessBest;
      if (newBest) {
        d.endlessBest = this.run.waves;
        this.sdk.happytime();
      }
    }
    if (this.run.score > d.bestScore) d.bestScore = this.run.score;
    this.save.save();
    this.blessing = false;
    this.lastResult = { reward: this.run.gold, stars: 0, newBest, kind: this.endless ? 'endless' : 'defeat', claimed: false };
    this.setState('result');
    this.ui?.showResult(this.endless ? 'endless' : 'defeat');
  }

  claimReward(mult: number): void {
    if (this.lastResult.claimed) return;
    this.lastResult.claimed = true;
    this.lastResult.reward = Math.round(this.lastResult.reward * mult);
    this.save.data.gold += this.lastResult.reward;
    this.save.save();
    this.audio.play('gold');
  }

  buyBlessing(): boolean {
    if (this.blessing || this.save.data.gold < BLESSING_COST) return false;
    this.save.data.gold -= BLESSING_COST;
    this.save.save();
    this.blessing = true;
    return true;
  }

  /** next chapter to play from the title PLAY button */
  get nextChapter(): number {
    return Math.min(CHAPTER_COUNT, this.save.data.cleared + 1);
  }

  // ------------------------------------------------------------------ update
  update(dt: number): void {
    this.ambient += dt;
    for (const p of this.pylons) p.pulse += dt;
    if (this.state !== 'playing') {
      // title / scriptorium ambience: gold motes rising from the lantern
      if ((this.state === 'title' || this.state === 'menu') && Math.random() < 0.18) {
        const a = Math.random() * TAU;
        const r = 30 + Math.random() * 120;
        this.fx.particle(this.lantern.x + Math.cos(a) * r, this.lantern.y + Math.sin(a) * r * 0.6, rand(-8, 8), rand(-36, -14), rand(1.6, 3), rand(1.5, 3), Math.random() < 0.5 ? '#fbbf24' : '#D97706', 4, 0.2, -4);
      }
      this.fx.update(dt);
      return;
    }
    this.time += dt;
    const run = this.run;
    if (run.comboT > 0) {
      run.comboT -= dt;
      if (run.comboT <= 0) run.combo = 0;
    }
    if (this.inkFlash > 0) this.inkFlash -= dt;
    if (this.lantern.hurtT > 0) this.lantern.hurtT -= dt;
    if (this.bossIntro > 0) this.bossIntro -= dt;
    if (this.hint) {
      this.hint.t += dt;
      if (this.hint.t > this.hint.dur) this.hint = null;
    }
    this.updateTeaching(dt);
    // tutorial slow motion: the first shot hangs in the air until a line is drawn
    let want = 1;
    if (this.tutorial && this.director.waveIdx === 0 && this.hint?.kind === 'line') {
      const live = this.inks.liveCount(0) > 0 || this.inks.drawing;
      for (const s of this.shots) if (!s.friendly && !s.dead && s.x < 1000 && s.x > 820 && !live) want = 0.22;
    }
    // a new shade gets a moment of slow motion so its card can be read
    if (this.callout && !this.callout.boss && this.callout.t < 1.6 && !this.debugNoSlowmo) want = Math.min(want, 0.35);
    this.timeScale += (want - this.timeScale) * Math.min(1, dt * 8);

    // ink regeneration
    if (!this.inks.drawing) this.ink = Math.min(this.inkMax, this.ink + this.inkRegen * dt);
    else this.ink = Math.min(this.inkMax, this.ink + this.inkRegen * 0.35 * dt);

    this.inks.update(dt);
    this.director.update(dt);
    for (const p of this.pylons) if (p.live > 0) p.live -= dt;

    for (const e of this.enemies) if (!e.dead) updateEnemy(this, e, dt);
    this.collideEnemies(dt);
    this.updateShots(dt);
    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.shots.some((s) => s.dead)) this.shots = this.shots.filter((s) => !s.dead);
    for (const s of this.stains) s.life -= dt;
    if (this.stains.length && this.stains[0].life <= 0) this.stains = this.stains.filter((s) => s.life > 0);
    this.fx.update(dt);
    this.audio.brush(this.inks.drawing ? this.inks.speed : 0, this.selectedInk);
  }

  private collideEnemies(dt: number): void {
    const segs = this.inks.segs;
    const es = this.enemies;
    for (const e of es) {
      if (e.dead) continue;
      e.blocked = false;
      if (e.kind === 'boss') {
        // lightning & fire still hurt bosses
        for (const sg of segs) {
          if (sg.dead) continue;
          if (sg.ink === 2 && sg.stroke.connected) {
            if (distPointSeg2(e.x, e.y, sg.ax, sg.ay, sg.bx, sg.by) < (e.r + 14) ** 2) {
              this.damageEnemy(e, 22 * dt, 'zap');
              e.slow = 0.3;
              break;
            }
          }
        }
        continue;
      }
      const charging = e.kind === 'lancer' && e.state === 2;
      for (const sg of segs) {
        if (sg.dead) continue;
        const rr = e.r + sg.w * 0.5;
        const d2 = distPointSeg2(e.x, e.y, sg.ax, sg.ay, sg.bx, sg.by, _c);
        if (sg.ink === 0) {
          if (d2 >= rr * rr || e.deflected) continue;
          let nx = e.x - _c.x;
          let ny = e.y - _c.y;
          let nl = Math.hypot(nx, ny);
          if (nl < 1e-4) {
            nx = sg.nx;
            ny = sg.ny;
            nl = 1;
          }
          nx /= nl;
          ny /= nl;
          if (charging) {
            // the lance glances off the barrier and becomes a missile
            reflect(e.vx, e.vy, nx, ny, _v);
            const sp = Math.hypot(_v.x, _v.y) || 1;
            e.vx = (_v.x / sp) * 600;
            e.vy = (_v.y / sp) * 600;
            e.deflected = true;
            e.cd = 1.6;
            e.x = _c.x + nx * (rr + 1);
            e.y = _c.y + ny * (rr + 1);
            sg.hp -= 18;
            this.fx.directional(_c.x, _c.y, nx, ny, '#D97706', 14, 0.8, 380);
            this.audio.play('reflect', 1.2);
            this.engine.freeze(45);
            this.engine.shake(4, 0.2);
            if (this.time - sg.born < PERFECT_WINDOW) this.onPerfect(_c.x, _c.y);
            break;
          }
          e.x = _c.x + nx * rr;
          e.y = _c.y + ny * rr;
          e.blocked = true;
          sg.hp -= ENEMIES[e.kind as EnemyKind].gnaw * dt;
          if (sg.hp < 0.5 * sg.maxHp) this.tip('tipGnaw');
          if (Math.random() < 0.08) this.fx.dropletBurst(_c.x, _c.y, 0, 1, 80);
        } else if (sg.ink === 1) {
          if (sg.burn >= 0 && d2 < (e.r + 22) ** 2) this.damageEnemy(e, 40 * dt, 'fire');
        } else if (sg.stroke.connected && d2 < (e.r + 14) ** 2) {
          if (e.slow <= 0.2) this.audio.play('zap');
          e.slow = 0.6;
          this.damageEnemy(e, 34 * dt, 'zap');
          if (Math.random() < 0.15) this.fx.sparks(e.x, e.y, '#93c5fd', 2, 160, 0.25);
        }
      }
      // deflected lancers smash whatever they touch
      if (e.deflected) {
        for (const o of es) {
          if (o === e || o.dead) continue;
          if (dist2(e.x, e.y, o.x, o.y) < (e.r + o.r) ** 2) {
            if (o.kind === 'boss' && o.boss === 'serpent') {
              this.damageEnemy(o, 1, 'impact');
            } else this.damageEnemy(o, 90, 'impact', o.x, o.y);
            this.fx.dropletBurst(o.x, o.y, 0, 10, 260);
            this.killEnemy(e, 'impact');
            break;
          }
        }
      }
    }
    // soft separation so crowds read as individuals
    for (let i = 0; i < es.length; i++) {
      const a = es[i];
      if (a.dead || a.kind === 'boss' || a.deflected) continue;
      for (let j = i + 1; j < es.length; j++) {
        const b = es[j];
        if (b.dead || b.kind === 'boss' || b.deflected) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const rr = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 < rr * rr && d2 > 1e-3) {
          const d = Math.sqrt(d2);
          const push = (rr - d) * 0.5;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  private onPerfect(x: number, y: number): void {
    this.run.perfects++;
    this.engine.freeze(40);
    this.fx.flash = 0.55;
    this.fx.flashColor = '#ffd27a';
    this.fx.ring(x, y, 6, 90, '#D97706', 0.4, 4);
    this.fx.goldFlakes(x, y, 14, 220);
    this.refundInk(this.inkMax * 0.25);
    this.audio.play('perfect');
    this.fx.floatText(x, y - 26, this.t('perfect'), '#B45309', 24, 1.0);
    this.run.score += 100;
  }

  private updateShots(dt: number): void {
    const segs = this.inks.segs;
    const L = this.lantern;
    for (const s of this.shots) {
      if (s.dead) continue;
      const scale = s.friendly ? 1 : this.timeScale;
      const step = dt * scale;
      s.life -= dt;
      if (s.friendly && s.target) {
        const tg = s.target;
        if (tg.dead) s.target = null;
        else {
          // steer toward the aimed shade (max 2.2 rad/s) so moving targets stay hittable
          const want = Math.atan2(tg.y - s.y, tg.x - s.x);
          const cur = Math.atan2(s.vy, s.vx);
          let da = want - cur;
          while (da > Math.PI) da -= TAU;
          while (da < -Math.PI) da += TAU;
          const turn = clamp(da, -2.2 * dt, 2.2 * dt);
          const sp = Math.hypot(s.vx, s.vy);
          s.vx = Math.cos(cur + turn) * sp;
          s.vy = Math.sin(cur + turn) * sp;
        }
      }
      const px = s.x;
      const py = s.y;
      s.x += s.vx * step;
      s.y += s.vy * step;
      s.trail.push(s.x, s.y);
      if (s.trail.length > 16) s.trail.splice(0, 2);
      if (s.life <= 0 || s.x < -60 || s.x > VIEW_W + 60 || s.y < -60 || s.y > VIEW_H + 60) {
        s.dead = true;
        continue;
      }
      // ink interactions
      for (const sg of segs) {
        if (sg.dead) continue;
        const rr = s.r + sg.w * 0.5;
        if (sg.ink === 0) {
          if (sg === s.lastSeg) continue;
          let hit = distPointSeg2(s.x, s.y, sg.ax, sg.ay, sg.bx, sg.by, _c) < rr * rr;
          if (!hit) {
            const h = segIntersect(px, py, s.x, s.y, sg.ax, sg.ay, sg.bx, sg.by);
            if (h) {
              hit = true;
              _c.x = h.x;
              _c.y = h.y;
            }
          }
          if (!hit) continue;
          // normal facing the side the shot came from
          let nx = sg.nx;
          let ny = sg.ny;
          if ((px - _c.x) * nx + (py - _c.y) * ny < 0) {
            nx = -nx;
            ny = -ny;
          }
          if (s.vx * nx + s.vy * ny >= 0) continue; // already leaving
          this.reflectShot(s, sg, nx, ny);
          break;
        } else if (sg.ink === 1) {
          if (sg.burn < 0 && distPointSeg2(s.x, s.y, sg.ax, sg.ay, sg.bx, sg.by) < (rr + 2) * (rr + 2)) {
            this.inks.ignite(sg);
            if (sg.stroke.segs.filter((x) => x.burn >= 0).length <= 1) this.audio.play('ignite');
          }
        } else if (!s.friendly && sg.stroke.connected) {
          if (distPointSeg2(s.x, s.y, sg.ax, sg.ay, sg.bx, sg.by) < (s.r + 10) ** 2) {
            s.dead = true;
            this.fx.sparks(s.x, s.y, '#93c5fd', 8, 220, 0.3);
            this.audio.play('zap');
            break;
          }
        }
      }
      if (s.dead) continue;
      if (s.friendly) {
        for (const e of this.enemies) {
          if (e.dead) continue;
          if (e.kind === 'boss' && e.boss === 'serpent') {
            if (dist2(s.x, s.y, e.x, e.y) < (e.r + s.r) ** 2) {
              s.dead = true;
              this.damageEnemy(e, 1, 'reflect');
              break;
            }
            // the ink body is intangible: only the head is a weak point
            continue;
          }
          if (dist2(s.x, s.y, e.x, e.y) >= (e.r + s.r) ** 2) continue;
          if (e.kind === 'mirror' && e.mirrorReady <= 0) {
            // Mirror Fiend parries it straight back at the lantern
            e.mirrorReady = 2.6;
            const a = Math.atan2(L.y - e.y, L.x - e.x);
            const sp = Math.hypot(s.vx, s.vy);
            s.vx = Math.cos(a) * sp;
            s.vy = Math.sin(a) * sp;
            s.friendly = false;
            s.target = null;
            s.dmg = SHOT_DAMAGE * 1.5;
            s.lastSeg = null;
            s.x = e.x + Math.cos(a) * (e.r + s.r + 2);
            s.y = e.y + Math.sin(a) * (e.r + s.r + 2);
            this.fx.sparks(s.x, s.y, '#fbbf24', 10, 260, 0.3);
            this.audio.play('mirror');
            break;
          }
          s.dead = true;
          this.damageEnemy(e, s.dmg, 'reflect', s.x, s.y);
          this.fx.directional(s.x, s.y, s.vx, s.vy, s.fire ? '#f97316' : '#1C1917', 8, 0.5, 260);
          if (s.fire) {
            // phoenix / flame shots splash
            for (const o of this.enemies) if (!o.dead && o !== e && dist2(o.x, o.y, s.x, s.y) < 60 * 60) this.damageEnemy(o, 14, 'fire');
            this.fx.flames(s.x, s.y, 8, 1.2);
          }
          break;
        }
      } else if (dist2(s.x, s.y, L.x, L.y) < (LANTERN_R + s.r) ** 2) {
        s.dead = true;
        this.damageLantern(s.dmg, s.x - s.vx * 0.1, s.y - s.vy * 0.1);
        this.fx.dropletBurst(s.x, s.y, 1, 8, 180);
      }
    }
  }

  private reflectShot(s: Shot, sg: Seg, nx: number, ny: number): void {
    reflect(s.vx, s.vy, nx, ny, _v);
    let ang = Math.atan2(_v.y, _v.x);
    // gentle aim assist: snap up to 10 deg toward the shade in the new direction,
    // and lock a homing target for anything within ~22 deg (moving bosses stay fair)
    let best = 0.38;
    let bestA = ang;
    let target: Enemy | null = null;
    for (const e of this.enemies) {
      if (e.dead || e.deflected) continue;
      const a = Math.atan2(e.y - s.y, e.x - s.x);
      let da = a - ang;
      while (da > Math.PI) da -= TAU;
      while (da < -Math.PI) da += TAU;
      if (Math.abs(da) < best) {
        best = Math.abs(da);
        bestA = a;
        target = e;
      }
    }
    if (best < 0.175) ang = bestA;
    s.target = target;
    const wasFriendly = s.friendly;
    const sp = clamp(Math.max(Math.hypot(s.vx, s.vy) * 1.25, 380) * (1 + (this.reflectMul - 1) * 0.6), 300, 820);
    s.vx = Math.cos(ang) * sp;
    s.vy = Math.sin(ang) * sp;
    s.x = _c.x + nx * (s.r + sg.w * 0.5 + 1);
    s.y = _c.y + ny * (s.r + sg.w * 0.5 + 1);
    s.lastSeg = sg;
    s.bounces++;
    s.life = Math.max(s.life, 3);
    sg.hp -= 4;
    const perfect = !wasFriendly && this.time - sg.born < PERFECT_WINDOW;
    s.friendly = true;
    s.dmg = REFLECT_DAMAGE * this.reflectMul * (perfect ? 1.5 : 1) * (wasFriendly ? 1.15 : 1);
    if (this.brush === 'phoenix') s.fire = true;
    this.fx.directional(_c.x, _c.y, nx, ny, '#D97706', 10, 0.9, 300);
    this.fx.ring(_c.x, _c.y, 4, 34, 'rgba(217,119,6,0.9)', 0.25, 2);
    this.audio.play('reflect');
    this.engine.shake(1.5, 0.1);
    if (!wasFriendly) this.run.score += 15;
    if (perfect) this.onPerfect(_c.x, _c.y);
    if (this.tutorial && this.director.waveIdx === 0 && this.hint?.kind === 'line') {
      this.hint = null;
      if (!perfect) this.tip('tipPerfect');
    }
  }

  /** debug snapshot for QA automation */
  debugState() {
    return {
      state: this.state,
      chapter: this.chapterNum,
      endless: this.endless,
      wave: this.director.waveIdx,
      phase: this.director.phase,
      enemies: this.liveEnemies(),
      shots: this.shots.length,
      friendlyShots: this.shots.filter((s) => s.friendly).length,
      segs: this.inks.liveCount(),
      ink: Math.round(this.ink * 10) / 10,
      inkMax: this.inkMax,
      lantern: this.lantern.hp,
      lanternMax: this.lantern.max,
      gold: this.save.data.gold,
      runGold: this.run.gold,
      kills: this.run.kills,
      seals: this.run.seals,
      perfects: this.run.perfects,
      selectedInk: this.selectedInk,
      time: this.time,
      steps: this.engine.steps,
      boss: this.bossRef ? { kind: this.bossRef.boss, hp: this.bossRef.hp, max: this.bossRef.maxHp } : null,
      hint: this.hint?.key ?? null,
      callout: this.callout?.key ?? null,
      timeScale: this.timeScale,
      cleared: this.save.data.cleared,
      blessing: this.blessing,
      pylons: this.pylons.length,
      lastResult: this.lastResult,
    };
  }
}


