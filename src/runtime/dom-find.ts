import { EDITOR, OWN, bounds } from '../core/dom';

export const DIALOG_OWN = `${OWN},[role="dialog"]`;
export interface PaneRect { left: number; top: number; width: number; height: number; right: number; bottom: number }
export const cleanText = (el: Element | null | undefined): string => (el?.textContent || '').replace(/\s+/g, ' ').trim();
export const px = (v: string): number => { const n = parseFloat(v); return Number.isFinite(n) ? n : NaN; };
export const hasRadius = (cs: CSSStyleDeclaration, min = 8) => px(cs.borderTopLeftRadius) >= min || px(cs.borderTopRightRadius) >= min || px(cs.borderBottomLeftRadius) >= min || px(cs.borderBottomRightRadius) >= min;
export function isVisible(el: Element | null | undefined): el is HTMLElement {
  if (!el || !(el instanceof Element)) return false;
  const r = bounds(el); // cheap geometry first: zero-size (incl. display:none) never pays for style
  if (r.width < 2 || r.height < 2) return false;
  const cs = getComputedStyle(el), op = parseFloat(cs.opacity || '1');
  return cs.display !== 'none' && cs.visibility !== 'hidden' && (!Number.isFinite(op) || op !== 0);
}

export function hasPaintedBgFromStyle(cs: CSSStyleDeclaration | null): boolean {
  if (!cs) return false;
  if (cs.backgroundImage && cs.backgroundImage !== 'none') return true;
  const bg = (cs.backgroundColor || '').trim();
  if (!bg || bg === 'transparent') return false;
  const rgba = bg.match(/^rgba\(([^)]+)\)$/);
  if (rgba) { const p = rgba[1].split(',').map(parseFloat); return (p.length === 4 ? p[3] : 1) >= 0.04; }
  const slash = bg.match(/\/\s*([\d.]+)(%?)\s*\)$/);
  return slash ? parseFloat(slash[1]) / (slash[2] === '%' ? 100 : 1) >= 0.04 : true;
}

export const findMessageLog = () => document.querySelector<HTMLElement>('[role="log"]');
export const chatScope = () => document.getElementById('hatch-chat-scroll') || findMessageLog();

let composerCache: HTMLElement | null = null;
/** Cached across scroll/bg passes; invalidated when disconnected/hidden, or forced on layout/route. */
export function findComposer(force = false): HTMLElement | null {
  if (!force && composerCache?.isConnected && !composerCache.closest(`${OWN},[data-mcb-md]`) && isVisible(composerCache)) return composerCache;
  const cands = [...document.querySelectorAll<HTMLElement>(EDITOR)].filter((e) => !e.matches('.max-w-none') && !e.closest(`${OWN},[data-mcb-md]`) && isVisible(e));
  if (!cands.length) return composerCache = null;
  const sc = (r: DOMRect) => (r.top > innerHeight * 0.45 ? 10000 : 0) + r.width;
  return composerCache = cands.sort((a, b) => sc(bounds(b)) - sc(bounds(a)))[0];
}

export function findScrollContainer(): HTMLElement | null {
  const exact = document.getElementById('hatch-chat-scroll');
  if (exact) return exact;
  for (let c = findMessageLog(); c && c !== document.body; c = c.parentElement) if (/(auto|scroll)/.test(getComputedStyle(c).overflowY) && isVisible(c)) return c;
  let best: HTMLElement | null = null, bestA = 0;
  for (const el of document.querySelectorAll<HTMLElement>('main,section,div')) {
    const r = bounds(el);
    if (!el.closest(OWN) && /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 40 && r.width >= 420 && r.height >= 300 && r.width * r.height > bestA) { bestA = r.width * r.height; best = el; }
  }
  return best;
}

