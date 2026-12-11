# PaperPad for Firefox

<p align="center">
  <a href="https://addons.mozilla.org/en-US/firefox/addon/paperpad-fast-local-notes/">
    <img src="https://img.shields.io/badge/Firefox%20Add--ons-Get%20the%20Add--on-FF7139?logo=firefox-browser&logoColor=white" alt="Firefox Add-ons" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-GPLv3-blue.svg" alt="License: GPL v3" />
  </a>
</p>



**PaperPad** is a fast, zero-data-loss local notepad extension for Firefox with real lined-paper styling, customizable themes, per-selection font thickness & color, version snapshots, Markdown/HTML import & export, and right-click quick capture.

![PaperPad — Yellow Lined Notepad](docs/screenshots/yellow-notepad-lined.jpg)

## Install

Install directly from [Firefox Add-ons (AMO)](https://addons.mozilla.org/en-US/firefox/addon/paperpad-fast-local-notes/).

## Features

- **Real Notepad Feel** — 7 built-in paper themes (Yellow Notepad, Crisp Paper, Warm Cream, Soft Sage, Sky Tint, Obsidian Dark, Midnight Slate), custom background color picker, toggleable lined paper rules, and red margin line.
- **Rich Formatting & Typography** — Bold, italic, underline, 6 font-weight levels (300–800), text color swatches + custom picker, multi-color highlighter, headings, bullet lists, and interactive checklists.
- **Zero-Data-Loss Local History** — Automatic local saves, periodic snapshots, automatic backup before large accidental deletions, and one-click restore in the Version History drawer.
- **Quick Capture & Instant Access** — Open or focus PaperPad anytime with `Alt+Shift+N`, or right-click any selection, link, or page and choose **Send to PaperPad**.
- **Markdown & HTML Export / Import** — Copy your note as Markdown (`Ctrl+Shift+C`), export as `.md` or styled `.html`, and import `.md`, `.txt`, or `.html` files (append or replace).

## Screenshots

### Paper Styles & Themes

| Yellow Notepad (Lined) | Yellow Notepad (Clean) |
| --- | --- |
| ![Yellow Notepad Lined](docs/screenshots/yellow-notepad-lined.jpg) | ![Yellow Notepad Clean](docs/screenshots/yellow-notepad-clean.png) |

| Obsidian Dark (Lined) | Midnight Slate |
| --- | --- |
| ![Obsidian Dark Lined](docs/screenshots/obsidian-dark-lined.png) | ![Midnight Slate](docs/screenshots/midnight-slate.png) |

### Version History

![Version History Drawer](docs/screenshots/version-history.jpg)

### Paper Settings, Export/Import & Right-Click Capture

| Paper & Font Settings | Export & Import | Right-Click Quick Capture |
| :---: | :---: | :---: |
| <img src="docs/screenshots/paper-settings.png" alt="Paper and Font Settings" width="240" /> | <img src="docs/screenshots/file-export-import.png" alt="Export and Import Menu" width="260" /> | <img src="docs/screenshots/context-menu-capture.png" alt="Right-Click Quick Capture" width="220" /> |

## Privacy & Data Collection

- **Zero data collection**: All notes, appearance settings, and version snapshots are stored exclusively on your device via `browser.storage.local`.
- **No network requests**: PaperPad never sends data to external servers and loads no remote scripts, fonts, or assets.
- **Minimal permissions**:
  - `storage` & `unlimitedStorage`: Persist notes, settings, and version snapshots locally.
  - `contextMenus`: Provide the **"Send to PaperPad"** right-click action.
  - `activeTab`: Read the title/URL of the active page only when you explicitly click **"Send to PaperPad"**.

## Build Instructions (for Mozilla AMO Reviewers)

### Requirements

- Node.js 20+ and npm 10+
- `zip` CLI (for packaging)

### Reproduce the Extension Build

```bash
npm ci
npm run build
```

The built extension files are output to `dist/`, with `dist/manifest.json` at the root.

### Run Unit Tests

```bash
npm test
```

### Package for Firefox Add-ons (AMO)

```bash
# Build and create the uploadable extension archive (paperpad-firefox.zip)
npm run package

# Create the source code archive for AMO review (paperpad-source.zip)
npm run package:source
```

## License

This project is licensed under the [GNU General Public License v3.0](LICENSE).
