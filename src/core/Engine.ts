import { FIXED_DT, MAX_FRAME_DT, VIEW_H, VIEW_W } from './math';

/**
 * Fixed-timestep loop on a 1280x720 logical stage.
 *
 * Simulation advances in FIXED_DT (1/60 s) slices from an accumulator, so a
 * 60 Hz, 144 Hz or 165 Hz display plays at exactly the same speed. The frame
 * delta is capped at MAX_FRAME_DT so a background tab cannot teleport enemies.
 */
export class Engine {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;

  onUpdate: (dt: number) => void = () => {};
  onRender: (frameDt: number) => void = () => {};

  paused = false;
  pausedForAd = false;
  hitStopMs = 0;
  shakeEnabled = true;
  /** simulated seconds */
  gameTime = 0;
  /** wall seconds since start (QA) */
  wallTime = 0;
  /** total fixed steps executed (QA: refresh-rate independence) */
  steps = 0;
  fps = 0;

  private raf = 0;
  private running = false;
  private last = 0;
  private acc = 0;
  private frames = 0;
  private fpsClock = 0;
  backing = 1;

  private shakeAmp = 0;
  private shakeDecay = 6;
  shakeX = 0;
  shakeY = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not available in this browser.');
    this.ctx = ctx;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.resize()).observe(canvas);
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = rect.width || VIEW_W;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const q = Math.max(1, Math.min(1.5, (cssW / VIEW_W) * dpr));
    if (Math.abs(q - this.backing) > 0.01 || this.canvas.width !== Math.round(VIEW_W * q)) {
      this.backing = q;
      this.canvas.width = Math.round(VIEW_W * q);
      this.canvas.height = Math.round(VIEW_H * q);
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = 0;
    this.acc = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  pause(): void {
    this.paused = true;
    this.acc = 0;
  }

  resume(): void {
    this.paused = false;
    this.acc = 0;
    this.last = 0;
  }

  pauseForAd(): void {
    this.pausedForAd = true;
    this.acc = 0;
  }

  resumeFromAd(): void {
    this.pausedForAd = false;
    this.acc = 0;
    this.last = 0;
  }

  freeze(ms: number): void {
    this.hitStopMs = Math.max(this.hitStopMs, ms);
  }

  shake(power: number, duration = 0.3): void {
    if (!this.shakeEnabled) return;
    this.shakeAmp = Math.min(22, Math.max(this.shakeAmp, power));
    this.shakeDecay = 3 / Math.max(0.1, duration);
  }

  /** Advance the simulation by `seconds` in fixed steps (QA / store capture only). */
  advance(seconds: number): void {
    const n = Math.round(seconds / FIXED_DT);
    for (let i = 0; i < n; i++) {
      this.onUpdate(FIXED_DT);
      this.gameTime += FIXED_DT;
      this.steps++;
    }
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    if (!this.last) this.last = now;
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!isFinite(dt) || dt < 0) dt = 0;
    if (dt > MAX_FRAME_DT) dt = MAX_FRAME_DT;

    this.wallTime += dt;
    this.frames++;
    if (this.wallTime - this.fpsClock >= 0.5) {
      this.fps = Math.round(this.frames / (this.wallTime - this.fpsClock));
      this.frames = 0;
      this.fpsClock = this.wallTime;
    }

    if (this.hitStopMs > 0) {
      this.hitStopMs = Math.max(0, this.hitStopMs - dt * 1000);
    } else if (!this.paused && !this.pausedForAd) {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= FIXED_DT && steps < 5) {
        this.onUpdate(FIXED_DT);
        this.gameTime += FIXED_DT;
        this.steps++;
        this.acc -= FIXED_DT;
        steps++;
      }
      if (steps === 5) this.acc = 0;
    }

    if (this.shakeAmp > 0.05) {
      this.shakeAmp = Math.max(0, this.shakeAmp - this.shakeAmp * this.shakeDecay * dt - dt * 2);
      this.shakeX = (Math.random() * 2 - 1) * this.shakeAmp;
      this.shakeY = (Math.random() * 2 - 1) * this.shakeAmp;
    } else {
      this.shakeAmp = this.shakeX = this.shakeY = 0;
    }

    const ctx = this.ctx;
    const q = this.backing;
    ctx.setTransform(q, 0, 0, q, 0, 0);
    this.onRender(dt);
  };
}
