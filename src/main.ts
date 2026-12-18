import './style.css';
import { AudioManager } from './core/AudioManager';
import { Engine } from './core/Engine';
import { PointerInput } from './core/PointerInput';
import { SaveManager } from './core/SaveManager';
import { setLocale } from './game/data/locales';
import { Game } from './game/Game';
import type { InkType } from './game/types';
import { CrazyGamesAdapter } from './sdk/CrazyGamesAdapter';
import { art, loadArt } from './ui/Art';
import { ParchmentRenderer } from './ui/ParchmentRenderer';
import { ScriptoriumUI } from './ui/ScriptoriumUI';

async function boot(): Promise<void> {
  const canvas = document.getElementById('game') as HTMLCanvasElement | null;
  const stage = document.getElementById('stage');
  if (!canvas || !stage) throw new Error('Game canvas is missing from the page');

  // uniform 16:9 scaling of the 1280x720 logical stage
  const layout = () => {
    const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    stage.style.transform = `scale(${scale})`;
  };
  layout();
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', layout);

  const params = new URLSearchParams(window.location.search);
  const sdk = new CrazyGamesAdapter();
  await sdk.init();
  sdk.loadingStart();
  setLocale(params.get('lang') ?? sdk.locale);

  // the painted art is needed by the first frame
  await loadArt();
  const save = new SaveManager(sdk);
  save.load();
  const audio = new AudioManager();
  const engine = new Engine(canvas);
  const game = new Game({ engine, audio, sdk, save });
  const ui = new ScriptoriumUI(game);
  game.ui = ui;
  const renderer = new ParchmentRenderer(game, engine.ctx);
  ui.renderer = renderer;
  game.applySettings();

  game.input = new PointerInput(canvas, {
    down: (x, y, t) => game.pointerDown(x, y, t),
    move: (x, y, t) => game.pointerMove(x, y, t),
    up: () => game.pointerUp(),
    wipe: () => game.wipe(),
    wheel: (dir) => {
      if (game.state === 'playing') game.cycleInk(dir);
    },
    key: (code) => {
      audio.resume();
      if (ui.onKey(code)) return;
      if (game.state !== 'playing') return;
      if (code === 'Digit1' || code === 'Numpad1') game.selectInk(0 as InkType);
      else if (code === 'Digit2' || code === 'Numpad2') game.selectInk(1 as InkType);
      else if (code === 'Digit3' || code === 'Numpad3') game.selectInk(2 as InkType);
      else if (code === 'Space') game.wipe();
      else if (code === 'KeyM') game.toggleMute();
    },
  });

  engine.onUpdate = (dt) => game.update(dt);
  engine.onRender = (dt) => {
    if (engine.paused || engine.pausedForAd) game.ambient += dt * 0.25;
    renderer.render(dt);
  };

  const resumeAudio = () => audio.resume();
  window.addEventListener('pointerdown', resumeAudio, { once: true });
  window.addEventListener('keydown', resumeAudio, { once: true });
  // pause automatically when the tab is hidden mid-chapter
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.state === 'playing') game.pause();
  });

  try {
    await Promise.race([document.fonts.load('700 32px Cinzel'), new Promise((r) => setTimeout(r, 1200))]);
  } catch {
    /* fonts are optional */
  }
  ui.showTitle();
  engine.start();
  sdk.loadingStop();

  // QA hooks (?debug=1) for the automated E2E suite and store capture
  if (params.get('debug') === '1') {
    (window as any).__ink = {
      game,
      ui,
      renderer,
      art,
      state: () => game.debugState(),
      setGold: (n: number) => {
        save.data.gold = n;
        save.save();
      },
      setCleared: (n: number) => {
        save.data.cleared = n;
        save.save();
      },
      start: (ch: number | 'endless') => {
        ui.hideScreen();
        game.startChapter(ch);
      },
      hurt: (n: number) => game.damageLantern(n, game.lantern.x + 100, game.lantern.y),
      god: (v = true) => {
        game.debugInvincible = v;
      },
      clearEnemies: () => {
        for (const e of game.enemies) e.dead = true;
      },
      killAll: () => {
        for (const e of game.enemies) if (!e.dead && e.kind !== 'boss') game.killEnemy(e, 'seal');
      },
      damageBoss: (n: number) => {
        for (const e of game.enemies) if (!e.dead && e.kind === 'boss') {
          if (e.boss === 'serpent') {
            e.flash = 0;
            game.damageEnemy(e, 1, 'reflect');
          } else game.damageEnemy(e, n, 'seal');
        }
      },
      spawn: (kind: any, x: number, y: number) => game.spawnEnemy(kind, x, y),
      shot: (x: number, y: number, tx: number, ty: number, speed = 160) => game.fireShot(x, y, tx, ty, speed, 2, false),
      advance: (s: number) => engine.advance(s),
      cinematic: (v: boolean, cursor = false) => {
        renderer.cinematic = v;
        renderer.cursor = cursor;
        ui.refreshHud();
      },
      skipWave: () => {
        for (const e of game.enemies) e.dead = true;
        game.director.spawnIdx = game.director.wave.spawns.length;
        game.director.bossSpawned = true;
      },
      ready: true,
    };
  }
}

boot().catch((err) => {
  console.error('[Inkwarden] boot failed', err);
  const el = document.getElementById('ui');
  if (el)
    el.innerHTML =
      '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#7f1d1d;font:20px Georgia,serif">Failed to start. Please reload.</div>';
});
