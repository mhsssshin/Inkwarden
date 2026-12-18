"""Automated end-to-end QA for Inkwarden: Living Parchment.

Runs the production build (dist/) in Chrome across the CrazyGames QA viewports
and exercises the full game: 1-click start, the reflect tutorial, sealing
circles, all three inks, every enemy mechanic, bosses, revive, results, the
scriptorium, ads (mock / blocked / disabled), the SDK lifecycle, saves, touch
input, locale and the 60 Hz vs 144 Hz timing contract.

    npm run build
    CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe" python tests/e2e.py
"""

import json
import math
import os
import sys
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import serve  # noqa: E402

ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'artifacts')
os.makedirs(ART, exist_ok=True)

VIEWPORTS = [(821, 462), (907, 510), (1920, 1080), (800, 450), (1366, 768), (1080, 607)]

results = []
failures = []
PORT = 0


def check(name, ok, detail=''):
    results.append({'check': name, 'ok': bool(ok), 'detail': str(detail)[:300]})
    mark = 'PASS' if ok else 'FAIL'
    print(f'  [{mark}] {name}' + (f' :: {detail}' if not ok and detail else ''))
    if not ok:
        failures.append(f'{name} :: {detail}')


LAYOUT_JS = """() => {
    const stage = document.getElementById('stage').getBoundingClientRect();
    const issues = [];
    for (const el of document.querySelectorAll('#ui *')) {
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden') continue;
        let hidden = false;
        for (let p = el; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') { hidden = true; break; } }
        if (hidden) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) continue;
        const label = (el.className && el.className.baseVal === undefined ? el.className : el.tagName) + ':' + (el.textContent || '').trim().slice(0, 24);
        if (r.left < stage.left - 1 || r.top < stage.top - 1 || r.right > stage.right + 1 || r.bottom > stage.bottom + 1)
            issues.push('outside-stage ' + label);
        if (el.children.length === 0 && el.scrollWidth > el.clientWidth + 2 && el.tagName !== 'svg')
            issues.push('clipped-text ' + label + ' ' + el.scrollWidth + '>' + el.clientWidth);
    }
    // sibling overlap inside the scriptorium / modals (e.g. cards running into the footer)
    const boxes = [...document.querySelectorAll('.menu-foot, .col-right, .col-left, .modal')].map(e => [e.className, e.getBoundingClientRect()]);
    const foot = boxes.find(b => b[0].includes('menu-foot'));
    if (foot) for (const b of boxes) if (b !== foot && !b[0].includes('modal') && b[1].bottom > foot[1].top + 2) issues.push('overlaps-footer ' + b[0]);
    return issues;
}"""


def new_page(browser, w=1280, h=720, query='', init_script=None, touch=False):
    ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=touch, is_mobile=False)
    page = ctx.new_page()
    # keep runs deterministic and offline: the real SDK script is replaced by an empty one
    page.route('**/sdk.crazygames.com/**', lambda r: r.fulfill(status=200, content_type='text/javascript', body='/* sdk stub */'))
    errors = []
    page.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' else None)
    page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
    if init_script:
        page.add_init_script(init_script)
    page.goto(f'http://127.0.0.1:{PORT}/?debug=1{query}', wait_until='load')
    page.wait_for_function('window.__ink && window.__ink.ready === true', timeout=15000)
    page.wait_for_timeout(300)
    return ctx, page, errors


def st(page):
    return page.evaluate('window.__ink.state()')


def stage_point(page, x, y):
    """logical 1280x720 coords -> viewport coords"""
    return page.evaluate(
        """([x, y]) => { const r = document.getElementById('game').getBoundingClientRect(); return [r.left + x * r.width / 1280, r.top + y * r.height / 720]; }""",
        [x, y],
    )


def draw(page, pts, delay=8):
    x, y = stage_point(page, *pts[0])
    page.mouse.move(x, y)
    page.mouse.down()
    for p in pts[1:]:
        x, y = stage_point(page, *p)
        page.mouse.move(x, y)
        if delay:
            page.wait_for_timeout(delay)
    page.mouse.up()


def line(x0, y0, x1, y1, step=12):
    n = max(2, int(math.hypot(x1 - x0, y1 - y0) / step))
    return [(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n) for i in range(n + 1)]


def circle(cx, cy, r, turns=1.2, step=0.1):
    pts = []
    a = 0.0
    while a <= math.pi * 2 * turns:
        pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
        a += step
    return pts


def click(page, sel):
    page.click(sel, force=True)
    page.wait_for_timeout(120)


def start(page, ch):
    page.evaluate(f'window.__ink.start({json.dumps(ch)})')
    # scripted checks measure exact timings: no first-sighting slow motion (test_teaching covers it)
    page.evaluate('window.__ink.game.debugNoSlowmo = true')
    page.wait_for_timeout(100)


def calm(page):
    """remove the director's pending spawns so a test controls the board"""
    page.evaluate(
        """() => { const g = window.__ink.game; g.director.phase = 'done'; g.enemies = []; g.shots = []; }"""
    )


# --------------------------------------------------------------------------- tests

def test_viewports(browser):
    print('viewports & layout')
    for w, h in VIEWPORTS:
        ctx, page, errors = new_page(browser, w, h)
        issues = page.evaluate(LAYOUT_JS)
        check(f'{w}x{h} title layout', not issues, issues[:4])
        page.screenshot(path=os.path.join(ART, f'title_{w}x{h}.png'))
        page.evaluate('window.__ink.setGold(5000); window.__ink.setCleared(15); window.__ink.ui.showMenu()')
        page.wait_for_timeout(250)
        issues = page.evaluate(LAYOUT_JS)
        check(f'{w}x{h} scriptorium layout', not issues, issues[:4])
        page.screenshot(path=os.path.join(ART, f'menu_{w}x{h}.png'))
        start(page, 6)
        page.wait_for_timeout(300)
        issues = page.evaluate(LAYOUT_JS)
        check(f'{w}x{h} HUD layout', not issues, issues[:4])
        # inkwell slots and the WIPE button must not overlap each other
        boxes = page.evaluate("""() => [...document.querySelectorAll('.inkwell, .wipe-btn, .hud-tr')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })""")
        overlap = any(
            not (a[2] <= b[0] or b[2] <= a[0] or a[3] <= b[1] or b[3] <= a[1])
            for i, a in enumerate(boxes) for b in boxes[i + 1:]
        )
        check(f'{w}x{h} HUD controls do not overlap', not overlap)
        page.keyboard.press('Escape')
        page.wait_for_timeout(250)
        issues = page.evaluate(LAYOUT_JS)
        check(f'{w}x{h} pause layout', not issues, issues[:4])
        page.evaluate("() => { window.__ink.game.resume(); window.__ink.game.director.waveIdx = 2; window.__ink.god(false); window.__ink.hurt(999); }")
        page.wait_for_timeout(300)
        issues = page.evaluate(LAYOUT_JS)
        check(f'{w}x{h} revive layout', not issues, issues[:4])
        page.evaluate("() => { window.__ink.ui.hideScreen(); window.__ink.game.finishDefeat(); }")
        page.wait_for_timeout(300)
        issues = page.evaluate(LAYOUT_JS)
        check(f'{w}x{h} result layout', not issues, issues[:4])
        page.screenshot(path=os.path.join(ART, f'result_{w}x{h}.png'))
        check(f'{w}x{h} no console errors', not errors, errors[:3])
        ctx.close()


