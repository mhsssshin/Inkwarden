# Inkwarden: Living Parchment

Freehand ink-drawing action defense for CrazyGames (HTML5, TypeScript + Canvas 2D, no runtime dependencies).
Protect the Soul Lantern by painting **Obsidian** barriers that reflect shots and seal loops, **Ember** fuses that burn, and **Aether** lightning walls between mana crystals. 15 chapters, 3 bosses, Endless Scroll. Design document: [PRD.md](PRD.md).

## Run
```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build to dist/
npm run package    # zip dist/ to release/inkwarden-living-parchment-v<version>.zip (upload this)
```
URL options: `?lang=ko`, `?ads=mock|blocked|disabled`, `?debug=1` (exposes `window.__ink` QA hooks).

## Controls
Drag to draw · 1/2/3 or wheel to switch ink · right click / Space to wipe · P / Esc pause · M mute. Touch: draw with a finger, inkwells and WIPE at the bottom.

## Structure
- `src/core` — fixed 60 Hz engine, pointer input, procedural Web Audio, save manager
- `src/sdk` — CrazyGames SDK v3 adapter (lifecycle, ads, data, adblock, locale)
- `src/game` — ink geometry and system, enemies and bosses, combat director, game state, data tables
- `src/ui` — canvas renderer (parchment, strokes, HUD) and DOM menus (Scriptorium, pause, results)

## Tests
End-to-end tests drive the production build in the installed Chrome (no browser download):
```bash
npm run build
pip install playwright
CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe" python tests/e2e.py
```
Covers viewports, onboarding, ink rules, mechanics, brushes, game flow, pause, 60/144 Hz timing parity, SDK lifecycle and ads (mock, error, adblock, disabled), saves, touch and compliance.

## Store assets
`store_assets/` holds the covers (1920×1080, 800×1200, 800×800), preview videos (1920×1080, 1080×1620) and `listing.md`.
Regenerate with `npm run build && CHROME=... npm run store_assets`.

Font: Cinzel (SIL Open Font License, `src/assets/Cinzel-OFL.txt`).
