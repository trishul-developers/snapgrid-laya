# Changelog

All notable changes to **Laya Snapgrid** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.5.0] - Unreleased

### Added
- **Tooling & Testing:** Added ESLint 9 (`eslint.config.js`), Vitest (`vitest@^2.1.8`) unit/security/a11y test suites, and engine micro-benchmarks (`scripts/bench-engine.mjs`).
- **Modular Engine:** Split gameplay logic into `src/engine/board.js`, `src/engine/bag.js`, `src/engine/scoring.js`, `src/storage.js`, `src/audio.js`, and `src/particles.js`.
- **Accessibility & Keyboard Play:** Added full keyboard controls (`1`–`4`, Arrow keys, `Enter`/`Space`, `Escape`), `inert` focus-trapped modals, `#sr-announcer` ARIA live region, `prefers-reduced-motion` support, and an Okabe-Ito colorblind-safe palette (`PALETTES.colorblind`).
- **PWA & Security:** Added strict offline Content Security Policy in `index.html`, dedicated maskable SVG icon (`public/icon-maskable.svg`), `@capacitor/app` Android hardware back-button dismissal, and `tests/pwa-security.test.js`.
- **Android Play Store Readiness:** Added Android 15/16 edge-to-edge `WindowCompat` inset handling in `MainActivity.java`, Android 12+ SplashScreen theme attributes in `styles.xml`, R8 `minifyEnabled` + `shrinkResources`, environment-variable signing support, and fail-fast release signing checks.
- **Release CI:** Staged signed `assembleRelease` / `bundleRelease` (`.apk` + `.aab`) builds with tag fail-fast protection and `SHA256SUMS.txt` checksums in `docs/ci/package-and-release.yml`.

### Changed
- **Performance:** Zero-allocation `findPreviewLines()` (5.06× faster), precomputed cumulative `Float64Array` weighted draws (19.8× faster), `O(1)` swap-and-pop particle removal (2.21× faster), Pointer Events with `requestAnimationFrame` throttling, and GPU-composited `transform: scaleX()` cadence bar.
- **Service Worker & Manifest:** Removed unconditional `skipWaiting()` during `install`, skipped SW registration inside native Capacitor WebView, added offline `503` static asset fallback, and migrated `public/manifest.json` to relative `./` paths.
- **Android Hardening:** Bumped `targetSdkVersion` to `36`, set `android:allowBackup="false"` and `android:usesCleartextTraffic="false"`, removed unused `FileProvider` and `google-services` dependency, and uncommented keystore ignores in `android/.gitignore`.
- **Localization & Responsive UI:** Synchronized `<html lang>`, added `Intl` score/date formatting, improved Indic typography, fixed Tamil translation keys, and refined landscape/desktop safe-area layouts.
- **Cross-Platform Scripts & Docs:** Made `scripts/generate-launchers.mjs` and `scripts/build-store-screenshots.mjs` cross-platform with `CHROME_PATH` resolution and `os.tmpdir()` cleanup; synced `README.md` and `store-assets/STORE_LISTING_METADATA.md`.

### Fixed
- Eliminated `innerHTML` sinks in `src/` to prevent XSS.
- Fixed Hard-mode zero-weight piece spawn edge case, Undo cadence timer resurrection, `ColorBag` drain/refill edge cases, tie-score new-record detection, and `QuotaExceededError` storage recovery.
- Fixed missing Tamil translation keys (`update_available`, `refresh`) and corrupted Tamil grapheme (`லய மீட்டர்`).
- Removed committed release ZIPs and intermediate assets from version control.

## [0.4.6] - 2026-10-20

### Fixed
- Resilient relative Service Worker caching and waiting-worker update prompt.
- Added fixed-name `Laya.apk` and `laya-webapp.zip` CI release links.

## [0.4.5] - 2026-10-19

### Added
- Animated drag-and-drop tutorial hint overlay and compact settings Save button.

### Fixed
- Preserved Laya Meter cadence timer state cleanly across Undo.

## [0.4.4] - 2026-10-18

### Changed
- Added distinct curved Undo icon in the right corner below the Laya Meter and removed redundant bottom Settings buttons.

## [0.4.3] - 2026-10-18

### Added
- Sticky Settings Save/Cancel top action bar and complete 11-language Indian localization.

## [0.4.2] - 2026-10-18

### Fixed
- Balanced color distribution with decoupled shape colors and relative paths for itch.io hosting.

## [0.4.1] - 2026-10-18

### Fixed
- Fixed XML entity escaping in screenshot generator, removed version text from feature graphic, and packaged POSIX-compatible itch.io web bundle.

## [0.4.0] - 2026-10-18

### Added
- Redesigned Settings with safe-apply confirmation, Game-Over board review banner, rebalanced polyomino weights, OTA update notification banner, and complete store listing asset kit.
