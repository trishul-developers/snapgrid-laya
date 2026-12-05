# Laya (Snapgrid) v0.4.6 Architecture, Quality & Hardening Audit

- **Audit Baseline:** `v0.4.6` (commit `4648edd`)
- **Audit Date:** 2026-12-05
- **Target Release Track:** `release/v0.5.0-hardening` (4 sequential PRs)

---

## Baseline Metrics (v0.4.6 → Post-PR 1)

| Metric | v0.4.6 Baseline (`4648edd`) | Post-PR 1 (`audit/1-tooling-ci-hygiene`) | Delta / Notes |
| --- | --- | --- | --- |
| Local Verification Node / npm | `v18.20.4` / `9.2.0` (CI: Node `22.x`) | `v18.20.4` / `9.2.0` (CI: Node `22.x`) | `vite@^6.4.6`, `vitest@^2.1.8`, `eslint@^9.39.5` run cleanly on both Node 18 & 22 |
| `dist/assets/index-*.css` | 33,811 B (33.02 KiB) | 26,658 B (26.03 KiB) | **-7,153 B (-21.2%)** after removing unused Tailwind v4 preflight |
| `dist/assets/index-*.js` | 101,785 B (99.40 KiB) | 102,397 B (100.00 KiB) | +612 B (Vite 6 Rollup output vs Vite 8 Rolldown) |
| `dist/index.html` | 25,477 B (24.88 KiB) | 25,477 B (24.88 KiB) | Unchanged |
| `dist/sw.js` + `manifest.json` + `icon.svg` | 7,450 B (7.28 KiB) | 7,450 B (7.28 KiB) | Unchanged |
| Total `dist/` Size (6 files) | **168,523 B (164.57 KiB)** | **161,982 B (158.19 KiB)** | **-6,541 B (-3.9%)** |
| `npm ci` | Broken / drifted (`bun.lock` + stale `package-lock.json`) | **Pass** (226 packages, 3s) | Clean deterministic lockfile |
| `npm run lint` | `tsc --noEmit` (did not lint JS) | **Pass** (0 errors, 12 `catch (e)` warnings) | ESLint flat config covering `src`, `public/sw.js`, `scripts`, `tests` |
| `npm test` | Not configured | **Pass** (1 file, 3/3 smoke tests) | Vitest test runner wired to CI |
| `npm run build` | Coupled to `cap sync` + incompatible with Node 18 | **Pass** (389ms) | Pure `vite build`; `cap:build` split out |

> Baseline `v0.4.6` bundle measurements were extracted directly from the published `store-assets/laya-webapp-v0.4.6.zip` release artifact.

---

## 4-Track Hardening Plan

### PR 1: Tooling, CI/CD & Repository Hygiene (`audit/1-tooling-ci-hygiene`)
- [x] Resolve lockfile drift: remove `bun.lock` and regenerate a clean, deterministic `package-lock.json` verified with strict `npm ci`.
- [x] Remove unused Tailwind & AI Studio leftovers: remove `autoprefixer`, `tsx`, `tailwindcss`, `@tailwindcss/vite` from `package.json`; remove `@import "tailwindcss";` from `src/index.css`; delete `metadata.json` and `.env.example`; gate `hmr: false` and `watch: null` behind `process.env.DISABLE_HMR === 'true'` in `vite.config.ts`.
- [x] Move build-only tools (`@capacitor/cli`, `vite`) from `dependencies` to `devDependencies` and align `vite` (`^6.4.6`) for Node 18 + Node 22 compatibility.
- [x] Add Vitest (`vitest@^2.1.8`) and ESLint (`eslint@^9.39.5`, `@eslint/js`, `globals`) with `eslint.config.js` covering `src/**/*.js`, `public/sw.js`, `scripts/**/*.mjs`, and `tests/**/*.js`, plus `tests/smoke.test.js`.
- [x] Split `cap sync` from `npm run build` (`build` = `vite build`, `cap:build` = `npm run build && npx cap sync android`) and make `clean` cross-platform using `node:fs`.
- [x] Harden `.github/workflows/package-and-release.yml`: add `pull_request` trigger (`main`, `release/**`), workflow `concurrency`, least-privilege `permissions` (`contents: read` top-level, `contents: write` only on `publish-release`), 40-char SHA-pinned GitHub Actions, `verify` job (`npm ci`, `lint`, `test`, `build`), strict `npm ci` + npm/Gradle caches, fail-fast `sdkmanager` (keeping `set +o pipefail` only around `yes | sdkmanager --licenses`), single-pass webapp zipping, single `cap sync` in Android job, and dynamic `generate_release_notes: true`.
- [x] Clean repository hygiene: update `.gitignore` (`temp-shots/`, `store-assets/temp_*.svg`, `.vscode/`, `.idea/`, `Thumbs.db`, `store-assets/*.zip`) and remove committed release ZIPs (`store-assets/laya-webapp-v0.4.1.zip`–`v0.4.6.zip`), rejected icon alternatives (`store-assets/icon-alternatives/*`), unreferenced `docs/screenshots/laya-snapgrid-v0.3.0.png`, and duplicate intermediate `store-assets/screenshots/*.svg` files.

