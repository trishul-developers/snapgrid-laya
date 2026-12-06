<div align="center">
  <img src="public/icon.svg" width="96" alt="Laya Snapgrid app icon" />
  <h1>Laya Snapgrid</h1>
  <p>An offline, mindful block puzzle for the web and Android.</p>
  <p>
    <a href="https://www.phonepeappstore.com/apps/puzzle/laya/com.laya.snapgrid/?page=details&id=com.laya.snapgrid">
      <img src="https://img.shields.io/badge/PhonePe%20Appstore-Download-5f259f?style=flat&logo=android&logoColor=white" alt="Download on PhonePe Appstore" />
    </a>
    <a href="https://github.com/trishul-developers/snapgrid-laya/releases/latest">
      <img src="https://img.shields.io/github/v/release/trishul-developers/snapgrid-laya?color=0ea5e9&label=release" alt="Latest Release" />
    </a>
    <img src="https://img.shields.io/badge/license-MIT-10b981" alt="MIT License" />
    <img src="https://img.shields.io/badge/languages-11-8b5cf6" alt="11 languages" />
  </p>
</div>

> **Need a custom offline-first web/Android app, Capacitor build pipeline, or multi-language localization setup?** I offer fixed-scope engineering sprints and 48-hour fixes: [trishul-dev.com/hire](https://www.trishul-dev.com/hire)

## App preview

<div align="center">
  <img src="docs/screenshots/laya-snapgrid-v0.3.1.png" width="360" alt="Laya Snapgrid gameplay on a mobile-sized screen" />
</div>

## Installation & Downloads

- **PhonePe Appstore (Indus Appstore):** Install the official Android release directly from the [PhonePe Appstore](https://www.phonepeappstore.com/apps/puzzle/laya/com.laya.snapgrid/?page=details&id=com.laya.snapgrid).
- **Direct Android APK:** Download the latest signed [`Laya.apk`](https://github.com/trishul-developers/snapgrid-laya/releases/latest/download/Laya.apk) from [GitHub Releases](https://github.com/trishul-developers/snapgrid-laya/releases/latest) (verify integrity with `SHA256SUMS.txt`).
- **Offline WebApp / PWA:** Download [`laya-webapp.zip`](https://github.com/trishul-developers/snapgrid-laya/releases/latest/download/laya-webapp.zip) to host statically or install as an offline Progressive Web App in any modern browser.

## Features

- **100% offline & ad-free:** Installable PWA (strict offline CSP, maskable icon, user-controlled Service Worker updates) and Capacitor Android builds (`targetSdkVersion = 36`, R8 shrinking, edge-to-edge system bars, Android 12+ splash screen).
- **Adaptive boards & modes:** 8×8, 10×10, and 12×12 grids; Easy (instant refill + one-move undo) and Hard (batch refill) modes; 3-slot or 4-slot piece tray.
- **Balanced polyomino catalog:** 48 piece orientations with weighted anti-lockout spawning, decoupled `ColorBag` color distribution, and Laya Cadence speed-flow multipliers.
- **Accessibility & keyboard play:** Full keyboard controls (`1`–`4` to select a piece, Arrow keys to move, `Enter`/`Space` to place, `Escape` to cancel/dismiss), `inert` focus-trapped dialogs, `prefers-reduced-motion` support, WCAG AA contrast across AMOLED Dark and Material Light themes, ARIA live announcements, and an Okabe-Ito colorblind-safe palette.
- **11 Indian languages (offline):** English, Hindi, Kannada, Tamil, Telugu, Malayalam, Marathi, Bengali, Gujarati, Punjabi, and Sanskrit with `<html lang>` sync, `Intl.NumberFormat`/`Intl.DateTimeFormat` formatting, and Indic script typography (`letter-spacing: 0`, `line-height: 1.48`).
- **Audio, haptics & local leaderboard:** Web Audio API synthesized chimes with background suspension, optional haptic vibration, and schema-validated local persistence.

## Architecture

```mermaid
flowchart LR
  HTML[index.html] --> Main[src/main.js]
  Main --> CSS[src/index.css]
  Main --> Game[src/game.js]
  Game --> Board[src/engine/board.js]
  Game --> Bag[src/engine/bag.js]
  Game --> Scoring[src/engine/scoring.js]
  Game --> Storage[src/storage.js]
  Game --> Audio[src/audio.js]
  Game --> Particles[src/particles.js]
  Game --> Data[src/game-data.js]
  Game --> PWA[public/sw.js]
  Android[Capacitor Android] --> HTML
```

- `index.html` is the page shell with an offline Content Security Policy and semantic dialog/ARIA landmarks.
- `src/engine/board.js`, `src/engine/bag.js`, and `src/engine/scoring.js` contain pure, unit-tested game logic (zero-allocation preview line detection, precomputed cumulative weighted piece draws, `ColorBag`, combo/cadence scoring).
- `src/storage.js` handles schema-versioned (`SCHEMA_VERSION = 1`) `localStorage` persistence with corrupted-payload recovery and `QuotaExceededError` retry.
- `src/audio.js` and `src/particles.js` manage Web Audio scheduling and `dt`-normalized particle bursts (respecting `prefers-reduced-motion`).
- `src/game-data.js` holds piece definitions, spawn weights, scoring config, curated palettes, and all 11 translation dictionaries.
- `src/game.js` orchestrates Pointer Events drag-and-drop, keyboard play, UI modals, Service Worker updates (skipped inside native Capacitor), and `@capacitor/app` hardware back-button handling.

## Development

**Requirements:** Node.js (18+ or 22 LTS) and npm.

```sh
npm install
npm run dev
```

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server on port `3000` |
| `npm run lint` | Run ESLint across `src/`, `public/sw.js`, `scripts/`, and `tests/` |
| `npm test` | Run Vitest unit & security test suite |
| `npm run build` | Build production web assets into `dist/` |
| `npm run cap:build` | Build web assets and sync into `android/` |
| `node scripts/bench-engine.mjs` | Run engine micro-benchmarks (preview lines, weighted draw, particle swap-and-pop) |
| `npm run assets:icons` | Regenerate Android launcher mipmaps via headless Chrome (`CHROME_PATH` optional) |
| `npm run assets:screenshots` | Regenerate store marketing screenshots from `dist/` via headless Chrome |
| `npm run phonepe:sync-metadata` | Sync localized titles & descriptions from `store-assets/phonepe-metadata.json` (`--cancel-in-review` supported) |
| `npm run phonepe:sync-metadata:dry` | Validate `store-assets/phonepe-metadata.json` without making network calls |

### Automated PhonePe Appstore CI Publishing

The release workflow template (`docs/ci/package-and-release.yml`) includes a `publish-phonepe-appstore` job that syncs localized metadata (cancelling any stale `In Review` submission first) and uploads the signed `Laya-v<version>.apk` to the [PhonePe Appstore](https://www.phonepeappstore.com/apps/puzzle/laya/com.laya.snapgrid/?page=details&id=com.laya.snapgrid) using the official SHA-pinned [`PhonePe/Indus-Flows`](https://github.com/PhonePe/Indus-Flows) action whenever a `v*` tag is pushed or `workflow_dispatch` is run with `create_release=true`.

To enable automated publishing, add the following repository secret under **Settings → Secrets and variables → Actions**:

| Secret | Required For | Description |
| --- | --- | --- |
| `INDUS_APP_STORE_API_TOKEN` | PhonePe Appstore upload & metadata sync | Developer API token generated from the PhonePe / Indus Appstore Developer Console (**Tools & Resources**). If omitted, the PhonePe Appstore job skips gracefully with a notice so GitHub Releases still succeed. |

Localized titles and descriptions for all 11 languages are maintained in [`store-assets/phonepe-metadata.json`](store-assets/phonepe-metadata.json) and can be validated or synced locally via `npm run phonepe:sync-metadata:dry` or `npm run phonepe:sync-metadata -- --cancel-in-review`. Note that app icons, feature graphics, and screenshots remain Developer Console-only because PhonePe's OpenAPI spec only exposes `title` and `description` on `PUT /devtools/app/metadata/{package}`. Full store listing copy and asset checklists live in [`store-assets/PHONEPE_APPSTORE_LISTING.md`](store-assets/PHONEPE_APPSTORE_LISTING.md).

## Tuning gameplay

Edit `PIECE_SPAWN_WEIGHTS` in `src/game-data.js` to tune each piece
independently. A weight of `0` disables that orientation; higher weights make
it more common. The chance for a piece is its weight divided by the sum of
weights for all enabled pieces.

Current per-orientation weights (each orientation of a group uses the listed weight):

| Piece group | Weight per orientation |
| --- | ---: |
| 1×1 dot (`dot_1`) | 2.6 |
| 2×2 square (`sq_2x2`) | 2.2 |
| 1×2 / 2×1 bars (`bar_h2`, `bar_v2`) | 2.0 |
| 1×3 / 3×1 bars (`bar_h3`, `bar_v3`) | 1.7 |
| 1×4 / 4×1 bars (`bar_h4`, `bar_v4`) | 1.0 |
| Small 2×2 corners (`corner_sm_1`–`4`) | 0.9 |
| L/J tetrominoes, T-shapes, and Z/S pieces | 0.55 |
| 1×5 / 5×1 bars (`bar_h5`, `bar_v5`) | 0.5 |
| 3×3 square (`sq_3x3`) | 0.4 |
| Large 3×3 corners, five-cell cross (`plus_5`), and two-tile diagonal stairs (`X./.X`, `.X/X.`) | 0.35 |
| Three-tile diagonal stairs (`X../.X./..X`, `..X/.X./X..`) | 0.25 |
| Four- and six-tile orthogonal staircases (`stair_2_*`, `stair_3_*`) | 0 (disabled) |

Edit `SCORING_CONFIG` in the same file to adjust the score multiplier, points
per tile, cadence bonus and maximum, line-clear base scores, and points for
each line beyond four. The current score multiplier is **0.2** (not 0.3), with
10 raw placement points per tile, resulting in 2 displayed points per tile.
Line-clear base scores are 100, 300, 600, and 1,000 raw points for one to four
lines, plus 400 raw points for each additional line. The active combo streak
multiplies line-clear score; displayed score is rounded down after applying
the score multiplier.

## Piece catalog

- Dot: 1×1.
- Bars: 1×2 through 1×5, horizontal and vertical.
- Squares: 2×2 and 3×3.
- Corners: four rotations each of the 2×2 corner, 3×3 five-cell L, and
  four-cell L and J pieces.
- T family: four T rotations and a five-cell cross.
- Z/S family: horizontal and vertical Z and S, plus two-step and three-step
  orthogonal staircases in horizontal, mirrored horizontal, vertical, and
  mirrored vertical orientations; two diagonal two-tile staircases
  (`X./.X` and `.X/X.`); and two diagonal three-tile staircases
  (`X../.X./..X` and `..X/.X./X..`).

Rows and columns completed together count as separate cleared lines. Combos
increase on consecutive line-clearing placements and reset after two
placements without a clear.

## Commercial Support & Custom Work

- **Offline-first PWA & Android Capacitor packaging:** Signed APK/AAB builds, Android 16 edge-to-edge compliance, and automated GitHub Actions release pipelines for Google Play and PhonePe Appstore.
- **Vanilla JS, Canvas & WebView performance:** Low-overhead game loops, zero-allocation rendering paths, tactile Pointer Events drag-and-drop, and hardened offline persistence.
- **Indic localization, accessibility & store-asset automation:** Multi-language Indic script typography, WCAG AA / colorblind-safe themes, keyboard navigation, and scripted store screenshot/mipmap generation.

Book a fixed-scope sprint at [trishul-dev.com/hire](https://www.trishul-dev.com/hire) or reach out directly at [sumitdhaka@trishul-dev.com](mailto:sumitdhaka@trishul-dev.com).

## License

This project is licensed under the [MIT License](LICENSE).
