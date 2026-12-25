import type { ToBackground } from '../shared/messages';

/** False once the extension was reloaded or removed and this script was left behind. */
export function contextAlive(): boolean {
  try {
    return Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
}

export function send<T = unknown>(message: ToBackground): Promise<T> {
  return chrome.runtime.sendMessage(message) as Promise<T>;
}
