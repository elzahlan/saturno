// The capture picker: a full-viewport layer that highlights the element under the pointer.
// Click captures that element, dragging captures a free region.

import { createLayer, el } from './ui';

export type Selection =
  | { kind: 'element'; element: Element }
  /** A dragged rectangle in viewport coordinates. */
  | { kind: 'region'; left: number; top: number; width: number; height: number }
  | { kind: 'visible' }
  | { kind: 'full' };

const DRAG_THRESHOLD = 4;
/** Room the size label needs above the box, and beside the right edge. */
const SIZE_LABEL_HEIGHT = 26;
const SIZE_LABEL_WIDTH = 108;

const CSS = `
  .surface { position: fixed; inset: 0; cursor: crosshair; }
  /* The accent marks what will be captured. The halo keeps it readable on any page,
     light or dark, whatever the accent is. The box follows the pointer without easing. */
  .box {
    position: fixed; box-sizing: border-box; pointer-events: none; display: none;
    border: 2px solid var(--accent); border-radius: 4px;
    background: var(--accent-soft);
    box-shadow: 0 0 0 1px var(--halo), inset 0 0 0 1px var(--halo);
  }
  .size {
    position: fixed; pointer-events: none; display: none;
    padding: 3px 7px;
    border: 1px solid var(--pop-line); border-radius: var(--r-key);
    background: var(--tip-bg); color: var(--text);
    box-shadow: 0 0 0 1px var(--halo);
    font: 500 11px/1.4 var(--font-mono); font-variant-numeric: tabular-nums; white-space: nowrap;
  }
  .hint {
    position: fixed; inset-inline: 12px; inset-block-end: 20px;
    display: flex; justify-content: center; pointer-events: none;
  }
  .bar {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px 14px;
    max-width: 100%; padding: 8px 14px;
    border: 1px solid var(--pop-line); border-radius: var(--r-pop);
    background: var(--glass);
    box-shadow: var(--lift-shadow);
    backdrop-filter: blur(var(--glass-blur)) saturate(160%);
    color: var(--text-2);
    font: 500 12px/1.3 var(--font-sans);
    animation: riseIn var(--dur-slow) var(--ease-out) both;
  }
  @keyframes riseIn { from { opacity: 0; transform: translateY(6px); } }
  .item { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
  .kbd {
    display: inline-flex; align-items: center; justify-content: center;
    min-width: 20px; height: 20px; padding: 0 5px; box-sizing: border-box;
    border: 1px solid var(--line-strong); border-block-end-width: 2px; border-radius: var(--r-key);
    background: var(--surface2); color: var(--text);
    font: 500 11px/1 var(--font-mono);
  }
`;

/** Key caps, then what they do. */
const HINTS: [string[], string][] = [
  [['Click'], 'element'],
  [['Drag'], 'region'],
  [['F'], 'full page'],
  [['V'], 'visible area'],
  [['↑', '↓'], 'parent / child'],
  [['Esc'], 'cancel'],
];

let cancelActive: (() => void) | null = null;

export function isPicking(): boolean {
  return cancelActive !== null;
}

export function cancelPicking(): void {
  cancelActive?.();
}

