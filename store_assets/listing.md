# CrazyGames listing — Inkwarden

## Title
Inkwarden

## Short description (≤ 160 chars)
Paint living ink to protect the Soul Lantern: draw barriers that reflect shots, close loops to seal shadows and beat 3 bosses across 15 chapters.

## Description
The Soul Lantern is the last light on an ancient scroll, and the ink shadows are coming for it. You hold the brush.

**Inkwarden** is a freehand drawing action-defense game. Every line you paint is real geometry: shots bounce off it, enemies gnaw through it, fire runs along it and lightning arcs across it. Draw fast and the stroke goes thin; draw slow and it stays thick.

- **Obsidian ink:** draw walls that reflect enemy shots back at 2.5× damage. Time it right for a *Perfect Reflect* that refunds ink. Close a loop around a flock to **seal** everything inside in one golden burst.
- **Ember ink (Chapter 3):** lay a fuse, let a shot light it, and watch the fire race along the line, burning every shadow it touches.
- **Aether ink (Chapter 6):** link two mana crystals and the stroke becomes a lightning wall for 6 seconds.
- **Six shadow types:** swarming Wisps, Spitters, charging Lancers, Weavers that hatch broods, Nullifiers that shatter ink, and Mirrors that parry your reflections.
- **Three bosses:** the Blot Serpent (strike its head), the Cinder Moth and the Great Eraser, which wipes your ink off the page. Beat it to unlock the **Endless Scroll**.
- **Scriptorium:** spend gold on Inkwell Capacity, Ink Flow, Reflect Mastery, Seal Resonance and Lantern Ward, and unlock the Twin Nib and Phoenix Quill brushes.
- **Three stars per chapter**, combo chains, and a calm koto-and-taiko soundtrack that gets heavier in boss fights.

## Controls
**Mouse**
- Draw: hold left button and drag
- Switch ink: 1 / 2 / 3, mouse wheel, or click an inkwell
- Wipe all ink: right click or Space (refunds 30%)
- Pause: P or Esc. Mute: M

**Touch**
- Draw with your finger. Tap an inkwell at the bottom to switch ink; WIPE button bottom right
- Pause and mute: buttons at the top

## Tags (suggested)
Drawing, Defense, Tower Defense, Physics, Strategy, Casual, Puzzle, Boss, Mobile, Relaxing

## Category
Action (secondary: Casual)

## Orientation / devices
**Landscape** (submit the portal orientation as landscape: the 16:9 stage letterboxes to a 219 px strip on a 390×844 portrait phone, which is unplayable). Desktop and mobile. 16:9 stage (1280×720 logical) letterboxed on any screen; touch input is native.

## Store media
- Covers: `cover_landscape_1920x1080.png`, `cover_square_800x800.png`, `cover_portrait_800x1200.png` — the title only, no subtitle or other copy (CrazyGames: nothing but the title on a cover).
- Preview videos: `preview_landscape_1920x1080.mp4`, `preview_portrait_1080x1620.mp4` — 19.9 s, no audio, H.264 `yuv420p` limited range (`-color_range tv`). The WebCodecs recorder writes full-range `yuvj420p`, so after `npm run store_assets` re-encode both files:
  `ffmpeg -i <clip>.mp4 -vf "scale=in_range=full:out_range=tv,format=yuv420p" -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -color_range tv -r 30 -an -movflags +faststart <out>.mp4`
  (do not pass `-colorspace`: ffmpeg then keeps the source's bt709/sRGB tags, and a wrong matrix shifts every colour)

## Submission settings to choose
- Progress save: **Yes, using the Data module of the CrazyGames SDK** (enable the Data module in the developer portal). One JSON save under the key `inkwarden_save_v1` via `SDK.data` (localStorage fallback outside the portal): cleared chapters, stars, gold, upgrade levels, brushes, Endless best, settings. Corrupted or tampered saves are sanitized on load.
- Uses the CrazyGames SDK v3 (HTML5): yes (`loadingStart/Stop`, `gameplayStart/Stop`, `happytime`, `requestAd`, `data`, `hasAdblock`, `systemInfo.locale`).
- Ads: midgame (NEXT CHAPTER, at most every 2 chapters, never on the first) and rewarded (Rekindle the Lantern from wave 3, 2× chapter gold, Brush Blessing). Every rewarded offer has a same-style non-ad option (gold or CLAIM 1×). No ads during combat; audio is muted and the game paused while an ad plays; adblock and ad errors fall back gracefully.
- In-game purchases: none.
- Multiplayer / chat: none.
- Languages: English (default), Korean (auto-selected from the CrazyGames locale).
- No fullscreen button, no external links.
