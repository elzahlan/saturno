import { ACTIONS, type ActionId } from './actions';
import { canonical, isMac } from './keys';

export interface Settings {
  /** Per-action override of the default key. `null` switches the page-level key off. */
  bindings: Partial<Record<ActionId, string | null>>;
  /** Option+click (Alt+click) on a link opens it in split view. */
  linkSplit: boolean;
}

export const DEFAULT_SETTINGS: Settings = { bindings: {}, linkSplit: true };

const STORAGE_KEY = 'settings';

export async function loadSettings(): Promise<Settings> {
  const stored = (await chrome.storage.sync.get(STORAGE_KEY))[STORAGE_KEY] as Partial<Settings> | undefined;
  return { ...DEFAULT_SETTINGS, ...stored, bindings: { ...stored?.bindings } };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.sync.set({ [STORAGE_KEY]: settings });
}

export function onSettingsChanged(listener: (settings: Settings) => void): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync' || !changes[STORAGE_KEY]) return;
    const next = changes[STORAGE_KEY].newValue as Partial<Settings> | undefined;
    listener({ ...DEFAULT_SETTINGS, ...next, bindings: { ...next?.bindings } });
  });
}

/** The default page-level key of an action on this platform, in canonical form. */
export function defaultBinding(id: ActionId, mac: boolean = isMac): string | null {
  const def = ACTIONS.find((a) => a.id === id);
  if (!def) return null;
  const key = !mac && def.otherKey !== undefined ? def.otherKey : def.key;
  return key ? canonical(key, mac) : null;
}

/** The key in effect for each action: the user's override when there is one, else the default. */
export function effectiveBindings(settings: Settings, mac: boolean = isMac): Record<ActionId, string | null> {
  const out = {} as Record<ActionId, string | null>;
  for (const { id } of ACTIONS) {
    out[id] = id in settings.bindings ? (settings.bindings[id] ?? null) : defaultBinding(id, mac);
  }
  return out;
}