/** Lets the user choose what to capture. Resolves to null when they cancel. */
export function pickSelection(): Promise<Selection | null> {
  cancelActive?.();
  return new Promise((resolve) => {
    const { host, root } = createLayer('picker', CSS);
    host.style.setProperty('inset', '0');

    const surface = el('div', 'surface');
    const box = el('div', 'box');
    const size = el('div', 'size');
    const hint = el('div', 'hint');
    const bar = el('div', 'bar');
    for (const [keys, what] of HINTS) {
      const item = el('span', 'item');
      for (const key of keys) item.append(el('span', 'kbd', key));
      item.append(what);
      bar.append(item);
    }
    hint.append(bar);
    root.append(surface, box, size, hint);

    let pointer = { x: -1, y: -1 };
    let current: Element | null = null;
    /** Elements stepped out of with ↑, so ↓ can step back in. */
    let descent: Element[] = [];
    let dragStart: { x: number; y: number } | null = null;
    let region: { left: number; top: number; width: number; height: number } | null = null;

    const isRoot = (e: Element | null) => !e || e === document.documentElement || e === document.body;

    const elementAt = (x: number, y: number): Element | null => {
      let found = document.elementsFromPoint(x, y).find((e) => e !== host) ?? null;
      // Step into open shadow roots so components can be picked piece by piece.
      while (found?.shadowRoot) {
        const inner = found.shadowRoot.elementsFromPoint(x, y)[0];
        if (!inner || inner === found || !found.shadowRoot.contains(inner)) break;
        found = inner;
      }
      return found;
    };

    const draw = (left: number, top: number, width: number, height: number) => {
      box.style.setProperty('display', 'block');
      box.style.setProperty('left', `${left}px`);
      box.style.setProperty('top', `${top}px`);
      box.style.setProperty('width', `${width}px`);
      box.style.setProperty('height', `${height}px`);
      size.textContent = `${Math.round(width)} × ${Math.round(height)}`;
      size.style.setProperty('display', 'block');
      size.style.setProperty('left', `${Math.max(4, Math.min(left, window.innerWidth - SIZE_LABEL_WIDTH))}px`);
      const above = top >= SIZE_LABEL_HEIGHT + 4;
      const below = Math.min(top + height + 6, window.innerHeight - SIZE_LABEL_HEIGHT);
      size.style.setProperty('top', `${above ? top - SIZE_LABEL_HEIGHT - 2 : below}px`);
    };

    const highlight = () => {
      if (region) return draw(region.left, region.top, region.width, region.height);
      if (isRoot(current)) return draw(0, 0, window.innerWidth, window.innerHeight);
      const r = (current as Element).getBoundingClientRect();
      draw(r.left, r.top, r.width, r.height);
    };

    const retarget = () => {
      if (pointer.x < 0) return;
      current = elementAt(pointer.x, pointer.y);
      descent = [];
      highlight();
    };

    const finish = (selection: Selection | null) => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', retarget, true);
      host.remove();
      cancelActive = null;
      resolve(selection);
    };

    const chooseCurrent = () => {
      if (isRoot(current)) return finish({ kind: 'visible' });
      finish({ kind: 'element', element: current as Element });
    };

    surface.addEventListener('mousemove', (e) => {
      pointer = { x: e.clientX, y: e.clientY };
      if (dragStart) {
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        if (region || Math.hypot(dx, dy) > DRAG_THRESHOLD) {
          region = {
            left: Math.min(dragStart.x, e.clientX),
            top: Math.min(dragStart.y, e.clientY),
            width: Math.abs(dx),
            height: Math.abs(dy),
          };
          highlight();
        }
        return;
      }
      retarget();
    });

    surface.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      dragStart = { x: e.clientX, y: e.clientY };
    });

    surface.addEventListener('mouseup', (e) => {
      if (e.button !== 0 || !dragStart) return;
      dragStart = null;
      if (region && region.width >= DRAG_THRESHOLD && region.height >= DRAG_THRESHOLD) {
        return finish({ kind: 'region', ...region });
      }
      region = null;
      chooseCurrent();
    });

    surface.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      finish(null);
    });

    function onKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      let handled = true;
      if (e.code === 'Escape') finish(null);
      else if (e.code === 'Enter') chooseCurrent();
      else if (e.code === 'KeyF') finish({ kind: 'full' });
      else if (e.code === 'KeyV') finish({ kind: 'visible' });
      else if (e.code === 'ArrowUp') {
        const parent = current?.parentElement ?? ((current?.getRootNode() as ShadowRoot | null)?.host ?? null);
        if (current && parent) {
          descent.push(current);
          current = parent;
          highlight();
        }
      } else if (e.code === 'ArrowDown') {
        const child = descent.pop();
        if (child) {
          current = child;
          highlight();
        }
      } else handled = false;
      if (handled) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', retarget, true);
    document.documentElement.append(host);
    cancelActive = () => finish(null);
  });
}
