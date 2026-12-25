import { createLayer, el, FONT } from './ui';

export interface ToastOptions {
  text: string;
  detail?: string;
  /** Shown as a thumbnail on the left. */
  preview?: ImageBitmap;
  actions?: { label: string; onClick: () => void }[];
  durationMs?: number;
}

const CSS = `
  .toast {
    pointer-events: auto;
    display: flex; align-items: center; gap: 10px;
    max-width: min(520px, calc(100vw - 32px));
    padding: 8px 10px 8px 14px;
    border-radius: 12px;
    background: rgba(28, 28, 32, 0.92);
    border: 1px solid rgba(255, 255, 255, 0.12);
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.32);
    backdrop-filter: blur(14px);
    color: #f4f4f6;
    font: 500 13px/1.35 ${FONT};
    opacity: 0; transform: translateY(6px);
    transition: opacity 140ms ease, transform 140ms ease;
  }
  .toast.shown { opacity: 1; transform: none; }
  canvas { border-radius: 6px; background: #fff; flex: none; }
  .body { min-width: 0; padding: 2px 0; }
  .text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .detail { color: rgba(244, 244, 246, 0.62); font-weight: 400; font-size: 12px; }
  button {
    all: unset; flex: none; cursor: pointer;
    padding: 5px 10px; border-radius: 8px;
    background: rgba(255, 255, 255, 0.12);
    color: #fff; font: 600 12px/1.2 ${FONT};
  }
  button:hover { background: rgba(255, 255, 255, 0.22); }
  button:focus-visible { outline: 2px solid #8ab4ff; outline-offset: 1px; }
  @media (prefers-reduced-motion: reduce) { .toast { transition: none; } }
`;

const PREVIEW_MAX_WIDTH = 96;
const PREVIEW_MAX_HEIGHT = 56;

let dismissCurrent: (() => void) | null = null;

export function showToast(options: ToastOptions): void {
  dismissCurrent?.();

  const { host, root } = createLayer('toast', CSS);
  host.style.setProperty('left', '0');
  host.style.setProperty('right', '0');
  host.style.setProperty('bottom', '24px');
  host.style.setProperty('display', 'flex');
  host.style.setProperty('justify-content', 'center');
  host.style.setProperty('pointer-events', 'none');

  const toast = el('div', 'toast');
  toast.setAttribute('role', 'status');

  if (options.preview) {
    const ratio = Math.min(PREVIEW_MAX_WIDTH / options.preview.width, PREVIEW_MAX_HEIGHT / options.preview.height, 1);
    const width = Math.max(1, Math.round(options.preview.width * ratio));
    const height = Math.max(1, Math.round(options.preview.height * ratio));
    const canvas = el('canvas');
    canvas.width = width * 2;
    canvas.height = height * 2;
    canvas.style.setProperty('width', `${width}px`);
    canvas.style.setProperty('height', `${height}px`);
    canvas.getContext('2d')?.drawImage(options.preview, 0, 0, canvas.width, canvas.height);
    toast.append(canvas);
  }

  const body = el('div', 'body');
  body.append(el('div', 'text', options.text));
  if (options.detail) body.append(el('div', 'detail', options.detail));
  toast.append(body);

  let timer = 0;
  const dismiss = () => {
    clearTimeout(timer);
    host.remove();
    if (dismissCurrent === dismiss) dismissCurrent = null;
  };
  const arm = () => {
    clearTimeout(timer);
    timer = window.setTimeout(dismiss, options.durationMs ?? (options.actions?.length ? 6000 : 2200));
  };

  for (const action of options.actions ?? []) {
    const button = el('button', undefined, action.label);
    button.addEventListener('click', () => {
      dismiss();
      action.onClick();
    });
    toast.append(button);
  }

  // Keep the toast up while the pointer rests on it.
  toast.addEventListener('mouseenter', () => clearTimeout(timer));
  toast.addEventListener('mouseleave', arm);

  root.append(toast);
  document.documentElement.append(host);
  requestAnimationFrame(() => toast.classList.add('shown'));
  dismissCurrent = dismiss;
  arm();
}

export function dismissToast(): void {
  dismissCurrent?.();
}
