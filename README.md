<div align="center">
  <img src="store-assets/icon-512.png" width="88" alt="Laya Snapgrid app icon" />
  <h1>Laya (Snapgrid)</h1>
  <p>A 100% offline, zero-ad, mindful block puzzle for Android and Web — with 11 languages and tactile rhythm gameplay.</p>
  <p>
    <a href="https://github.com/trishul-developers/snapgrid-laya/releases/latest">
      <img src="https://img.shields.io/github/v/release/trishul-developers/snapgrid-laya?color=0ea5e9&label=release" alt="Latest Release" />
    </a>
    <a href="https://github.com/trishul-developers/snapgrid-laya/actions/workflows/package-and-release.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/trishul-developers/snapgrid-laya/package-and-release.yml?label=CI" alt="Package & Release CI" />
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

<div align="center">
  <img src="store-assets/screenshots/screenshot-1-classic-puzzle.png" width="22%" alt="Classic 10x10 AMOLED Dark gameplay" />
  <img src="store-assets/screenshots/screenshot-2-cadence-combo.png" width="22%" alt="Laya Flow cadence multiplier and combos" />
  <img src="store-assets/screenshots/screenshot-5-themes-palettes.png" width="22%" alt="Material Light theme with Okabe-Ito colorblind-safe palette" />
  <img src="store-assets/screenshots/screenshot-6-gameover-review.png" width="22%" alt="End-of-game board review and local stats" />
</div>

## Download & Play

