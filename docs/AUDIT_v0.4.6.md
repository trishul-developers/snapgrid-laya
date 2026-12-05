# Laya (Snapgrid) v0.4.6 Architecture, Quality & Hardening Audit

- **Audit Baseline:** `v0.4.6` (commit `4648edd`)
- **Audit Date:** 2026-12-05
- **Target Release Track:** `release/v0.5.0-hardening` (4 sequential PRs)

---

## Baseline Metrics (v0.4.6 → Post-PR 1 → Post-PR 2)

| Metric | v0.4.6 Baseline (`4648edd`) | Post-PR 1 (`audit/1-tooling-ci-hygiene`) | Post-PR 2 (`audit/2-engine-modular-perf`) | Delta / Notes |
| --- | --- | --- | --- | --- |
| Local Verification Node / npm | `v18.20.4` / `9.2.0` (CI: Node `22.x`) | `v18.20.4` / `9.2.0` (CI: Node `22.x`) | `v18.20.4` / `9.2.0` (CI: Node `22.x`) | `vite@^6.4.6`, `vitest@^2.1.8`, `eslint@^9.39.5` run cleanly on both Node 18 & 22 |
| `dist/assets/index-*.css` | 33,811 B (33.02 KiB) | 26,707 B (26.08 KiB) | 26,733 B (26.11 KiB) | +26 B vs PR 1 (`transform: scaleX(0)` + `will-change: transform` on `.cadence-bar`) |
| `dist/assets/index-*.js` | 101,785 B (99.40 KiB) | 102,397 B (100.00 KiB) | 112,195 B (109.57 KiB) | +9,798 B (+2.72 KiB gzip) vs PR 1 for schema validation, Pointer Events, Web Audio scheduling, and modular engine |
| `dist/index.html` | 25,477 B (24.88 KiB) | 25,477 B (24.88 KiB) | 25,477 B (24.88 KiB) | Unchanged |
| `dist/sw.js` + `manifest.json` + `icon.svg` | 7,450 B (7.28 KiB) | 7,450 B (7.28 KiB) | 7,450 B (7.28 KiB) | Unchanged |
| Total `dist/` Size (6 files) | **168,523 B (164.57 KiB)** | **162,031 B (158.23 KiB)** | **171,855 B (167.83 KiB)** | +9,824 B vs PR 1 (12 Vite modules bundled cleanly) |
| `npm ci` | Broken / drifted (`bun.lock` + stale `package-lock.json`) | **Pass** locally (226 packages, 2–3s) | **Pass** | Regenerated locally; pending final local `git push` of `package-lock.json` |
| `npm run lint` | `tsc --noEmit` (did not lint JS) | **Pass** (0 errors, 12 `catch (e)` warnings) | **Pass** (0 errors, **0 warnings in `src/`, `scripts/`, `tests/`**; 1 pre-existing warning in `public/sw.js`) | All 11 `src/game.js` warnings eliminated |
| `npm test` | Not configured | **Pass** (1 file, 3/3 smoke tests) | **Pass** (**5 files, 23/23 tests**) | Covers board rules, zero-alloc previews, weighted bag, ColorBag, scoring, tie-score, schema storage, undo cadence stripping, and quota retry |
| `npm run build` | Coupled to `cap sync` + incompatible with Node 18 | **Pass** (293ms) | **Pass** (383ms) | Pure `vite build`; `cap:build` split out |

> Baseline `v0.4.6` bundle measurements were extracted directly from the published `store-assets/laya-webapp-v0.4.6.zip` release artifact.

---

## PR 2 Performance Benchmarks & Test Summary

Measured with `node scripts/bench-engine.mjs` on Node `v18.20.4`:

| Benchmark | Iterations | Before (ops/sec) | After (ops/sec) | Speedup | Optimization |
| --- | --- | --- | --- | --- | --- |
| Line Preview Detection (10x10) | 100,000 | 1,873,814 | 9,486,617 | **5.06x** | Zero-allocation `findPreviewLines()` inspecting only touched rows/cols instead of cloning `board` + full scan |
| Weighted Piece Draw | 100,000 | 723,887 | 14,330,138 | **19.80x** | Precomputed cumulative `Float64Array` + binary search (`drawWeightedPiece`) instead of per-draw `map`/`filter`/`reduce` |
| Particle Removal (200 active, 20% dead) | 60,000 | 478,413 | 1,058,082 | **2.21x** | O(1) swap-and-pop removal instead of `Array.prototype.splice` |

