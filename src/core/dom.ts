/** Create one owned style node; each feature controls its own lifetime. */
export function mountStyle(id: string, css = ''): HTMLStyleElement {
  const sheet = document.createElement('style');
  sheet.id = id; sheet.dataset.mcbGen = '1'; sheet.textContent = css;
  return (document.head || document.documentElement).appendChild(sheet);
}
export const bounds = (el: Element) => el.getBoundingClientRect();
export const ROW = '[data-message-item],[data-message-role]';
export const EDITOR = 'textarea,[contenteditable="true"],[role="textbox"]';

// String tokens map directly to CSS variables (aiBackdropTouch → --mcb-ai-backdrop-touch).
export function setVars(el: HTMLElement, tokens: Record<string, string | number | boolean>, prefix = '--mcb-') {
  for (const [key, value] of Object.entries(tokens)) {
    if (typeof value !== 'string') continue;
    const name = prefix + key.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
    if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value);
  }
}

export function watchViewport(onChange: () => void, signal: AbortSignal) {
  for (const event of ['resize', 'scroll']) window.visualViewport?.addEventListener(event, onChange, { signal, passive: true });
}
export const queryIn = (root: ParentNode) => <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;

/** Bound loading detection to the head and tail of either scroll direction. */
export function loadingRows(kids: HTMLCollection) {
  const slice = (start: number, end?: number): Element[] => Array.prototype.slice.call(kids, start, end);
  const edge = new Set<Element>();
  for (const item of [...slice(0, 4), ...slice(-8)]) {
    const nested = item.matches(ROW) ? [] : item.querySelectorAll('[data-message-item]');
    if (nested.length) for (const row of [...nested].slice(-8)) edge.add(row); else edge.add(item);
  }
  return edge;
}
