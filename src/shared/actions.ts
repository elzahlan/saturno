// Every action Saturno can run, with its Arc default key for the page-level layer.
//
// Key strings use KeyboardEvent.code for the key and these modifier tokens:
//   Mod   = Command on macOS, Ctrl elsewhere
//   Ctrl  = the physical Control key
//   Alt   = Option on macOS
// `otherKey` overrides `key` on non-Mac platforms where Mod and Ctrl collapse into one key.

export const ACTION_IDS = [
  'capture',
  'capture-full-page',
  'split-add',
  'split-remove',
  'split-focus-next',
  'split-focus-prev',
  'split-focus-1',
  'split-focus-2',
  'split-swap',
  'copy-url',
  'copy-url-markdown',
  'pin-toggle',
  'clear-unpinned',
  'tab-prev',
  'tab-next',
] as const;

export type ActionId = (typeof ACTION_IDS)[number];

export interface ActionDef {
  id: ActionId;
  group: 'Capture' | 'Split view' | 'Tabs';
  label: string;
  key: string | null;
  otherKey?: string | null;
}

export const ACTIONS: readonly ActionDef[] = [
  { id: 'capture', group: 'Capture', label: 'Capture element or region', key: 'Mod+Shift+Digit2' },
  { id: 'capture-full-page', group: 'Capture', label: 'Capture full page', key: null },

  { id: 'split-add', group: 'Split view', label: 'Open new tab in split view', key: 'Ctrl+Shift+Equal' },
  { id: 'split-remove', group: 'Split view', label: 'Leave split view (keeps both tabs)', key: 'Ctrl+Shift+Minus' },
  { id: 'split-focus-next', group: 'Split view', label: 'Focus next pane', key: 'Ctrl+Shift+BracketRight' },
  { id: 'split-focus-prev', group: 'Split view', label: 'Focus previous pane', key: 'Ctrl+Shift+BracketLeft' },
  { id: 'split-focus-1', group: 'Split view', label: 'Focus left pane', key: 'Ctrl+Shift+Digit1', otherKey: 'Alt+Shift+Digit1' },
  { id: 'split-focus-2', group: 'Split view', label: 'Focus right pane', key: 'Ctrl+Shift+Digit2', otherKey: 'Alt+Shift+Digit2' },
  { id: 'split-swap', group: 'Split view', label: 'Swap panes', key: null },

  { id: 'copy-url', group: 'Tabs', label: 'Copy page URL', key: 'Mod+Shift+KeyC' },
  { id: 'copy-url-markdown', group: 'Tabs', label: 'Copy page URL as Markdown', key: 'Mod+Alt+Shift+KeyC' },
  { id: 'pin-toggle', group: 'Tabs', label: 'Pin or unpin tab', key: 'Mod+KeyD' },
  { id: 'clear-unpinned', group: 'Tabs', label: 'Close unpinned, ungrouped tabs', key: 'Mod+Shift+KeyK' },
  { id: 'tab-prev', group: 'Tabs', label: 'Previous tab', key: 'Mod+Alt+ArrowUp' },
  { id: 'tab-next', group: 'Tabs', label: 'Next tab', key: 'Mod+Alt+ArrowDown' },
];

export function isActionId(value: unknown): value is ActionId {
  return typeof value === 'string' && (ACTION_IDS as readonly string[]).includes(value);
}
