// Tab actions: copy URL, pin, step through tabs, and clear unpinned tabs with undo.

import { activeTab, sendToTab, toast, type Tab } from './util';

const NO_GROUP = -1;
const UNDO_KEY = 'undoClear';

interface UndoRecord {
  windowId: number;
  /** Seconds since the epoch, the unit chrome.sessions reports closing times in. */
  at: number;
  tabs: { url: string; index: number }[];
}

/**
 * Writes text to the clipboard. The service worker can do it directly from Chrome 157;
 * before that, and on failure, the page's content script does it.
 */
async function copyText(tab: Tab, text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the page
  }
  if (tab.id == null) return false;
  return (await sendToTab<boolean>(tab.id, { type: 'copy-text', text })) === true;
}

export async function copyUrl(tab: Tab, asMarkdown: boolean): Promise<void> {
  const url = tab.url || tab.pendingUrl;
  if (!url) {
    await toast(tab, 'This tab has no URL to copy');
    return;
  }
  let text = url;
  if (asMarkdown) {
    const title = (tab.title || url).replace(/[\\[\]]/g, '\\$&');
    const target = /[()\s]/.test(url) ? `<${url}>` : url;
    text = `[${title}](${target})`;
  }
  const copied = await copyText(tab, text);
  await toast(tab, !copied ? 'Could not copy the URL' : asMarkdown ? 'Copied as Markdown' : 'URL copied');
}

export async function togglePin(tab: Tab): Promise<void> {
  if (tab.id != null) await chrome.tabs.update(tab.id, { pinned: !tab.pinned });
}

/** Activates the tab before or after this one in the tab strip, wrapping at the ends. */
export async function stepTab(tab: Tab, delta: 1 | -1): Promise<void> {
  const tabs = (await chrome.tabs.query({ windowId: tab.windowId })).sort((a, b) => a.index - b.index);
  const from = tabs.findIndex((t) => t.id === tab.id);
  const next = tabs[(from + delta + tabs.length) % tabs.length];
  if (next?.id != null && next.id !== tab.id) await chrome.tabs.update(next.id, { active: true });
}

/**
 * Closes every tab in the window that is neither pinned nor in a tab group, as Arc's
 * "Clear" does for its unpinned tabs. The closed tabs are remembered so Undo can bring them back.
 */
export async function clearUnpinned(tab: Tab): Promise<void> {
  const windowId = tab.windowId;
  const tabs = await chrome.tabs.query({ windowId });
  const doomed = tabs.filter((t) => !t.pinned && (t.groupId ?? NO_GROUP) === NO_GROUP && t.id != null);
  if (doomed.length === 0) {
    await toast(tab, 'No unpinned tabs to close');
    return;
  }
  // Closing the last tab closes the window, so leave a new tab behind when nothing else remains.
  if (doomed.length === tabs.length) await chrome.tabs.create({ windowId, active: true });

  const record: UndoRecord = {
    windowId,
    at: Math.floor(Date.now() / 1000) - 1,
    tabs: doomed.map((t) => ({ url: t.url || t.pendingUrl || '', index: t.index })),
  };
  await chrome.storage.session.set({ [UNDO_KEY]: record });
  await chrome.tabs.remove(doomed.map((t) => t.id as number));

  const label = doomed.length === 1 ? 'Closed 1 tab' : `Closed ${doomed.length} tabs`;
  await toast(await activeTab(windowId), label, { label: 'Undo', id: 'undo-clear' });
}

/**
 * Reopens the tabs the last clear closed. Tabs still in Chrome's recently-closed list come
 * back with their history; any others are reopened from their URL.
 */
export async function undoClear(): Promise<void> {
  const record = (await chrome.storage.session.get(UNDO_KEY))[UNDO_KEY] as UndoRecord | undefined;
  if (!record) return;
  await chrome.storage.session.remove(UNDO_KEY);

  const remaining = [...record.tabs];
  const recent = await chrome.sessions.getRecentlyClosed();
  for (const session of recent) {
    const closed = session.tab;
    if (!closed?.sessionId || !closed.url || session.lastModified < record.at) continue;
    const match = remaining.findIndex((t) => t.url === closed.url);
    if (match === -1) continue;
    remaining.splice(match, 1);
    await chrome.sessions.restore(closed.sessionId);
  }
  for (const t of remaining) {
    if (t.url) await chrome.tabs.create({ windowId: record.windowId, url: t.url, index: t.index, active: false });
  }
}