def test_onboarding(browser):
    print('1-click start & reflect tutorial')
    ctx, page, errors = new_page(browser)
    t0 = time.time()
    click(page, '[data-act="play"]')
    s = st(page)
    check('PLAY starts Chapter 01 in one click', s['state'] == 'playing' and s['chapter'] == 1, s['state'])
    check('HUD visible during play', page.is_visible('.hud.show'))
    page.wait_for_function('window.__ink.state().shots > 0', timeout=12000)
    first_shot = time.time() - t0
    check('first projectile within 10s', first_shot < 10, f'{first_shot:.1f}s')
    page.wait_for_function('window.__ink.state().timeScale < 0.5', timeout=6000)
    check('tutorial slow-motion holds the shot', st(page)['timeScale'] < 0.5)
    check('DRAG TO REFLECT hint shown', st(page)['hint'] == 'hintReflect')
    draw(page, line(800, 240, 800, 470))
    page.wait_for_function('window.__ink.state().kills >= 1', timeout=6000)
    elapsed = time.time() - t0
    check('reflected shot kills the spitter', st(page)['kills'] >= 1)
    check('first reflect kill within 10s of PLAY', elapsed < 10.5, f'{elapsed:.1f}s')
    page.wait_for_function("window.__ink.state().hint === 'hintSeal'", timeout=8000)
    check('seal hint appears in wave 2', True)
    page.wait_for_function("""() => { const g = window.__ink.game; return g.enemies.filter(e => !e.dead && Math.hypot(e.x - g.lantern.x, e.y - g.lantern.y) < 175).length >= 3; }""", timeout=12000)
    L = page.evaluate('[window.__ink.game.lantern.x, window.__ink.game.lantern.y]')
    before = st(page)
    draw(page, circle(L[0], L[1], 190, 1.15, 0.12), delay=6)
    page.wait_for_timeout(150)
    after = st(page)
    check('closing a loop triggers a sealing circle', after['seals'] == before['seals'] + 1, f"{before['seals']}->{after['seals']}")
    check('seal kills shades inside', after['kills'] > before['kills'], f"{before['kills']}->{after['kills']}")
    check('tutorial: no console errors', not errors, errors[:3])
    ctx.close()


def test_ink_rules(browser):
    print('ink economy & rules')
    ctx, page, errors = new_page(browser)
    start(page, 1)
    calm(page)
    s0 = st(page)
    draw(page, line(300, 200, 300, 500))
    s1 = st(page)
    check('drawing spends ink', s1['ink'] < s0['ink'] - 10, f"{s0['ink']}->{s1['ink']}")
    check('drawing creates segments', s1['segs'] > 10, s1['segs'])
    widths = page.evaluate('window.__ink.game.inks.segs.map(s => s.w)')
    check('segment widths are within brush limits', all(4.9 <= w <= 16.1 for w in widths), (min(widths), max(widths)))
    # fast vs slow strokes: thin vs thick
    page.evaluate('window.__ink.game.inks.clear()')
    page.evaluate('window.__ink.game.ink = 100')
    draw(page, line(200, 600, 1000, 120, step=40), delay=0)
    fast = page.evaluate('window.__ink.game.inks.segs.reduce((a, s) => a + s.w, 0) / window.__ink.game.inks.segs.length')
    page.evaluate('window.__ink.game.inks.clear(); window.__ink.game.ink = 100')
    draw(page, line(200, 200, 420, 200, step=12), delay=40)
    slow = page.evaluate('window.__ink.game.inks.segs.reduce((a, s) => a + s.w, 0) / window.__ink.game.inks.segs.length')
    check('fast strokes are thinner than slow strokes', fast < slow, f'fast {fast:.1f} slow {slow:.1f}')
    # a long jump must not overshoot (segments stay on screen)
    page.evaluate('window.__ink.game.inks.clear(); window.__ink.game.ink = 100')
    draw(page, [(100, 600), (100, 450), (600, 450)], delay=10)
    bad = page.evaluate('window.__ink.game.inks.segs.filter(s => s.ax < 0 || s.ay < 0 || s.ax > 1280 || s.ay > 720 || s.bx > 1280 || s.by > 720).length')
    check('long pointer jumps are split without overshoot', bad == 0, bad)
    # segment cap
    page.evaluate('window.__ink.game.ink = 1e9; window.__ink.game.inkMax = 1e9')
    for k in range(6):
        draw(page, line(100, 80 + k * 90, 1180, 80 + k * 90, step=13), delay=0)
    n = st(page)['segs']
    check('live segments capped at 240', n <= 240, n)
    page.evaluate('window.__ink.game.inkMax = 100; window.__ink.game.ink = 100')
    # TTL
    page.evaluate('window.__ink.game.inks.clear()')
    draw(page, line(400, 300, 400, 420))
    page.evaluate('window.__ink.advance(5.2)')
    check('ink evaporates after 5s', st(page)['segs'] == 0, st(page)['segs'])
    # wipe via Space, right-click and WIPE button, with refund
    for how in ('space', 'right', 'button'):
        page.evaluate('window.__ink.game.ink = 100; window.__ink.game.inks.clear()')
        draw(page, line(300, 300, 900, 300))
        ink_before = st(page)['ink']
        if how == 'space':
            page.keyboard.press('Space')
        elif how == 'right':
            x, y = stage_point(page, 640, 500)
            page.mouse.click(x, y, button='right')
        else:
            click(page, '.wipe-btn')
        page.wait_for_timeout(80)
        s = st(page)
        check(f'wipe ({how}) clears lines', s['segs'] == 0, s['segs'])
        check(f'wipe ({how}) refunds ink', s['ink'] > ink_before + 3, f"{ink_before}->{s['ink']}")
    # out of ink
    page.evaluate('window.__ink.game.inks.clear(); window.__ink.game.ink = 8')
    draw(page, line(200, 200, 1100, 200))
    s = st(page)
    check('stroke stops when the inkwell runs dry', s['segs'] < 20, s['segs'])
    # regen
    page.evaluate('window.__ink.game.ink = 0')
    page.evaluate('window.__ink.advance(2)')
    check('ink regenerates over time', st(page)['ink'] > 15, st(page)['ink'])
    # page must never scroll / zoom while drawing
    sy = page.evaluate('[window.scrollX, window.scrollY]')
    check('page does not scroll', sy == [0, 0], sy)
    check('ink rules: no console errors', not errors, errors[:3])
    ctx.close()


def test_ink_switching(browser):
    print('ink switching & unlocks')
    ctx, page, errors = new_page(browser)
    start(page, 1)
    page.keyboard.press('Digit2')
    check('Ember locked in Ch.1', st(page)['selectedInk'] == 0)
    check('locked inkwells show a lock', page.evaluate("document.querySelector('.inkwell.ink-1').classList.contains('locked')"))
    page.evaluate('window.__ink.setCleared(5)')
    start(page, 6)
    calm(page)
    page.keyboard.press('Digit2')
    check('key 2 selects Ember', st(page)['selectedInk'] == 1)
    page.keyboard.press('Digit3')
    check('key 3 selects Aether', st(page)['selectedInk'] == 2)
    page.keyboard.press('Digit1')
    check('key 1 selects Obsidian', st(page)['selectedInk'] == 0)
    x, y = stage_point(page, 640, 300)
    page.mouse.move(x, y)
    page.mouse.wheel(0, 120)
    page.wait_for_timeout(80)
    check('mouse wheel cycles ink', st(page)['selectedInk'] == 1, st(page)['selectedInk'])
    click(page, '.inkwell.ink-2')
    check('clicking an inkwell selects it', st(page)['selectedInk'] == 2)
    check('clicking inkwell does not draw', st(page)['segs'] == 0)
    # replaying an early chapter keeps unlocked inks
    start(page, 2)
    page.keyboard.press('Digit2')
    check('unlocked inks stay available in earlier chapters', st(page)['selectedInk'] == 1)
    check('switching: no console errors', not errors, errors[:3])
    ctx.close()


