# Saturno

Arc-style keyboard shortcuts, split view and capture for Google Chrome.

Requires Chrome 155 or newer (the version that let extensions control Split View).

## Install

```bash
npm install
```

```bash
npm run build
```

Then in Chrome: open `chrome://extensions`, switch on **Developer mode**, choose **Load unpacked** and pick the `dist` folder. After each rebuild, press the reload arrow on the Saturno card.

## What it does

### Split view

| Key (macOS) | Action |
|---|---|
| `Option`+click a link | Open the link in split view. In an existing split, loads it in the other pane. |
| `Ctrl+Shift+=` | Open a new tab in split view |
| `Ctrl+Shift+-` | Leave split view (both tabs stay open) |
| `Ctrl+Shift+[` / `]` | Focus previous / next pane |
| `Ctrl+Shift+1` / `2` | Focus left / right pane |
| not set | Swap panes |

### Capture

`Cmd+Shift+2` opens the picker.

- Hover highlights the element under the pointer; click captures it.
- Drag captures a free region.
- `↑` / `↓` grow the selection to the parent element and back.
- `F` captures the full page, `V` the visible area, `Esc` cancels.

The image is copied to the clipboard. The toast that follows has a **Save** button that writes a PNG to Downloads. Elements taller than the window and full pages are scrolled and stitched, at about half a second per screen (Chrome allows two screenshots a second).

### Tabs

| Key (macOS) | Action |
|---|---|
| `Cmd+Shift+C` | Copy page URL |
| `Cmd+Shift+Option+C` | Copy page URL as a Markdown link |
| `Cmd+D` | Pin or unpin the tab |
| `Cmd+Shift+K` | Close unpinned, ungrouped tabs (with Undo) |
| `Cmd+Option+↑` / `↓` | Previous / next tab |

On Windows and Linux, `Cmd` is `Ctrl`, and the pane keys are `Alt+Shift+1` / `2`.

## Two layers of shortcuts

Chrome's shortcut API cannot carry Arc's key map: it allows four default keys per extension, rejects `=`, `-`, `[`, `]` and any `Cmd+Option` combination, and will not auto-assign a key Chrome already uses. So Saturno listens in two places.

- **Page keys** carry the full map above. They work while a web page has focus, and can be changed or switched off on the options page (click the Saturno toolbar icon).
- **Chrome keys** also work where page keys cannot reach: the new tab page, `chrome://` pages, the address bar. Four are set by default (capture, close unpinned tabs, focus left / right pane). Any action can be given one at `chrome://extensions/shortcuts`.

## Limits

- Chrome's split view holds two panes, and offers no API to resize the divider.
- Page keys do not work on the new tab page, `chrome://` pages or the Chrome Web Store. Capture there takes the visible area only, and only through a Chrome key.
- Some Chrome shortcuts are reserved and cannot be replaced by any extension (`Cmd+T`, `Cmd+W`, `Cmd+N`).
- A page that scrolls inside its own container rather than the window gives a partial full-page capture.
- Very tall captures are cut at 16,000 device pixels.

## Development

```bash
npm run watch
```

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run icons
```

`npm test` builds the extension and drives it in Chrome for Testing (headless). It needs a Chrome for Testing 155+ build: `npx playwright install chromium` fetches one, or point `SATURNO_CHROME` at a binary. Regular Chrome cannot be used, since it ignores `--load-extension`.

`npm run icons` rebuilds the toolbar icons and the settings-page logo from `brand/saturn-512.png`, the Saturn mark shared with the JustWatch Tracker project.

The look (settings page, toast, capture picker) follows the glass palette of Zahlan's dashboard system: near-black with a mint accent in dark, paper white with a red accent in light, chosen by the system theme. Every colour, radius and timing lives in `src/shared/tokens.css`; the settings page loads it as a stylesheet and the content script adopts it in its shadow roots.

Layout:

- `src/background/` service worker: action router, split view, tab actions, screenshot stitching
- `src/content/` key listener, link clicks, capture picker, toasts
- `src/options/` settings page
- `src/shared/` action list, key handling, settings, message types, design tokens
- `static/` manifest, options page markup and styles, generated icons
- `brand/` source artwork for the icons
- `scripts/` icon builder, Chrome for Testing finder
- `test/e2e.mjs` end-to-end tests