### PR 2: Core Gameplay Engine, Reliability & Performance (`audit/2-engine-perf-tests`)
- [ ] Modularize monolithic `src/game.js` into focused ES modules (board/rules, spawner, scoring/cadence, storage, audio, particles, renderer/input).
- [ ] Migrate drag-and-drop to Pointer Events with pointer capture and immediate `finishDrag()` state reset on cancel/blur/visibility loss.
- [ ] Guard against race conditions via `pendingGameOverTimeout` cancellation and `isGameOver` state guards.
- [ ] Fix Hard-mode piece spawning to ensure strictly positive spawn weights for eligible pieces.
- [ ] Fix Undo cadence timer resurrection bug and color bag drain / refill edge cases.
- [ ] Fix tie-score new-record detection bug.
- [ ] Add schema-validated `localStorage` persistence with safe fallbacks for corrupted or partial payloads.
- [ ] Eliminate XSS risk by replacing `innerHTML` with `textContent` / safe DOM construction for dynamic values.
- [ ] Animate cadence meter with GPU-composited `transform: scaleX()` instead of layout-thrashing width changes.
- [ ] Eliminate forced synchronous reflows in `handleLineClears`.
- [ ] Throttle drag updates with `requestAnimationFrame` and optimize preview clearing to `O(K)` dirty-cell tracking.
- [ ] Normalize particle physics with frame `dt` clamping so animation speed is refresh-rate independent.
- [ ] Schedule Web Audio notes on `ctx.currentTime` and suspend/resume `AudioContext` on `visibilitychange`.
- [ ] Add comprehensive unit tests and micro-benchmarks for engine rules, scoring, spawning, and undo.

### PR 3: Accessibility, Localization, UX & Responsive Layout (`audit/3-a11y-i18n-ux`)
- [ ] Harden modals with `inert` background handling, `role="dialog"`, `aria-modal="true"`, focus trap, and `Escape` key dismissal.
- [ ] Remove `user-scalable=no` from viewport meta tag to preserve pinch-zoom accessibility.
- [ ] Respect `prefers-reduced-motion: reduce` across animations, screen shake, and particle effects.
- [ ] Add full keyboard play support, semantic `<button>` controls, `:focus-visible` rings, minimum 44px touch targets, and ARIA live regions for score/combo/status announcements.
- [ ] Fix WCAG contrast ratios across themes and add an Okabe-Ito colorblind-safe palette.
- [ ] Fix missing Tamil translation keys and corrupted Tamil grapheme (`லய மீட்டர்`).
- [ ] Fix `easy_mode` localization binding, synchronize `<html lang="...">` with active language, and enforce `letter-spacing: 0` for Indic scripts to prevent conjunct breakage.
- [ ] Fix Settings layout overflow with `flex-wrap`.
- [ ] Hide tray during Game-Over board review mode and synchronize Undo button state.
- [ ] Improve landscape/desktop responsive `@media` layouts and `max(8px, env(safe-area-inset-*))` safe-area padding.
- [ ] Persist tutorial completion state cleanly across sessions.

### PR 4: PWA, Offline Security, Android Release & Documentation (`audit/4-pwa-android-docs`)
- [ ] Remove forced `skipWaiting()` from `public/sw.js`, add Capacitor native guard so SW does not register inside Android WebView, add precache error handling, and add offline `.catch()` fallbacks.
- [ ] Update `public/manifest.json` to relative `./` paths and ship PNG, maskable, and Apple-touch icons.
- [ ] Enforce a strict offline-safe Content Security Policy (CSP).
- [ ] Harden Android build: confirm `targetSdkVersion = 36`, enable R8 `minifyEnabled` and `shrinkResources` for release builds, wire `@capacitor/app` hardware back-button handling, adopt edge-to-edge `SystemBars`, configure Android 12+ splash screen theme, and harden `AndroidManifest.xml`.
- [ ] Extend CI to build `assembleRelease` / `bundleRelease` (when signing secrets are configured) and publish `SHA256SUMS.txt` checksums on releases.
- [ ] Synchronize documentation (`README.md`, `store-assets/STORE_LISTING_METADATA.md`, `CHANGELOG.md`) and make helper scripts (`scripts/*.mjs`) cross-platform.
