# Marble Loop

A juicy HTML5 marble-sorting conveyor-belt puzzle game built with zero external dependencies, 60 FPS Canvas physics, 100 stages across 5 chapters, a 1–3 star progression system, and clean Web Audio fallback SFX.

## Features
- **100 Stages (5 Chapters × 20):** Stages 1–25 are hand-crafted; Stages 26–100 are deterministically generated with balanced colors and pacing.
- **20-Slot Conveyor Belt:** Funnel-driven speed — runs at **2.0× Turbo** whenever even one marble is in the funnel or spout mouth, and glides back to **1.0× Normal** once clear.
- **Smooth Hopper Physics:** Up to 3 active crates in flight, natural sloped-wall bounce with squash-and-stretch, and 4-stage tray clear choreography.
- **Special Mechanics:**
  - **Frosted Ice Crates (`*`):** 2-tap glass shell — first tap cracks the frost, second tap bursts 9 marbles.
  - **Slide Gates (`↑ ↓ ← →`):** Open only toward connected hopper air.
  - **Mystery Crates (`?`):** Reveal their color once exposed.
  - **Dispenser Portals (`S:`):** Drop queued bonus crates from above.
- **Zero-Ad Token Economy:** Start with coins, earn tokens via the **1–3 Star System** (`★` / `★★` / `★★★`), spend on boosters (`◆ 40`) or Save Belt revive (`◆ 60`), with free retries.
- **Smooth Drag-Scroll Stage Map:** Chapter tabs (`1–20` … `81–100`) with momentum scrolling and `?level=N` direct jump.
- **Zero-Dependency Runtime:** Pure HTML5, CSS, and JavaScript using relative paths (`./...`) and automatic `localStorage` saving.

## Project Structure
- `index.html` — Layout, SVG logo, HUD, modals, and cache-busted script loader
- `styles.css` — Royal blue, gold, and mint theme with responsive portrait-first frame
- `levels.js` — Palette, 25 hand-crafted + 75 procedural stages, and stage validation
- `engine.js` — Fixed-timestep physics, hopper/funnel collisions, belt slots, and win/fail logic
- `renderer.js` — 2D Canvas renderer for glossy marbles, belt gears, trays, particles, and combo banners
- `audio.js` — Optional MP3 clip loader with automatic Web Audio API synthesizer fallback
- `app.js` — UI state, drag-scroll stage map, star rewards, and keyboard shortcuts (`1/2/3`, `R`, `M`)
- `sdk.js` — Storage and lifecycle adapter with `localStorage` fallback
- `store_assets/cover_16x9.jpg` — 16:9 promotional cover artwork

## Local Preview
```powershell
python -m http.server 8800 --bind 127.0.0.1 --directory .
```
Then open `http://127.0.0.1:8800/` (add `?level=9` or `?level=20` to jump directly to a stage).

## Notes on Local Assets
Third-party reference audio/sprites inside `assets_rea/` are intentionally excluded via `.gitignore`. Without that folder, the game automatically uses its built-in Web Audio synth and styled canvas combo text.
