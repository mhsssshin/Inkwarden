// Builds the CrazyGames store assets from the production build (dist/):
//   store_assets/cover_landscape_1920x1080.png, cover_portrait_800x1200.png, cover_square_800x800.png
//   store_assets/preview_landscape_1920x1080.mp4, preview_portrait_1080x1620.mp4
// usage: npm run build && CHROME="<path to chrome>" node scripts/make_store_assets.mjs [covers|landscape|portrait]
// Every frame is the real game renderer. Covers are staged with debug hooks; the videos are drawn
// live with real mouse strokes (god mode keeps the lantern lit so every take finishes).
import { serveDist, launch, openGame, injectTool, saveCover, useIntro, startVideo, stopVideo, probeVideo, sleep } from './store_lib.mjs';

const only = process.argv[2] || 'all';
const TOOL = {
  canvas: '#game', theme: 'light', font: 'Cinzel, Georgia, serif', fontLoad: '900 64px Cinzel',
  l1: 'INKWARDEN', l2: '', c1: '#1C1917', c2: '#B91C1C', glow: '#D97706',
  tagline: 'LIVING PARCHMENT', tagColor: '#fbbf24', bitrate: 8e6, gameLogo: true, maxSeconds: 19.9,
};
const SAVE = `localStorage.setItem('inkwarden_save_v1', JSON.stringify({ version: 1, cleared: 14, gold: 0, muted: true, tutorialDone: true }))`;
const K = 1.5; // 1920x1080 viewport / 1280x720 stage

const { srv, port } = await serveDist();
const browser = await launch();
const URL = `http://127.0.0.1:${port}/?debug=1`;

async function boot() {
  const page = await openGame(browser, URL, { width: 1920, height: 1080 }, SAVE);
  await page.waitForFunction('window.__ink && window.__ink.ready === true', null, { timeout: 15000 });
  await injectTool(page, TOOL);
  return page;
}

/** fresh board in a chapter with crystals, no director spawns, lantern protected */
async function board(page, ch = 8) {
  await page.evaluate((ch) => {
    const I = window.__ink; const g = I.game;
    I.start(ch); I.god();
    g.director.phase = 'done'; g.enemies = []; g.shots = []; g.inks.clear(); g.fx.clear();
    g.ink = g.inkMax; I.renderer.banner = null; g.hint = null;
  }, ch);
}

/** draw with the real mouse; pts in stage coordinates */
async function stroke(page, pts, msPerPt = 16) {
  await page.mouse.move(pts[0][0] * K, pts[0][1] * K);
  await page.mouse.down();
  for (const p of pts.slice(1)) { await page.mouse.move(p[0] * K, p[1] * K); await sleep(page, msPerPt); }
  await page.mouse.up();
}
const seg = (x0, y0, x1, y1, step = 14) => { const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / step)); return Array.from({ length: n + 1 }, (_, i) => [x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); };
const ring = (cx, cy, r, turns = 1.12, step = 0.13) => { const o = []; for (let a = -Math.PI / 2; a <= -Math.PI / 2 + Math.PI * 2 * turns; a += step) o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.92]); return o; };

