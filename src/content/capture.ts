// Page side of a capture: run the picker, describe the chosen area to the service worker,
// scroll on its request while it stitches, then show the result.

import type { CaptureRequest, CaptureResult, PageRect, ScrollReply } from '../shared/messages';
import { copyImage, dataUrlToBlob } from './clipboard';
import { clippedBox } from './geometry';
import { cancelPicking, isPicking, pickSelection, type Selection } from './picker';
import { send } from './runtime';
import { dismissToast, showToast } from './toast';
import { settle } from './ui';

/** Page state changed for a scrolling capture, kept so it can be put back afterwards. */
interface Stitch {
  mode: 'element' | 'full';
  scrollX: number;
  scrollY: number;
  sheet: CSSStyleSheet | null;
  target: Element | null;
  restores: (() => void)[];
  stickyDone: boolean;
  fixedDone: boolean;
}

let stitch: Stitch | null = null;
let busy = false;

function beginStitch(mode: Stitch['mode'], target: Element | null): void {
  let sheet: CSSStyleSheet | null = null;
  try {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(
      'html { scrollbar-width: none !important; } html::-webkit-scrollbar, body::-webkit-scrollbar { display: none !important; }',
    );
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  } catch {
    sheet = null; // scrollbars stay visible in the screenshot, nothing worse
  }
  stitch = {
    mode,
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    sheet,
    target,
    restores: [],
    stickyDone: false,
    fixedDone: false,
  };
}

function endStitch(): void {
  const s = stitch;
  if (!s) return;
  stitch = null;
  for (const restore of s.restores.reverse()) restore();
  if (s.sheet) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== s.sheet);
  window.scrollTo({ left: s.scrollX, top: s.scrollY, behavior: 'instant' });
}

function override(s: Stitch, node: HTMLElement, property: string, value: string): void {
  const previous = node.style.getPropertyValue(property);
  const priority = node.style.getPropertyPriority(property);
  node.style.setProperty(property, value, 'important');
  s.restores.push(() => {
    if (previous) node.style.setProperty(property, previous, priority);
    else node.style.removeProperty(property);
  });
}

/**
 * Stops sticky and fixed elements from repeating in every tile. Sticky elements go back to
 * their place in the flow. Fixed ones are hidden: from the second tile of a full-page capture,
 * so a fixed header still shows once at the top, and from the first tile of an element capture.
 */
function freeze(tile: number): void {
  const s = stitch;
  if (!s) return;
  const hideFixed = s.mode === 'element' || tile > 0;
  if (s.stickyDone && (s.fixedDone || !hideFixed)) return;
  for (const node of document.querySelectorAll<HTMLElement>('body *')) {
    if (s.target && (node.contains(s.target) || s.target.contains(node))) continue;
    const position = getComputedStyle(node).position;
    if (position === 'sticky' && !s.stickyDone) override(s, node, 'position', 'static');
    else if (position === 'fixed' && hideFixed && !s.fixedDone) override(s, node, 'visibility', 'hidden');
  }
  s.stickyDone = true;
  if (hideFixed) s.fixedDone = true;
}

/** Called by the service worker before each screenshot of a scrolling capture. */
export async function scrollForCapture(y: number, tile: number): Promise<ScrollReply> {
  freeze(tile);
  window.scrollTo({ left: stitch?.mode === 'full' ? 0 : window.scrollX, top: y, behavior: 'instant' });
  await settle(180);
  return { sx: window.scrollX, sy: window.scrollY };
}

function isFixed(element: Element): boolean {
  for (let node: Element | null = element; node; node = node.parentElement) {
    if (getComputedStyle(node).position === 'fixed') return true;
  }
  return false;
}

/** A viewport rectangle, clipped to the viewport, in page coordinates. */
function visiblePart(left: number, top: number, width: number, height: number): PageRect {
  const l = Math.max(0, left);
  const t = Math.max(0, top);
  const r = Math.min(window.innerWidth, left + width);
  const b = Math.min(window.innerHeight, top + height);
  return { x: l + window.scrollX, y: t + window.scrollY, w: Math.max(1, r - l), h: Math.max(1, b - t) };
}

function buildRequest(selection: Selection): CaptureRequest {
  const request = (mode: CaptureRequest['mode'], rect: PageRect): CaptureRequest => ({
    type: 'capture-request',
    mode,
    rect,
    vw: window.innerWidth,
    vh: window.innerHeight,
    sx: window.scrollX,
    sy: window.scrollY,
  });

  switch (selection.kind) {
    case 'visible':
      return request('single', visiblePart(0, 0, window.innerWidth, window.innerHeight));
    case 'region':
      return request('single', visiblePart(selection.left, selection.top, selection.width, selection.height));
    case 'full': {
      beginStitch('full', null);
      const doc = document.documentElement;
      const height = Math.max(doc.scrollHeight, document.body?.scrollHeight ?? 0);
      return request('full', { x: 0, y: 0, w: doc.clientWidth, h: height });
    }
    case 'element': {
      const box = clippedBox(selection.element);
      if (!selection.element.isConnected || box.width <= 0 || box.height <= 0) {
        throw new Error('The element disappeared before the capture');
      }
      const fitsVertically = box.top >= 0 && box.top + box.height <= window.innerHeight;
      // A fixed element does not move when the page scrolls, so it cannot be stitched.
      if (fitsVertically || isFixed(selection.element)) {
        return request('single', visiblePart(box.left, box.top, box.width, box.height));
      }
      beginStitch('element', selection.element);
      const measured = clippedBox(selection.element); // hiding scrollbars may reflow
      const left = Math.max(0, measured.left);
      const right = Math.min(window.innerWidth, measured.left + measured.width);
      return request('element', {
        x: left + window.scrollX,
        y: measured.top + window.scrollY,
        w: Math.max(1, right - left),
        h: measured.height,
      });
    }
  }
}

async function present(result: CaptureResult): Promise<void> {
  if (!result.ok) {
    showToast({ text: 'Capture failed', detail: result.error, durationMs: 5000 });
    return;
  }
  const blob = dataUrlToBlob(result.dataUrl);
  const copied = result.copied || (await copyImage(blob));
  const preview = await createImageBitmap(blob).catch(() => undefined);
  const size = `${result.width} × ${result.height}`;
  showToast({
    text: copied ? 'Copied to clipboard' : 'Captured',
    detail: result.truncated ? `${size} · partial capture` : size,
    preview,
    durationMs: 7000,
    actions: [
      ...(copied ? [] : [{ label: 'Copy', onClick: () => void copyImage(blob) }]),
      {
        label: 'Save',
        onClick: () => {
          void send({ type: 'save-capture', dataUrl: result.dataUrl });
          showToast({ text: 'Saved to Downloads' });
        },
      },
    ],
  });
}

/** Starts a capture. Pressing the shortcut again while the picker is open closes it. */
export async function beginCapture(fullPage: boolean): Promise<void> {
  if (isPicking()) {
    cancelPicking();
    return;
  }
  if (busy) return;
  busy = true;
  try {
    dismissToast();
    const selection: Selection | null = fullPage ? { kind: 'full' } : await pickSelection();
    if (!selection) return;
    await settle(); // the picker must be off screen before the screenshot
    const result = await send<CaptureResult>(buildRequest(selection));
    endStitch();
    await present(result ?? { ok: false, error: 'No response from Saturno' });
  } catch (e) {
    endStitch();
    showToast({ text: 'Capture failed', detail: e instanceof Error ? e.message : String(e), durationMs: 5000 });
  } finally {
    busy = false;
  }
}

export function cancelCapture(): void {
  cancelPicking();
  endStitch();
}
