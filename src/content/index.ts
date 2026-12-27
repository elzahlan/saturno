// Content script. In every frame: the Arc key map and Option+click on links.
// In the top frame only: toasts, clipboard fallbacks and the capture picker.

import type { ActionId } from '../shared/actions';
import { comboFromEvent } from '../shared/keys';
import type { ToContent } from '../shared/messages';
import { DEFAULT_SETTINGS, effectiveBindings, loadSettings, onSettingsChanged, type Settings } from '../shared/settings';
import { beginCapture, cancelCapture, scrollForCapture } from './capture';
import { copyText } from './clipboard';
import { isPicking, watchPresses } from './picker';
import { contextAlive, send } from './runtime';
import { showToast } from './toast';

// After an extension reload Chrome leaves the old copy of this script in open pages.
// The new copy shuts the old one down so keys are not handled twice.
const globals = window as unknown as { __saturnoTeardown?: () => void };
globals.__saturnoTeardown?.();

let keymap = new Map<string, ActionId>();
let linkSplit = DEFAULT_SETTINGS.linkSplit;

function applySettings(settings: Settings): void {
  keymap = new Map();
  for (const [id, combo] of Object.entries(effectiveBindings(settings))) {
    if (combo) keymap.set(combo, id as ActionId);
  }
  linkSplit = settings.linkSplit;
}

function onKeyDown(e: KeyboardEvent): void {
  if (!contextAlive()) return teardown();
  if (e.repeat || e.isComposing) return;
  const combo = comboFromEvent(e);
  const action = combo ? keymap.get(combo) : undefined;
  // While the picker is open only the capture key gets through, to close it again.
  if (!action || (isPicking() && action !== 'capture')) return;
  // Claim the key before the page and before Chrome's own shortcut for it.
  e.preventDefault();
  e.stopImmediatePropagation();
  send({ type: 'action', id: action }).catch(() => {});
}

function onClick(e: MouseEvent): void {
  if (!linkSplit || e.button !== 0 || !e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
  if (!contextAlive()) return teardown();
  const link = e
    .composedPath()
    .find((node): node is HTMLAnchorElement | HTMLAreaElement => node instanceof HTMLAnchorElement || node instanceof HTMLAreaElement);
  if (!link?.href || !/^(https?|file|ftp):/i.test(link.href)) return;
  // Chrome's own Option+click downloads the link; open it in split view instead.
  e.preventDefault();
  e.stopImmediatePropagation();
  send({ type: 'open-in-split', url: link.href }).catch(() => {});
}

function onMessage(message: ToContent, _sender: chrome.runtime.MessageSender, respond: (value: unknown) => void): boolean | void {
  switch (message.type) {
    case 'ping':
      respond(true);
      return;
    case 'toast': {
      const action = message.action;
      showToast({
        text: message.text,
        actions: action && [{ label: action.label, onClick: () => void send({ type: 'toast-action', id: action.id }) }],
      });
      respond(true);
      return;
    }
    case 'capture-start':
      void beginCapture(message.fullPage);
      respond(true);
      return;
    case 'capture-scroll':
      scrollForCapture(message.y, message.tile).then(respond);
      return true;
    case 'copy-text':
      copyText(message.text).then(respond);
      return true;
  }
}

const isTopFrame = window === window.top;
const unwatchPresses = isTopFrame ? watchPresses() : null;

function teardown(): void {
  window.removeEventListener('keydown', onKeyDown, true);
  window.removeEventListener('click', onClick, true);
  if (isTopFrame) {
    cancelCapture();
    unwatchPresses?.();
    try {
      chrome.runtime.onMessage.removeListener(onMessage);
    } catch {
      // the extension context is already gone
    }
  }
  if (globals.__saturnoTeardown === teardown) delete globals.__saturnoTeardown;
}

globals.__saturnoTeardown = teardown;
applySettings(DEFAULT_SETTINGS);
loadSettings().then(applySettings).catch(() => {});
onSettingsChanged(applySettings);
window.addEventListener('keydown', onKeyDown, true);
window.addEventListener('click', onClick, true);
if (isTopFrame) chrome.runtime.onMessage.addListener(onMessage);
