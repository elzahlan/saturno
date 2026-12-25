// Key combos are stored as canonical strings: modifiers in the fixed order
// Ctrl, Alt, Shift, Meta, then a KeyboardEvent.code, joined with "+".
// Matching on `code` keeps bindings tied to the physical key, as Arc's are.

export const isMac = /Mac/i.test(navigator.userAgent);

const MODIFIER_ORDER = ['Ctrl', 'Alt', 'Shift', 'Meta'] as const;
const MODIFIER_CODES = /^(Control|Shift|Alt|Meta|OS)(Left|Right)?$/;

/** Turns a definition such as "Mod+Shift+KeyC" into its canonical form for this platform. */
export function canonical(key: string, mac: boolean = isMac): string {
  const parts = key.split('+');
  const code = parts.pop() as string;
  const mods = new Set(parts.map((p) => (p === 'Mod' ? (mac ? 'Meta' : 'Ctrl') : p)));
  return [...MODIFIER_ORDER.filter((m) => mods.has(m)), code].join('+');
}

/** The canonical combo for a keydown, or null while only modifiers are held. */
export function comboFromEvent(e: KeyboardEvent): string | null {
  if (!e.code || MODIFIER_CODES.test(e.code)) return null;
  const mods: string[] = [];
  if (e.ctrlKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (e.metaKey) mods.push('Meta');
  return [...mods, e.code].join('+');
}

/** A binding needs Ctrl, Alt or Command so that it can never swallow plain typing. */
export function hasCommandModifier(combo: string): boolean {
  return /(^|\+)(Ctrl|Alt|Meta)\+/.test(combo);
}

const KEY_LABELS: Record<string, string> = {
  Equal: '=',
  Minus: '-',
  BracketLeft: '[',
  BracketRight: ']',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Enter: '↩',
  Space: 'Space',
  Escape: 'Esc',
};

function keyLabel(code: string): string {
  if (KEY_LABELS[code]) return KEY_LABELS[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}

const MAC_SYMBOLS: Record<string, string> = { Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Meta: '⌘' };
const OTHER_NAMES: Record<string, string> = { Ctrl: 'Ctrl', Alt: 'Alt', Shift: 'Shift', Meta: 'Win' };

/** Human-readable form of a canonical combo: "⌃⇧=" on macOS, "Ctrl+Shift+=" elsewhere. */
export function formatCombo(combo: string, mac: boolean = isMac): string {
  const parts = combo.split('+');
  const code = parts.pop() as string;
  if (mac) return parts.map((m) => MAC_SYMBOLS[m] ?? m).join('') + keyLabel(code);
  return [...parts.map((m) => OTHER_NAMES[m] ?? m), keyLabel(code)].join('+');
}