def test_mechanics(browser):
    print('reflect physics, ember, aether, enemies')
    ctx, page, errors = new_page(browser)
    page.evaluate('window.__ink.setCleared(9)')
    start(page, 7)
    calm(page)
    page.evaluate('window.__ink.god()')
    # exact mirror reflection: shot travelling +x hits a 45deg line -> leaves along -y
    page.evaluate('window.__ink.game.ink = 100')
    draw(page, line(700, 560, 860, 400, step=10), delay=0)
    page.evaluate("""() => { const g = window.__ink.game; g.shots = []; g.fireShot(560, 480, 1000, 480, 200, 2, false);
        const s = g.shots[0]; s.dmg = 8; window.__probe = s; }""")
    page.evaluate('window.__ink.advance(1.2)')
    v = page.evaluate('[window.__probe.vx, window.__probe.vy, window.__probe.friendly]')
    check('reflection obeys angle-in = angle-out', v[2] and abs(v[0]) < abs(v[1]) * 0.3 and v[1] < 0, v)
    # perfect parry: line drawn just before impact
    page.evaluate("() => { const g = window.__ink.game; g.inks.clear(); g.shots = []; g.ink = 50; g.fireShot(400, 300, 1000, 300, 150, 2, false); }")
    page.evaluate('window.__ink.advance(1.4)')
    before = st(page)
    draw(page, line(640, 230, 640, 370, step=10), delay=0)
    page.evaluate('window.__ink.advance(0.25)')
    after = st(page)
    check('perfect reflect within 0.25s is rewarded', after['perfects'] == before['perfects'] + 1, (before['perfects'], after['perfects']))
    check('perfect reflect refunds ink', after['ink'] > before['ink'] - 15, (before['ink'], after['ink']))
    # ember fuse: a shot into the fuse burns along it and kills shades on it
    page.evaluate("() => { const g = window.__ink.game; g.inks.clear(); g.shots = []; g.enemies = []; g.ink = 100; g.selectInk(1); }")
    draw(page, line(300, 560, 900, 560, step=12))
    page.evaluate("""() => { const g = window.__ink.game; for (const x of [450, 600, 750]) { const e = g.spawnEnemy('wisp', x, 560); e.speed = 0; }
        g.fireShot(300, 400, 300, 700, 300, 2, false); }""")
    page.evaluate('window.__ink.advance(2.4)')
    s = page.evaluate("() => ({ burning: window.__ink.game.inks.segs.filter(s => s.ink === 1).length, alive: window.__ink.game.enemies.filter(e => !e.dead).length })")
    check('ember fuse burns away after ignition', s['burning'] == 0, s)
    check('ember chain explosion kills shades on the fuse', s['alive'] == 0, s)
    # aether: link two crystals, shades crossing are shocked and slowed, enemy shots destroyed
    page.evaluate("() => { const g = window.__ink.game; g.inks.clear(); g.enemies = []; g.shots = []; g.ink = 100; g.selectInk(2); }")
    p = page.evaluate('window.__ink.game.pylons.map(p => [p.x, p.y])')
    draw(page, line(p[0][0], p[0][1], p[2][0], p[2][1], step=12))
    linked = page.evaluate('window.__ink.game.inks.strokes.some(s => s.ink === 2 && s.connected)')
    check('aether links two mana crystals', linked)
    page.evaluate("""() => { const g = window.__ink.game; const e = g.spawnEnemy('spitter', 262, 360); e.cd = 99; window.__z = e;
        g.fireShot(150, 300, 600, 300, 200, 2, false); }""")
    page.evaluate('window.__ink.advance(1.5)')
    z = page.evaluate('({ hp: window.__z.hp, max: window.__z.maxHp, dead: window.__z.dead, slow: window.__z.slow, shots: window.__ink.game.shots.length })')
    check('lightning wall damages crossing shades', z['dead'] or z['hp'] < z['max'], z)
    check('lightning wall destroys enemy shots', z['shots'] == 0, z)
    page.evaluate('window.__ink.advance(6.5)')
    check('aether wall expires after 6s', page.evaluate('window.__ink.game.inks.segs.filter(s => s.ink === 2).length') == 0)
    # unlinked aether fizzles and refunds half
    page.evaluate("() => { const g = window.__ink.game; g.inks.clear(); g.ink = 100; g.selectInk(2); }")
    draw(page, line(600, 200, 700, 300))
    after_ink = st(page)['ink']
    page.evaluate('window.__ink.advance(0.8)')
    check('unlinked aether fizzles quickly', page.evaluate('window.__ink.game.inks.segs.length') == 0)
    check('unlinked aether refunds ink', after_ink > 100 - 20 * 0.13 * 0.5 - 15, after_ink)
    # obsidian blocks walkers and gets gnawed
    page.evaluate("() => { const g = window.__ink.game; g.inks.clear(); g.enemies = []; g.shots = []; g.ink = 100; g.selectInk(0); }")
    draw(page, line(900, 250, 900, 450, step=10), delay=20)
    page.evaluate("() => { const g = window.__ink.game; const e = g.spawnEnemy('wisp', 1100, 352); window.__w = e; }")
    page.evaluate('window.__ink.advance(2.6)')
    w = page.evaluate('({ x: window.__w.x, dead: window.__w.dead })')
    hp = page.evaluate('Math.min(...window.__ink.game.inks.segs.map(s => s.hp / s.maxHp))')
    check('obsidian barrier stops a wisp', w['x'] > 880 and not w['dead'], w)
    check('blocked wisp gnaws the barrier', hp < 1, hp)
    # lancer: charge glances off a barrier and becomes a missile
    page.evaluate("() => { const g = window.__ink.game; g.inks.clear(); g.enemies = []; g.ink = 100; }")
    draw(page, line(860, 280, 960, 430, step=10), delay=0)
    page.evaluate("""() => { const g = window.__ink.game; const l = g.spawnEnemy('lancer', 1100, 352); l.state = 2; l.vx = -560; l.vy = 0; l.cd2 = 1.6; window.__l = l;
        const v = g.spawnEnemy('wisp', 960, 150); v.speed = 0; window.__v = v; g.inks.segs.forEach(s => s.born = g.time); }""")
    page.evaluate('window.__ink.advance(0.4)')
    check('lancer is deflected by a slanted barrier', page.evaluate('window.__l.deflected || window.__l.dead'))
    # nullifier shockwave shreds obsidian but not ember
    page.evaluate("() => { const g = window.__ink.game; g.inks.clear(); g.enemies = []; g.ink = 100; g.selectInk(0); }")
    draw(page, line(800, 250, 800, 450, step=10))
    page.evaluate('window.__ink.game.selectInk(1)')
    draw(page, line(860, 250, 860, 450, step=10))
    page.evaluate('window.__ink.game.nullShock(830, 350, 175)')
    kinds = page.evaluate('[...new Set(window.__ink.game.inks.segs.filter(s => !s.dead).map(s => s.ink))]')
    check('nullifier shockwave destroys obsidian only', kinds == [1], kinds)
    # mirror fiend sends a reflected shot back at the lantern
    page.evaluate("""() => { const g = window.__ink.game; g.inks.clear(); g.enemies = []; g.shots = [];
        const m = g.spawnEnemy('mirror', 900, 352); m.speed = 0; m.cd = 99; window.__m = m;
        g.fireShot(700, 352, 1000, 352, 300, 2, false); const s = g.shots[0]; s.friendly = true; s.dmg = 30; window.__ms = s; }""")
    page.evaluate('window.__ink.advance(1.0)')
    ms = page.evaluate('({ friendly: window.__ms.friendly, vx: window.__ms.vx, mhp: window.__m.hp, max: window.__m.maxHp })')
    check('mirror fiend parries reflected shots back', not ms['friendly'] and ms['vx'] < 0 and ms['mhp'] == ms['max'], ms)
    # weaver summons wisps
    page.evaluate("() => { const g = window.__ink.game; g.enemies = []; g.shots = []; const w = g.spawnEnemy('weaver', 300, 200); w.cd = 0.01; }")
    page.evaluate('window.__ink.advance(0.2)')
    check('swarm weaver summons wisps (limited brood)', page.evaluate("window.__ink.game.enemies.filter(e => e.kind === 'wisp').length") == 2)
    for _ in range(8):
        page.evaluate("() => { const g = window.__ink.game; for (const e of g.enemies) if (e.kind === 'weaver') e.cd = 0.01; }")
        page.evaluate('window.__ink.advance(0.05)')
    check('a weaver never summons more than 8 wisps', page.evaluate("window.__ink.game.enemies.filter(e => e.kind === 'wisp').length") <= 8)
    # sealing circle kills everything inside and dissolves enemy shots
    page.evaluate("""() => { const g = window.__ink.game; g.enemies = []; g.shots = []; g.inks.clear(); g.ink = 100; g.selectInk(0);
        for (let i = 0; i < 5; i++) { const e = g.spawnEnemy('wisp', 300 + i * 12, 250 + (i % 2) * 20); e.speed = 0; }
        g.fireShot(320, 240, 320, 900, 1, 2, false); }""")
    draw(page, circle(320, 260, 95, 1.2, 0.15), delay=4)
    s = page.evaluate("({ alive: window.__ink.game.enemies.filter(e => !e.dead).length, shots: window.__ink.game.shots.filter(s => !s.dead).length })")
    check('sealing circle banishes every shade inside', s['alive'] == 0, s)
    check('sealing circle dissolves enemy shots inside', s['shots'] == 0, s)
    # tiny loops do not count as seals
    page.evaluate("() => { const g = window.__ink.game; g.inks.clear(); g.ink = 100; }")
    before = st(page)['seals']
    draw(page, circle(700, 500, 20, 1.3, 0.25), delay=4)
    check('loops smaller than 2,500 px2 do not seal', st(page)['seals'] == before)
    check('mechanics: no console errors', not errors, errors[:3])
    ctx.close()


