// Where an element is actually visible, as opposed to where its layout box is.

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The parent in the rendered tree: through slots, and out of shadow roots to their host. */
function renderedParent(node: Element): Element | null {
  if (node.assignedSlot) return node.assignedSlot;
  if (node.parentElement) return node.parentElement;
  const root = node.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
}

/** Whether fixed descendants are positioned against this element instead of the viewport. */
function containsFixed(style: CSSStyleDeclaration): boolean {
  return (
    style.transform !== 'none' ||
    style.translate !== 'none' ||
    style.scale !== 'none' ||
    style.rotate !== 'none' ||
    style.perspective !== 'none' ||
    style.filter !== 'none' ||
    (style.backdropFilter || 'none') !== 'none' ||
    /paint|layout|strict|content/.test(style.contain) ||
    /transform|translate|scale|rotate|perspective|filter/.test(style.willChange)
  );
}

/**
 * The element's viewport rectangle, cropped to every ancestor that scrolls or hides its overflow.
 * It is not cropped to the viewport. Width and height are 0 when nothing of it shows.
 */
export function clippedBox(element: Element): Box {
  let { left, top, right, bottom } = element.getBoundingClientRect();
  let position = getComputedStyle(element).position;

  for (let node = renderedParent(element); node; node = renderedParent(node)) {
    // Overflow on the page's own root elements belongs to the viewport.
    if (node === document.body || node === document.documentElement) break;
    const style = getComputedStyle(node);
    if (style.display === 'contents') continue;
    // An absolute or fixed box escapes every ancestor below its containing block.
    if (position === 'fixed' && !containsFixed(style)) continue;
    if (position === 'absolute' && style.position === 'static' && !containsFixed(style)) continue;
    position = style.position;
    if (style.display === 'inline') continue;

    const clipsX = style.overflowX !== 'visible';
    const clipsY = style.overflowY !== 'visible';
    if (!clipsX && !clipsY) continue;
    const outer = node.getBoundingClientRect();
    // The padding box without scrollbars, scaled in case the ancestor is transformed.
    const scaleX = node instanceof HTMLElement && node.offsetWidth ? outer.width / node.offsetWidth : 1;
    const scaleY = node instanceof HTMLElement && node.offsetHeight ? outer.height / node.offsetHeight : 1;
    if (clipsX) {
      const start = outer.left + node.clientLeft * scaleX;
      left = Math.max(left, start);
      right = Math.min(right, start + node.clientWidth * scaleX);
    }
    if (clipsY) {
      const start = outer.top + node.clientTop * scaleY;
      top = Math.max(top, start);
      bottom = Math.min(bottom, start + node.clientHeight * scaleY);
    }
  }
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}
