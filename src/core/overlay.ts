/**
 * 全屏浮层 / 图片灯箱检测（只读 DOM，不修改任何节点）。
 */
const DIALOG_SELECTOR = '[role="dialog"], [aria-modal="true"], dialog[open]';
const OWN_SELECTOR = '#mcb-root, #mcb-native-embed';
const APP_SHELL_SELECTOR = 'main, #__next, #root, #app, [data-hatch-full-page-shell]';
const PORTAL_SELECTOR = '[data-radix-portal], [data-floating-ui-portal], [data-portal], [id*="portal" i]';
const MIN_VIEWPORT_COVERAGE = 0.6;
const FULLSCREEN_COVERAGE = 0.75;

const safe = <T>(fn: () => T, fallback: T): T => { try { return fn(); } catch { return fallback; } };

const rectOf = (el: Element) => safe(() => el.getBoundingClientRect(), null);
const styleOf = (el: Element) => safe(() => el.ownerDocument.defaultView?.getComputedStyle(el), null);

const isOwn = (el: Element): boolean => safe(() => !!el.closest?.(OWN_SELECTOR), false);

function isHidden(el: Element): boolean {
  if (safe(() => !!el.closest?.('[hidden], [aria-hidden="true"]'), false)) return true;
  const cs = styleOf(el);
  if (!cs) return false;
  if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return true;
  const op = parseFloat(cs.opacity || '1');
  return Number.isFinite(op) && op <= 0;
}

function isFullBleedFixed(el: Element, vw: number, vh: number): boolean {
  if (styleOf(el)?.position !== 'fixed') return false;
  const r = rectOf(el);
  return !!r && r.width >= vw * FULLSCREEN_COVERAGE && r.height >= vh * FULLSCREEN_COVERAGE;
}

function collectPortals(root: Element, vw: number, vh: number, found: Set<Element>, depth = 0): void {
  if (isOwn(root)) return;
  if (depth === 0) {
    const isShell = safe(() => root.matches(APP_SHELL_SELECTOR) || !!root.querySelector('#hatch-chat-scroll, [data-hatch-full-page-shell]'), false);
    if (isShell && !safe(() => root.matches(PORTAL_SELECTOR), false)) return;
  }
  if (isFullBleedFixed(root, vw, vh)) { found.add(root); return; }
  if (depth >= 2) return;
  for (let i = 0; i < root.children.length && i < 16; i++) collectPortals(root.children[i], vw, vh, found, depth + 1);
}

export function findBlockingOverlay(doc: Document = document): Element | null {
  if (!doc) return null;
  const fs = safe(() => doc.fullscreenElement, null);
  if (fs && !isOwn(fs)) return fs;

  const vw = doc.defaultView?.innerWidth ?? doc.documentElement.clientWidth;
  const vh = doc.defaultView?.innerHeight ?? doc.documentElement.clientHeight;
  const viewportArea = vw * vh;
  if (viewportArea <= 0) return null;

  const found = new Set<Element>(safe<Iterable<Element>>(() => doc.querySelectorAll(DIALOG_SELECTOR), []));
  for (const el of doc.body?.children ?? []) collectPortals(el, vw, vh, found);

  let best: Element | null = null, bestArea = 0;
  for (const el of found) {
    if (isOwn(el) || isHidden(el)) continue;
    const r = rectOf(el);
    if (!r || !Number.isFinite(r.width * r.height)) continue;
    const area = Math.max(0, Math.min(vw, r.right) - Math.max(0, r.left)) * Math.max(0, Math.min(vh, r.bottom) - Math.max(0, r.top));
    if (area >= viewportArea * MIN_VIEWPORT_COVERAGE && area > bestArea) { best = el; bestArea = area; }
  }
  return best;
}

export const isBlockingOverlayOpen = (doc: Document = document): boolean => findBlockingOverlay(doc) !== null;

export function isElementOccluded(el: Element, doc: Document = document): boolean {
  if (!el || !doc || typeof doc.elementsFromPoint !== 'function') return false;
  const r = rectOf(el);
  if (!r || r.width <= 0 || r.height <= 0) return false;
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const top = safe(() => doc.elementsFromPoint(x, y)?.[0], null);
  if (!top) return false;
  return !safe(() => top === el || !!top.contains?.(el) || !!el.contains?.(top), true);
}
