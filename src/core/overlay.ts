import { bounds, DIALOG, OWN } from './dom';
const SHELL = 'main,#__next,#root,#app,[data-hatch-full-page-shell]';
const PORTAL = '[data-radix-portal],[data-floating-ui-portal],[data-portal],[id*="portal" i]';
const safe = <T>(fn: () => T, fallback: T): T => { try { return fn(); } catch { return fallback; } };
const rectOf = (el: Element) => safe(() => bounds(el), null);
const styleOf = (el: Element) => safe(() => el.ownerDocument.defaultView?.getComputedStyle(el), null);
const isOwn = (el: Element) => safe(() => !!el.closest?.(OWN), false);

function isHidden(el: Element): boolean {
  if (safe(() => !!el.closest?.('[hidden],[aria-hidden="true"]'), false)) return true;
  const cs = styleOf(el), op = cs ? parseFloat(cs.opacity || '1') : 1;
  return !!cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse' || (Number.isFinite(op) && op <= 0));
}

function collectPortals(root: Element, vw: number, vh: number, found: Set<Element>, depth = 0): void {
  if (isOwn(root)) return;
  if (!depth && safe(() => (root.matches(SHELL) || !!root.querySelector('#hatch-chat-scroll,[data-hatch-full-page-shell]')) && !root.matches(PORTAL), false)) return;
  const r = styleOf(root)?.position === 'fixed' ? rectOf(root) : null;
  if (r && r.width >= vw * 0.75 && r.height >= vh * 0.75) { found.add(root); return; }
  if (depth < 2) for (let i = 0; i < root.children.length && i < 16; i++) collectPortals(root.children[i], vw, vh, found, depth + 1);
}

export function findBlockingOverlay(doc: Document = document, ratio = 0.6): Element | null {
  if (!doc) return null;
  const fs = safe(() => doc.fullscreenElement, null);
  if (fs && !isOwn(fs)) return fs;
  const vw = doc.defaultView?.innerWidth ?? doc.documentElement.clientWidth, vh = doc.defaultView?.innerHeight ?? doc.documentElement.clientHeight, view = vw * vh;
  if (view <= 0) return null;
  const found = new Set<Element>(safe<Iterable<Element>>(() => doc.querySelectorAll(DIALOG), []));
  for (const el of doc.body?.children ?? []) collectPortals(el, vw, vh, found);
  let best: Element | null = null, bestA = 0;
  for (const el of found) {
    if (isOwn(el) || isHidden(el)) continue;
    const r = rectOf(el);
    if (!r || !Number.isFinite(r.width * r.height)) continue;
    const area = Math.max(0, Math.min(vw, r.right) - Math.max(0, r.left)) * Math.max(0, Math.min(vh, r.bottom) - Math.max(0, r.top));
    if (area >= view * ratio && area > bestA) { best = el; bestA = area; }
  }
  return best;
}

export const isBlockingOverlayOpen = (doc: Document = document): boolean => findBlockingOverlay(doc) !== null;

export function isElementOccluded(el: Element, doc: Document = document): boolean {
  if (!el || !doc || typeof doc.elementsFromPoint !== 'function') return false;
  const r = rectOf(el);
  if (!r || r.width <= 0 || r.height <= 0) return false;
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const stack = Number.isFinite(x) && Number.isFinite(y) ? safe(() => doc.elementsFromPoint(x, y), null) : null;
  // 自家遮罩（设置弹窗的 backdrop、快捷入口胶囊）不算外部遮挡，否则打开设置后顶栏锚点会被误判而跳位。
  const top = stack ? [...stack].find((node) => !isOwn(node)) ?? null : null;
  return !!top && !safe(() => top === el || !!top.contains?.(el) || !!el.contains?.(top), true);
}

/** Visible host modal below the 60% blocking threshold: floating own UI must yield to it. */
export const hostModalOpen = (doc: Document = document): boolean => findBlockingOverlay(doc, 0.1) !== null;
