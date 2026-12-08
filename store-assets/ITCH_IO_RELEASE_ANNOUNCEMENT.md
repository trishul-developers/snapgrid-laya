# Laya (Snapgrid) v0.5.2 — itch.io Listing, Devlog & Upload Kit

Ready-to-paste **itch.io Game Page Description**, **`v0.5.2` Devlog Post**, and **Upload / Embed Checklist**.

---

## 1. itch.io Game Page Description (Copy & Paste)

```markdown
**Laya (Snapgrid)** is a 100% offline, zero-ad, mindful block puzzle playable right in your browser or as a lightweight **`< 1 MB` signed Android APK**.

Rooted in the Sanskrit concept of *Laya* (लय — rhythm and graceful dissolution), it pairs classic polyomino strategy with tactile Material 3 polish, rhythmic combos, and zero timers, popups, or tracking.

### Highlights
* **Play Anywhere — 100% Offline & Zero Ads:** Instant HTML5 browser play plus a tiny, R8-shrunk Android APK with strict offline CSP and zero analytics.
* **Laya Flow Cadence Combos:** Place pieces within the 4.0-second rhythm window to stack speed multipliers and chain multi-line row and column clears.
* **3 Board Sizes & 2 Modes:** Switch between **8×8**, **10×10**, and **12×12** grids, **Easy** (instant refill + 1-move Undo) or **Hard** (classic batch refill, 3- or 4-slot tray).
* **11 Languages Built-In:** English, हिन्दी, தமிழ், తెలుగు, ಕನ್ನಡ, മലയാളം, বাংলা, मराठी, ગુજરાતી, ਪੰਜਾਬੀ, and संस्कृतम् — with native Indic script typography.
* **Okabe-Ito Colorblind-Safe & Accessible:** Includes an Okabe-Ito colorblind-safe palette, AMOLED Dark, Material Light, Cyber Neon, and Terracotta themes, WCAG AA contrast, and reduced-motion support.
* **Touch, Mouse & Full Keyboard Play:** Drag-and-drop with mouse or touch, or play entirely by keyboard (`1`–`4` to pick a piece, **Arrow keys** to move, `Enter` / `Space` to place, `Escape` to cancel).

### Links
* **PhonePe Appstore (Android):** [Install Laya on PhonePe Appstore](https://www.phonepeappstore.com/apps/puzzle/laya/com.laya.snapgrid/?page=details&id=com.laya.snapgrid)
* **Source Code (MIT License):** [github.com/trishul-developers/snapgrid-laya](https://github.com/trishul-developers/snapgrid-laya)
* **Need a custom offline-first web/Android app or build pipeline?** [trishul-dev.com/hire](https://www.trishul-dev.com/hire)
```

---

## 2. `v0.5.2` Devlog Post (Copy & Paste)

**Title:** `Laya (Snapgrid) v0.5.2 — 5×–19× Faster Engine, Colorblind Mode, Keyboard Play & < 1 MB Android APK`

```markdown
Hey everyone! **Laya (Snapgrid) v0.5.2** is live on itch.io (playable in browser + updated Android APK). This milestone brings a ground-up engine rewrite, full accessibility & keyboard play, a refreshed 3D icon, and our official launch on the PhonePe Appstore.

### What's New Since v0.4.6

* **5×–19× Faster Modular Engine & Zero-Reflow Clears:** Extracted pure, unit-tested engine modules (`board`, `bag`, `scoring`) with zero-allocation line preview detection (**5.06× faster**), precomputed CDF weighted piece draws (**19.80× faster**), swap-and-pop particle bursts (**2.21× faster**), and zero-reflow line clear animations.
* **Okabe-Ito Colorblind-Safe Palette & Full Keyboard Play:** Added the scientifically validated **Okabe-Ito** colorblind-safe palette alongside WCAG AA contrast across AMOLED Dark and Material Light themes, `inert` focus-trapped modals, ARIA live announcements, `prefers-reduced-motion` support, and full keyboard controls (`1`–`4` select, Arrow keys move, `Enter`/`Space` place, `Escape` cancel).
* **Indic Script & Tamil Typography Polish:** Refined line-height (`1.48`), zero letter-spacing clipping, and `Intl.NumberFormat` / `Intl.DateTimeFormat` localization across all 11 offline languages.
* **New 3D Isometric Icon & Seamless Splash Screen:** Replaced the legacy icon with a crisp 3D isometric board & floating L-piece icon centered on deep obsidian (`#0B1220`) across all Android launcher densities and Android 12+ SplashScreen.
* **Portrait-First Android 16 (SDK 36) & `< 1 MB` Signed APK:** Locked `sensorPortrait` orientation, added Android 16 edge-to-edge system bars, and enabled R8 shrinking to bring the signed release APK under **1 MB**.
* **Live on PhonePe Appstore:** Android players in India can now install and receive automatic updates via the [PhonePe Appstore](https://www.phonepeappstore.com/apps/puzzle/laya/com.laya.snapgrid/?page=details&id=com.laya.snapgrid).

Try it right in your browser above or grab `Laya-v0.5.2.apk` below. Full source & benchmarks are on [GitHub](https://github.com/trishul-developers/snapgrid-laya) — drop your high scores in the comments!
```

---

## 3. itch.io Upload & Embed Settings Checklist

| Setting | Recommended Value |
| :--- | :--- |
| **Cover Image** | `630×500` px PNG (crop/export from `store-assets/feature-graphic-1024x500.png` or `store-assets/icon-512.png`) |
| **Screenshots** | Upload `1080×1920` captures from `store-assets/screenshots/` (`screenshot-1` through `screenshot-6`) |
| **Upload 1 — HTML5 Playable** | `laya-webapp-v0.5.2.zip` → check **"This file will be played in the browser"** (channel `:html5`) |
| **Upload 2 — Android APK** | `Laya-v0.5.2.apk` → check **"Downloadable"** and select the **Android** platform icon (channel `:android`) |
| **Kind of Project** | `HTML` |
| **Embed Viewport Dimensions** | `480` × `850` (portrait) |
| **Mobile-Friendly** | Checked (enables responsive full-height mobile browser play) |
| **Fullscreen Button** | Enabled |
| **Frame Options** | Click-to-run enabled; `SharedArrayBuffer` **not** required |
| **Tags** | `puzzle`, `block-puzzle`, `relaxing`, `zen`, `minimalist`, `casual`, `singleplayer`, `html5`, `android`, `accessibility` |

### Automated CI Publishing (`butler`)
`docs/ci/package-and-release.yml` includes an optional `publish-itch-io` job that pushes both `:html5` (`laya-webapp-v<version>.zip`) and `:android` (`Laya-v<version>.apk`) using itch.io's official `butler` CLI whenever a `v*` tag is released:
1. Add repository secret **`BUTLER_API_KEY`** (from `https://itch.io/user/settings/api-keys`).
2. Add repository variable **`ITCH_IO_TARGET`** set to `<your-itch-username>/<project-slug>` (for example, `trishul-dev/laya-snapgrid`).
3. If either is unset, `publish-itch-io` skips gracefully with a `::notice::` so releases continue uninterrupted.