// ------------------------------------------------------------------ covers
async function stageCover(page, tight) {
  await page.evaluate((tight) => {
    const I = window.__ink; const g = I.game;
    I.cinematic(true);
    g.ink = g.inkMax = 1e9;
    let wall = 0;
    const draw = (pts, ink) => { g.selectedInk = ink; g.inks.begin(pts[0][0], pts[0][1], wall, ink); for (let i = 1; i < pts.length; i++) { wall += 40 + (i % 5) * 12; g.inks.extend(pts[i][0], pts[i][1], wall); } g.inks.end(); };
    const wave = (x0, y0, x1, y1, amp, n = 30) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [x0 + (x1 - x0) * t + Math.sin(t * Math.PI * 3) * amp * 0.3, y0 + (y1 - y0) * t + Math.sin(t * Math.PI * 4) * amp]; });
    const still = (kind, x, y) => { const e = g.spawnEnemy(kind, x, y); e.speed = 0; e.cd = 99; e.spawnT = 1; return e; };
    const L = g.lantern;
    if (!tight) {
      // aether wall between the lower crystals
      draw(wave(300, 520, 980, 520, 14, 34), 2);
      // ember fuse on the left, lit at its far end
      draw(wave(110, 270, 360, 450, 22, 22), 1);
      // obsidian mirror arc right of the lantern
      draw(Array.from({ length: 14 }, (_, i) => { const a = -0.9 + i * 0.13; return [L.x + Math.cos(a) * 150, L.y + Math.sin(a) * 150]; }), 0);
      // shades
      for (const [k, x, y] of [['spitter', 1150, 470], ['lancer', 1120, 610], ['wisp', 880, 640], ['wisp', 840, 668], ['wisp', 920, 600], ['nullifier', 190, 610], ['weaver', 520, 640], ['mirror', 1170, 360], ['wisp', 210, 400]]) still(k, x, y);
      const lancer = g.enemies.find((e) => e.kind === 'lancer'); lancer.state = 1; lancer.cd2 = 0.3; lancer.aimX = -0.9; lancer.aimY = -0.45;
      // the Cinder Moth on the upper right
      g.spawnBoss('moth'); const m = g.bossRef; m.x = m.aimX = 1035; m.y = m.aimY = 300; m.state = 1; m.cd = 99; m.spawnT = 1;
      // a flock to seal on the left
      for (let i = 0; i < 7; i++) still('wisp', 455 + Math.cos(i * 0.9) * 46, 330 + Math.sin(i * 0.9) * 40);
      // incoming fire fan + golden reflected shots
      for (const [x, y] of [[940, 300], [880, 330], [960, 360]]) { g.fireShot(x, y, L.x, L.y, 170, 1, true); }
      for (const [x, y, tx, ty] of [[860, 320, 1035, 300], [930, 300, 1035, 300], [800, 420, 1150, 470]]) { g.fireShot(x, y, tx, ty, 420, 2, false); const s = g.shots[g.shots.length - 1]; s.friendly = true; for (let k = 0; k < 8; k++) s.trail.push(x - (tx - x) * 0.02 * k, y - (ty - y) * 0.02 * k); s.trail.reverse(); }
    } else {
      draw(wave(420, 540, 540, 420, 16, 14), 1);
      draw(Array.from({ length: 13 }, (_, i) => { const a = Math.PI * 0.18 + i * 0.12; return [L.x + Math.cos(a) * 135, L.y + Math.sin(a) * 135]; }), 0);
      for (const [k, x, y] of [['spitter', 470, 600], ['wisp', 820, 420], ['wisp', 845, 450], ['lancer', 470, 280], ['mirror', 860, 300]]) still(k, x, y);
      g.spawnBoss('moth'); const m = g.bossRef; m.x = m.aimX = 750; m.y = m.aimY = 615; m.state = 1; m.cd = 99; m.spawnT = 1;
      for (let i = 0; i < 6; i++) still('wisp', 545 + Math.cos(i) * 40, 250 + Math.sin(i) * 34);
      for (const [x, y] of [[700, 520], [760, 505]]) g.fireShot(x, y, L.x, L.y, 170, 1, true);
      for (const [x, y, tx, ty] of [[640, 470, 735, 590], [700, 455, 735, 590]]) { g.fireShot(x, y, tx, ty, 420, 2, false); const s = g.shots[g.shots.length - 1]; s.friendly = true; }
    }
    // let the first frames of motion happen, then light the fuse and close the seal
    I.advance(0.05);
    const fuse = g.inks.segs.filter((s) => s.ink === 1);
    g.inks.ignite(fuse[fuse.length - 1]);
    I.advance(0.18);
    const c = tight ? [545, 250, 88] : [455, 330, 96];
    const pts = []; for (let a = 0; a <= Math.PI * 2.25; a += 0.14) pts.push([c[0] + Math.cos(a) * c[2], c[1] + Math.sin(a) * c[2]]);
    draw(pts, 0);
    I.advance(0.12);
    for (const e of g.enemies) e.flash = 0; // no white hit-flash in the key art
    g.engine.pause();
  }, tight);
  await sleep(page, 250);
  await page.evaluate(() => window.__store.freeze());
}

async function covers() {
  const page = await boot();
  await board(page, 10);
  await stageCover(page, false);
  await saveCover(page, 'cover_landscape_1920x1080.png', 1920, 1080, { fx: 0.5, fy: 0.5 });
  await saveCover(page, 'cover_square_800x800.png', 800, 800, { fx: 0.5, fy: 0.5 });
  await page.evaluate(() => { window.__store.unfreeze(); window.__ink.game.engine.resume(); });
  await board(page, 10);
  await stageCover(page, true);
  await saveCover(page, 'cover_portrait_800x1200.png', 800, 1200, { fx: 0.5, fy: 0.5 });
  await page.context().close();
}

