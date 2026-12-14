// Shared test fixtures (v0.21 dedupe): element rect mocking was copy-pasted across files.
export const rect = (el: Element, x: number, y: number, w: number, h: number): void => {
  Object.defineProperty(el, 'getBoundingClientRect', { configurable: true, value: () => new DOMRect(x, y, w, h) });
};
