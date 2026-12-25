import type { ActionId } from './actions';

/** A rectangle in document coordinates (CSS pixels from the top-left of the page). */
export interface PageRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * How much of the page a capture covers:
 *  - single:  fits in the viewport as it is now, one screenshot, no scrolling
 *  - element: an element larger than the viewport, scrolled and stitched
 *  - full:    the whole page, scrolled and stitched
 */
export type CaptureMode = 'single' | 'element' | 'full';

export interface CaptureRequest {
  type: 'capture-request';
  mode: CaptureMode;
  rect: PageRect;
  /** Viewport size and scroll position at the time of the request, in CSS pixels. */
  vw: number;
  vh: number;
  sx: number;
  sy: number;
}

export type CaptureResult =
  | { ok: true; dataUrl: string; width: number; height: number; copied: boolean; truncated: boolean }
  | { ok: false; error: string };

/** Content script to background. */
export type ToBackground =
  | { type: 'action'; id: ActionId }
  | { type: 'open-in-split'; url: string }
  | CaptureRequest
  | { type: 'save-capture'; dataUrl: string }
  | { type: 'toast-action'; id: ToastActionId };

export type ToastActionId = 'undo-clear';

/** Background to the top frame of a tab. */
export type ToContent =
  | { type: 'ping' }
  | { type: 'toast'; text: string; action?: { label: string; id: ToastActionId } }
  | { type: 'capture-start'; fullPage: boolean }
  | { type: 'capture-scroll'; y: number; tile: number }
  | { type: 'copy-text'; text: string };

export interface ScrollReply {
  sx: number;
  sy: number;
}
