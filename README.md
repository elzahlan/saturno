<div align="center">

<img src="static/icons/icon128.png" width="96" height="96" alt="Saturno logo" />

# Saturno

**Arc-style keyboard shortcuts, split view and capture for Google Chrome.**

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/cbgmabmndbebnflgimboakggpdhdeobd?label=Chrome%20Web%20Store&logo=chromewebstore&logoColor=white)](https://chromewebstore.google.com/detail/saturno/cbgmabmndbebnflgimboakggpdhdeobd)
[![CI](https://github.com/elzahlan/saturno/actions/workflows/ci.yml/badge.svg)](https://github.com/elzahlan/saturno/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Chrome 155+](https://img.shields.io/badge/Chrome-155%2B-4285F4?logo=googlechrome&logoColor=white)](#requirements)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-34A853)](static/manifest.json)

[Features](#features) · [Install](#install) · [Shortcuts](#shortcuts) · [Privacy](#permissions) · [Development](#development)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/options-dark.png" />
  <img src="docs/screenshots/options-light.png" alt="The Saturno settings page, listing each action with its page key and Chrome key" />
</picture>

Chrome 155 let extensions drive Split View. Saturno puts Arc's key map on top of it, and brings along two more things Arc users miss in Chrome: a capture tool that picks elements, and quick keys for tabs.

It is a small Manifest V3 extension with no account, no server and no tracking. It makes no network requests at all.

## Features

- **Split view from the keyboard.** `Option`+click a link to open it beside the current page. Open, leave, swap and move between panes without touching the mouse.
- **Capture that understands the page.** Hover to highlight an element and click to capture it, or drag a free region. Step up to the parent element with the arrow keys. Tall elements and full pages are scrolled and stitched into one image.
- **Straight to the clipboard.** Every capture is copied as a PNG, with a **Save** button for when you want the file.
- **Arc's tab keys.** Copy the page URL, plain or as a Markdown link. Pin a tab. Close every unpinned tab in one go, with Undo.
- **Keys that are yours to change.** Rebind or switch off any shortcut on the settings page. Clashes are pointed out as you set them.
- **Light and dark.** The settings page, picker and toasts follow the system theme.

## Requirements

- Google Chrome 155 or newer, the version that let extensions control Split View
- Node.js 20 or newer, only to build from source

## Install

**[Add Saturno from the Chrome Web Store](https://chromewebstore.google.com/detail/saturno/cbgmabmndbebnflgimboakggpdhdeobd)**. Chrome keeps it up to date.

Tabs that were already open pick up the shortcuts without a reload. Click the toolbar icon to see or change them.

### From source

To run the latest code, build it yourself:

```bash
git clone https://github.com/elzahlan/saturno.git
cd saturno
npm install
npm run build
```

Then load it into Chrome. If you have the store version, remove it first, or both copies will respond to the same keys.

1. Open `chrome://extensions`.
2. Switch on **Developer mode**.
3. Choose **Load unpacked** and pick the `dist` folder.

To update, pull the latest changes, run `npm run build` again and press the reload arrow on the Saturno card.

## Shortcuts

Keys are shown for macOS. On Windows and Linux, `Cmd` is `Ctrl`, `Option` is `Alt`, and the two pane keys are `Alt+Shift+1` / `2`.

### Split view

| Key | Action |
|---|---|
| `Option`+click a link | Open the link in split view. In an existing split, load it in the other pane. |
| `Ctrl+Shift+=` | Open a new tab in split view |
| `Ctrl+Shift+-` | Leave split view (both tabs stay open) |
| `Ctrl+Shift+[` / `]` | Focus previous / next pane |
| `Ctrl+Shift+1` / `2` | Focus left / right pane |
| not set | Swap panes |

### Capture

| Key | Action |
|---|---|
| `Cmd+Shift+2` | Open the capture picker |
| not set | Capture the full page straight away |

<table>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/picker-dark.png" />
        <img src="docs/screenshots/picker-light.png" alt="The capture picker highlighting a card on a web page, with its size and a row of key hints" />
      </picture>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/toast-dark.png" />
        <img src="docs/screenshots/toast-light.png" alt="The toast after a capture: a thumbnail, Copied to clipboard, the image size and a Save button" />
      </picture>
    </td>
  </tr>
  <tr>
    <td align="center"><sub>Pick an element, or drag a region</sub></td>
    <td align="center"><sub>Copied, with one click to save</sub></td>
  </tr>
</table>

With the picker open:

| Input | What it does |
|---|---|
| Hover, then click | Capture the element under the pointer |
| Drag | Capture a free region |
| `↑` / `↓` | Grow the selection to the parent element, and back |
| `F` | Capture the full page |
| `V` | Capture the visible area |
| `Esc` | Cancel |

The image is copied to the clipboard. The toast that follows has a **Save** button that writes a PNG to Downloads. Elements taller than the window and full pages are scrolled and stitched, at about half a second per screen, because Chrome allows two screenshots a second.

### Tabs

| Key | Action |
|---|---|
| `Cmd+Shift+C` | Copy page URL |
| `Cmd+Shift+Option+C` | Copy page URL as a Markdown link |
| `Cmd+D` | Pin or unpin the tab |
| `Cmd+Shift+K` | Close unpinned, ungrouped tabs (with Undo) |
| `Cmd+Option+↑` / `↓` | Previous / next tab |

## Two layers of shortcuts

Chrome's shortcut API cannot carry Arc's key map. It allows four default keys per extension, rejects `=`, `-`, `[`, `]` and any `Cmd+Option` combination, and will not auto-assign a key Chrome already uses. So Saturno listens in two places.

| | Page keys | Chrome keys |
|---|---|---|
| Carry | The full map above | Four by default: capture, close unpinned tabs, focus left / right pane |
| Work on | Any web page that has focus | Everywhere, including the new tab page, `chrome://` pages and the address bar |
| Change them at | The Saturno settings page (click the toolbar icon) | `chrome://extensions/shortcuts` |

Any action can be given a Chrome key by hand. On the settings page, click a page key and press the new combination; `Backspace` switches a key off and `Esc` leaves it as it was.

## Permissions

Saturno asks for what its features need and nothing else. Nothing leaves your device; see [PRIVACY.md](PRIVACY.md) for the detail.

| Permission | Used for |
|---|---|
| `tabs` | Reading the current tab's URL and title for Copy URL, finding the panes of a split, and pinning, switching, closing and reopening tabs |
| `activeTab` | Taking a screenshot of pages Saturno has no host access to, such as `chrome://` pages, at the moment you press a Chrome key |
| `scripting` | Starting the content script in tabs that were already open when Saturno was installed or updated |
| `clipboardWrite` | Copying URLs and captures |
| `downloads` | The **Save** button, which writes the capture to Downloads |
| `storage` | Your settings, and the list of tabs the last clear closed, kept for Undo until the browser closes |
| `sessions` | Reopening cleared tabs with their history intact |
| Access to all sites | Page keys and `Option`+click have to work on whichever page you are on, and capture needs to screenshot it |

## Limits

- Chrome's split view holds two panes, and offers no API to resize the divider.
- Page keys do not work on the new tab page, `chrome://` pages or the Chrome Web Store. Capture there takes the visible area only, and only through a Chrome key.
- Some Chrome shortcuts are reserved and cannot be replaced by any extension (`Cmd+T`, `Cmd+W`, `Cmd+N`).
- A page that scrolls inside its own container rather than the window gives a partial full-page capture.
- Very tall captures are cut at 16,000 device pixels.

## Development

| Command | What it does |
|---|---|
| `npm run build` | Bundle the extension into `dist/` |
| `npm run watch` | Rebuild the scripts on save |
| `npm run typecheck` | Type-check with `tsc` |
| `npm test` | Build, then run the end-to-end tests in headless Chrome for Testing |
| `npm run package` | Build and zip the extension for the Chrome Web Store |
| `npm run icons` | Rebuild the toolbar icons and settings-page logo from `brand/saturn-512.png` |
| `npm run screenshots` | Rebuild the README screenshots in `docs/screenshots/` |
| `npm run store-images` | Rebuild the store images in `docs/store/` from those screenshots |
| `npm run promo-video` | Film the extension in use and render `saturno-promo.mp4` (macOS, needs ffmpeg) |

The tests, the icon builder and the screenshot builder need a Chrome for Testing build, version 155 or newer. `npx playwright install chromium` fetches one, or point `SATURNO_CHROME` at a binary. Regular Chrome cannot be used, since it ignores `--load-extension`.

```
src/
  background/   service worker: action router, split view, tab actions, screenshot stitching
  content/      key listener, link clicks, capture picker, toasts
  options/      settings page
  shared/       action list, key handling, settings, message types, design tokens
static/         manifest, settings page markup and styles, generated icons
brand/          source artwork for the icons
scripts/        icon, screenshot and promo video builders, Chrome for Testing finder
test/e2e.mjs    end-to-end tests
docs/           README screenshots, store images and listing text
```

The extension has no runtime dependencies. [esbuild](https://esbuild.github.io) bundles three entry points, and every colour, radius and timing lives in `src/shared/tokens.css`: the settings page loads it as a stylesheet and the content script adopts it in its shadow roots.

## Contributing

Issues and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) covers setup, the checks to run and how to add an action. Security problems go through [SECURITY.md](SECURITY.md), not the public tracker. Changes are recorded in the [changelog](CHANGELOG.md).

## License

[MIT](LICENSE) © Muhammad El Zahlan

Saturno is an independent project. It is not affiliated with, endorsed by or sponsored by The Browser Company, the maker of Arc, or by Google. Arc and Chrome are trademarks of their respective owners.

<div align="center">
  <sub>Developed by <a href="https://zahlan.net">Zahlan</a></sub>
</div>
