# Unexpected Next (Dev)

> **Unofficial GPL-3.0 Fork Notice:** **Unexpected Next** is an independent, unofficial fork of [Julow/Unexpected-Keyboard](https://github.com/Julow/Unexpected-Keyboard) (original work by Jules / Julow and upstream contributors). It is not affiliated with, endorsed by, or maintained by the upstream project. All upstream copyright notices and the [GNU General Public License v3.0](LICENSE) are preserved.
>
> - **Repository:** https://github.com/fossrevive/unexpected-next
> - **Releases:** https://github.com/fossrevive/unexpected-next/releases
> - **Package ID:** `io.github.fossrevive.keyboard.uk` (Dev: `io.github.fossrevive.keyboard.uk.dev`, app name **Unexpected Next (Dev)** — installs side-by-side with upstream `juloo.keyboard2`)

## What This Fork Adds Over Unexpected Keyboard

| Area | Upstream Unexpected Keyboard | Unexpected Next (Dev) |
| --- | --- | --- |
| **Settings & Layout Backup** | Manual XML copy/paste only; no full preference export | Android Storage Access Framework (SAF) **`.json` full backup & restore** (zero storage permissions), defaulting to timestamped filenames (`unexpected-keyboard-next-backup_YYYYMMDD_HHMM.json`) so exports never overwrite previous backups |
| **Standalone Layout XML I/O** | Edit custom XML inline in a text dialog | **Import / export standalone `.xml` layouts** via SAF with strict parse validation (`KeyboardData.load_string_exn`) and explicit error dialogs |
| **Visual Layout Maker** | External web editor only | **Bundled offline `WebView` visual editor** (`assets/layout_maker/`, strict CSP, zero network fetches) with key catalog, clone-drag, 320ms 3×3 swipe lens, reverse drag-out, 2D border/gutter insertion, multi-select & move cluster controls, presets (`QWERTY (US)`, `QWERTY (US) lnum`, `Blank`, `Full Desktop 104-key`), undo/redo, and a live IME test bar |
| **Start From Active Keyboards** | Starts custom layout dialog from `latn_qwerty_us` only | **Copy from active keyboard** option in both Settings (**Visual Layout Maker** chooser) and the editor's **Start from...** dropdown — clones any active system, built-in, or custom layout into a new copy (` (copy)`) without modifying the original |
| **Spacebar Scrolling Clarity** | Setting titled *Space bar slider sensitivity* without explaining usage | Clarified summary directly in **Settings → Typing → Space bar slider sensitivity** and documented gesture/XML configuration below |
| **Example Layouts** | Built-in `srcs/layouts/` only | Staged custom layout example [`doc/examples/QWERTY_US_lnum.xml`](doc/examples/QWERTY_US_lnum.xml) (QWERTY US with 1.2u left numpad and custom bottom row) |
| **Distribution & CI** | Upstream F-Droid / Google Play / GitHub | Automated side-by-side **Obtainium dev prereleases** (`v*-dev.*` tags via `.github/workflows/dev_release.yml`) with APK zip-integrity verification |

## Spacebar Scrolling (Cursor Control)

Spacebar cursor scrolling is **built in and enabled by default** — no extra toggle is required when using the standard bottom row (`res/xml/bottom_row.xml` maps `w="cursor_left"` and `e="cursor_right"` on the `role="space_bar"` key):

- **How to use:** Slide left or right on the space bar to move the cursor smoothly character by character. Hold **Ctrl** while sliding for slower word-by-word movement (`0.25×` speed).
- **How to tune speed:** Open **Settings → Typing → Space bar slider sensitivity** (`slider_sensitivity`):
  - **Slow** (`60`) — more finger travel per cursor step
  - **Medium** (`30`, default)
  - **Fast** (`15`) — fewer pixels per cursor step
  - You can also adjust the activation threshold via **Settings → Typing → Swiping distance** (`swipe_dist`).
- **Custom layouts (`bottom_row="false"`):** To keep, reposition, or remove spacebar scrolling in a custom layout, set `w="cursor_left"` and `e="cursor_right"` (or omit them to disable) on your `<key role="space_bar" c="space" .../>` element. Default vertical swipes on the space bar are `n="switch_forward"` and `s="switch_backward"`.

## Naming Note

*Unexpected Next (Dev)* is a temporary development name while evaluating a distinct long-term brand before a stable release. Current candidates under consideration:

- **Unexpected Plus**
- **KeyForge FOSS**
- **LayoutLab Keyboard**
- **GridShift**

## Layout Builder Modularity

The offline Visual Layout Maker adds only **~27.3 KiB compressed** (`assets/layout_maker/` HTML/CSS/JS) plus **~13.6 KiB of Java/XML source** (~30–35 KiB total base APK impact) with zero extra dependencies and zero runtime overhead when closed. For the full evaluation comparing bundled vs. Gradle module vs. separate companion APK, see [`doc/Layout-builder-modularity.md`](doc/Layout-builder-modularity.md).

## Install via Obtainium (Dev Prereleases)

1. Install and open [Obtainium](https://obtainium.imranr.dev/).
2. Tap **Add App** and enter the repository URL:
   ```text
   https://github.com/fossrevive/unexpected-next
   ```
3. Under **GitHub** source settings, enable **Include prereleases** (dev tags such as `v0.1.0-dev.1` are published as GitHub prereleases).
4. Tap **Add**, then **Install**. Obtainium will track future `v*-dev.*` prereleases automatically.

You can also download APKs manually from [GitHub Releases](https://github.com/fossrevive/unexpected-next/releases) and report fork-specific issues on [GitHub Issues](https://github.com/fossrevive/unexpected-next/issues).

---

*Below is the original upstream README from [Julow/Unexpected-Keyboard](https://github.com/Julow/Unexpected-Keyboard):*

# Unexpected Keyboard [<img src="https://hosted.weblate.org/widget/unexpected-keyboard/svg-badge.svg" alt="État de la traduction" />](https://hosted.weblate.org/engage/unexpected-keyboard/)

---

⚠️ Google wants to kill the open-source Android community.

See [keepandroidopen.org](https://keepandroidopen.org/) and the [F-Droid blog](https://f-droid.org/en/2025/09/29/google-developer-registration-decree.html).

---

<p align="center">
<img src="./logo.hex.svg" alt="logo" width="250"/>
</p>

[<img src="https://fdroid.gitlab.io/artwork/badge/get-it-on.png"
     alt="Get it on F-Droid"
     height="80">](https://f-droid.org/packages/juloo.keyboard2/)
[<img src="https://play.google.com/intl/en_us/badges/images/generic/en-play-badge.png"
     alt="Get it on Google Play"
     height="80">](https://play.google.com/store/apps/details?id=juloo.keyboard2)

Lightweight and privacy-conscious virtual keyboard for Android.

https://github.com/Julow/Unexpected-Keyboard/assets/2310568/28f8f6fe-ac13-46f3-8c5e-d62443e16d0d

The main feature is that you can type more characters by swiping the keys towards the corners.

This application was originally designed for programmers using Termux.
Now perfect for everyday use.

This application contains no ads and is open source.

Usage: to apply the symbols located in the corners of each key, slide your finger in the direction of the symbols. For example, the Settings are opened by sliding in the left down corner.

| <img src="/fastlane/metadata/android/en-US/images/phoneScreenshots/1.png" alt="Screenshot-1" /> | <img src="/fastlane/metadata/android/en-US/images/phoneScreenshots/2.png" alt="Screenshot-2"/> | <img src="/fastlane/metadata/android/en-US/images/phoneScreenshots/3.png" alt="Screenshot-3"/> |
| --- | --- | --- |
| <img src="/fastlane/metadata/android/en-US/images/phoneScreenshots/4.png" alt="Screenshot-4" /> | <img src="/fastlane/metadata/android/en-US/images/phoneScreenshots/5.png" alt="Screenshot-5" /> | <img src="/fastlane/metadata/android/en-US/images/phoneScreenshots/6.png" alt="Screenshot-6" /> |

## Help translate the application

Improve the application translations [using Weblate](https://hosted.weblate.org/engage/unexpected-keyboard/).

[<img src="https://hosted.weblate.org/widget/unexpected-keyboard/multi-auto.svg" alt="État de la traduction" />](https://hosted.weblate.org/engage/unexpected-keyboard/)

## Contributing

For instructions on building the application, see
[Contributing](CONTRIBUTING.md).

## Acknowledgement

The spell checking feature has been funded through through [NGI Mobifree Fund](https://nlnet.nl/mobifree), a fund established by [NLnet](https://nlnet.nl) with financial support from the European Commission's [Next Generation Internet](https://ngi.eu) program. Learn more at the [NLnet project page](https://nlnet.nl/project/UnexpectedKeyboard).

[<img src="https://nlnet.nl/logo/banner.png" alt="NLnet foundation logo" width="20%" />](https://nlnet.nl)
