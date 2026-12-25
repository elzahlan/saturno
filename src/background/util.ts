import type { ToastActionId, ToContent } from '../shared/messages';

/** chrome.tabs.Tab plus the Split View field Chrome added in version 140. */
export type Tab = chrome.tabs.Tab & { splitViewId?: number };

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * Sends a message to the top frame of a tab. Resolves to undefined when the tab has no
 * content script (chrome:// pages, the Web Store, tabs that predate the install).
 */
export async function sendToTab<T>(tabId: number, message: ToContent): Promise<T | undefined> {
  try {
    return (await chrome.tabs.sendMessage(tabId, message, { frameId: 0 })) as T;
  } catch {
    return undefined;
  }
}

export async function toast(
  tab: Tab | undefined,
  text: string,
  action?: { label: string; id: ToastActionId },
): Promise<void> {
  if (tab?.id != null) await sendToTab(tab.id, { type: 'toast', text, action });
}

export async function activeTab(windowId?: number): Promise<Tab | undefined> {
  const query = windowId != null ? { active: true, windowId } : { active: true, lastFocusedWindow: true };
  const [tab] = await chrome.tabs.query(query);
  return tab;
}

/** Runs the content script in a tab that does not have it yet. False on restricted pages. */
export async function injectContentScript(tabId: number): Promise<boolean> {
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['content.js'] });
    return true;
  } catch {
    return false;
  }
}
