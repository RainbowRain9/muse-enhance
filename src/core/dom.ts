export function mountStyle(id: string, css = ''): HTMLStyleElement {
  const sheet = document.createElement('style');
  sheet.id = id; sheet.dataset.mcbGen = '1'; sheet.textContent = css;
  return (document.head || document.documentElement).appendChild(sheet);
}
export const bounds = (el: Element) => el.getBoundingClientRect();
export const OWN = '#mcb-root,#mcb-bg-layer,#mcb-native-embed';
export const ROW = '[data-message-item],[data-message-role]';
export const EDITOR = 'textarea,[contenteditable="true"],[role="textbox"]';

export function syncAttrSet(prev: Set<Element>, next: Set<Element>, attr: string, value = '1'): void {
  for (const el of prev) if (!next.has(el)) el.removeAttribute(attr);
  for (const el of next) if (el.getAttribute(attr) !== value) el.setAttribute(attr, value);
  prev.clear();
  for (const el of next) prev.add(el);
}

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

export function loadingRows(kids: HTMLCollection) {
  const slice = (start: number, end?: number): Element[] => Array.prototype.slice.call(kids, start, end);
  const edge = new Set<Element>();
  for (const item of [...slice(0, 4), ...slice(-8)]) {
    const nested = item.matches(ROW) ? [] : item.querySelectorAll('[data-message-item]');
    if (nested.length) for (const row of [...nested].slice(-8)) edge.add(row); else edge.add(item);
  }
  return edge;
}
