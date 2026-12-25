// Shared plumbing for the bits of UI Saturno draws into pages.
// Everything lives in a shadow root and is styled through a constructed stylesheet, so page
// CSS cannot reach it and strict page CSPs (inline style, Trusted Types) do not block it.
// The root is open so the end-to-end tests can click the toast buttons.

const TOP_LAYER = '2147483647';

export function createLayer(name: string, css: string): { host: HTMLElement; root: ShadowRoot } {
  const host = document.createElement('div');
  host.setAttribute('data-saturno', name);
  host.style.setProperty('all', 'initial');
  host.style.setProperty('position', 'fixed');
  host.style.setProperty('z-index', TOP_LAYER);
  const root = host.attachShadow({ mode: 'open' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  root.adoptedStyleSheets = [sheet];
  return { host, root };
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/** Waits until the next frames have been painted, plus `extraMs` for late layout. */
export function settle(extraMs = 60): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, extraMs)));
  });
}

export const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
