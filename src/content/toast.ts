import { createLayer, el } from './ui';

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
    position: relative; overflow: hidden;
    pointer-events: auto;
    display: flex; align-items: center; gap: 12px;
    max-width: min(520px, calc(100vw - 32px));
    padding-block: 10px; padding-inline: 14px 10px;
    border: 1px solid var(--pop-line);
    border-radius: var(--r-pop);
    background: var(--glass);
    box-shadow: var(--lift-shadow);
    backdrop-filter: blur(var(--glass-blur)) saturate(160%);
    color: var(--text);
    font: 500 13px/1.4 var(--font-sans);
    animation: toastIn var(--dur-slow) var(--ease-std) both;
  }
  /* Leaving is quicker than arriving. */
  .toast.closing { pointer-events: none; animation: toastOut var(--dur-exit) var(--ease-exit) both; }
  @keyframes toastIn { from { opacity: 0; transform: translateY(12px) scale(.98); } }
  @keyframes toastOut { to { opacity: 0; transform: translateY(8px); } }

  canvas { flex: none; border-radius: var(--r-key); background: var(--plate); box-shadow: 0 0 0 1px var(--pop-line); }
  .body { flex: 1; min-width: 0; }
  .text { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .detail { color: var(--text-2); font-size: 12px; font-weight: 400; font-variant-numeric: tabular-nums; }

  button {
    all: unset; box-sizing: border-box; flex: none; cursor: pointer;
    display: inline-flex; align-items: center;
    min-height: 30px; padding: 0 12px;
    border-radius: var(--r-sm);
    background: var(--accent-soft); color: var(--accent);
    font: 600 12px/1 var(--font-sans);
    transition: background-color var(--dur-fast) var(--ease-std), transform var(--dur-press) var(--ease-std);
  }
  button:hover { background: var(--accent-soft-hover); }
  button:active { transform: scale(.98); }
  button:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }

  /* Time left. Stops with the timer while the pointer rests on the toast. */
  .progress {
    position: absolute; inset-inline: 0; inset-block-end: 0; height: 2px;
    background: currentColor; opacity: .3;
    transform-origin: 0 50%;
    animation: toastLife var(--life) linear both;
  }
  .toast.paused .progress { animation-play-state: paused; }
  @keyframes toastLife { to { transform: scaleX(0); } }
  @media (prefers-reduced-motion: reduce) { .progress { display: none; } }
`;

const PREVIEW_MAX_WIDTH = 96;
const PREVIEW_MAX_HEIGHT = 56;
/** Upper bound for the exit animation (--dur-exit), in case its end event never arrives. */
const EXIT_FALLBACK_MS = 200;

/** Takes the current toast off the page at once. */
let removeCurrent: (() => void) | null = null;

export function showToast(options: ToastOptions): void {
  removeCurrent?.();

  const { host, root } = createLayer('toast', CSS);
  host.style.setProperty('left', '0');
  host.style.setProperty('right', '0');
  host.style.setProperty('bottom', '24px');
  host.style.setProperty('display', 'flex');
  host.style.setProperty('justify-content', 'center');
  host.style.setProperty('pointer-events', 'none');

  const life = options.durationMs ?? (options.actions?.length ? 6000 : 2200);
  const toast = el('div', 'toast');
  toast.setAttribute('role', 'status');
  toast.style.setProperty('--life', `${life}ms`);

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

  let lifeTimer = 0;
  let exitTimer = 0;
  let remaining = life;
  let runningSince = 0;
  let closing = false;

  const remove = () => {
    clearTimeout(lifeTimer);
    clearTimeout(exitTimer);
    host.remove();
    if (removeCurrent === remove) removeCurrent = null;
  };
  /** Plays the exit, then removes. */
  const close = () => {
    if (closing) return;
    closing = true;
    clearTimeout(lifeTimer);
    toast.classList.add('closing');
    exitTimer = window.setTimeout(remove, EXIT_FALLBACK_MS);
  };
  const run = () => {
    if (closing) return;
    runningSince = performance.now();
    toast.classList.remove('paused');
    lifeTimer = window.setTimeout(close, remaining);
  };
  const pause = () => {
    if (closing) return;
    clearTimeout(lifeTimer);
    remaining = Math.max(0, remaining - (performance.now() - runningSince));
    toast.classList.add('paused');
  };

  for (const action of options.actions ?? []) {
    const button = el('button', undefined, action.label);
    button.addEventListener('click', () => {
      close();
      action.onClick();
    });
    toast.append(button);
  }
  toast.append(el('div', 'progress'));

  toast.addEventListener('animationend', (e) => {
    if (e.animationName === 'toastOut') remove();
  });
  // Keep the toast up while the pointer rests on it.
  toast.addEventListener('mouseenter', pause);
  toast.addEventListener('mouseleave', run);

  root.append(toast);
  document.documentElement.append(host);
  removeCurrent = remove;
  run();
}

/** Removes the toast without an exit animation, so it cannot end up in a capture. */
export function dismissToast(): void {
  removeCurrent?.();
}
