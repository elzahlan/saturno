# Changelog

All notable changes to Saturno are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Version numbers are the ones in `static/manifest.json`.

## 0.1.0.0 - 2026-12-28

First version prepared for the Chrome Web Store.

### Added

- `npm run package` builds the zip to upload to the store.
- `npm run store-images` builds the store screenshots and promo tile, and `docs/store/listing.md` holds the listing text.
- The privacy policy covers the Chrome Web Store's Limited Use requirements.

### Changed

- A new short description, which Chrome shows on the extension's card and in the store.

## 0.0.1.1 - 2026-12-27

### Added

- MIT license, contributing guide, security policy and privacy notes.
- Continuous integration: typecheck and build on every push and pull request.
- README screenshots, rebuilt with `npm run screenshots`.
- A link to this repository on the extension's card in `chrome://extensions` (`homepage_url`).

### Fixed

- Capturing an open menu with a click or a drag no longer closes it first. The page does not see presses made in the picker.
- An element cut off by a scrolling parent is captured up to the parent's edge, without the page behind it.
- A dragged region ends where the button is released, even when the last pointer move was missed.

## 0.0.1.0 - 2026-12-25

First version.

### Added

- **Split view**: Option+click opens a link in Chrome's Split View; keys to open a new tab in split view, leave split view, move focus between panes and swap panes.
- **Capture**: a picker that captures an element, a dragged region, the visible area or the full page. The image is copied to the clipboard, and the toast offers to save it as a PNG. Tall elements and full pages are scrolled and stitched.
- **Tabs**: copy the page URL (plain or as a Markdown link), pin or unpin, step to the previous or next tab, and close unpinned, ungrouped tabs with Undo.
- **Two layers of shortcuts**: page keys carrying the full Arc key map, and Chrome keys that also work on pages a content script cannot reach.
- **Settings page**: change or switch off any page key, with a warning when two actions share one; light and dark themes follow the system.
