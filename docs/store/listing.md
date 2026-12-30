# Chrome Web Store listing

The text and answers used in the store dashboard. Update this file with the listing.

- **Category**: Tools
- **Language**: English
- **Homepage**: https://github.com/elzahlan/saturno
- **Support**: https://github.com/elzahlan/saturno/issues
- **Privacy policy**: https://github.com/elzahlan/saturno/blob/main/PRIVACY.md
- **Images**: `screenshot-1.png` to `screenshot-5.png`, `promo-small.png` and `promo-marquee.png`, in this folder

## Promo video

`npm run promo-video` builds `saturno-promo.mp4`. Upload it to YouTube, then paste its address into **Global promo video**.

Title:

```text
Saturno for Chrome: split view, capture and tab shortcuts
```

Description:

```text
Browse Chrome from the keyboard. Open links side by side, capture just the part of a page you need, close the clutter and keep your pinned tabs, and change any shortcut.

Free on the Chrome Web Store: https://chromewebstore.google.com/detail/saturno/cbgmabmndbebnflgimboakggpdhdeobd
Source code: https://github.com/elzahlan/saturno

No account, no tracking, no network requests. Needs Chrome 155 or newer.

The keys shown are for macOS. On Windows and Linux, Cmd is Ctrl and Option is Alt.
```

## Description

```text
Saturno lets you browse Chrome from the keyboard: open pages side by side, capture what is on them, and manage tabs without reaching for the mouse.

SPLIT VIEW
• Option+click (Alt+click) a link to open it beside the current page
• Open, leave and move between panes with a key
• Uses Chrome's own split view

CAPTURE
• Point at an element and click to capture it, or drag a region
• Take the visible area or the full page, scrolled and stitched into one image
• Every capture is copied to the clipboard, with a Save button for the PNG

TABS
• Copy the page URL, plain or as a Markdown link
• Pin or unpin the tab, and step through tabs
• Close every unpinned, ungrouped tab at once, with Undo

YOUR KEYS
• Change or switch off any shortcut on the settings page
• Clashes are pointed out as you set them
• Light and dark, following your system

PRIVATE BY DESIGN
No account, no analytics and no network requests. Nothing you type, open or capture leaves your device. Saturno is open source under the MIT license.

GOOD TO KNOW
• Needs Chrome 155 or newer
• After installing, reload a tab if a shortcut does not respond in it
• Page shortcuts do not work on the new tab page, chrome:// pages or the Chrome Web Store. You can set keys that work there at chrome://extensions/shortcuts

If you are used to Arc's shortcuts, the default keys will feel familiar. Saturno is an independent project and is not affiliated with or endorsed by The Browser Company or Google.
```

## Single purpose

```text
Saturno lets people control Chrome from the keyboard: shortcuts that act on the current page and its tabs, to open pages in split view, capture the page, and copy, pin, switch or close tabs.
```

## Permission justifications

| Permission | Justification |
|---|---|
| `tabs` | Reads the current tab's URL and title for the Copy URL shortcuts, finds the two tabs of a split view, and reads the URLs of tabs closed by "Close unpinned tabs" so Undo can reopen them. |
| `activeTab` | Lets the capture shortcut take a screenshot of the current page when Saturno has no host access to it, such as a chrome:// page, only at the moment the user presses the shortcut. |
| `scripting` | Starts Saturno's own bundled content script in tabs that were already open when the extension was installed or updated, so shortcuts work there without a reload. No other code is injected. |
| `clipboardWrite` | Copies the page URL or the captured image to the clipboard when the user presses the matching shortcut. |
| `downloads` | Saves a capture as a PNG in the Downloads folder when the user clicks Save. |
| `storage` | Stores the user's shortcut settings, and keeps the last list of closed tabs in session storage so Undo can restore them. |
| `sessions` | Restores tabs closed by "Close unpinned tabs", with their history, when the user clicks Undo. |
| Host access (`<all_urls>`) | Keyboard shortcuts and Option+click have to work on whichever page the user is on, so a content script listens for them on all sites. It compares each key press with the user's shortcut list and ignores the rest; nothing typed is stored or sent. Capture also needs host access to screenshot the page while scrolling it. |

## Remote code

No. All code is in the package.

## Data usage

No user data is collected or transmitted, so no data type is ticked. All three certifications apply: data is not sold or passed to third parties, not used for unrelated purposes, and not used for creditworthiness or lending.