def test_brushes(browser):
    print('scriptorium, upgrades & brushes')
    ctx, page, errors = new_page(browser)
    page.evaluate('window.__ink.setGold(10000); window.__ink.setCleared(3); window.__ink.ui.showMenu()')
    page.wait_for_timeout(200)
    gold0 = st(page)['gold']
    click(page, '[data-act="up"][data-id="capacity"]')
    s = page.evaluate('window.__ink.game.save.data')
    check('upgrade cost follows 60*(Lv+1)^1.4', gold0 - s['gold'] == 60 and s['levels']['capacity'] == 1, (gold0 - s['gold'], s['levels']))
    click(page, '[data-act="up"][data-id="capacity"]')
    s2 = page.evaluate('window.__ink.game.save.data')
    check('second level costs round(60*2^1.4)=158', s['gold'] - s2['gold'] == round(60 * 2 ** 1.4), s['gold'] - s2['gold'])
    for _ in range(10):
        if page.is_enabled('[data-act="up"][data-id="ward"]'):
            click(page, '[data-act="up"][data-id="ward"]')
    s3 = page.evaluate('window.__ink.game.save.data')
    check('Lantern Ward caps at Lv 6', s3['levels']['ward'] == 6, s3['levels'])
    start(page, 1)
    check('Lantern Ward 6 = 220 HP', st(page)['lanternMax'] == 220, st(page)['lanternMax'])
    check('Inkwell Capacity 2 = +30% ink', abs(st(page)['inkMax'] - 130) < 0.01, st(page)['inkMax'])
    page.evaluate('window.__ink.game.quitToMenu(); window.__ink.ui.showMenu()')
    page.wait_for_timeout(150)
    click(page, '[data-act="brush"][data-id="twin"]')
    check('Twin Nib bought & equipped', page.evaluate('window.__ink.game.save.data.brush') == 'twin')
    start(page, 1)
    calm(page)
    draw(page, line(300, 300, 600, 300, step=12))
    sides = page.evaluate('[...new Set(window.__ink.game.inks.segs.map(s => s.side))].sort()')
    check('Twin Nib draws two parallel lines', sides == [-1, 1], sides)
    page.evaluate('window.__ink.game.quitToMenu(); window.__ink.ui.showMenu()')
    page.wait_for_timeout(150)
    click(page, '[data-act="brush"][data-id="phoenix"]')
    start(page, 1)
    calm(page)
    draw(page, line(800, 250, 800, 450, step=10))
    page.evaluate("() => { const g = window.__ink.game; g.fireShot(1000, 352, 600, 352, 300, 2, false); window.__p = g.shots[0]; }")
    page.evaluate('window.__ink.advance(1.0)')
    check('Phoenix Quill sets reflected shots on fire', page.evaluate('window.__p.friendly && window.__p.fire'))
    page.evaluate('window.__ink.game.quitToMenu(); window.__ink.ui.showMenu()')
    page.wait_for_timeout(150)
    click(page, '[data-act="equip"][data-id="calligrapher"]')
    check('re-equip Calligrapher', page.evaluate('window.__ink.game.save.data.brush') == 'calligrapher')
    g0 = page.evaluate('window.__ink.game.save.data.gold')
    click(page, '[data-act="bless-gold"]')
    check('blessing costs 100 Gold Leaf', g0 - page.evaluate('window.__ink.game.save.data.gold') == 100 and st(page)['blessing'])
    click(page, '[data-act="pick"][data-ch="2"]')
    click(page, '[data-act="begin"]')
    s = st(page)
    check('BEGIN starts the picked chapter', s['state'] == 'playing' and s['chapter'] == 2, s['chapter'])
    regen = page.evaluate('window.__ink.game.inkRegen')
    check('blessing gives +30% regen this chapter', abs(regen - 11 * 1.3) < 0.01, regen)
    page.evaluate('window.__ink.game.quitToMenu()')
    check('blessing is consumed', not st(page)['blessing'])
    # locked chapters are not selectable
    page.evaluate('window.__ink.ui.showMenu()')
    page.wait_for_timeout(150)
    check('locked chapter tiles are disabled', page.is_disabled('[data-act="pick"][data-ch="10"]'))
    check('brushes: no console errors', not errors, errors[:3])
    ctx.close()


