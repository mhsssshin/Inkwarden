import { VIEW_H, VIEW_W, rand } from '../core/math';
import { CHAPTERS, endlessWave, type ChapterDef, type WaveDef } from './data/chapters';
import type { Game } from './Game';

type Phase = 'intro' | 'spawning' | 'between' | 'done';

/** Runs the 15 chapters (waves + bosses) and the Endless Scroll. */
export class CombatDirector {
  chapter: ChapterDef | null = null;
  endless = false;
  waveIdx = 0;
  wave: WaveDef = { spawns: [] };
  waveT = 0;
  spawnIdx = 0;
  phase: Phase = 'done';
  phaseT = 0;
  bossSpawned = false;
  private flockX = 0;
  private flockY = 0;
  private flockT = -10;

  constructor(private game: Game) {}

  get waveCount(): number {
    return this.endless ? 0 : this.chapter?.waves.length ?? 0;
  }

  start(chapter: number | 'endless'): void {
    this.endless = chapter === 'endless';
    this.chapter = this.endless ? null : CHAPTERS[(chapter as number) - 1];
    this.waveIdx = 0;
    this.phase = 'intro';
    this.phaseT = this.endless ? 1.6 : 2.0;
    this.loadWave();
  }

  private loadWave(): void {
    this.wave = this.endless ? endlessWave(this.waveIdx + 1) : this.chapter!.waves[this.waveIdx];
    this.waveT = 0;
    this.spawnIdx = 0;
    this.bossSpawned = false;
  }

  /** remaining enemies this wave has yet to spawn */
  get pending(): number {
    return this.wave.spawns.length - this.spawnIdx + (this.wave.boss && !this.bossSpawned ? 1 : 0);
  }

  update(dt: number): void {
    const g = this.game;
    if (this.phase === 'done') return;
    if (this.phase === 'intro' || this.phase === 'between') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) {
        this.phase = 'spawning';
        g.onWaveStart(this.waveIdx, this.wave);
      }
      return;
    }
    this.waveT += dt * g.timeScale;
    if (this.wave.boss && !this.bossSpawned && this.waveT > 0.8) {
      this.bossSpawned = true;
      g.spawnBoss(this.wave.boss, this.endless ? 1 + this.waveIdx / 12 : 1);
    }
    while (this.spawnIdx < this.wave.spawns.length && this.wave.spawns[this.spawnIdx].at <= this.waveT) {
      const s = this.wave.spawns[this.spawnIdx++];
      const p = this.edgePoint(s.kind === 'wisp');
      if (g.tutorial && s.kind === 'spitter' && this.waveIdx === 0) {
        p.x = VIEW_W + 30;
        p.y = g.lantern.y;
      }
      g.spawnEnemy(s.kind, p.x, p.y);
    }
    const last = this.wave.spawns.length ? this.wave.spawns[this.wave.spawns.length - 1].at : 0;
    g.lingering = this.pending === 0 && !this.wave.boss && this.waveT > last + 18;
    if (this.pending === 0 && g.liveEnemies() === 0) {
      g.lingering = false;
      g.onWaveCleared(this.waveIdx);
      if (!this.endless && this.waveIdx >= this.chapter!.waves.length - 1) {
        this.phase = 'done';
        g.onChapterClear();
        return;
      }
      this.waveIdx++;
      this.loadWave();
      this.phase = 'between';
      this.phaseT = 2.4;
    }
  }

  /** spawn just outside the parchment; wisps arriving together share a flock point */
  private edgePoint(flock: boolean): { x: number; y: number } {
    const g = this.game;
    if (flock && g.time - this.flockT < 0.6) {
      this.flockT = g.time;
      return { x: this.flockX + rand(-26, 26), y: this.flockY + rand(-26, 26) };
    }
    let x = 0;
    let y = 0;
    const side = Math.random();
    // weighted away from the bottom edge, where the inkwell HUD sits
    if (side < 0.32) {
      x = rand(60, VIEW_W - 60);
      y = -30;
    } else if (side < 0.62) {
      x = -30;
      y = rand(50, VIEW_H - 140);
    } else if (side < 0.92) {
      x = VIEW_W + 30;
      y = rand(50, VIEW_H - 140);
    } else {
      x = Math.random() < 0.5 ? rand(60, 360) : rand(VIEW_W - 360, VIEW_W - 60);
      y = VIEW_H + 30;
    }
    this.flockX = x;
    this.flockY = y;
    this.flockT = g.time;
    return { x, y };
  }
}
