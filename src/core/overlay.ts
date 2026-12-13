/**
 * 全屏浮层 / 图片灯箱检测。
 *
 * 供 Timeline、美化入口等模块共用：宿主打开大图、设置弹窗或原生全屏时，
 * 这些模块应暂停注入或让出点击区域。实现只读 DOM，不修改任何节点。
 */

const DIALOG_SELECTOR =
  '[role="dialog"], [aria-modal="true"], dialog[open], [data-state="open"][role="dialog"]';

/** 脚本自身的宿主容器，永远不视为阻塞浮层。 */
const OWN_SELECTOR = '#mcb-root, #mcb-native-embed';

/** 候选浮层至少要覆盖视口 60% 的面积。 */
const MIN_VIEWPORT_COVERAGE = 0.6;

/** 无 role 的灯箱：作为 body 直接子节点且宽高都覆盖视口 75% 以上。 */
const FULLSCREEN_COVERAGE = 0.75;

interface Viewport {
  width: number;
  height: number;
}

function viewportOf(doc: Document): Viewport {
  const win = doc.defaultView;
  const root = doc.documentElement;
  const width = Number(win?.innerWidth) || Number(root?.clientWidth) || 0;
  const height = Number(win?.innerHeight) || Number(root?.clientHeight) || 0;
  return { width, height };
}

function rectOf(el: Element): { width: number; height: number } | null {
  if (typeof el.getBoundingClientRect !== 'function') return null;
  try {
    const rect = el.getBoundingClientRect();
    if (!rect) return null;
    const width = Number(rect.width);
    const height = Number(rect.height);
    return {
      width: Number.isFinite(width) ? width : 0,
      height: Number.isFinite(height) ? height : 0,
    };
  } catch {
    return null;
  }
}

function styleOf(el: Element): CSSStyleDeclaration | null {
  const win = el.ownerDocument?.defaultView;
  if (!win || typeof win.getComputedStyle !== 'function') return null;
  try {
    return win.getComputedStyle(el);
  } catch {
    return null;
  }
}

function isOwnOverlay(el: Element): boolean {
  try {
    return typeof el.closest === 'function' && !!el.closest(OWN_SELECTOR);
  } catch {
    return false;
  }
}

function isHidden(el: Element): boolean {
  // hidden / aria-hidden 会沿祖先链生效，closest 同时覆盖元素自身。
  try {
    if (typeof el.closest === 'function' && el.closest('[hidden], [aria-hidden="true"]')) {
      return true;
    }
  } catch {
    /* 选择器不受支持时继续看计算样式 */
  }
  const cs = styleOf(el);
  if (!cs) return false;
  if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') {
    return true;
  }
  const opacity = parseFloat(cs.opacity || '1');
  return Number.isFinite(opacity) && opacity <= 0;
}

function areaOf(el: Element): number {
  const rect = rectOf(el);
  if (!rect || rect.width <= 0 || rect.height <= 0) return 0;
  return rect.width * rect.height;
}

/** 无 role 的图片灯箱常是铺满视口的 fixed 层，只能按尺寸识别。 */
function isFullBleedFixed(el: Element, viewport: Viewport): boolean {
  if (viewport.width <= 0 || viewport.height <= 0) return false;
  const cs = styleOf(el);
  if (!cs || cs.position !== 'fixed') return false;
  const rect = rectOf(el);
  if (!rect) return false;
  return (
    rect.width >= viewport.width * FULLSCREEN_COVERAGE &&
    rect.height >= viewport.height * FULLSCREEN_COVERAGE
  );
}

function collectCandidates(doc: Document, viewport: Viewport): Element[] {
  const found: Element[] = [];
  const seen = new Set<Element>();
  const add = (el: Element): void => {
    if (seen.has(el)) return;
    seen.add(el);
    found.push(el);
  };

  try {
    for (const el of doc.querySelectorAll(DIALOG_SELECTOR)) add(el);
  } catch {
    /* 选择器不受支持时退化为只扫描 body 子节点 */
  }

  const body = doc.body;
  if (body && body.children) {
    for (const el of Array.from(body.children)) {
      if (isFullBleedFixed(el, viewport)) add(el);
    }
  }
  return found;
}

/**
 * 返回当前文档中最可能阻塞交互的浮层（取面积最大者），没有则返回 null。
 */
export function findBlockingOverlay(doc: Document = document): Element | null {
  if (!doc) return null;

  // 原生全屏优先；脚本自己的设置容器处于全屏时不算阻塞。
  try {
    const fullscreen = doc.fullscreenElement;
    if (fullscreen && typeof fullscreen.closest === 'function' && !fullscreen.closest('#mcb-root')) {
      return fullscreen;
    }
  } catch {
    /* 全屏 API 不可用时继续扫描普通浮层 */
  }

  const viewport = viewportOf(doc);
  const viewportArea = viewport.width * viewport.height;
  let best: Element | null = null;
  let bestArea = 0;

  for (const el of collectCandidates(doc, viewport)) {
    if (isOwnOverlay(el) || isHidden(el)) continue;
    const area = areaOf(el);
    if (area <= 0) continue;
    if (viewportArea > 0 && area < viewportArea * MIN_VIEWPORT_COVERAGE) continue;
    if (area > bestArea) {
      best = el;
      bestArea = area;
    }
  }
  return best;
}

export function isBlockingOverlayOpen(doc: Document = document): boolean {
  return findBlockingOverlay(doc) !== null;
}

/**
 * 判断元素中心点是否被其他元素遮挡。
 * 无法测量（未布局、无 elementsFromPoint）时返回 false，避免误伤宿主界面。
 */
export function isElementOccluded(el: Element, doc: Document = document): boolean {
  if (!el || !doc || typeof doc.elementsFromPoint !== 'function') return false;

  let rect: DOMRect;
  try {
    if (typeof el.getBoundingClientRect !== 'function') return false;
    rect = el.getBoundingClientRect();
  } catch {
    return false;
  }

  const width = Number(rect?.width);
  const height = Number(rect?.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return false;
  }
  const x = Number(rect.left) + width / 2;
  const y = Number(rect.top) + height / 2;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;

  let stack: Element[] | null;
  try {
    stack = doc.elementsFromPoint(x, y);
  } catch {
    return false;
  }
  if (!stack || !stack.length) return false;

  const top = stack[0];
  if (!top) return false;
  try {
    if (
      top === el ||
      (typeof top.contains === 'function' && top.contains(el)) ||
      (typeof el.contains === 'function' && el.contains(top))
    ) {
      return false;
    }
  } catch {
    // 无法判断包含关系时保守地认为未遮挡。
    return false;
  }
  return true;
}