export function findChatPane(scrollEl: HTMLElement | null): { el: HTMLElement | null; rect: PaneRect } {
  let el: HTMLElement | null = scrollEl && isVisible(scrollEl) ? scrollEl : null;
  const scrollW = el ? bounds(el).width : 0;
  const mainEl = document.querySelector<HTMLElement>('main');
  if (mainEl && isVisible(mainEl) && !mainEl.closest(DIALOG_OWN) && !mainEl.querySelector('aside,[data-mcb-md]')) {
    const mr = bounds(mainEl);
    if (mr.width >= 300 && mr.height >= 240 && (!el || (mr.width > scrollW + 8 && mr.width <= scrollW + 140))) el = mainEl;
  }
  if (!el) {
    const anchor = document.querySelector<HTMLElement>('[data-hatch-chat-column]') || findMessageLog() || findComposer();
    for (let c = anchor?.parentElement ?? null, d = 0; c && c !== document.body && d < 12; c = c.parentElement, d++) {
      if (c.closest(DIALOG_OWN)) break;
      const r = bounds(c);
      if (r.width >= 360 && r.height >= 260 && !c.querySelector('aside,[data-mcb-md]')) el = c;
    }
  } else if (el === scrollEl) {
    const frame = scrollEl!.closest<HTMLElement>('[data-hatch-pane-frame],[data-hatch-chat-content]');
    if (frame && isVisible(frame) && !frame.closest(DIALOG_OWN) && !frame.querySelector('aside,[data-mcb-md]')) {
      const fr = bounds(frame);
      if (fr.width >= 200 && fr.height >= 160 && (!scrollW || fr.width <= scrollW + 140)) el = frame;
    }
  }
  if (el) {
    const r = bounds(el);
    if (r.width >= 200 && r.height >= 160) return { el, rect: { left: Math.max(0, r.left), top: Math.max(0, r.top), width: r.width, height: r.height, right: r.right, bottom: r.bottom } };
  }
  let left = 0;
  for (const s of document.querySelectorAll('aside,nav')) {
    if (s.closest(DIALOG_OWN) || !isVisible(s)) continue;
    const r = bounds(s);
    if (r.left <= 24 && r.width >= 100 && r.width <= 460 && r.height >= innerHeight * 0.5) left = Math.max(left, Math.round(r.right));
  }
  return { el: null, rect: { left, top: 0, width: Math.max(200, innerWidth - left), height: innerHeight, right: innerWidth, bottom: innerHeight } };
}

export function findComposerCard(composer: HTMLElement, paneW: number): HTMLElement | null {
  const scan = (minR: number, maxH: number, inc: boolean, maxW?: number) => {
    for (let c = composer.parentElement, d = 0; c && c !== document.body && d < 10; c = c.parentElement, d++) {
      if (c.closest(DIALOG_OWN)) break;
      const r = bounds(c), cs = getComputedStyle(c);
      if (hasRadius(cs, minR) && (hasPaintedBgFromStyle(cs) || px(cs.borderTopWidth) > 0) && r.height > 0 && (inc ? r.height <= maxH : r.height < maxH) && (!maxW || r.width <= maxW)) return c;
    }
    return null;
  };
  return scan(12, 220, true) || scan(8, 420, false, paneW + 4);
}

const ROW_CAND = 'blockquote,button,img,video,canvas,pre,table,[data-message-role],div[class*="rounded"],div[class*="bg-"],div[class*="bubble"],section[class*="rounded"],article[class*="rounded"]';
export const OWN_GEN = '[data-mcb-gen],.mcb-callout-title,[data-mcb-callout-src],[data-mcb-mark-delim]';
/** Streaming prescreen: a row is dirty only when the batch can change its marking — Callout /
 * highlight text, a new surface or action-bar candidate, a removal, or no inner surface yet.
 * Plain token appends into an already-surfaced row skip surfaces/actions/Phycat entirely.
 * `phy` marks batches that can change Phycat (Callout/highlight) content. */
export function prescreenRow(row: HTMLElement, t: Element, m: MutationRecord, bubbles: boolean, hasInner: (row: HTMLElement) => boolean): { dirty: boolean; phy: boolean } {
  if (m.type === 'characterData') {
    const text = m.target.nodeValue || ''; // cheapest test first, surface existence last
    if (text.includes('==') || text.includes('[!')) return { dirty: true, phy: true };
    if (t.closest('blockquote:not(.mcb-callout)')) return { dirty: true, phy: true };
    return { dirty: bubbles && !hasInner(row), phy: false };
  }
  let phy = !!t.closest('blockquote:not(.mcb-callout)');
  for (const n of m.removedNodes) {
    if (n instanceof Element && !n.matches(OWN_GEN)) return { dirty: true, phy: phy || n.matches('blockquote') || !!n.querySelector('blockquote,mark.mcb-phycat-mark') };
    if (n.nodeType === 3 && /==|\[!/.test(n.nodeValue || '')) return { dirty: true, phy: true };
  }
  for (const n of m.addedNodes) {
    if (n.nodeType === 3) { if (/==|\[!/.test(n.nodeValue || '')) return { dirty: true, phy: true }; continue; }
    if (!(n instanceof Element) || n.matches(OWN_GEN)) continue;
    const text = n.textContent || '';
    if (text.includes('==') || text.includes('[!')) return { dirty: true, phy: true };
    if (n.matches(ROW_CAND) || n.querySelector(ROW_CAND)) return { dirty: true, phy: phy || n.matches('blockquote') || !!n.querySelector('blockquote') };
    if (n.hasAttribute('style') && /^(?:DIV|SECTION|ARTICLE)$/.test(n.tagName)) return { dirty: true, phy };
  }
  if (phy) return { dirty: true, phy };
  return { dirty: bubbles && !hasInner(row), phy: false }; // only an unsurfaced row can gain its first surface
}
