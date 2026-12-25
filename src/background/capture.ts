// Screenshots. The content script picks what to capture and reports a rectangle in page
// coordinates; this module takes the screenshots, scrolling the page and stitching the tiles
// when the rectangle is larger than the viewport.

import type { CaptureRequest, CaptureResult, ScrollReply } from '../shared/messages';
import { errorText, injectContentScript, sendToTab, sleep, type Tab } from './util';

/** captureVisibleTab allows two calls per second; stay clear of that limit. */
const MIN_GAP_MS = 550;
/** Longest side of the output in device pixels, under Chrome's canvas limit. */
const MAX_SIDE = 16000;
const MAX_TILES = 200;

let lastShotAt = 0;

async function shoot(tab: Tab): Promise<ImageBitmap> {
  const wait = lastShotAt + MIN_GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  if (tab.id != null && !(await chrome.tabs.get(tab.id)).active) {
    throw new Error('The tab lost focus during the capture');
  }
  lastShotAt = Date.now();
  const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
  return createImageBitmap(await (await fetch(dataUrl)).blob());
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Copies a PNG from the service worker, which Chrome allows from version 157. */
async function copyImage(blob: Blob): Promise<boolean> {
  try {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}

/** Captures `request.rect`, scrolling and stitching when it does not fit in one screenshot. */
export async function captureRegion(tab: Tab, request: CaptureRequest): Promise<CaptureResult> {
  const tabId = tab.id;
  if (tabId == null) return { ok: false, error: 'No tab to capture' };
  const { rect, vw, vh, mode } = request;
  try {
    const scrollTo = async (y: number, tile: number): Promise<ScrollReply> => {
      const reply = await sendToTab<ScrollReply>(tabId, { type: 'capture-scroll', y, tile });
      if (!reply) throw new Error('The page stopped responding during the capture');
      return reply;
    };

    let canvas: OffscreenCanvas | undefined;
    let context: OffscreenCanvasRenderingContext2D | null = null;
    let scale = 1;
    let bottom = rect.y + rect.h;
    let truncated = false;
    let covered = rect.y;
    let position: ScrollReply = mode === 'single' ? { sx: request.sx, sy: request.sy } : await scrollTo(rect.y, 0);

    for (let tile = 0; tile < MAX_TILES; tile++) {
      const shot = await shoot(tab);
      if (!canvas) {
        // The screenshot is in device pixels; this ratio covers both display density and page zoom.
        scale = shot.width / vw;
        if (rect.h * scale > MAX_SIDE) {
          truncated = true;
          bottom = rect.y + Math.floor(MAX_SIDE / scale);
        }
        canvas = new OffscreenCanvas(
          Math.max(1, Math.round(rect.w * scale)),
          Math.max(1, Math.round((bottom - rect.y) * scale)),
        );
        context = canvas.getContext('2d');
      }
      // The band of the target visible in this screenshot that has not been drawn yet.
      const top = Math.max(covered, position.sy);
      const end = Math.min(bottom, position.sy + vh);
      if (end <= top || !context) {
        shot.close();
        break;
      }
      const destTop = Math.round((top - rect.y) * scale);
      const destEnd = Math.round((end - rect.y) * scale);
      const sourceX = Math.round((rect.x - position.sx) * scale);
      const sourceY = Math.round((rect.y - position.sy) * scale) + destTop;
      context.drawImage(shot, sourceX, sourceY, canvas.width, destEnd - destTop, 0, destTop, canvas.width, destEnd - destTop);
      shot.close();
      covered = end;
      if (mode === 'single' || covered >= bottom - 0.5) break;
      position = await scrollTo(covered, tile + 1);
    }

    if (!canvas) return { ok: false, error: 'Nothing was captured' };
    // When the page would not scroll far enough (the target sits in its own scroll container),
    // keep only the part that was drawn rather than a blank tail.
    let output = canvas;
    const drawn = Math.round((covered - rect.y) * scale);
    if (drawn < canvas.height) {
      truncated = true;
      output = new OffscreenCanvas(canvas.width, Math.max(1, drawn));
      output.getContext('2d')?.drawImage(canvas, 0, 0);
    }
    const blob = await output.convertToBlob({ type: 'image/png' });
    const copied = await copyImage(blob);
    const summary = { mode, width: output.width, height: output.height, copied, truncated };
    // Read by the end-to-end tests.
    (globalThis as Record<string, unknown>).__saturnoLastCapture = summary;
    return { ok: true, dataUrl: await blobToDataUrl(blob), ...summary };
  } catch (e) {
    return { ok: false, error: errorText(e) };
  }
}

function captureFileName(): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const d = new Date();
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const time = `${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}`;
  return `Saturno Capture ${date} at ${time}.png`;
}

export async function saveCapture(dataUrl: string): Promise<void> {
  if (!dataUrl.startsWith('data:image/png')) return;
  await chrome.downloads.download({ url: dataUrl, filename: captureFileName(), saveAs: false });
}

async function flashBadge(tab: Tab, text: string): Promise<void> {
  await chrome.action.setBadgeText({ tabId: tab.id, text });
  await sleep(2500);
  await chrome.action.setBadgeText({ tabId: tab.id, text: '' }).catch(() => {});
}

/**
 * Pages that cannot run the picker (chrome:// pages, the Web Store) still get a screenshot
 * of the visible area: copied when the service worker can, saved to Downloads otherwise.
 */
async function captureWithoutPicker(tab: Tab): Promise<void> {
  try {
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    const copied = await copyImage(await (await fetch(dataUrl)).blob());
    if (!copied) await saveCapture(dataUrl);
    await flashBadge(tab, copied ? 'copy' : 'save');
  } catch {
    await flashBadge(tab, 'fail');
  }
}

/** Starts the picker in the tab, or captures the whole page straight away. */
export async function startCapture(tab: Tab, fullPage: boolean): Promise<void> {
  if (tab.id == null) return;
  const start = () => sendToTab<boolean>(tab.id as number, { type: 'capture-start', fullPage });
  if ((await start()) === true) return;
  // The tab may predate the extension's install; give it the content script and try again.
  if ((await injectContentScript(tab.id)) && (await start()) === true) return;
  await captureWithoutPicker(tab);
}
