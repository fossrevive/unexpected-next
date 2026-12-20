# Beta-on-`main` Release Readiness Checklist

This document tracks readiness to promote the fork from `dev` to a `main` beta channel **without touching any F-Droid or `/dev/repo` infrastructure**.

## Current State

- **Default working branch:** `dev` (`origin/dev` at `https://github.com/fossrevive/unexpected-next`).
- **Upstream tracking:** local `master` tracks `upstream/master` (`Julow/Unexpected-Keyboard`).
- **`origin/main`:** not created yet (only `origin/dev` exists).
- **CI workflows:**
  - `.github/workflows/check-generated.yml` — runs on `push` to `master`, `dev` (checks `gen_layouts.py`, `check_layout.py`, `compose`, `gen_method_xml.py`).
  - `.github/workflows/make-apk.yml` — runs on `push` to `master`, `dev` (runs `gradle test`, `assembleDebug`, and `git diff --name-only --exit-code`).
  - `.github/workflows/dev_release.yml` — runs on `v*-dev.*` / `dev-*` tags and manual `workflow_dispatch`; builds signed (or debug-signed fallback) APK, validates zip integrity, and publishes a GitHub **prerelease** for Obtainium.
- **No `/dev/repo` or F-Droid repo changes** have been made or are required for beta-on-`main`.

## Pass B Completed Readiness Items

- [x] **Copy from active keyboards** starting option wired in Settings (`openLayoutMakerChooser`) and inside Visual Layout Maker (`Start from...` dropdown via `AndroidBridge`).
- [x] **Spacebar scrolling** verified wired (`bottom_row.xml` + `Pointers.java` + `Config.java`); summary clarified in `Settings → Typing → Space bar slider sensitivity` and regenerated via `python scripts/gen_prefs.py`.
- [x] **Timestamped preferences export** appends local `YYYYMMDD_HHMM` suffix (`unexpected-keyboard-next-backup_YYYYMMDD_HHMM.json`) instead of overwriting a static filename.
- [x] **`README.md`** updated with fork-vs-upstream comparison table, spacebar scrolling guide, candidate naming note (`Unexpected Plus` / `KeyForge FOSS` / `LayoutLab Keyboard` / `GridShift`), and modularity summary.
- [x] **Modularity evaluation** documented in [`doc/Layout-builder-modularity.md`](Layout-builder-modularity.md) with measured byte/compressed sizes.
- [x] **Unit tests** expanded in `test/juloo.keyboard2/SettingsBackupTest.java` for `formatBackupFilename`, `escapeXmlAttr`, and `appendCopySuffixToLayoutName`.

## Steps to Cut Beta on `main` (When Approved)

1. **Wait for green CI on `dev`:** confirm `check-generated.yml` and `make-apk.yml` pass on the latest `dev` commit (including `SettingsBackupTest` and `git diff --name-only --exit-code`).
2. **Verify release signing & branding decisions:**
   - Finalize brand name (current candidates: *Unexpected Plus*, *KeyForge FOSS*, *LayoutLab Keyboard*, *GridShift*).
   - Decide whether beta stays side-by-side (`io.github.fossrevive.keyboard.uk.dev` or `.beta`) or switches to the permanent `applicationId` (`io.github.fossrevive.keyboard.uk`) (note: changing `applicationId` or signing keystore requires a fresh install; document SAF `.json` backup/restore migration first).
   - Ensure GitHub Actions secrets (`RELEASE_KEYSTORE` / `RELEASE_KEYSTORE_BASE64`, `RELEASE_KEYSTORE_PASSWORD`, `RELEASE_KEY_ALIAS`, `RELEASE_KEY_PASSWORD`) are configured before cutting a non-debug signed beta.
3. **Branch & workflow wiring for `main`:**
   - Create `main` from the approved `dev` commit and push `origin main`.
   - Add `main` to `on.push.branches` in `.github/workflows/check-generated.yml` and `.github/workflows/make-apk.yml`.
   - Either extend `.github/workflows/dev_release.yml` or add `.github/workflows/beta_release.yml` for `v*-beta.*` tags (monotonic `versionCode` formula compatible with `build.gradle.kts`).
4. **On-device smoke test matrix (before promoting tag):**
   - Fresh install side-by-side with upstream `juloo.keyboard2`.
   - Export preferences `.json` → confirm default filename contains `_YYYYMMDD_HHMM.json`; export twice in different minutes without collision; restore `.json` cleanly.
   - Open Visual Layout Maker → **Copy from active keyboard** (system, built-in, and custom) → confirm original layout is untouched and copy saves with ` (copy)`.
   - Import/export standalone `.xml` layout (`doc/examples/QWERTY_US_lnum.xml`).
   - Verify spacebar horizontal cursor scrolling at Slow / Medium / Fast and with Ctrl held.
   - Confirm Obtainium tracks the `v0.1.0-beta.1` GitHub prerelease cleanly.
5. **Keep `/dev/repo` and F-Droid untouched** until beta soak completes and upstream/fork branding is locked.