def test_flow(browser):
    print('chapter flow, revive, results, endless')
    ctx, page, errors = new_page(browser)
    start(page, 2)
    page.evaluate('window.__ink.god()')
    for _ in range(3):
        page.evaluate('window.__ink.skipWave()')
        page.wait_for_timeout(2700)
    page.wait_for_function("window.__ink.state().state === 'result'", timeout=8000)
    s = st(page)
    check('clearing all waves shows the result', s['state'] == 'result')
    check('chapter progress saved', s['cleared'] == 2, s['cleared'])
    check('reward offers CLAIM 1x', page.is_visible('[data-act="claim"]'))
    check('2x button labelled as ad or unavailable', page.is_visible('.ad-btn'))
    eq = page.evaluate("""() => { const a = document.querySelector('.ad-btn').getBoundingClientRect(); const b = document.querySelector('[data-act="claim"]').getBoundingClientRect();
        const fa = getComputedStyle(document.querySelector('.ad-btn')).fontSize, fb = getComputedStyle(document.querySelector('[data-act="claim"]')).fontSize;
        return [Math.round(a.width), Math.round(a.height), Math.round(b.width), Math.round(b.height), fa, fb]; }""")
    check('CLAIM 1x is the same size as the ad button', eq[0] == eq[2] and eq[1] == eq[3], eq)
    reward = s['lastResult']['reward']
    gold0 = s['gold']
    click(page, '[data-act="claim"]')
    check('CLAIM adds the reward once', st(page)['gold'] == gold0 + reward, (gold0, reward, st(page)['gold']))
    check('NEXT CHAPTER shown after claim', page.is_visible('[data-act="next"]'))
    click(page, '[data-act="next"]')
    check('NEXT starts Chapter 3', st(page)['chapter'] == 3 and st(page)['state'] == 'playing')
    # revive rules
    page.evaluate('window.__ink.god(false)')
    page.evaluate('window.__ink.game.director.waveIdx = 1')
    page.evaluate('window.__ink.hurt(999)')
    page.wait_for_timeout(200)
    check('no rekindle before wave 3', st(page)['state'] == 'result')
    click(page, '[data-act="retry"]')
    page.evaluate('window.__ink.game.director.waveIdx = 2; window.__ink.setGold(500)')
    page.evaluate('window.__ink.hurt(999)')
    page.wait_for_timeout(200)
    check('rekindle offered from wave 3', st(page)['state'] == 'revive')
    check('END CHAPTER alternative present', page.is_visible('[data-act="end-chapter"]'))
    click(page, '[data-act="rekindle-gold"]')
    s = st(page)
    check('gold rekindle restores 50% lantern', s['state'] == 'playing' and s['lantern'] == s['lanternMax'] // 2, s['lantern'])
    check('gold rekindle costs 120', s['gold'] == 380, s['gold'])
    page.evaluate('window.__ink.hurt(999)')
    page.wait_for_timeout(200)
    check('only one rekindle per chapter', st(page)['state'] == 'result')
    check('defeat banks run gold automatically', page.evaluate('window.__ink.game.lastResult.claimed'))
    # bosses
    for ch, kind in ((5, 'serpent'), (10, 'moth'), (15, 'eraser')):
        page.evaluate(f'window.__ink.setCleared({ch - 1})')
        start(page, ch)
        page.evaluate('window.__ink.god()')
        for _ in range(3):
            page.evaluate('window.__ink.skipWave()')
            page.wait_for_timeout(2700)
        page.wait_for_function('window.__ink.state().boss !== null', timeout=8000)
        b = st(page)['boss']
        check(f'Ch.{ch} boss is {kind}', b['kind'] == kind, b)
        page.screenshot(path=os.path.join(ART, f'boss_{kind}.png'))
        for _ in range(6):
            page.evaluate('window.__ink.damageBoss(400)')
            page.wait_for_timeout(120)
            if st(page)['boss'] is None:
                break
        check(f'{kind} can be defeated', st(page)['boss'] is None)
        page.wait_for_function("window.__ink.state().state === 'result'", timeout=8000)
        check(f'Ch.{ch} cleared after boss', st(page)['cleared'] == ch)
    check('Ch.15 clear shows the victory screen', page.is_visible('.result.victory'))
    click(page, '[data-act="claim"]')
    check('ENDLESS offered after the final chapter', page.is_visible('[data-act="endless"]'))
    click(page, '[data-act="endless"]')
    s = st(page)
    check('Endless Scroll starts', s['endless'] and s['state'] == 'playing' and s['pylons'] == 4)
    page.evaluate('window.__ink.god()')
    for _ in range(3):
        page.evaluate('window.__ink.skipWave()')
        page.wait_for_timeout(2700)
    page.evaluate('window.__ink.god(false); window.__ink.game.run.reviveUsed = true; window.__ink.hurt(9999)')
    page.wait_for_timeout(200)
    s = st(page)
    check('Endless run ends with a result', s['state'] == 'result' and s['lastResult']['kind'] == 'endless', s['lastResult'])
    check('Endless best wave saved', page.evaluate('window.__ink.game.save.data.endlessBest') >= 3)
    check('flow: no console errors', not errors, errors[:3])
    ctx.close()


def test_pause(browser):
    print('pause, mute, visibility')
    ctx, page, errors = new_page(browser)
    start(page, 1)
    page.wait_for_timeout(500)
    page.keyboard.press('KeyP')
    t0 = st(page)['time']
    page.wait_for_timeout(600)
    check('P pauses the simulation', st(page)['state'] == 'paused' and st(page)['time'] == t0)
    page.keyboard.press('KeyP')
    check('P resumes', st(page)['state'] == 'playing')
    page.keyboard.press('Escape')
    check('Esc pauses', st(page)['state'] == 'paused')
    click(page, '[data-act="resume"]')
    check('RESUME button resumes', st(page)['state'] == 'playing')
    click(page, '[data-act="pause"]')
    check('HUD pause button pauses', st(page)['state'] == 'paused')
    click(page, '[data-act="t-music"]')
    check('music toggle persists', page.evaluate('window.__ink.game.save.data.musicOn') is False)
    click(page, '[data-act="t-shake"]')
    check('shake toggle persists', page.evaluate('window.__ink.game.save.data.shake') is False)
    click(page, '[data-act="restart"]')
    check('RESTART restarts the chapter', st(page)['state'] == 'playing' and st(page)['time'] < 0.5)
    click(page, '[data-act="mute"]')
    check('HUD mute toggles sound', page.evaluate('window.__ink.game.save.data.muted') is True)
    page.keyboard.press('KeyM')
    check('M toggles sound', page.evaluate('window.__ink.game.save.data.muted') is False)
    page.evaluate("Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'))")
    check('hiding the tab pauses', st(page)['state'] == 'paused')
    page.evaluate("Object.defineProperty(document, 'hidden', { value: false, configurable: true })")
    click(page, '[data-act="quit"]')
    check('LEAVE CHAPTER opens the scriptorium', st(page)['state'] == 'menu')
    check('pause: no console errors', not errors, errors[:3])
    ctx.close()


def test_timing(browser):
    print('fixed timestep 60 Hz vs 144 Hz')
    rates = {}
    for hz in (60, 144):
        script = f"""(() => {{ const hz = {hz}; let t = performance.now();
            window.requestAnimationFrame = (cb) => setTimeout(() => {{ t += 1000 / hz; cb(t); }}, 1000 / hz);
            window.cancelAnimationFrame = (id) => clearTimeout(id); }})();"""
        ctx, page, errors = new_page(browser, init_script=script)
        start(page, 3)
        calm(page)
        page.evaluate("() => { const g = window.__ink.game; const e = g.spawnEnemy('wisp', 100, 352); e.speed = 70; window.__e = e; window.__s0 = window.__ink.game.engine.steps; window.__w0 = window.__ink.game.engine.wallTime; }")
        page.wait_for_timeout(2000)
        r = page.evaluate('({ steps: window.__ink.game.engine.steps - window.__s0, wall: window.__ink.game.engine.wallTime - window.__w0, x: window.__e.x })')
        rates[hz] = r
        ctx.close()
    sps60 = rates[60]['steps'] / rates[60]['wall']
    sps144 = rates[144]['steps'] / rates[144]['wall']
    check('simulation runs 60 steps/s at 60 Hz', abs(sps60 - 60) < 3, f'{sps60:.1f}')
    check('simulation runs 60 steps/s at 144 Hz', abs(sps144 - 60) < 3, f'{sps144:.1f}')
    v60 = (rates[60]['x'] - 100) / rates[60]['steps']
    v144 = (rates[144]['x'] - 100) / rates[144]['steps']
    check('enemy displacement per step identical at 60/144 Hz', abs(v60 - v144) < 1e-6, (v60, v144))


SDK_MOCK = """
window.__sdkLog = [];
window.__store = {};
window.CrazyGames = { SDK: {
  environment: 'crazygames',
  init: () => { window.__sdkLog.push('init'); return Promise.resolve(); },
  user: { systemInfo: { locale: '%LOCALE%' } },
  game: {
    loadingStart: () => window.__sdkLog.push('loadingStart'),
    loadingStop: () => window.__sdkLog.push('loadingStop'),
    gameplayStart: () => window.__sdkLog.push('gameplayStart'),
    gameplayStop: () => window.__sdkLog.push('gameplayStop'),
    happytime: () => window.__sdkLog.push('happytime'),
  },
  ad: {
    hasAdblock: () => Promise.resolve(%ADBLOCK%),
    requestAd: (type, cb) => { window.__sdkLog.push('requestAd:' + type); cb.adStarted && cb.adStarted();
      setTimeout(() => { %AD_RESULT% }, 300); },
  },
  data: {
    getItem: (k) => { window.__sdkLog.push('getItem:' + k); return window.__store[k] ?? null; },
    setItem: (k, v) => { window.__sdkLog.push('setItem:' + k); window.__store[k] = v; },
  },
} };
"""


def sdk_script(locale='en-US', adblock='false', ad_result='cb.adFinished && cb.adFinished()'):
    return SDK_MOCK.replace('%LOCALE%', locale).replace('%ADBLOCK%', adblock).replace('%AD_RESULT%', ad_result)


def test_sdk(browser):
    print('CrazyGames SDK lifecycle, ads & saves')
    ctx, page, errors = new_page(browser, init_script=sdk_script())
    log = page.evaluate('window.__sdkLog')
    check('SDK init before loading events', log[:2] == ['init', 'loadingStart'], log[:4])
    check('loadingStop after boot', 'loadingStop' in log)
    check('save read from SDK.data', 'getItem:inkwarden_save_v1' in log)
    click(page, '[data-act="play"]')
    check('gameplayStart on PLAY', page.evaluate('window.__sdkLog').count('gameplayStart') == 1)
    page.keyboard.press('Escape')
    check('gameplayStop on pause', page.evaluate('window.__sdkLog')[-1] == 'gameplayStop')
    page.keyboard.press('Escape')
    check('gameplayStart on resume', page.evaluate('window.__sdkLog')[-1] == 'gameplayStart')
    check('data written to SDK.data key', 'inkwarden_save_v1' in page.evaluate('Object.keys(window.__store)'))
    # rewarded 2x: spinner, audio mute + sim pause during ad, doubled reward
    page.evaluate('window.__ink.god()')
    for _ in range(3):
        page.evaluate('window.__ink.skipWave()')
        page.wait_for_timeout(2700)
    page.wait_for_function("window.__ink.state().state === 'result'", timeout=8000)
    reward = st(page)['lastResult']['reward']
    g0 = st(page)['gold']
    check('ad button has a video icon and Ad label', page.is_visible('.ad-btn .ico-ad') and page.is_visible('.ad-btn .ad-tag'))
    page.click('[data-act="double"]', force=True)
    page.wait_for_timeout(80)
    check('spinner blocks input during the ad', page.is_visible('.spinner-veil.show'))
    check('sim paused during the ad', page.evaluate('window.__ink.game.engine.pausedForAd'))
    page.wait_for_timeout(500)
    check('spinner cleared after adFinished', not page.is_visible('.spinner-veil.show'))
    check('2x reward granted', st(page)['gold'] == g0 + reward * 2, (g0, reward, st(page)['gold']))
    check('requestAd rewarded logged', 'requestAd:rewarded' in page.evaluate('window.__sdkLog'))
    # no midgame right after a rewarded ad even when due
    page.evaluate('window.__ink.game.chaptersSinceMidgame = 5')
    click(page, '[data-act="next"]')
    page.wait_for_timeout(300)
    check('no midgame right after a rewarded ad', page.evaluate("window.__sdkLog.filter(x => x === 'requestAd:midgame').length") == 0)
    # midgame every 2 chapters on NEXT
    page.evaluate('window.__ink.god()')
    for _ in range(3):
        page.evaluate('window.__ink.skipWave()')
        page.wait_for_timeout(2700)
    page.wait_for_function("window.__ink.state().state === 'result'", timeout=8000)
    click(page, '[data-act="claim"]')
    page.evaluate('window.__ink.game.chaptersSinceMidgame = 2')
    click(page, '[data-act="next"]')
    page.wait_for_timeout(600)
    check('midgame ad on NEXT CHAPTER after 2 chapters', page.evaluate("window.__sdkLog.filter(x => x === 'requestAd:midgame').length") == 1)
    check('next chapter starts after the midgame', st(page)['state'] == 'playing')
    # never on retry / scriptorium
    page.evaluate('window.__ink.game.chaptersSinceMidgame = 9; window.__ink.god(false); window.__ink.hurt(9999)')
    page.wait_for_timeout(200)
    click(page, '[data-act="retry"]')
    page.evaluate('window.__ink.hurt(9999)')
    page.wait_for_timeout(200)
    click(page, '[data-act="menu"]')
    check('no midgame on retry / scriptorium', page.evaluate("window.__sdkLog.filter(x => x === 'requestAd:midgame').length") == 1)
    # rewarded rekindle
    page.evaluate('window.__ink.start(4); window.__ink.game.director.waveIdx = 2; window.__ink.hurt(9999)')
    page.wait_for_timeout(200)
    page.click('[data-act="rekindle-ad"]', force=True)
    page.wait_for_timeout(600)
    s = st(page)
    check('rewarded rekindle revives the lantern', s['state'] == 'playing' and s['lantern'] == s['lanternMax'] // 2, s['state'])
    # blessing ad only in the scriptorium (never during combat)
    check('no rewarded buttons during combat', page.evaluate("document.querySelectorAll('.screen.show .ad-btn').length") == 0)
    page.evaluate('window.__ink.game.quitToMenu(); window.__ink.ui.showMenu()')
    page.wait_for_timeout(150)
    page.click('[data-act="bless-ad"]', force=True)
    page.wait_for_timeout(600)
    check('blessing ad grants the blessing', st(page)['blessing'])
    # happytime on a boss kill
    page.evaluate('window.__ink.setCleared(4)')
    start(page, 5)
    page.evaluate('window.__ink.god()')
    page.evaluate("window.__ink.game.spawnBoss('serpent')")
    for _ in range(4):
        page.evaluate('window.__ink.damageBoss(1)')
        page.wait_for_timeout(100)
    check('happytime on boss defeat', 'happytime' in page.evaluate('window.__sdkLog'))
    # save round trip through SDK.data
    saved = json.loads(page.evaluate("window.__store['inkwarden_save_v1']"))
    check('SDK save contains progress fields', all(k in saved for k in ('cleared', 'gold', 'levels', 'brushes', 'endlessBest', 'muted')), list(saved)[:8])
    check('sdk: no console errors', not errors, errors[:3])
    ctx.close()

    # adError / adblock: no stuck buttons, alternatives still work
    ctx, page, errors = new_page(browser, init_script=sdk_script(ad_result="cb.adError && cb.adError('no-fill')"))
    page.evaluate('window.__ink.setGold(1000); window.__ink.ui.showMenu()')
    page.wait_for_timeout(150)
    page.click('[data-act="bless-ad"]', force=True)
    page.wait_for_timeout(500)
    check('adError hides the spinner', not page.is_visible('.spinner-veil.show'))
    check('adError shows "Ad unavailable"', page.is_visible('.ad-btn.unavailable'))
    check('engine resumes after adError', not page.evaluate('window.__ink.game.engine.pausedForAd'))
    click(page, '[data-act="bless-gold"]')
    check('Gold Leaf alternative works after adError', st(page)['blessing'])
    check('adError: no console errors', not errors, errors[:3])
    ctx.close()

    ctx, page, errors = new_page(browser, init_script=sdk_script(adblock='true'))
    page.evaluate('window.__ink.ui.showMenu()')
    page.wait_for_timeout(150)
    check('adblock: ad buttons render as unavailable', page.is_visible('.ad-btn.unavailable') and page.is_disabled('.ad-btn.unavailable'))
    check('adblock: no console errors', not errors, errors[:3])
    ctx.close()

    for q in ('&ads=disabled', '&ads=blocked'):
        ctx, page, errors = new_page(browser, query=q)
        start(page, 2)
        page.evaluate('window.__ink.god()')
        for _ in range(3):
            page.evaluate('window.__ink.skipWave()')
            page.wait_for_timeout(2700)
        page.wait_for_function("window.__ink.state().state === 'result'", timeout=8000)
        check(f'{q}: CLAIM works without ads', page.is_visible('[data-act="claim"]'))
        click(page, '[data-act="claim"]')
        page.evaluate('window.__ink.game.chaptersSinceMidgame = 3')
        click(page, '[data-act="next"]')
        check(f'{q}: NEXT continues without a midgame', st(page)['state'] == 'playing')
        check(f'{q}: no console errors', not errors, errors[:3])
        ctx.close()

    ctx, page, errors = new_page(browser, init_script=sdk_script(locale='ko-KR'))
    txt = page.inner_text('.btn-play')
    check('Korean locale via SDK systemInfo', txt == '플레이', txt)
    ctx.close()


def test_saves(browser):
    print('save robustness')
    ctx, page, errors = new_page(browser)
    page.evaluate('window.__ink.setGold(777); window.__ink.setCleared(4)')
    page.reload()
    page.wait_for_function('window.__ink && window.__ink.ready === true')
    check('progress persists across reload', page.evaluate('window.__ink.game.save.data.gold') == 777 and page.evaluate('window.__ink.game.save.data.cleared') == 4)
    check('PLAY continues at the next chapter', 'CH. 5' in page.inner_text('.btn-play'), page.inner_text('.btn-play'))
    page.evaluate("""localStorage.setItem('inkwarden_save_v1', JSON.stringify({ gold: 'lots', cleared: 99, levels: { capacity: -3, flow: 1e9, seal: NaN }, brushes: ['x', 'twin'], brush: 'nope', stars: ['a', 9], muted: 'yes' }))""")
    page.reload()
    page.wait_for_function('window.__ink && window.__ink.ready === true')
    d = page.evaluate('window.__ink.game.save.data')
    check('damaged save sanitized', d['gold'] == 0 and d['cleared'] == 15 and d['levels']['capacity'] == 0 and d['levels']['flow'] == 8 and d['brush'] == 'calligrapher' and d['muted'] is False, d)
    check('damaged save keeps valid brushes only', d['brushes'] == ['calligrapher', 'twin'], d['brushes'])
    page.evaluate("localStorage.setItem('inkwarden_save_v1', '{not json')")
    page.reload()
    page.wait_for_function('window.__ink && window.__ink.ready === true')
    check('unparseable save falls back to defaults', page.evaluate('window.__ink.game.save.data.cleared') == 0)
    errs = [e for e in errors if 'save data unreadable' not in e]
    check('saves: no console errors', not errs, errs[:3])
    ctx.close()


def test_touch(browser):
    print('touch input')
    ctx, page, errors = new_page(browser, 844, 475, touch=True)
    cdp = ctx.new_cdp_session(page)
    page.tap('[data-act="play"]', force=True)
    page.wait_for_timeout(200)
    calm(page)
    pts = line(300, 200, 300, 480, step=10)
    def tp(p):
        x, y = stage_point(page, *p)
        return [{'x': x, 'y': y, 'id': 1}]
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': tp(pts[0])})
    for p in pts[1:]:
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': tp(p)})
        page.wait_for_timeout(10)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    page.wait_for_timeout(100)
    check('touch drag draws ink', st(page)['segs'] > 10, st(page)['segs'])
    check('touch drag does not scroll the page', page.evaluate('[window.scrollX, window.scrollY]') == [0, 0])
    page.tap('.wipe-btn', force=True)
    page.wait_for_timeout(100)
    check('WIPE button works by touch', st(page)['segs'] == 0)
    page.tap('[data-act="pause"]', force=True)
    page.wait_for_timeout(100)
    check('pause button works by touch', st(page)['state'] == 'paused')
    check('touch: no console errors', not errors, errors[:3])
    ctx.close()


def test_compliance(browser):
    print('CrazyGames compliance')
    ctx, page, errors = new_page(browser)
    html = page.content().lower()
    check('no external links', page.evaluate("document.querySelectorAll('a[href]').length") == 0)
    check('no custom fullscreen button', 'fullscreen' not in html and 'requestfullscreen' not in page.evaluate('document.documentElement.outerHTML').lower())
    check('touch-action none on canvas', page.evaluate("getComputedStyle(document.getElementById('game')).touchAction") == 'none')
    check('English by default', page.inner_text('.btn-play') == 'PLAY')
    total = 0
    count = 0
    dist = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'dist')
    for root, _, files in os.walk(dist):
        for f in files:
            total += os.path.getsize(os.path.join(root, f))
            count += 1
    check('build under 4 MB', total < 4 * 1024 * 1024, f'{total / 1024:.0f} KB')
    check('file count well under 1,500', count < 50, count)
    idx = open(os.path.join(dist, 'index.html'), encoding='utf-8').read()
    check('all assets use relative paths', 'src="/assets' not in idx and 'href="/assets' not in idx)
    check('SDK script loaded first in <head>', idx.find('crazygames-sdk-v3.js') < idx.find('type="module"'))
    # stress: many enemies + full ink cap stays responsive
    start(page, 8)
    page.evaluate("""() => { const g = window.__ink.game; g.ink = 1e9; g.inkMax = 1e9; window.__ink.god();
        for (let i = 0; i < 70; i++) g.spawnEnemy(['wisp','spitter','lancer','weaver','nullifier','mirror'][i % 6], Math.random() * 1280, Math.random() < 0.5 ? -20 : 740); }""")
    for k in range(5):
        draw(page, line(100, 100 + k * 110, 1180, 100 + k * 110, step=13), delay=0)
    page.wait_for_timeout(2500)
    fps = page.evaluate('window.__ink.game.engine.fps')
    check('stress scene keeps running (fps sample)', fps >= 20, fps)
    check('compliance: no console errors', not errors, errors[:3])
    ctx.close()


def test_teaching(browser):
    print('field guide, first-sighting callouts, one-time tips')
    ctx, page, errors = new_page(browser)
    check('title offers HOW TO PLAY', page.is_visible('[data-act="guide"]'))
    click(page, '[data-act="guide"]')
    check('guide opens from the title', page.is_visible('.guide-panel'))
    check('guide has four tabs', page.locator('.g-tab').count() == 4)
    check('basics explain defence and both attacks', page.locator('.g-basic').count() == 5)
    for tab, n in [('inks', 3), ('shades', 6), ('bosses', 3)]:
        click(page, f'[data-tab="{tab}"]')
        check(f'guide tab {tab} lists {n} entries', page.locator('.g-card').count() == n, page.locator('.g-card').count())
    click(page, '[data-tab="shades"]')
    check('fresh save: every shade unmet in the guide', page.locator('.g-foe.is-unmet').count() == 6)
    over = page.evaluate("(() => { const b = document.querySelector('.g-body'); return b.scrollHeight - b.clientHeight; })()")
    check('guide content fits without scrolling at 1280x720', over <= 0, over)
    page.keyboard.press('ArrowRight')
    page.wait_for_timeout(120)
    check('arrow keys switch guide tabs', page.locator('.g-tab.on').get_attribute('data-tab') == 'bosses')
    page.keyboard.press('Escape')
    page.wait_for_timeout(150)
    check('Esc closes the guide back to the title', page.is_visible('.title-screen') and not page.is_visible('.guide-panel'))

    # first sighting of a lancer in chapter 2: card + slow motion, once
    page.evaluate('window.__ink.setCleared(1)')
    page.evaluate('window.__ink.start(2)')
    calm(page)
    page.evaluate("window.__ink.spawn('lancer', 1050, 200)")
    page.wait_for_timeout(200)
    check('callout waits for the chapter banner', st(page)['callout'] is None)
    page.wait_for_function("window.__ink.state().callout === 'lancer'", timeout=5000)
    page.wait_for_timeout(250)
    check('new shade gets slow motion while its card opens', st(page)['timeScale'] < 0.6, st(page)['timeScale'])
    check('sighting is saved', 'lancer' in page.evaluate('window.__ink.game.save.data.seen'))
    page.wait_for_timeout(6500)
    check('callout closes by itself', st(page)['callout'] is None)
    check('time runs normally again', st(page)['timeScale'] > 0.9)
    page.evaluate("window.__ink.spawn('lancer', 1050, 500)")
    page.wait_for_timeout(400)
    check('a known shade gets no second card', st(page)['callout'] is None)

    # bosses get their how-to card every fight
    page.evaluate("() => { const g = window.__ink.game; g.enemies = []; g.spawnBoss('serpent'); }")
    page.wait_for_function("window.__ink.state().callout === 'serpent'", timeout=6000)
    check('boss fight shows how to hurt the boss', True)

    # one-time tips
    page.evaluate("() => { const g = window.__ink.game; g.enemies = []; g.shots = []; g.callout = null; g.hint = null; g.save.data.tips = []; }")
    page.evaluate('window.__ink.hurt(5)')
    page.wait_for_timeout(150)
    check('first lantern hit explains how to defend', st(page)['hint'] == 'tipHurt', st(page)['hint'])
    page.evaluate('window.__ink.game.hint = null')
    page.evaluate('window.__ink.hurt(5)')
    page.wait_for_timeout(150)
    check('a tip is shown only once', st(page)['hint'] is None, st(page)['hint'])

    # the guide from the pause menu returns to the pause menu
    page.keyboard.press('KeyP')
    page.wait_for_timeout(150)
    click(page, '[data-act="guide-pause"]')
    check('guide opens from pause', page.is_visible('.guide-panel'))
    check('shades met are revealed in the guide', page.evaluate("document.querySelectorAll('.g-tab')[2].click(), document.querySelectorAll('.g-foe:not(.is-unmet)').length") >= 1)
    click(page, '[data-act="guide-back"]')
    check('guide BACK returns to the pause menu, still paused', page.is_visible('[data-act="resume"]') and st(page)['state'] == 'paused')
    check('teaching: no console errors', not errors, errors[:3])
    ctx.close()

    # off CrazyGames the browser language is used
    kctx = browser.new_context(viewport={'width': 1280, 'height': 720}, locale='ko-KR')
    kp = kctx.new_page()
    kp.route('**/sdk.crazygames.com/**', lambda r: r.fulfill(status=200, content_type='text/javascript', body=''))
    kp.goto(f'http://127.0.0.1:{PORT}/?debug=1', wait_until='load')
    kp.wait_for_function('window.__ink && window.__ink.ready === true', timeout=15000)
    check('Korean browser without the SDK gets the Korean UI', kp.inner_text('[data-act="guide"]').strip() == '플레이 방법', kp.inner_text('[data-act="guide"]'))
    kctx.close()


def main():
    global PORT
    httpd, PORT = serve()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-sandbox', '--lang=en-US', '--autoplay-policy=no-user-gesture-required'])
        tests = [test_viewports, test_onboarding, test_ink_rules, test_ink_switching, test_mechanics, test_brushes, test_flow, test_pause, test_teaching, test_timing, test_sdk, test_saves, test_touch, test_compliance]
        only = sys.argv[1:]
        for t in tests:
            if only and t.__name__ not in only:
                continue
            try:
                t(browser)
            except Exception as e:  # keep going so one failure does not hide the rest
                check(f'{t.__name__} crashed', False, repr(e)[:300])
        browser.close()
    httpd.shutdown()
    with open(os.path.join(ART, 'e2e_results.json'), 'w', encoding='utf-8') as f:
        json.dump(results, f, indent=1)
    passed = sum(1 for r in results if r['ok'])
    print(f'\n{passed}/{len(results)} checks passed')
    if failures:
        print('FAILURES:')
        for f in failures:
            print(' -', f)
        sys.exit(1)


if __name__ == '__main__':
    main()