- **PhonePe Appstore:** [Install directly on PhonePe Appstore](https://www.phonepeappstore.com/apps/puzzle/laya/com.laya.snapgrid/?page=details&id=com.laya.snapgrid) (`com.laya.snapgrid`).
- **Direct Android APK:** [Download signed `Laya.apk`](https://github.com/trishul-developers/snapgrid-laya/releases/latest/download/Laya.apk) (`< 1 MB` R8-shrunk, Android 16 edge-to-edge).
- **Google Play Bundle (`.aab`):** Download `Laya-v<version>.aab` from [GitHub Releases](https://github.com/trishul-developers/snapgrid-laya/releases).
- **Offline WebApp / PWA:** [Download `laya-webapp.zip`](https://github.com/trishul-developers/snapgrid-laya/releases/latest/download/laya-webapp.zip) and verify checksums against `SHA256SUMS.txt`.

## Highlights

- **Laya Flow cadence combos:** Drop pieces within the 4.0-second rhythm window to stack speed multipliers and chain multi-line clears.
- **Adaptive boards & modes:** `8×8`, `10×10`, and `12×12` grids with Easy (instant refill + 1-move Undo), Hard (batch refill), and 3- or 4-slot trays.
- **11 languages offline:** English, Hindi, Kannada, Tamil, Telugu, Malayalam, Marathi, Bengali, Gujarati, Punjabi, and Sanskrit with Indic typography.
- **Themes & accessibility:** AMOLED Dark, Material Light, Cyber Neon, Terracotta, Okabe-Ito colorblind-safe palette, WCAG AA contrast, and full keyboard play (`1`–`4`, Arrows, `Enter`).
- **100% offline & privacy-first:** Strict offline CSP, zero ads, zero trackers, and schema-validated `localStorage` persistence.

## Development

```sh
npm ci                               # Install dependencies (Node.js 22 LTS / 18+)
npm run dev                          # Start Vite dev server on :3000
npm run lint && npm test && npm run build
npm run cap:build                    # Build web assets & sync Capacitor Android
node scripts/bench-engine.mjs        # Run engine micro-benchmarks
```

<details>
<summary><strong>Technical Details: Architecture, Benchmarks, CI &amp; Spawn Weights</strong></summary>

### Architecture
- `src/engine/{board,bag,scoring}.js`: Pure, unit-tested board preview detection, precomputed weighted piece draws, `ColorBag`, and combo/cadence scoring.
- `src/storage.js`: Schema-versioned (`SCHEMA_VERSION = 1`) `localStorage` persistence with corruption recovery and quota retry.
- `src/audio.js` & `src/particles.js`: Web Audio synthesized chimes and `dt`-normalized swap-and-pop particle bursts.
- `src/game.js` & `src/game-data.js`: Pointer Events drag-and-drop, keyboard play, Capacitor/PWA lifecycle, 48 polyominoes, palettes, and 11 translations.

### Verified Benchmarks & Quality
| Hot Path (`node scripts/bench-engine.mjs`) | Optimization | Speedup |
| --- | --- | ---: |
| Line preview detection (`findPreviewLines`) | Zero-allocation row/col scan vs. board clone | **5.06×** |
| Weighted piece draw (`drawWeightedPiece`) | Precomputed CDF + binary search | **19.80×** |
| Particle removal | Swap-and-pop vs. `splice()` | **2.21×** |

Baseline: **39/39** Vitest tests passing, **0** ESLint errors/warnings.

### CI/CD & Store Automation
Tagging `v*` triggers [`.github/workflows/package-and-release.yml`](.github/workflows/package-and-release.yml) to build signed APK/AAB artifacts, publish GitHub Releases, cancel stale `In Review` submissions, sync 10-language metadata (`npm run phonepe:sync-metadata`, source: [`store-assets/phonepe-metadata.json`](store-assets/phonepe-metadata.json)), and upload the APK to PhonePe Appstore via [`PhonePe/Indus-Flows`](https://github.com/PhonePe/Indus-Flows).

- **Secrets:** `ANDROID_KEYSTORE_B64`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `INDUS_APP_STORE_API_TOKEN` (optional; skips gracefully if unset).
- **Asset scripts:** `npm run assets:icons` (Pillow mipmaps from `store-assets/icon-512.png`), `npm run assets:screenshots` (live `dist/` captures), and [`store-assets/PHONEPE_APPSTORE_LISTING.md`](store-assets/PHONEPE_APPSTORE_LISTING.md) (icons/screenshots remain Console-only).

### Spawn Weights & Scoring (`src/game-data.js`)
| Piece Group | Weight | Piece Group | Weight |
| --- | ---: | --- | ---: |
| 1×1 dot (`dot_1`) | 2.6 | L/J, T-shapes, Z/S | 0.55 |
| 2×2 square (`sq_2x2`) | 2.2 | 1×5 / 5×1 bars | 0.50 |
| 1×2 / 2×1 bars | 2.0 | 3×3 square (`sq_3x3`) | 0.40 |
| 1×3 / 3×1 bars | 1.7 | 3×3 corners, cross, 2-tile diag | 0.35 |
| 1×4 / 4×1 bars | 1.0 | 3-tile diag stairs | 0.25 |
| 2×2 corners | 0.9 | 4-/6-tile ortho stairs | 0 (off) |

Score multiplier is **0.2** (10 raw pts/tile → 2 displayed pts/tile). Line clears award **100 / 300 / 600 / 1,000** raw points for 1–4 lines (+400 per extra line), multiplied by active combo streaks (reset after 2 non-clearing drops).

</details>

## Commercial Support & Custom Work

- **Offline-first PWA & Android Capacitor packaging:** Signed APK/AAB builds, Android 16 edge-to-edge compliance, and automated GitHub Actions release pipelines for Google Play and PhonePe Appstore.
- **Vanilla JS, Canvas & WebView performance:** Low-overhead game loops, zero-allocation rendering paths, tactile Pointer Events drag-and-drop, and hardened offline persistence.
- **Indic localization, accessibility & store-asset automation:** Multi-language Indic script typography, WCAG AA / colorblind-safe themes, keyboard navigation, and scripted store screenshot/mipmap generation.

Book a fixed-scope sprint at [trishul-dev.com/hire](https://www.trishul-dev.com/hire) or reach out directly at [sumit.dhaka@trishul-dev.com](mailto:sumit.dhaka@trishul-dev.com).

## License

This project is licensed under the [MIT License](LICENSE).
