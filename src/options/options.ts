// Settings page: change or switch off the page-level keys, and see which Chrome-level keys are set.
// The rows are built once and updated in place, so a state change can transition instead of
// being swapped for a new node, and keyboard focus stays where it was.

import { ACTIONS, type ActionDef, type ActionId } from '../shared/actions';
import { comboFromEvent, formatCombo, hasCommandModifier, isMac } from '../shared/keys';
import { defaultBinding, effectiveBindings, loadSettings, onSettingsChanged, saveSettings, type Settings } from '../shared/settings';

interface Row {
  def: ActionDef;
  key: HTMLButtonElement;
  clash: HTMLElement;
  chromeKey: HTMLElement;
  reset: HTMLButtonElement;
}

/** The first-paint fade staggers at most this many blocks; the page has six. */
const FIRST_GROUP_STEP = 2;

let settings: Settings;
let chromeKeys = new Map<string, string>();
let recording: ActionId | null = null;
const rows = new Map<ActionId, Row>();

const groupsRoot = document.getElementById('groups') as HTMLElement;
const linkSplit = document.getElementById('link-split') as HTMLButtonElement;

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
}

function icon(...paths: string[]): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

/** Actions that share a page key with another action; only one of them can fire. */
function conflicts(bindings: Record<ActionId, string | null>): Set<ActionId> {
  const byKey = new Map<string, ActionId[]>();
  for (const [id, key] of Object.entries(bindings) as [ActionId, string | null][]) {
    if (key) byKey.set(key, [...(byKey.get(key) ?? []), id]);
  }
  return new Set([...byKey.values()].filter((ids) => ids.length > 1).flat());
}

function buildRow(def: ActionDef): HTMLElement {
  const line = node('div', 'row');

  const label = node('span', 'label');
  label.append(node('span', undefined, def.label));
  // A clash is said in words next to the action, not by the key's colour alone.
  const clash = node('span', 'pill bad');
  clash.append(node('span', 'dot'), 'Key used twice');
  clash.hidden = true;
  label.append(clash);
  line.append(label);

  const key = node('button', 'key');
  key.type = 'button';
  key.addEventListener('click', () => {
    recording = recording === def.id ? null : def.id;
    sync();
  });
  line.append(key);

  const chromeKey = node('span', 'chrome-key');
  line.append(chromeKey);

  const reset = node('button', 'reset');
  reset.type = 'button';
  reset.title = 'Back to the Arc default';
  reset.setAttribute('aria-label', `Reset ${def.label} to its default key`);
  reset.append(icon('M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 8.9', 'M4.5 4.4v4.5H9'));
  reset.addEventListener('click', () => {
    delete settings.bindings[def.id];
    void commit();
  });
  line.append(reset);

  rows.set(def.id, { def, key, clash, chromeKey, reset });
  return line;
}

function build(): void {
  const groups = [...new Set(ACTIONS.map((a) => a.group))];
  groups.forEach((group, index) => {
    const section = node('section', 'set-group reveal');
    section.style.setProperty('--i', String(index + FIRST_GROUP_STEP));
    section.append(node('h2', 'set-title', group));
    const card = node('div', 'card flush');
    const head = node('div', 'row head');
    head.append(node('span', undefined, 'Action'), node('span', undefined, 'Page key'), node('span', 'chrome-key', 'Chrome key'), node('span'));
    card.append(head);
    for (const def of ACTIONS.filter((a) => a.group === group)) card.append(buildRow(def));
    section.append(card);
    groupsRoot.append(section);
  });
}

function sync(): void {
  const bindings = effectiveBindings(settings);
  const clashing = conflicts(bindings);
  linkSplit.setAttribute('aria-checked', String(settings.linkSplit));

  for (const [id, row] of rows) {
    const binding = bindings[id];
    const isRecording = recording === id;
    const clashes = !isRecording && !!binding && clashing.has(id);

    row.key.classList.toggle('recording', isRecording);
    row.key.classList.toggle('off', !isRecording && !binding);
    row.key.classList.toggle('conflict', clashes);
    row.key.textContent = isRecording ? 'Press keys…' : binding ? formatCombo(binding) : 'Off';
    row.key.setAttribute('aria-pressed', String(isRecording));
    row.key.setAttribute('aria-label', `${row.def.label}: ${row.key.textContent}. Click to change.`);
    row.clash.hidden = !clashes;

    const chromeKey = chromeKeys.get(id) || '';
    row.chromeKey.textContent = chromeKey || '—';
    row.chromeKey.classList.toggle('set', chromeKey !== '');

    row.reset.hidden = !(id in settings.bindings) || binding === defaultBinding(id);
  }
}

async function commit(): Promise<void> {
  recording = null;
  await saveSettings(settings);
  sync();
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
      return sync();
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

linkSplit.addEventListener('click', () => {
  settings.linkSplit = !settings.linkSplit;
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
  const version = document.getElementById('version') as HTMLElement;
  version.textContent = `v${chrome.runtime.getManifest().version}`;
  version.hidden = false;

  settings = await loadSettings();
  await refreshChromeKeys();
  build();
  sync();
  onSettingsChanged((next) => {
    settings = next;
    if (!recording) sync();
  });
  // Chrome keys are edited on another page; pick up changes when the user comes back.
  window.addEventListener('focus', () => {
    void refreshChromeKeys().then(() => {
      if (!recording) sync();
    });
  });
}

void start();
