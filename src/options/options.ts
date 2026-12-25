// Settings page: change or switch off the page-level keys, and see which Chrome-level keys are set.

import { ACTIONS, type ActionDef, type ActionId } from '../shared/actions';
import { comboFromEvent, formatCombo, hasCommandModifier, isMac } from '../shared/keys';
import { defaultBinding, effectiveBindings, loadSettings, onSettingsChanged, saveSettings, type Settings } from '../shared/settings';

let settings: Settings;
let chromeKeys = new Map<string, string>();
let recording: ActionId | null = null;

const groupsRoot = document.getElementById('groups') as HTMLElement;
const linkSplit = document.getElementById('link-split') as HTMLInputElement;

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
}

/** Actions that share a page key with another action; only one of them can fire. */
function conflicts(bindings: Record<ActionId, string | null>): Set<ActionId> {
  const byKey = new Map<string, ActionId[]>();
  for (const [id, key] of Object.entries(bindings) as [ActionId, string | null][]) {
    if (key) byKey.set(key, [...(byKey.get(key) ?? []), id]);
  }
  return new Set([...byKey.values()].filter((ids) => ids.length > 1).flat());
}

function row(def: ActionDef, bindings: Record<ActionId, string | null>, clashing: Set<ActionId>): HTMLElement {
  const line = node('div', 'row');
  line.append(node('span', 'label', def.label));

  const key = node('button', 'key');
  key.type = 'button';
  const binding = bindings[def.id];
  if (recording === def.id) {
    key.classList.add('recording');
    key.textContent = 'Press keys…';
  } else if (binding) {
    key.textContent = formatCombo(binding);
    if (clashing.has(def.id)) {
      key.classList.add('conflict');
      key.title = 'Another action uses this key';
    }
  } else {
    key.classList.add('off');
    key.textContent = 'Off';
  }
  key.setAttribute('aria-label', `${def.label}: ${key.textContent}. Click to change.`);
  key.addEventListener('click', () => {
    recording = recording === def.id ? null : def.id;
    render();
  });
  line.append(key);

  line.append(node('span', 'chrome-key', chromeKeys.get(def.id) || '—'));

  const reset = node('button', 'reset', '↺');
  reset.type = 'button';
  reset.title = 'Back to the Arc default';
  reset.setAttribute('aria-label', `Reset ${def.label} to its default key`);
  reset.hidden = !(def.id in settings.bindings) || binding === defaultBinding(def.id);
  reset.addEventListener('click', () => {
    delete settings.bindings[def.id];
    void commit();
  });
  line.append(reset);
  return line;
}

function render(): void {
  const bindings = effectiveBindings(settings);
  const clashing = conflicts(bindings);
  linkSplit.checked = settings.linkSplit;

  groupsRoot.replaceChildren();
  for (const group of [...new Set(ACTIONS.map((a) => a.group))]) {
    const section = node('section', 'group');
    section.append(node('h2', undefined, group));
    const card = node('div', 'card');
    const head = node('div', 'row head');
    head.append(node('span', undefined, 'Action'), node('span', undefined, 'Page key'), node('span', 'chrome-key', 'Chrome key'), node('span'));
    card.append(head);
    for (const def of ACTIONS.filter((a) => a.group === group)) card.append(row(def, bindings, clashing));
    section.append(card);
    groupsRoot.append(section);
  }
}

async function commit(): Promise<void> {
  recording = null;
  await saveSettings(settings);
  render();
}

window.addEventListener(
  'keydown',
  (e) => {
    if (!recording) return;
    e.preventDefault();
    e.stopPropagation();
    const plain = !e.metaKey && !e.ctrlKey && !e.altKey;
    if (plain && e.code === 'Escape') {
      recording = null;
      return render();
    }
    if (plain && (e.code === 'Backspace' || e.code === 'Delete')) {
      settings.bindings[recording] = null;
      return void commit();
    }
    const combo = comboFromEvent(e);
    // Wait for a real key, and require Ctrl, Alt or Command so typing is never swallowed.
    if (!combo || !hasCommandModifier(combo)) return;
    settings.bindings[recording] = combo;
    void commit();
  },
  true,
);

linkSplit.addEventListener('change', () => {
  settings.linkSplit = linkSplit.checked;
  void commit();
});

document.getElementById('open-chrome-shortcuts')?.addEventListener('click', () => {
  void chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
});

async function refreshChromeKeys(): Promise<void> {
  const commands = await chrome.commands.getAll();
  chromeKeys = new Map(commands.map((c) => [c.name ?? '', c.shortcut ?? '']));
}

async function start(): Promise<void> {
  (document.getElementById('link-split-key') as HTMLElement).textContent = isMac ? 'Option' : 'Alt';
  settings = await loadSettings();
  await refreshChromeKeys();
  render();
  onSettingsChanged((next) => {
    settings = next;
    if (!recording) render();
  });
  // Chrome keys are edited on another page; pick up changes when the user comes back.
  window.addEventListener('focus', () => {
    void refreshChromeKeys().then(() => {
      if (!recording) render();
    });
  });
}

void start();
