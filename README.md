<div align="center">
  <img src="store-assets/icon-512.png" width="96" alt="Laya Snapgrid app icon" />
  <h1>Laya (Snapgrid)</h1>
  <p>A 100% offline, zero-ad, mindful block puzzle for Android and Web — with 11 languages and tactile rhythm gameplay.</p>
  <p>
    <a href="https://github.com/trishul-developers/snapgrid-laya/releases/latest">
      <img src="https://img.shields.io/github/v/release/trishul-developers/snapgrid-laya?color=0ea5e9&label=release" alt="Latest Release" />
    </a>
    <a href="https://github.com/trishul-developers/snapgrid-laya/actions/workflows/package-and-release.yml">
      <img src="https://github.com/trishul-developers/snapgrid-laya/actions/workflows/package-and-release.yml/badge.svg" alt="Package & Release CI" />
    </a>
    <a href="https://www.phonepeappstore.com/apps/puzzle/laya/com.laya.snapgrid/?page=details&id=com.laya.snapgrid">
      <img src="https://img.shields.io/badge/PhonePe%20Appstore-Download-5f259f?style=flat&logo=android&logoColor=white" alt="Download on PhonePe Appstore" />
    </a>
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/license-MIT-10b981" alt="MIT License" />
    </a>
    <img src="https://img.shields.io/badge/offline-100%25%20%7C%20zero%20ads-6366f1" alt="100% Offline | Zero Ads" />
  </p>
</div>

