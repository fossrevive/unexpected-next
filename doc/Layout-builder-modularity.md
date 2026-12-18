# Layout Builder Modularity Evaluation

## Question

Should the offline **Visual Layout Maker** (`LayoutMakerActivity` + `assets/layout_maker/`) remain bundled inside the base keyboard APK, move into a Gradle module (`:layout-maker`), or ship as a separate companion APK / plugin?

## Measured Size Impact (Actual Repository Files)

Measured directly against commit base `0579854` (compressed sizes computed with DEFLATE level 9 to approximate APK ZIP entry sizes):

| Component | Raw Bytes | Compressed (DEFLATE-9) | Notes |
| --- | ---: | ---: | --- |
| `assets/layout_maker/app.js` | 69,041 | 15,095 | Canvas editor, drag/lens, select-and-move, XML serializer |
| `assets/layout_maker/catalog.js` | 28,066 | 6,365 | Key catalog + built-in presets |
| `assets/layout_maker/index.html` | 10,468 | 2,670 | Strict CSP offline shell |
| `assets/layout_maker/style.css` | 18,636 | 3,859 | Editor layout & theming |
| **WebView assets subtotal** | **126,211 (123.3 KiB)** | **27,989 (27.3 KiB)** | Loaded only when the user opens Visual Layout Maker |
| `srcs/juloo.keyboard2/LayoutMakerActivity.java` | 12,482 (12.2 KiB) | ~3–5 KiB DEX (est.) | WebView host + `AndroidBridge` |
| `res/layout/layout_maker_activity.xml` | 1,424 (1.4 KiB) | ~0.5 KiB AXML (est.) | Test input bar + WebView container |
| `srcs/juloo.keyboard2/SettingsBackup.java` | 16,978 (16.6 KiB) | Shared with Backup/Restore | Not builder-only; required even if builder is removed |

**Context:**
- Existing `assets/special_font.ttf`: **23,704 bytes (23.1 KiB)**
- Existing `srcs/layouts/*.xml`: **157,841 bytes (154.1 KiB)**
- Existing `res/`: **668,262 bytes (652.6 KiB)**
- **Extra third-party dependencies added by Layout Maker:** **0** (uses Android's built-in `WebView` and `androidx.core:core:1.16.0`, already required by the base app).
- **Runtime IME overhead when builder is closed:** **0 bytes RAM / 0 CPU** (`WebView` is never instantiated by `Keyboard2` IME service).
- **Net base APK size impact:** **~30–35 KiB compressed (~130 KiB uncompressed)** (for reference, roughly one small raster icon).

## Options Compared

| Criterion | Option A: Keep Bundled (Current) | Option B: Gradle Module (`:layout-maker`) | Option C: Separate Companion APK / Plugin |
| --- | --- | --- | --- |
| Base APK size delta | ~30–35 KiB compressed | ~30–35 KiB compressed (unless flavor-excluded) | Saves ~30–35 KiB in base APK |
| Extra runtime overhead on IME | None | None | None |
| Direct `KeyboardData.load_string_exn` validation | Yes (in-process) | Yes (via shared core module) | No — must duplicate parser or IPC round-trip |
| One-tap "Save to keyboard" UX | Seamless | Seamless | Requires exported `ContentProvider` / `Intent` + signature or permission guard |
| Android 11+ package visibility (`<queries>`) | Not needed | Not needed | Required |
| Obtainium / F-Droid distribution | Single package, single signing key | Single package, single signing key | Two repos/listings, version-skew handling |
| Build / code isolation | Single module | Strong (clean API boundary + optional `lite` flavor) | Strongest |
| Maintenance cost | Lowest | Low–moderate (requires extracting shared XML/key parser module) | High |

## Recommendation

1. **Now: Keep Option A (bundled in the base APK).** Saving ~30–35 KiB compressed does not justify the UX, IPC security, validation duplication, and dual-distribution costs of a separate companion APK.
2. **Next refactor trigger (Option B — Gradle module):** Consider extracting `:layout-maker` (and optionally a `lite` product flavor that omits it) only if:
   - the builder grows beyond **~500 KiB compressed** or introduces heavy dependencies/assets, or
   - we want to build/test the editor independently in Gradle.
3. **Companion APK trigger (Option C):** Revisit a separate APK only if the builder adds multi-MB native/WASM/font tooling, needs an independent release cadence, or must be completely absent from a strictly minimal/non-WebView base APK build.
