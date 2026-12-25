// Chrome's native Split View, driven through the tabs API added in Chrome 155.
// A split holds exactly two adjacent tabs; Chrome offers no API for more panes or for the divider.

import { errorText, toast, type Tab } from './util';

const NO_SPLIT = -1;

interface SplitApi {
  createSplit(tabIds: number[]): Promise<number>;
  unsplit(splitViewId: number): Promise<void>;
}
const splitApi = chrome.tabs as unknown as SplitApi;

function splitViewId(tab: Tab): number {
  return tab.splitViewId ?? NO_SPLIT;
}

/** The tabs of the split this tab belongs to, left to right. Empty when it is not split. */
async function panes(tab: Tab): Promise<Tab[]> {
  const id = splitViewId(tab);
  if (id === NO_SPLIT) return [];
  const query: object = { splitViewId: id };
  const tabs = (await chrome.tabs.query(query as chrome.tabs.QueryInfo)) as Tab[];
  return tabs.sort((a, b) => a.index - b.index);
}

/**
 * Opens `url` (or a new tab page) beside this tab. When the tab is already split,
 * a link loads in the other pane, since Chrome cannot add a third one.
 */
export async function openInSplit(tab: Tab, url?: string): Promise<void> {
  if (tab.id == null) return;
  const current = await panes(tab);
  if (current.length > 1) {
    const other = current.find((t) => t.id !== tab.id);
    if (url && other?.id != null) await chrome.tabs.update(other.id, { url });
    else await toast(tab, 'Chrome split view holds two panes');
    return;
  }
  try {
    const properties: object = { url, splitWithTabId: tab.id };
    await chrome.tabs.create(properties as chrome.tabs.CreateProperties);
  } catch (e) {
    await toast(tab, `Could not open split view: ${errorText(e)}`);
  }
}

/** Separates the two panes into ordinary tabs. Neither tab is closed. */
export async function leaveSplit(tab: Tab): Promise<void> {
  const id = splitViewId(tab);
  if (id === NO_SPLIT) {
    await toast(tab, 'This tab is not in split view');
    return;
  }
  await splitApi.unsplit(id);
}

/** Moves focus to another pane: the next or previous one, or the pane at a 0-based position. */
export async function focusPane(tab: Tab, target: 'next' | 'prev' | number): Promise<void> {
  const list = await panes(tab);
  if (list.length < 2) return;
  const from = list.findIndex((t) => t.id === tab.id);
  const to = typeof target === 'number' ? target : (from + (target === 'next' ? 1 : list.length - 1)) % list.length;
  const pane = list[to];
  if (pane?.id != null && pane.id !== tab.id) await chrome.tabs.update(pane.id, { active: true });
}

export async function swapPanes(tab: Tab): Promise<void> {
  const [left, right] = await panes(tab);
  if (left?.id == null || right?.id == null) {
    await toast(tab, 'This tab is not in split view');
    return;
  }
  await chrome.tabs.move(right.id, { index: left.index });
}
