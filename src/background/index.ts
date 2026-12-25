// Service worker: receives shortcuts from both layers and runs the matching action.
//   Layer 1: chrome.commands, which works on every page but allows few keys.
//   Layer 2: the content script's key listener, which carries the full Arc key map.

import { isActionId, type ActionId } from '../shared/actions';
import type { ToBackground } from '../shared/messages';
import { captureRegion, saveCapture, startCapture } from './capture';
import { focusPane, leaveSplit, openInSplit, swapPanes } from './split';
import { clearUnpinned, copyUrl, stepTab, togglePin, undoClear } from './tabs';
import { activeTab, errorText, injectContentScript, sendToTab, type Tab } from './util';

async function runAction(id: ActionId, staleTab: Tab): Promise<void> {
  // Re-read the tab: its split, pinned and URL state may have changed since the event was queued.
  const tab: Tab = staleTab.id != null ? await chrome.tabs.get(staleTab.id) : staleTab;
  switch (id) {
    case 'capture':
      return startCapture(tab, false);
    case 'capture-full-page':
      return startCapture(tab, true);
    case 'split-add':
      return openInSplit(tab);
    case 'split-remove':
      return leaveSplit(tab);
    case 'split-focus-next':
      return focusPane(tab, 'next');
    case 'split-focus-prev':
      return focusPane(tab, 'prev');
    case 'split-focus-1':
      return focusPane(tab, 0);
    case 'split-focus-2':
      return focusPane(tab, 1);
    case 'split-swap':
      return swapPanes(tab);
    case 'copy-url':
      return copyUrl(tab, false);
    case 'copy-url-markdown':
      return copyUrl(tab, true);
    case 'pin-toggle':
      return togglePin(tab);
    case 'clear-unpinned':
      return clearUnpinned(tab);
    case 'tab-prev':
      return stepTab(tab, -1);
    case 'tab-next':
      return stepTab(tab, 1);
  }
}

function run(id: ActionId, tab: Tab): void {
  runAction(id, tab).catch((e) => console.warn(`Saturno: ${id} failed:`, errorText(e)));
}

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (!isActionId(command)) return;
  const target = tab ?? (await activeTab());
  if (target) run(command, target);
});

chrome.runtime.onMessage.addListener((message: ToBackground, sender, sendResponse) => {
  const tab = sender.tab as Tab | undefined;
  if (!tab) return;
  switch (message.type) {
    case 'action':
      if (isActionId(message.id)) run(message.id, tab);
      return;
    case 'open-in-split':
      if (/^(https?|file|ftp):/i.test(message.url)) {
        openInSplit(tab, message.url).catch((e) => console.warn('Saturno: split failed:', errorText(e)));
      }
      return;
    case 'capture-request':
      captureRegion(tab, message).then(sendResponse);
      return true; // the response is sent when the capture finishes
    case 'save-capture':
      saveCapture(message.dataUrl).catch((e) => console.warn('Saturno: save failed:', errorText(e)));
      return;
    case 'toast-action':
      if (message.id === 'undo-clear') undoClear().catch((e) => console.warn('Saturno: undo failed:', errorText(e)));
      return;
  }
});

chrome.action.onClicked.addListener(() => {
  void chrome.runtime.openOptionsPage();
});

// Tabs that were open before the install or an update have no working content script yet.
// A tab that answers the ping already runs this version and is left alone: a second copy
// would shut the first one down, closing a picker the user may have just opened.
chrome.runtime.onInstalled.addListener(async () => {
  const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] });
  for (const tab of tabs) {
    if (tab.id == null || tab.discarded) continue;
    if ((await sendToTab<boolean>(tab.id, { type: 'ping' })) !== true) void injectContentScript(tab.id);
  }
});