| Verification Suite | Result | Details |
| --- | --- | --- |
| `npm run lint` | **Pass** | 0 errors; 0 warnings in `src/`, `scripts/`, `tests/` (1 pre-existing warning in `public/sw.js`) |
| `npm test` | **Pass** | 5 test files (`smoke`, `engine-board`, `engine-bag`, `engine-scoring`, `storage`), **23/23 tests passed** |
| `npm run build` | **Pass** | 12 modules transformed cleanly in 383ms; zero `innerHTML` sinks in `src/` |

---

## 4-Track Hardening Plan

### PR 1: Tooling, CI/CD & Repository Hygiene (`audit/1-tooling-ci-hygiene`)
- [ ] Resolve lockfile drift: `bun.lock` removed on remote; clean deterministic `package-lock.json` regenerated and verified locally with strict `npm ci` (pending final local `git push` of 158 KB lockfile via `rm -rf node_modules package-lock.json && npm install && npm ci`).
- [x] Remove unused Tailwind & AI Studio leftovers: remove `autoprefixer`, `tsx`, `tailwindcss`, `@tailwindcss/vite` from `package.json`; remove `@import "tailwindcss";` from `src/index.css` and restore `button, input, select, textarea { font-family: inherit; }`; delete `metadata.json` and `.env.example`; gate `hmr: false` and `watch: null` behind `process.env.DISABLE_HMR === 'true'` in `vite.config.ts`.
- [x] Move build-only tools (`@capacitor/cli`, `vite`) from `dependencies` to `devDependencies` and align `vite` (`^6.4.6`) for Node 18 + Node 22 compatibility.
- [x] Add Vitest (`vitest@^2.1.8`) and ESLint (`eslint@^9.39.5`, `@eslint/js`, `globals`) with `eslint.config.js` (including `ignores` for `dist/**`, `android/**`, `node_modules/**`) covering `src/**/*.js`, `public/sw.js`, `scripts/**/*.mjs`, and `tests/**/*.js`, plus `tests/smoke.test.js`.
- [x] Split `cap sync` from `npm run build` (`build` = `vite build`, `cap:build` = `npm run build && npx cap sync android`) and make `clean` cross-platform using `node:fs`.
- [ ] Harden `.github/workflows/package-and-release.yml` (verified locally and staged at `docs/ci/package-and-release.yml`; pending final local `git push` with `workflow` OAuth scope via `cp docs/ci/package-and-release.yml .github/workflows/package-and-release.yml`): add `pull_request` trigger (`main`, `release/**`), workflow `concurrency`, least-privilege `permissions` (`contents: read` top-level, `contents: write` only on `publish-release`), 40-char SHA-pinned GitHub Actions, `verify` job (`npm ci`, `lint`, `test`, `build`), strict `npm ci` + npm/Gradle caches, fail-fast `sdkmanager` (keeping `set +o pipefail` only around `yes | sdkmanager --licenses`), single-pass webapp zipping, single `cap sync` in Android job, and dynamic `generate_release_notes: true`.
- [x] Clean repository hygiene: update `.gitignore` (`temp-shots/`, `store-assets/temp_*.svg`, `.vscode/`, `.idea/`, `Thumbs.db`, `store-assets/*.zip`) and remove committed release ZIPs (`store-assets/laya-webapp-v0.4.1.zip`–`v0.4.6.zip`), rejected icon alternatives (`store-assets/icon-alternatives/*`), unreferenced `docs/screenshots/laya-snapgrid-v0.3.0.png`, and duplicate intermediate `store-assets/screenshots/*.svg` files.

### PR 2: Core Gameplay Engine, Reliability & Performance (`audit/2-engine-modular-perf`)
- [x] Modularize monolithic `src/game.js` into focused ES modules (`src/engine/board.js`, `src/engine/bag.js`, `src/engine/scoring.js`, `src/storage.js`, `src/audio.js`, `src/particles.js`, `src/game.js`).
- [x] Migrate drag-and-drop to Pointer Events with pointer capture and immediate `finishDrag()` state reset on cancel/blur/visibility loss.
- [x] Guard against race conditions via `pendingGameOverTimeout` cancellation and `isGameOver` state guards.
- [x] Fix Hard-mode piece spawning to ensure strictly positive spawn weights for eligible pieces (`getFittingActivePieces`).
- [x] Fix Undo cadence timer resurrection bug and color bag drain / refill edge cases (`ColorBag`).
- [x] Fix tie-score new-record detection bug (`isNewHighScore`).
- [x] Add schema-validated `localStorage` persistence (`SCHEMA_VERSION = 1`) with safe fallbacks for corrupted or partial payloads and `QuotaExceededError` retry.
- [x] Eliminate XSS risk by replacing all `innerHTML` sinks with `textContent` / safe DOM construction for dynamic values.
- [x] Animate cadence meter with GPU-composited `transform: scaleX()` instead of layout-thrashing width changes.
- [x] Eliminate forced synchronous reflows in `handleLineClears` and `startDrag` via cached board geometry.
- [x] Throttle drag updates with `requestAnimationFrame` and optimize preview clearing to `O(K)` dirty-cell tracking (`activePreviewIndices`).
- [x] Normalize particle physics with frame `dt` clamping, 250-particle cap, swap-and-pop removal, and debounced resize so animation speed is refresh-rate independent.
- [x] Schedule Web Audio notes on `ctx.currentTime` with node cleanup in `osc.onended` and suspend/resume `AudioContext` on `visibilitychange`.
- [x] Add comprehensive unit tests (`tests/engine-board.test.js`, `tests/engine-bag.test.js`, `tests/engine-scoring.test.js`, `tests/storage.test.js`) and micro-benchmarks (`scripts/bench-engine.mjs`).

