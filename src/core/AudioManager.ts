/**
 * Procedural Web Audio: brush-on-paper friction, koto-like plucks for
 * reflections, a temple gong for perfect parries, taiko thumps for seals and a
 * small generative pentatonic score. No audio files ship with the game.
 */

export type SfxName =
  | 'reflect'
  | 'perfect'
  | 'seal'
  | 'ignite'
  | 'burn'
  | 'zap'
  | 'connect'
  | 'kill'
  | 'hurt'
  | 'shoot'
  | 'charge'
  | 'shock'
  | 'wave'
  | 'boss'
  | 'bossHit'
  | 'ui'
  | 'gold'
  | 'victory'
  | 'defeat'
  | 'unlock'
  | 'empty'
  | 'wipe'
  | 'switch'
  | 'mirror';

type Mode = 'menu' | 'battle' | 'boss' | 'silent';

const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

function makeImpulse(ctx: BaseAudioContext, seconds: number, decay: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

// D minor pentatonic (D F G A C) across three octaves
const SCALE = [50, 53, 55, 57, 60, 62, 65, 67, 69, 72, 74, 77, 79];

export class AudioManager {
  private ctx: AudioContext | null = null;
  private final: GainNode | null = null;
  private sfx: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private verbIn: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;
  private adMuted = false;
  private musicOn = true;
  private brushSrc: AudioBufferSourceNode | null = null;
  private brushGain: GainNode | null = null;
  private brushFilter: BiquadFilterNode | null = null;
  private last: Partial<Record<SfxName, number>> = {};
  private mode: Mode = 'menu';
  private seqTimer = 0;
  private nextNote = 0;
  private step = 0;
  private phrase: number[] = [];
  private killStreak = 0;
  private killAt = 0;

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(v: boolean): void {
    this.muted = v;
    this.apply();
  }

  setAdMute(v: boolean): void {
    this.adMuted = v;
    this.apply();
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (this.musicBus && this.ctx) this.musicBus.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.2);
  }

  private apply(): void {
    if (!this.final || !this.ctx) return;
    const v = this.muted || this.adMuted ? 0 : 0.9;
    this.final.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  /** must run inside a user gesture */
  resume(): void {
    if (!this.ctx) {
      try {
        const Ctor: typeof AudioContext = window.AudioContext ?? (window as any).webkitAudioContext;
        if (!Ctor) return;
        const ctx = (this.ctx = new Ctor());
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 4;
        comp.connect(ctx.destination);
        this.final = ctx.createGain();
        this.final.gain.value = this.muted || this.adMuted ? 0 : 0.9;
        this.final.connect(comp);
        const verb = ctx.createConvolver();
        verb.buffer = makeImpulse(ctx, 2.8, 2.4);
        this.verbIn = ctx.createGain();
        this.verbIn.connect(verb);
        const verbOut = ctx.createGain();
        verbOut.gain.value = 0.42;
        verb.connect(verbOut);
        verbOut.connect(this.final);
        this.sfx = ctx.createGain();
        this.sfx.gain.value = 0.7;
        this.sfx.connect(this.final);
        const send = ctx.createGain();
        send.gain.value = 0.22;
        this.sfx.connect(send);
        send.connect(this.verbIn);
        this.musicBus = ctx.createGain();
        this.musicBus.gain.value = this.musicOn ? 0.5 : 0;
        this.musicBus.connect(this.final);
        const msend = ctx.createGain();
        msend.gain.value = 0.5;
        this.musicBus.connect(msend);
        msend.connect(this.verbIn);
        const len = Math.floor(ctx.sampleRate * 1.0);
        const nb = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = nb.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noise = nb;
        this.startBrushBed();
        this.nextNote = ctx.currentTime + 0.1;
        this.seqTimer = window.setInterval(() => this.schedule(), 40);
      } catch (e) {
        console.warn('[Inkwarden] WebAudio unavailable', e);
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  get ready(): boolean {
    return !!this.ctx;
  }

  setMode(m: Mode): void {
    if (this.mode === m) return;
    this.mode = m;
    this.phrase = [];
  }

  // ---------------------------------------------------------------- brush bed
  private startBrushBed(): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400;
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfx!);
    src.start();
    this.brushSrc = src;
    this.brushGain = g;
    this.brushFilter = bp;
  }

  /** paper friction while drawing; speed in px/s (0 = silent) */
  brush(speed: number, ink: number): void {
    if (!this.ctx || !this.brushGain || !this.brushFilter) return;
    const t = this.ctx.currentTime;
    const v = speed <= 0 ? 0 : Math.min(0.16, 0.025 + speed / 14000);
    this.brushGain.gain.setTargetAtTime(v, t, speed <= 0 ? 0.04 : 0.02);
    const base = ink === 1 ? 1500 : ink === 2 ? 4200 : 2400;
    this.brushFilter.frequency.setTargetAtTime(base + Math.min(2500, speed * 1.2), t, 0.03);
  }

  // ---------------------------------------------------------------- voices
  private env(g: GainNode, t0: number, a: number, peak: number, dur: number): void {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }

  private osc(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, at = 0, dest?: AudioNode, attack = 0.006): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    this.env(g, t0, attack, vol, dur);
    o.connect(g);
    g.connect(dest ?? this.sfx!);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  private noiseHit(dur: number, vol: number, type: BiquadFilterType, freq: number, q = 1, at = 0, dest?: AudioNode, f1?: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise) return;
    const t0 = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t0);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    this.env(g, t0, 0.004, vol, dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest ?? this.sfx!);
    src.start(t0, Math.random() * 0.4);
    src.stop(t0 + dur + 0.05);
  }

  /** koto-ish pluck: bright attack, fast decay, soft second partial */
  private pluck(midi: number, vol: number, at = 0, dest?: AudioNode, dur = 0.9): void {
    const f = mtof(midi);
    this.osc('triangle', f, f, dur, vol, at, dest, 0.003);
    this.osc('sine', f * 2, f * 2, dur * 0.5, vol * 0.45, at, dest, 0.002);
    this.osc('sine', f * 3.01, f * 3.01, dur * 0.18, vol * 0.25, at, dest, 0.002);
    this.noiseHit(0.03, vol * 0.5, 'highpass', 3000, 0.7, at, dest);
  }

  private taiko(vol: number, at = 0, dest?: AudioNode): void {
    this.osc('sine', 150, 46, 0.55, vol, at, dest, 0.004);
    this.osc('sine', 90, 40, 0.7, vol * 0.6, at, dest, 0.004);
    this.noiseHit(0.08, vol * 0.5, 'lowpass', 900, 0.8, at, dest);
  }

  private gong(vol: number, base: number): void {
    const ratios = [1, 1.48, 2.02, 2.74, 3.6];
    ratios.forEach((r, i) => this.osc('sine', base * r, base * r * 0.995, 2.6 - i * 0.35, vol / (1 + i * 0.7), 0, undefined, 0.004));
    this.noiseHit(0.12, vol * 0.4, 'bandpass', 2400, 2);
  }

  play(name: SfxName, intensity = 1): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const minGap: Partial<Record<SfxName, number>> = { kill: 0.03, burn: 0.05, zap: 0.08, shoot: 0.06, hurt: 0.08, gold: 0.05, reflect: 0.03 };
    const gap = minGap[name] ?? 0.015;
    if (now - (this.last[name] ?? -1) < gap) return;
    this.last[name] = now;
    switch (name) {
      case 'reflect': {
        const n = SCALE[6 + Math.floor(Math.random() * 6)];
        this.pluck(n, 0.28 * intensity);
        this.osc('square', 1800, 900, 0.05, 0.05);
        break;
      }
      case 'perfect':
        this.gong(0.32, 220);
        this.pluck(SCALE[10], 0.25);
        this.pluck(SCALE[12], 0.2, 0.06);
        break;
      case 'seal':
        this.taiko(0.7);
        this.taiko(0.45, 0.12);
        [62, 69, 74, 81].forEach((m, i) => this.pluck(m, 0.16, 0.05 + i * 0.05));
        this.noiseHit(0.6, 0.12, 'bandpass', 600, 1, 0, undefined, 3600);
        break;
      case 'ignite':
        this.noiseHit(0.35, 0.3, 'bandpass', 900, 0.8, 0, undefined, 3000);
        this.osc('sawtooth', 120, 60, 0.25, 0.06);
        break;
      case 'burn':
        this.noiseHit(0.08, 0.12 * intensity, 'highpass', 2200 + Math.random() * 2000, 1);
        this.osc('sine', 90 + Math.random() * 40, 50, 0.12, 0.08 * intensity);
        break;
      case 'zap':
        this.osc('sawtooth', 70 + Math.random() * 30, 60, 0.12, 0.06);
        this.noiseHit(0.06, 0.08, 'bandpass', 5000, 3);
        break;
      case 'connect':
        this.osc('sawtooth', 110, 220, 0.4, 0.08);
        this.noiseHit(0.4, 0.15, 'bandpass', 3000, 2, 0, undefined, 7000);
        [74, 81, 86].forEach((m, i) => this.pluck(m, 0.12, i * 0.04));
        break;
      case 'kill': {
        if (now - this.killAt < 0.6) this.killStreak = Math.min(8, this.killStreak + 1);
        else this.killStreak = 0;
        this.killAt = now;
        this.pluck(SCALE[Math.min(SCALE.length - 1, 3 + this.killStreak)], 0.16);
        this.noiseHit(0.12, 0.12, 'lowpass', 1400, 0.7);
        break;
      }
      case 'hurt':
        this.osc('sine', 120, 50, 0.35, 0.4);
        this.osc('triangle', 311, 290, 0.3, 0.1);
        this.noiseHit(0.15, 0.2, 'lowpass', 700);
        break;
      case 'shoot':
        this.osc('sine', 520, 240, 0.12, 0.05);
        this.noiseHit(0.05, 0.05, 'bandpass', 1800, 2);
        break;
      case 'charge':
        this.osc('sawtooth', 200, 600, 0.9, 0.04, 0, undefined, 0.6);
        break;
      case 'shock':
        this.noiseHit(0.5, 0.35, 'lowpass', 2400, 0.8, 0, undefined, 200);
        this.osc('sine', 80, 35, 0.5, 0.35);
        break;
      case 'wave':
        this.taiko(0.5);
        this.taiko(0.35, 0.18);
        this.taiko(0.55, 0.36);
        break;
      case 'boss':
        for (let i = 0; i < 6; i++) this.taiko(0.25 + i * 0.07, i * 0.14);
        this.osc('sawtooth', mtof(38), mtof(38), 1.6, 0.08, 0.4, undefined, 0.3);
        this.osc('sawtooth', mtof(45), mtof(45), 1.6, 0.06, 0.4, undefined, 0.3);
        break;
      case 'bossHit':
        this.taiko(0.6);
        this.gong(0.14, 140);
        break;
      case 'ui':
        this.osc('sine', 1300, 900, 0.05, 0.12);
        this.noiseHit(0.03, 0.06, 'bandpass', 2500, 4);
        break;
      case 'switch':
        this.pluck(69, 0.12, 0, undefined, 0.3);
        break;
      case 'gold':
        this.osc('sine', 1760, 1760, 0.18, 0.06);
        this.osc('sine', 2637, 2637, 0.14, 0.04, 0.04);
        break;
      case 'victory':
        [62, 65, 69, 72, 74, 77, 81].forEach((m, i) => this.pluck(m, 0.22, i * 0.09, undefined, 1.4));
        this.gong(0.18, 196);
        this.taiko(0.5, 0.63);
        break;
      case 'defeat':
        [69, 65, 62, 57, 50].forEach((m, i) => this.pluck(m, 0.2, i * 0.16, undefined, 1.4));
        this.taiko(0.4, 0.8);
        break;
      case 'unlock':
        [74, 79, 81, 86].forEach((m, i) => this.pluck(m, 0.2, i * 0.07));
        this.gong(0.12, 330);
        break;
      case 'empty':
        this.osc('square', 180, 120, 0.06, 0.06);
        break;
      case 'wipe':
        this.noiseHit(0.45, 0.22, 'bandpass', 3500, 0.6, 0, undefined, 600);
        break;
      case 'mirror':
        this.osc('triangle', 2400, 3200, 0.12, 0.1);
        this.osc('sine', 1200, 1600, 0.2, 0.08);
        break;
    }
  }

  // ---------------------------------------------------------------- music
  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    if (ctx.state !== 'running') {
      this.nextNote = ctx.currentTime + 0.1;
      return;
    }
    const bpm = this.mode === 'boss' ? 112 : this.mode === 'battle' ? 96 : 72;
    const stepDur = 60 / bpm / 4;
    while (this.nextNote < ctx.currentTime + 0.15) {
      this.playStep(this.step, this.nextNote - ctx.currentTime, stepDur);
      this.nextNote += stepDur;
      this.step = (this.step + 1) % 64;
    }
  }

  private makePhrase(): void {
    // a 4-bar call-and-answer phrase walking the pentatonic scale
    const p: number[] = [];
    let idx = 5 + Math.floor(Math.random() * 3);
    for (let i = 0; i < 64; i++) {
      const strong = i % 4 === 0;
      const play = strong ? Math.random() < 0.75 : Math.random() < (this.mode === 'menu' ? 0.08 : 0.22);
      if (!play) {
        p.push(-1);
        continue;
      }
      idx = Math.max(2, Math.min(SCALE.length - 1, idx + Math.floor(Math.random() * 5) - 2));
      p.push(SCALE[idx]);
    }
    // the answer repeats the call one step lower for a sense of form
    for (let i = 32; i < 64; i++) if (p[i - 32] > 0 && Math.random() < 0.6) p[i] = p[i - 32] - (i % 16 === 0 ? 2 : 0);
    this.phrase = p;
  }

  private playStep(step: number, at: number, stepDur: number): void {
    if (this.mode === 'silent' || !this.musicBus) return;
    if (step === 0 && (!this.phrase.length || Math.random() < 0.5)) this.makePhrase();
    if (!this.phrase.length) this.makePhrase();
    const bus = this.musicBus;
    const bar = Math.floor(step / 16);
    const s = step % 16;
    // drone: root + fifth, changing every bar (i - VI - VII - i in D minor)
    if (s === 0) {
      const roots = [38, 34, 36, 38];
      const r = roots[bar];
      const dur = stepDur * 16;
      this.osc('sine', mtof(r), mtof(r), dur * 1.05, 0.11, at, bus, dur * 0.25);
      this.osc('sine', mtof(r + 7), mtof(r + 7), dur * 1.05, 0.06, at, bus, dur * 0.3);
      this.osc('triangle', mtof(r + 12), mtof(r + 12), dur, 0.03, at, bus, dur * 0.4);
    }
    const n = this.phrase[step];
    if (n > 0) this.pluck(n, this.mode === 'menu' ? 0.08 : 0.1, at, bus, this.mode === 'menu' ? 1.6 : 1.0);
    if (this.mode === 'menu') return;
    // taiko & shaker groove
    const kick = this.mode === 'boss' ? 'x--x--x-x-x--x--' : 'x-----x-x-------';
    if (kick[s] === 'x') this.taiko(s === 0 ? 0.32 : 0.22, at, bus);
    if (s === 4 || s === 12) this.noiseHit(0.09, 0.07, 'bandpass', 1200, 2, at, bus);
    if (s % 2 === 1 || this.mode === 'boss') this.noiseHit(0.035, 0.03, 'highpass', 7000, 1, at, bus);
  }
}