// ------------------------------------------------------------------ videos
async function video(W, H, name) {
  const page = await boot();
  await board(page, 8);
  await page.evaluate(() => window.__ink.cinematic(false, true));
  // beat 1 setup: three spitters line up on the right
  await page.evaluate(() => {
    const g = window.__ink.game;
    [[1060, 250, 0.9], [1090, 352, 1.5], [1060, 455, 2.1]].forEach(([x, y, cd]) => { const e = g.spawnEnemy('spitter', x, y); e.speed = 0; e.cd = cd; e.spawnT = 1; });
  });
  await useIntro(page, W, H, W > H ? 'cover_landscape_1920x1080.png' : 'cover_portrait_800x1200.png');
  await startVideo(page, W, H);
  await sleep(page, 1100);
  await page.evaluate(() => window.__store.caption('DRAW TO REFLECT'));
  await sleep(page, 350);
  await stroke(page, seg(820, 215, 805, 495, 13), 14);
  await sleep(page, 1300);
  await page.evaluate(() => window.__ink.killAll());
  // beat 2: seal a flock
  await page.evaluate(() => {
    const g = window.__ink.game; g.inks.clear(); g.ink = g.inkMax;
    for (let i = 0; i < 11; i++) { const e = g.spawnEnemy('wisp', 250 + (i % 4) * 26, 230 + Math.floor(i / 4) * 30 + (i % 2) * 10); e.speed = 46; e.spawnT = 0.2; }
  });
  await page.evaluate(() => window.__store.caption('CLOSE THE LOOP TO SEAL'));
  await sleep(page, 700);
  const cx = await page.evaluate(() => { const es = window.__ink.game.enemies.filter((e) => !e.dead); return [es.reduce((a, e) => a + e.x, 0) / es.length, es.reduce((a, e) => a + e.y, 0) / es.length]; });
  await stroke(page, ring(cx[0] + 18, cx[1] + 6, 112), 12);
  await sleep(page, 1200);
  // beat 3: ember fuse lit by a shot
  await page.evaluate(() => {
    const I = window.__ink; const g = I.game; I.killAll(); g.inks.clear(); g.ink = g.inkMax; g.shots = [];
    for (let i = 0; i < 9; i++) { const e = g.spawnEnemy(i % 3 === 2 ? 'lancer' : 'wisp', 400 + i * 58, 198 + (i % 2) * 18); e.speed = 8; e.spawnT = 0.4; }
    const sp = g.spawnEnemy('spitter', 640, 70); sp.speed = 0; sp.cd = 2.0; sp.spawnT = 0.5;
  });
  await page.keyboard.press('Digit2');
  await page.evaluate(() => window.__store.caption('IGNITE EMBER FUSES'));
  await sleep(page, 250);
  await stroke(page, Array.from({ length: 34 }, (_, i) => [380 + i * 16, 225 + Math.sin(i * 0.75) * 22]), 14);
  await sleep(page, 2300);
  // beat 4: aether wall between crystals
  await page.evaluate(() => {
    const I = window.__ink; const g = I.game; I.killAll(); g.ink = g.inkMax; g.shots = [];
    for (let i = 0; i < 10; i++) { const e = g.spawnEnemy(i % 4 === 0 ? 'weaver' : 'wisp', 360 + i * 60, 740 + (i % 3) * 30); e.speed = 60; }
  });
  await page.keyboard.press('Digit3');
  await page.evaluate(() => window.__store.caption('LINK AETHER LIGHTNING'));
  await sleep(page, 200);
  await stroke(page, Array.from({ length: 50 }, (_, i) => [300 + i * 13.6, 520 + Math.sin(i * 0.4) * 16]), 11);
  await sleep(page, 2200);
  // beat 5: the Cinder Moth
  await page.evaluate(() => { const I = window.__ink; const g = I.game; I.killAll(); g.inks.clear(); g.ink = g.inkMax; g.shots = []; g.spawnBoss('moth'); const m = g.bossRef; m.y = 120; m.cd = 1.1; });
  await page.keyboard.press('Digit1');
  await page.evaluate(() => window.__store.caption('3 BOSSES · 15 CHAPTERS'));
  await sleep(page, 700);
  const L = await page.evaluate(() => { const g = window.__ink.game; const m = g.bossRef; return [g.lantern.x, g.lantern.y, Math.atan2(m.y - g.lantern.y, m.x - g.lantern.x)]; });
  await stroke(page, Array.from({ length: 16 }, (_, i) => { const a = L[2] - 0.95 + i * 0.127; return [L[0] + Math.cos(a) * 120, L[1] + Math.sin(a) * 120]; }), 14);
  await sleep(page, 1500);
  await page.evaluate(() => window.__ink.damageBoss(99999));
  await sleep(page, 900);
  const file = await stopVideo(page, name);
  console.log('  probe', JSON.stringify(await probeVideo(browser, file)));
  await page.context().close();
}

if (only === 'all' || only === 'covers') await covers();
if (only === 'all' || only === 'landscape') await video(1920, 1080, 'preview_landscape_1920x1080.mp4');
if (only === 'all' || only === 'portrait') await video(1080, 1620, 'preview_portrait_1080x1620.mp4');
await browser.close();
srv.close();