### PR 3: Accessibility, Localization, UX & Responsive Layout (`audit/3-ui-a11y-i18n-responsive`)
- [x] Harden modals with `inert` background handling, `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trap, focus restoration, `Escape` key dismissal, and backdrop-click dismissal.
- [x] Remove `user-scalable=no` and `maximum-scale=1.0` from viewport meta tag to preserve pinch-zoom accessibility.
- [x] Respect `prefers-reduced-motion: reduce` across animations and `ParticleSystem.burst()`.
- [x] Add full keyboard play support (`1`–`4`, Arrow keys, `Enter`/`Space`, `Escape`), semantic `<button>` controls, `:focus-visible` rings, minimum 44px/40px touch targets, `progressbar` ARIA attributes on `#cadence-bar`, and `#sr-announcer` ARIA live region.
- [x] Fix WCAG AA contrast ratios across themes, replace animated `filter: brightness()` / `box-shadow` with compositor-only pseudo-element opacity animations, remove dead CSS/DOM, and add an Okabe-Ito colorblind-safe palette (`PALETTES.colorblind`).
- [x] Fix missing Tamil translation keys (`update_available`, `refresh`) and corrupted Tamil grapheme (`லய மீட்டர்`).
- [x] Fix `refill_mode` / `easy_short` / `hard_short` / `colorblind_palette` localization across all 11 languages, synchronize `<html lang="...">`, format scores/dates via `Intl.NumberFormat`/`Intl.DateTimeFormat`, and enforce `letter-spacing: 0` + `line-height: 1.48` for Indic scripts.
- [x] Fix Settings layout overflow with `flex-wrap`, flexible segmented controls, and wrapping tutorial hint pills.
- [x] Hide tray during Game-Over board review mode, remove duplicate banner title, clean up `history.state.layaGameOver`, and synchronize Undo button state.
- [x] Improve landscape/desktop responsive `@media` layouts and `max(8px, env(safe-area-inset-*))` safe-area padding.
- [x] Persist `laya_tutorial_seen` cleanly after first piece drag/placement, make `.tutorial-hand` theme-aware, add `tests/i18n-a11y.test.js` (30/30 total tests), and fold in PR 2 hardening touches (`lostpointercapture`, centralized `cancelAnimationFrame` in `finishDrag()`, `colFlags` deduplication in `clearLines()`).

### PR 4: PWA, Offline Security, Android Release & Documentation (`audit/4-pwa-android-docs`)
- [ ] Remove forced `skipWaiting()` from `public/sw.js`, add Capacitor native guard so SW does not register inside Android WebView, add precache error handling, and add offline `.catch()` fallbacks.
- [ ] Update `public/manifest.json` to relative `./` paths and ship PNG, maskable, and Apple-touch icons.
- [ ] Enforce a strict offline-safe Content Security Policy (CSP).
- [ ] Harden Android build: confirm `targetSdkVersion = 36`, enable R8 `minifyEnabled` and `shrinkResources` for release builds, wire `@capacitor/app` hardware back-button handling, adopt edge-to-edge `SystemBars`, configure Android 12+ splash screen theme, and harden `AndroidManifest.xml`.
- [ ] Extend CI to build `assembleRelease` / `bundleRelease` (when signing secrets are configured) and publish `SHA256SUMS.txt` checksums on releases.
- [ ] Synchronize documentation (`README.md`, `store-assets/STORE_LISTING_METADATA.md`, `CHANGELOG.md`) and make helper scripts (`scripts/*.mjs`) cross-platform.