> **Need a custom offline-first web/Android app, Capacitor build pipeline, or multi-language localization setup?** I offer fixed-scope engineering sprints and 48-hour fixes: [trishul-dev.com/hire](https://www.trishul-dev.com/hire)

## Download & Play

| Platform | Distribution | Notes |
| --- | --- | --- |
| **PhonePe Appstore** | [Install on PhonePe Appstore](https://www.phonepeappstore.com/apps/puzzle/laya/com.laya.snapgrid/?page=details&id=com.laya.snapgrid) | Official Android release (`com.laya.snapgrid`), auto-published from CI |
| **Android APK** | [Download `Laya.apk`](https://github.com/trishul-developers/snapgrid-laya/releases/latest/download/Laya.apk) | Signed, R8-shrunk APK (`< 1 MB`), Android 16 (SDK 36) edge-to-edge |
| **Google Play AAB** | [GitHub Releases](https://github.com/trishul-developers/snapgrid-laya/releases) | Signed `Laya-v<version>.aab` release bundle |
| **Offline WebApp / PWA** | [Download `laya-webapp.zip`](https://github.com/trishul-developers/snapgrid-laya/releases/latest/download/laya-webapp.zip) | Static bundle for local hosting or offline PWA installation |

Verify download integrity against `SHA256SUMS.txt` attached to every [GitHub Release](https://github.com/trishul-developers/snapgrid-laya/releases/latest).

## Visual Showcase

<div align="center">
  <img src="store-assets/screenshots/screenshot-1-classic-puzzle.png" width="22%" alt="Classic 10x10 AMOLED Dark gameplay" />
  <img src="store-assets/screenshots/screenshot-2-cadence-combo.png" width="22%" alt="Laya Flow cadence multiplier and combos" />
  <img src="store-assets/screenshots/screenshot-5-themes-palettes.png" width="22%" alt="Material Light theme with Okabe-Ito colorblind-safe palette" />
  <img src="store-assets/screenshots/screenshot-6-gameover-review.png" width="22%" alt="End-of-game board review and local stats" />
</div>

## Key Features

- **Laya Flow cadence multiplier:** Place blocks within the 4.0-second rhythm window to stack speed multipliers and chain simultaneous row and column clears.
- **Multi-grid & dual modes:** Switch between `8×8`, `10×10`, and `12×12` boards, **Easy** (instant per-slot refill + 1-move Undo) or **Hard** (classic batch refill), and 3-slot or 4-slot piece trays.
- **11 languages (100% offline):** English, Hindi, Kannada, Tamil, Telugu, Malayalam, Marathi, Bengali, Gujarati, Punjabi, and Sanskrit with `<html lang>` sync, `Intl.NumberFormat`/`Intl.DateTimeFormat` formatting, and Indic script typography (`letter-spacing: 0`, `line-height: 1.48`).
- **Themes & WCAG AA accessibility:** AMOLED Dark, Material Light, Cyber Neon, Earthy Terracotta, Monochrome Minimal, Custom hex colors, and an **Okabe-Ito colorblind-safe** palette. Includes full keyboard play (`1`–`4` to select, Arrow keys to move, `Enter`/`Space` to place, `Escape` to cancel), `inert` modal focus traps, ARIA live announcements, and `prefers-reduced-motion` support.
- **100% offline & privacy-first:** Strict offline Content Security Policy, zero external network calls, zero analytics or ad SDKs, schema-versioned (`SCHEMA_VERSION = 1`) `localStorage` persistence with corruption recovery, Web Audio synthesized chimes, and optional haptic vibration.

## Architecture & Performance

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

- **`src/engine/{board,bag,scoring}.js`** — Pure, unit-tested game logic: zero-allocation preview line detection, precomputed cumulative weighted piece draws, decoupled `ColorBag` distribution, and combo/cadence scoring.
- **`src/storage.js`** — Schema-validated `localStorage` persistence with corrupted-payload recovery and `QuotaExceededError` retry.
- **`src/audio.js` & `src/particles.js`** — Web Audio API chime synthesis (with background suspension) and `dt`-normalized swap-and-pop particle bursts.
- **`src/game.js` & `src/game-data.js`** — Pointer Events drag-and-drop, keyboard controls, modal/PWA lifecycle, `@capacitor/app` back-button handling, 48 polyomino definitions, palettes, and all 11 translation dictionaries.

### Verified Benchmarks & Quality

| Hot Path (`node scripts/bench-engine.mjs`) | Optimization | Verified Speedup |
| --- | --- | ---: |
| Line preview detection (`findPreviewLines`) | Zero-allocation row/column scan vs. board clone | **5.06×** |
| Weighted piece draw (`drawWeightedPiece`) | Precomputed cumulative distribution + binary search | **19.80×** |
| Particle removal | Swap-and-pop array compaction vs. `splice()` | **2.21×** |

Verified test & lint baseline: **39/39** Vitest unit & security tests passing across 8 suites, **0** ESLint errors/warnings.

## Development, Scripts & CI/CD

**Requirements:** Node.js 22 LTS (or 18+) and npm. Python 3 + Pillow is used for Android launcher mipmap regeneration (`npm run assets:icons`).

```sh
npm ci
npm run dev
```

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server on port `3000` |
| `npm run lint` | Run ESLint across `src/`, `public/sw.js`, `scripts/`, and `tests/` |
| `npm test` | Run Vitest unit & security test suite (39 tests) |
| `npm run build` | Build production web assets into `dist/` |
| `node scripts/bench-engine.mjs` | Run engine micro-benchmarks |
| `npm run cap:build` | Build web assets and sync into Capacitor `android/` |
| `npm run assets:icons` | Regenerate all 5 Android mipmap densities from `store-assets/icon-512.png` via Pillow |
| `npm run assets:screenshots` | Capture all 6 store screenshots from live `dist/` gameplay via headless Chrome |
| `npm run phonepe:sync-metadata` | Sync localized titles & descriptions from `store-assets/phonepe-metadata.json` (`--cancel-in-review` supported) |
| `npm run phonepe:sync-metadata:dry` | Validate `store-assets/phonepe-metadata.json` locally without network calls |

### Automated Release & PhonePe Appstore CI/CD

Pushing a `v*` tag (or running `workflow_dispatch` with `create_release=true`) triggers [`.github/workflows/package-and-release.yml`](.github/workflows/package-and-release.yml), which verifies lint/tests/build, signs the Android APK & AAB, publishes a GitHub Release with `SHA256SUMS.txt`, cancels any stale `In Review` PhonePe submission, syncs 10-language metadata from [`store-assets/phonepe-metadata.json`](store-assets/phonepe-metadata.json), and uploads the signed APK via the SHA-pinned [`PhonePe/Indus-Flows`](https://github.com/PhonePe/Indus-Flows) action.

| Repository Secret | Required For | Notes |
| --- | --- | --- |
| `ANDROID_KEYSTORE_B64` | Signed release APK & AAB | Base64-encoded release keystore |
| `ANDROID_STORE_PASSWORD` | Signed release APK & AAB | Keystore password |
| `ANDROID_KEY_ALIAS` | Signed release APK & AAB | Signing key alias |
| `ANDROID_KEY_PASSWORD` | Signed release APK & AAB | Signing key password |
| `INDUS_APP_STORE_API_TOKEN` | PhonePe Appstore APK + metadata sync | From PhonePe Developer Console (**Tools & Resources**); if unset, PhonePe upload skips gracefully |

App icons, feature graphics, and screenshots remain Developer Console-only because PhonePe's OpenAPI spec only exposes `title` and `description` on `PUT /devtools/app/metadata/{package}`. Full store listing copy and asset checklists live in [`store-assets/PHONEPE_APPSTORE_LISTING.md`](store-assets/PHONEPE_APPSTORE_LISTING.md).

<details>
<summary><strong>Game Mechanics: Spawn Weights & Scoring</strong></summary>

Edit `PIECE_SPAWN_WEIGHTS` in `src/game-data.js` to tune each piece independently (a weight of `0` disables that orientation; spawn probability is its weight divided by the sum of enabled weights):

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

**Scoring & Combos (`SCORING_CONFIG` in `src/game-data.js`):**
- Score multiplier is **0.2** with 10 raw placement points per tile (2 displayed points per tile), rounded down after applying the multiplier.
- Line-clear base scores are **100, 300, 600, and 1,000** raw points for 1 to 4 lines, plus **400** raw points for each additional line beyond four.
- Rows and columns completed together count as separate cleared lines. Combos increase on consecutive line-clearing placements and reset after two placements without a clear.

</details>

## Commercial Support & Custom Work

- **Offline-first PWA & Android Capacitor packaging:** Signed APK/AAB builds, Android 16 edge-to-edge compliance, and automated GitHub Actions release pipelines for Google Play and PhonePe Appstore.
- **Vanilla JS, Canvas & WebView performance:** Low-overhead game loops, zero-allocation rendering paths, tactile Pointer Events drag-and-drop, and hardened offline persistence.
- **Indic localization, accessibility & store-asset automation:** Multi-language Indic script typography, WCAG AA / colorblind-safe themes, keyboard navigation, and scripted store screenshot/mipmap generation.

Book a fixed-scope sprint at [trishul-dev.com/hire](https://www.trishul-dev.com/hire) or reach out directly at [sumitdhaka@trishul-dev.com](mailto:sumitdhaka@trishul-dev.com).

## License

This project is licensed under the [MIT License](LICENSE).
