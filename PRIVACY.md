# Privacy

Saturno collects nothing and sends nothing. It has no server, no account, no analytics and no remote code. The extension makes no network requests of its own; every feature runs inside your browser.

## What stays on your device

| Data | Where it lives | How long |
|---|---|---|
| Your settings: changed page keys and the Option+click switch | `chrome.storage.sync` | Until you change them or remove the extension. If Chrome Sync is on, Chrome copies them to your other signed-in browsers through your Google account, like any synced extension setting. Saturno itself never sees or handles that transfer. |
| The URLs and positions of the tabs closed by the last **Close unpinned tabs**, kept so **Undo** can reopen them | `chrome.storage.session` | In memory only. Cleared when you press Undo, when the next clear replaces it, or when the browser closes. |
| Screenshots | Your clipboard, and your Downloads folder if you press **Save** | Saturno keeps no copy. The image is held in the extension's memory while the toast is on screen, then dropped. |
| Copied URLs | Your clipboard | Saturno keeps no copy. |

## What Saturno reads

- **Key presses and clicks.** The content script listens for key presses on every page, compares each one with your shortcut list, and acts only on a match. Nothing you type is stored or passed on. It also watches for Option+click (Alt+click) on links, to open them in split view.
- **The tab list.** Titles and URLs are read to copy the current page's link, find the panes of a split, switch tabs, and close or restore tabs. They are not stored, apart from the short-lived Undo record above.
- **The visible page, when you capture.** A screenshot is taken only after you start a capture and pick what to capture.

## Chrome Web Store user data policy

Saturno's use of information received from Chrome APIs adheres to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements. Nothing is sold, shared with third parties, used for advertising, or used for anything other than the features described here.

## Permissions

The README lists [each permission and what it is used for](README.md#permissions).

## Changes

If a future version changes any of this, the change will be noted here and in the [changelog](CHANGELOG.md).

Questions are welcome in the [issue tracker](https://github.com/elzahlan/saturno/issues).
