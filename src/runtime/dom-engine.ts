import { saveRuntimeHints } from '../core/storage';
import { clamp } from '../core/utils';
import type { ChatSnapshot, MuseConfig } from '../types/config';

const OWN = '#mcb-root,#mcb-bg-layer,#mcb-native-embed';
const MODAL = '[role="dialog"],[role="alertdialog"],[aria-modal="true"]';
const DIALOG_OWN = `${OWN},[role="dialog"]`;
const INTERACTIVE = 'button,input,textarea,select,a,img,video,canvas,iframe,[contenteditable="true"],[role="button"],[role="textbox"],[role="img"]';
const MEDIA_FORM = 'p,img,video,canvas,pre,table,blockquote,button,input,textarea,select,[contenteditable="true"],[role="button"],[role="textbox"]';
const BG_PROTECT = `${OWN},${MODAL},[role="menu"],[role="listbox"],[role="tooltip"],[data-radix-popper-content-wrapper],[data-radix-menu-content],[data-floating-ui-portal],[data-message-item],[data-message-role],[data-mcb-bg-card="1"],[data-mcb-bg-side="1"],pre,code,table,blockquote,button,a,input,textarea,select,img,video,canvas,svg,iframe,[role="button"],[role="switch"],[role="tab"]`;
const LOAD_EXCL = `${OWN},pre,code,table,blockquote,button,textarea,input,select,[contenteditable="true"],[role="button"],[role="textbox"],[data-mcb-code-toolbar],[data-mcb-actions]`;
const LOAD_TXT = /^[\s.·•…,，、。!?！？:：;；\-–—]*$/;
const LOAD_PHRASE = /^(?:loading|generating|thinking|working|please\s*wait|正在生成|正在思考|加载中|生成中|请稍候)[\s.…·•]*$/i;
const ACTION_RE = /react|reaction|reply|more|表情|回复|更多/i;
const ACTION_CONTENT = 'video,canvas,pre,table,blockquote,[data-message-role],[data-mcb-msg-surface],[data-mcb-native-bubble]';
const SURF_ATTRS = ['data-mcb-msg-surface', 'data-mcb-msg-pad', 'data-mcb-msg-inner-clear', 'data-mcb-native-bubble'] as const;
const ACT_ATTRS = ['data-mcb-actions', 'data-mcb-actions-mode', 'data-mcb-actions-parent', 'data-mcb-action-done'] as const;
const USER_SELS = [
  '[data-message-item][data-message-role="user"]', '[data-message-role="user"]', '[data-message-author-role="user"]',
  '[data-role="user"]', '[data-author="user"]', '[data-sender="user"]', '[data-testid*="user-message" i]',
  '[data-testid*="user_message" i]', '[class*="user-message" i]', '[class*="userMessage" i]',
  '[aria-label*="You said" i]', '[aria-label*="你的消息"]',
];

export interface PaneRect { left: number; top: number; width: number; height: number; right: number; bottom: number }
export const cleanText = (el: Element | null | undefined): string => (el?.textContent || '').replace(/\s+/g, ' ').trim();
export const px = (v: string): number => { const n = parseFloat(v); return Number.isFinite(n) ? n : NaN; };
const hasRadius = (cs: CSSStyleDeclaration, min = 8) => { const r = px(cs.borderTopLeftRadius); return Number.isFinite(r) && r >= min; };
const rmAttrs = (el: Element, attrs: readonly string[]) => { for (const a of attrs) el.removeAttribute(a); };

export function isVisible(el: Element | null | undefined): el is HTMLElement {
  if (!el || !(el instanceof Element)) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden') return false;
  const op = parseFloat(cs.opacity || '1');
  return !Number.isFinite(op) || op !== 0;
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

function syncAttrSet(prev: Set<Element>, next: Set<Element>, attr: string, value = '1'): void {
  for (const el of prev) if (!next.has(el)) el.removeAttribute(attr);
  for (const el of next) if (el.getAttribute(attr) !== value) el.setAttribute(attr, value);
  prev.clear();
  for (const el of next) prev.add(el);
}

export const findMessageLog = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('#hatch-chat-scroll [role="log"],[data-hatch-chat-column][role="log"],[role="log"]');

export function findComposer(): HTMLElement | null {
  const cands = [...document.querySelectorAll<HTMLElement>('textarea,[contenteditable="true"],[role="textbox"]')].filter((e) => !e.closest(OWN) && isVisible(e));
  if (!cands.length) return null;
  const sc = (r: DOMRect) => (r.top > innerHeight * 0.45 ? 10000 : 0) + r.width;
  return cands.sort((a, b) => sc(b.getBoundingClientRect()) - sc(a.getBoundingClientRect()))[0];
}

export function findScrollContainer(): HTMLElement | null {
  const exact = document.getElementById('hatch-chat-scroll');
  if (exact) return exact;
  for (let c = findMessageLog(); c && c !== document.body; c = c.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(c).overflowY) && isVisible(c)) return c;
  }
  let best: HTMLElement | null = null, bestA = 0;
  for (const el of document.querySelectorAll<HTMLElement>('main,section,div')) {
    if (el.closest(OWN) || !/(auto|scroll)/.test(getComputedStyle(el).overflowY) || el.scrollHeight <= el.clientHeight + 40) continue;
    const r = el.getBoundingClientRect();
    if (r.width >= 420 && r.height >= 300 && r.width * r.height > bestA) { bestA = r.width * r.height; best = el; }
  }
  return best;
}

export function findChatPane(scrollEl: HTMLElement | null): { el: HTMLElement | null; rect: PaneRect } {
  let el: HTMLElement | null = scrollEl && isVisible(scrollEl) ? scrollEl : null;
  const mainEl = document.querySelector<HTMLElement>('main');
  if (mainEl && isVisible(mainEl) && !mainEl.closest(DIALOG_OWN) && !mainEl.querySelector('aside')) {
    const mr = mainEl.getBoundingClientRect();
    if (mr.width >= 300 && mr.height >= 240 && (!el || mr.width > el.getBoundingClientRect().width + 8)) el = mainEl;
  }
  if (!el) {
    const anchor = document.querySelector<HTMLElement>('[data-hatch-chat-column]') || findMessageLog() || findComposer();
    for (let c = anchor?.parentElement ?? null, d = 0; c && c !== document.body && d < 12; c = c.parentElement, d++) {
      if (c.closest(DIALOG_OWN)) break;
      const r = c.getBoundingClientRect();
      if (r.width >= 360 && r.height >= 260 && !c.querySelector('aside')) el = c;
    }
  }
  if (el) {
    const r = el.getBoundingClientRect();
    if (r.width >= 200 && r.height >= 160) return { el, rect: { left: Math.max(0, r.left), top: Math.max(0, r.top), width: r.width, height: r.height, right: r.right, bottom: r.bottom } };
  }
  let left = 0;
  for (const s of document.querySelectorAll('aside,nav')) {
    if (s.closest(DIALOG_OWN) || !isVisible(s)) continue;
    const r = s.getBoundingClientRect();
    if (r.left <= 24 && r.width >= 100 && r.width <= 460 && r.height >= innerHeight * 0.5) left = Math.max(left, Math.round(r.right));
  }
  return { el: null, rect: { left, top: 0, width: Math.max(200, innerWidth - left), height: innerHeight, right: innerWidth, bottom: innerHeight } };
}

function findComposerCard(composer: HTMLElement, paneW: number): HTMLElement | null {
  const scan = (minR: number, maxH: number, inc: boolean, maxW?: number) => {
    for (let c = composer.parentElement, d = 0; c && c !== document.body && d < 10; c = c.parentElement, d++) {
      if (c.closest(DIALOG_OWN)) break;
      const r = c.getBoundingClientRect(), cs = getComputedStyle(c);
      if (hasRadius(cs, minR) && (hasPaintedBgFromStyle(cs) || px(cs.borderTopWidth) > 0) && r.height > 0 && (inc ? r.height <= maxH : r.height < maxH) && (!maxW || r.width <= maxW)) return c;
    }
    return null;
  };
  return scan(12, 220, true) || scan(8, 420, false, paneW + 4);
}

export class DomEngine {
  private readonly bg = { clear: new Set<Element>(), pseudo: new Set<Element>(), side: new Set<Element>(), card: new Set<Element>(), header: new Set<Element>(), dock: new Set<Element>() };
  private readonly loadingSet = new Set<Element>();
  private readonly scrollBtnSet = new Set<Element>();
  private observedScroll: HTMLElement | null = null;
  private readonly scrollRO: ResizeObserver | null;

  constructor(private readonly getCfg: () => MuseConfig) {
    this.scrollRO = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.updateAvailableWidth(this.observedScroll)) : null;
  }

  private lastBgLeft = -1;
  private lastBgWidth = -1;

  updateBgBounds(scrollEl: HTMLElement | null, knownRect?: PaneRect): void {
    const doc = document.documentElement;
    if (this.getCfg().bgScope === 'global') { doc.style.setProperty('--mcb-bg-left', '0px'); doc.style.setProperty('--mcb-bg-width', '100vw'); return; }
    const r = knownRect ?? findChatPane(scrollEl).rect;
    if (r.width >= 200) {
      const left = Math.max(0, Math.round(r.left)), width = Math.round(r.width);
      doc.style.setProperty('--mcb-bg-left', `${left}px`); doc.style.setProperty('--mcb-bg-width', `${width}px`);
      if (left !== this.lastBgLeft || width !== this.lastBgWidth) { this.lastBgLeft = left; this.lastBgWidth = width; saveRuntimeHints({ bgLeft: left, bgWidth: width }); }
    }
  }

  updateAvailableWidth(scrollEl: HTMLElement | null): void {
    if (!scrollEl) return;
    const w = scrollEl.clientWidth || Math.floor(scrollEl.getBoundingClientRect().width);
    if (w > 0) document.documentElement.style.setProperty('--mcb-available', `max(0px, calc(${w}px - var(--mcb-timeline-reserve, 36px)))`);
    this.updateBgBounds(scrollEl);
  }

  discoverAndWiden(): HTMLElement | null {
    const scrollEl = findScrollContainer();
    if (scrollEl) {
      this.updateAvailableWidth(scrollEl);
      if (this.scrollRO && this.observedScroll !== scrollEl) {
        if (this.observedScroll) this.scrollRO.unobserve(this.observedScroll);
        this.observedScroll = scrollEl; this.scrollRO.observe(scrollEl);
      }
    }
    const cols = document.querySelectorAll<HTMLElement>('[data-hatch-chat-column]');
    if (cols.length) {
      for (const el of cols) if (!el.dataset.mcbWide && !el.closest(OWN)) el.dataset.mcbWide = 'max';
      return findComposer();
    }
    const composer = findComposer();
    if (composer) {
      const mid = (r: DOMRect) => r.width >= 520 && r.width <= 1040 && Math.abs(r.left + r.width / 2 - innerWidth / 2) < innerWidth * 0.2;
      for (let d = 0, el: HTMLElement | null = composer; el && el !== document.body && d < 14; d++, el = el.parentElement) {
        if (el.closest(OWN) || el.dataset.mcbWide) continue;
        const cs = getComputedStyle(el), maxW = px(cs.maxWidth), r = el.getBoundingClientRect();
        if (Number.isFinite(maxW) && maxW >= 520 && maxW <= 1040 && mid(r)) el.dataset.mcbWide = 'max';
        else if (d >= 1 && r.width >= 560 && r.width <= 980 && mid(r) && el.parentElement && el.parentElement.getBoundingClientRect().width > r.width + 120 && cs.position !== 'fixed') el.dataset.mcbWide = 'width';
      }
    }
    return composer;
  }

  clearBgMarkers(): void {
    const empty = new Set<Element>();
    for (const [k, a] of [['clear', 'data-mcb-bg-clear'], ['pseudo', 'data-mcb-bg-clear-pseudo'], ['side', 'data-mcb-bg-side'], ['card', 'data-mcb-bg-card'], ['header', 'data-mcb-bg-header'], ['dock', 'data-mcb-composer-dock']] as const) {
      syncAttrSet(this.bg[k], empty, a);
    }
  }

  markBgContainers(includeRaycast = true): void {
    const cfg = this.getCfg();
    if (cfg.bgMode === 'off') { this.clearBgMarkers(); return; }
    const scrollEl = findScrollContainer(), pane = findChatPane(scrollEl), pr = pane.rect;
    this.updateBgBounds(scrollEl, pr);

    const n = { clear: new Set<Element>(), pseudo: new Set<Element>(), side: new Set<Element>(), card: new Set<Element>(), header: new Set<Element>(), dock: new Set<Element>() };
    const addClear = (el: Element | null) => {
      if (el && el !== document.body && el !== document.documentElement && el.id !== 'mcb-bg-layer' && !n.card.has(el) && !n.side.has(el) && !n.header.has(el) && !el.closest(`${OWN},${MODAL}`)) n.clear.add(el);
    };

    if (cfg.bgScope === 'global') {
      for (const s of document.querySelectorAll('aside,nav,[data-hatch-status-panel-surface]')) {
        if (s.closest(DIALOG_OWN) || !isVisible(s)) continue;
        const r = s.getBoundingClientRect();
        if (r.height >= 240 && r.width >= 48 && r.width <= 520) n.side.add(s);
      }
    }

    const composer = findComposer();
    const card = (composer ? findComposerCard(composer, pr.width) : null) ?? [...(pane.el?.parentElement || scrollEl?.parentElement || document).querySelectorAll<HTMLElement>('footer')].find((f) => {
      if (f.closest(DIALOG_OWN) || !isVisible(f)) return false;
      const r = f.getBoundingClientRect();
      return r.height > 0 && r.height <= 180 && r.left >= pr.left - 24 && r.right <= pr.right + 24 && r.bottom >= innerHeight - 80;
    }) ?? null;

    if (card) {
      n.card.add(card);
      for (let c = card.parentElement, d = 0; c && d < 16; c = c.parentElement, d++) {
        if (c.closest(DIALOG_OWN)) break;
        const anc = c.hasAttribute('data-hatch-chat-composer-anchor');
        if (!anc && (c === document.body || c === document.documentElement || c === pane.el || c.hasAttribute('data-hatch-chat-content'))) break;
        const cr = c.getBoundingClientRect();
        if (cr.width >= pr.width * 0.6 || cr.bottom >= innerHeight - 120) { n.dock.add(c); addClear(c); }
        if (anc) break;
      }
      for (const s of card.parentElement?.children ?? []) {
        if (s !== card && s.tagName === 'DIV' && !s.closest(DIALOG_OWN) && !n.card.has(s) && !n.side.has(s) && !n.header.has(s) && (getComputedStyle(s).pointerEvents === 'none' || (!s.querySelector(INTERACTIVE) && !cleanText(s)))) n.dock.add(s);
      }
    }

    for (const aff of document.querySelectorAll('[data-hatch-chat-scroll-affordance="true"]')) {
      if (aff.closest(DIALOG_OWN)) continue;
      n.dock.add(aff);
      for (const el of aff.querySelectorAll('div')) if (!n.card.has(el) && !el.querySelector(INTERACTIVE) && !cleanText(el) && (el.classList.contains('pointer-events-none') || getComputedStyle(el).pointerEvents === 'none')) n.dock.add(el);
    }
    for (const host of new Set([pane.el, scrollEl?.closest('[data-hatch-chat-content],[data-hatch-chat-composer-anchor],[data-hatch-pane-frame]'), scrollEl?.parentElement].filter(Boolean) as Element[])) {
      for (const el of host.querySelectorAll('div.pointer-events-none,div[style*="pointer-events"],div[style*="--hatch-panel-bg"]')) {
        if (n.dock.has(el) || n.card.has(el) || el.closest(`${DIALOG_OWN},[data-message-item],aside,nav`) || el.querySelector(INTERACTIVE) || cleanText(el)) continue;
        const st = el.getAttribute('style') || '';
        if (!el.classList.contains('pointer-events-none') && !st.includes('pointer-events: none') && getComputedStyle(el).pointerEvents !== 'none') continue;
        if (!st.includes('--hatch-panel-bg') && !hasPaintedBgFromStyle(getComputedStyle(el))) continue;
        const r = el.getBoundingClientRect();
        if (r.width >= Math.min(pr.width * 0.45, 280) && r.height > 0 && ((r.top <= pr.top + 80 && r.height <= 180) || (r.bottom >= pr.bottom - 200 && r.height <= 240))) n.dock.add(el);
      }
    }

    for (const sEl of new Set([scrollEl, pane.el].filter(Boolean) as Element[])) {
      addClear(sEl);
      for (let c = sEl.parentElement, d = 0; c && c !== document.body && d < 18 && !c.closest(DIALOG_OWN); c = c.parentElement, d++) addClear(c);
      for (const box of [sEl.parentElement, sEl.parentElement?.parentElement]) {
        if (!box || box === document.body || box === document.documentElement) continue;
        for (const sib of box.children) {
          if (sib === sEl || sib.contains(sEl) || sib.closest(`${DIALOG_OWN},aside,nav`) || !isVisible(sib)) continue;
          const r = sib.getBoundingClientRect();
          if (Math.abs(r.left - pr.left) >= 48 || Math.abs(r.width - pr.width) >= 80) continue;
          if (sib.classList.contains('pointer-events-none') || getComputedStyle(sib).pointerEvents === 'none') { if (!cleanText(sib) && !sib.querySelector('button,a,input,textarea')) n.dock.add(sib); }
          else if (r.top <= pr.top + 20 && r.height <= 96) n.header.add(sib);
          else if (r.bottom >= pr.bottom - 180) addClear(sib);
        }
      }
    }

    const sr = cfg.bgScope === 'global' ? { left: 0, top: 0, width: innerWidth, height: innerHeight } : pr;
    if (includeRaycast && typeof document.elementsFromPoint === 'function' && sr.width >= 120 && sr.height >= 120) {
      const seen = new Set<Element>();
      for (const xr of [0.1, 0.5, 0.9]) for (const yr of [0.08, 0.5, 0.94]) {
        for (const el of document.elementsFromPoint(clamp(Math.round(sr.left + sr.width * xr), 4, Math.max(4, innerWidth - 5)), clamp(Math.round(sr.top + sr.height * yr), 4, Math.max(4, innerHeight - 5)))) {
          if (el instanceof Element) seen.add(el);
        }
      }
      for (const el of seen) {
        if (el === document.body || el === document.documentElement || el.id === 'mcb-bg-layer' || el.closest(BG_PROTECT)) continue;
        const r = el.getBoundingClientRect();
        if ((cfg.bgScope !== 'global' && (el.closest('aside,nav') || r.right <= pr.left + 16)) || ((!(r.width >= Math.min(sr.width * 0.5, 380) && r.height >= 36) && !(r.height >= sr.height * 0.45 && r.width >= 240)) || (r.width < sr.width * 0.65 && r.height < 180))) continue;
        if (hasPaintedBgFromStyle(getComputedStyle(el))) {
          if (cfg.bgScope === 'global' && r.left <= 16 && r.width >= 140 && r.width <= 400 && r.height >= innerHeight * 0.65) n.side.add(el);
          else if (r.top <= sr.top + 16 && r.height <= 96 && r.width >= sr.width * 0.6 && !n.clear.has(el)) n.header.add(el);
          else addClear(el);
        }
        try { if (['::before', '::after'].some((p) => { const pcs = getComputedStyle(el, p); return pcs.content !== 'none' && pcs.display !== 'none' && hasPaintedBgFromStyle(pcs); })) n.pseudo.add(el); } catch {}
      }
    }
    syncAttrSet(this.bg.side, n.side, 'data-mcb-bg-side');
    syncAttrSet(this.bg.card, n.card, 'data-mcb-bg-card');
    syncAttrSet(this.bg.header, n.header, 'data-mcb-bg-header');
    syncAttrSet(this.bg.dock, n.dock, 'data-mcb-composer-dock');
    syncAttrSet(this.bg.clear, n.clear, 'data-mcb-bg-clear');
    syncAttrSet(this.bg.pseudo, n.pseudo, 'data-mcb-bg-clear-pseudo');
  }

  private hasMsgContent(el: Element): boolean {
    if (el.matches(ACTION_CONTENT) || el.querySelector(ACTION_CONTENT)) return true;
    for (const node of el.querySelectorAll('img,p,div,section,article')) {
      if (node.closest('button,[role="button"]')) continue;
      if (node.tagName === 'IMG') { const r = node.getBoundingClientRect(); if (r.width >= 64 && r.height >= 64) return true; }
      else if (node.tagName === 'P') {
        if (cleanText(node).length >= 12) return true;
        const b = node.parentElement?.closest('div,section,article');
        if (b) { const cs = getComputedStyle(b); if (hasRadius(cs) && hasPaintedBgFromStyle(cs)) return true; }
      } else if (!node.querySelector('button,[role="button"],a')) {
        const cs = getComputedStyle(node); if (hasRadius(cs) && hasPaintedBgFromStyle(cs)) return true;
      }
    }
    return false;
  }

  clearActionBarMarkers(scope: ParentNode = document): void {
    for (const a of ACT_ATTRS) for (const el of scope.querySelectorAll(`[${a}]`)) el.removeAttribute(a);
  }

  markActionBars(targetRows?: Iterable<HTMLElement>): void {
    if (!this.getCfg().bubbles) { this.clearActionBarMarkers(); return; }
    if (!targetRows) {
      for (const el of document.querySelectorAll('[data-mcb-actions]')) {
        if (!el.querySelector('p,img,video,pre,table,blockquote')) continue;
        rmAttrs(el, ACT_ATTRS); el.closest('[data-message-item]')?.removeAttribute('data-mcb-action-done');
      }
    }
    for (const row of targetRows ?? document.querySelectorAll<HTMLElement>('#hatch-chat-scroll [data-message-item]')) {
      if (!row.isConnected || row.closest(OWN) || (!targetRows && row.dataset.mcbActionDone === '1')) continue;
      const rr = row.getBoundingClientRect(), box = new Set<HTMLElement>();
      for (const btn of row.querySelectorAll<HTMLElement>('button')) {
        if (btn.closest('[data-mcb-actions],[data-mcb-gen],[data-mcb-code-toolbar]')) continue;
        const ok = ACTION_RE.test(`${btn.getAttribute('aria-label') || ''} ${btn.title || ''}`) || (!!btn.querySelector('svg') && !cleanText(btn) && btn.getBoundingClientRect().width > 0 && rr.right - btn.getBoundingClientRect().right < 96);
        if (!ok) continue;
        let cur = btn.parentElement, top: HTMLElement | null = null;
        while (cur && cur !== row) {
          if (this.hasMsgContent(cur) || cleanText(cur).length >= 30) break;
          const r = cur.getBoundingClientRect();
          if (r.width > 0 && (r.width > 480 || r.height > 96)) break;
          top = cur; cur = cur.parentElement;
        }
        if (top) box.add(top);
      }
      if (box.size) row.dataset.mcbActionDone = '1';
      for (const c of box) {
        c.dataset.mcbActions = 'true';
        if (getComputedStyle(c).display === 'none') c.dataset.mcbActionsMode = 'hover';
        if (c.parentElement && /flex/.test(getComputedStyle(c.parentElement).display)) c.parentElement.dataset.mcbActionsParent = 'true';
      }
    }
  }

  clearMessageSurfaceMarkers(): void {
    for (const el of document.querySelectorAll('[data-mcb-msg-surface],[data-mcb-msg-pad],[data-mcb-msg-inner-clear],[data-mcb-native-bubble]')) rmAttrs(el, SURF_ATTRS);
  }

  markMessageSurfaces(targetRows?: Iterable<HTMLElement>): void {
    if (!this.getCfg().bubbles) { this.clearMessageSurfaceMarkers(); return; }
    const csMap = new Map<Element, CSSStyleDeclaration>();
    const csOf = (el: Element) => { let cs = csMap.get(el); if (!cs) { cs = getComputedStyle(el); csMap.set(el, cs); } return cs; };
    const seen = new Set<HTMLElement>();
    for (const cand of targetRows ?? document.querySelectorAll<HTMLElement>('[data-message-role]')) {
      const row = cand.matches('[data-message-role]') ? cand : cand.closest<HTMLElement>('[data-message-role]');
      if (!row || !row.isConnected || seen.has(row) || row.closest(OWN) || row.parentElement?.closest('[data-message-role]')) continue;
      const role = row.dataset.messageRole;
      if (role !== 'assistant' && role !== 'user') continue;
      seen.add(row);
      const rr = row.getBoundingClientRect();
      if (rr.width < 40 || rr.height < 18) continue;
      const rcs = csOf(row);
      if (rcs.display === 'none' || rcs.visibility === 'hidden' || rcs.opacity === '0') continue;

      const rowLen = cleanText(row).length;
      const cands = [...row.querySelectorAll<HTMLElement>('div,section,article,button')].filter((el) => {
        if (el.closest(`${OWN},[data-mcb-gen],[data-mcb-actions],[role="toolbar"],[data-slot*="action" i],pre,code,table,blockquote,.katex,.MathJax,mjx-container`) || el.matches('[data-mcb-actions],[role="toolbar"],[data-slot*="action" i]') || el.querySelector('[data-mcb-actions],[role="toolbar"],[data-slot*="action" i]')) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 40 || r.height < 24 || (el.tagName === 'BUTTON' && (r.width < 140 || r.height < 36)) || (!cleanText(el) && el.querySelector('button') && r.height <= 46 && r.width <= 220)) return false;
        const rem = el.dataset.mcbNativeBubble === role, cs = csOf(el), rad = rem || hasRadius(cs);
        const media = !!el.querySelector('img,video,canvas') && r.width < rr.width * 0.9 && rad;
        if (!(rem || hasPaintedBgFromStyle(cs) || media) || (!rad && r.width > rr.width * 0.96)) return false;
        return !(!rem && role === 'assistant' && rowLen > 24 && cleanText(el).length < 4 && !el.querySelector('img,svg,canvas,video'));
      });
      const inner = cands.filter((el) => !cands.some((o) => o !== el && o.contains(el)));
      const targets = inner.length ? inner : (row.querySelector('[data-mcb-actions]') ? [] : [row]);
      const tSet = new Set<Element>(targets);
      for (const el of [row, ...row.querySelectorAll('[data-mcb-msg-surface],[data-mcb-msg-pad],[data-mcb-msg-inner-clear],[data-mcb-native-bubble]')]) if (!tSet.has(el)) rmAttrs(el, SURF_ATTRS);
      for (const t of targets) {
        t.removeAttribute('data-mcb-msg-inner-clear');
        for (const el of t.querySelectorAll('[data-mcb-msg-inner-clear]')) el.removeAttribute('data-mcb-msg-inner-clear');
        if (t !== row) t.dataset.mcbNativeBubble = role;
        t.dataset.mcbMsgSurface = role;
        const cs = csOf(t);
        if (px(cs.paddingLeft) < 4 && px(cs.paddingTop) < 4) t.dataset.mcbMsgPad = '1'; else t.removeAttribute('data-mcb-msg-pad');
        if (role === 'assistant') {
          const tr = t.getBoundingClientRect();
          if (tr.width >= 120 && tr.height >= 36) {
            for (const ch of t.children) {
              if (ch.matches('pre,code,table,blockquote,button,[role="toolbar"],[data-mcb-actions]')) continue;
              const r = ch.getBoundingClientRect();
              if (r.width >= tr.width * 0.9 && r.height >= tr.height * 0.85) {
                const ccs = csOf(ch);
                if (px(ccs.borderTopWidth) === 0 && hasPaintedBgFromStyle(ccs)) (ch as HTMLElement).dataset.mcbMsgInnerClear = '1';
              }
            }
          }
        }
      }
    }
  }

  markLoadingBubbles(): void {
    const next = new Set<Element>(), scope = document.getElementById('hatch-chat-scroll') || document.querySelector<HTMLElement>('[role="log"]');
    if (!scope) { syncAttrSet(this.loadingSet, next, 'data-mcb-loading-bubble'); return; }
    const small = (e: Element) => { const r = e.getBoundingClientRect(); return r.width >= 8 && r.width <= 220 && r.height >= 8 && r.height <= 64; };
    const isDots = (e: Element): boolean => {
      if (e.tagName.toLowerCase() === 'svg') { const s = e.querySelectorAll('circle,rect,ellipse'), r = e.getBoundingClientRect(); return s.length >= 2 && s.length <= 4 && !e.querySelector('path,polygon,text') && r.width > 0 && r.width <= 96 && r.height > 0 && r.height <= 40; }
      const kids = [...e.children]; if (kids.length < 2 || kids.length > 4) return false;
      const sm = kids.filter((k) => { const r = k.getBoundingClientRect(); return r.width > 0 && r.width <= 12 && r.height > 0 && r.height <= 12; });
      const anim = (n: Element) => typeof n.className === 'string' && /(?:^|\s)animate-(?:bounce|pulse)(?:\s|$)/.test(n.className);
      return sm.length >= 2 && (sm.length === kids.length || anim(e) || kids.some(anim));
    };
    const pick = (seed: Element): Element | null => {
      for (let c: Element | null = seed, d = 0; c && c !== scope && c !== document.body && d < 5; c = c.parentElement, d++) {
        if (c.matches('[data-message-item],[data-message-role],[role="log"],#hatch-chat-scroll') || !small(c)) break;
        const cs = getComputedStyle(c); if (hasPaintedBgFromStyle(cs) || px(cs.borderTopWidth) > 0 || hasRadius(cs)) return c;
      }
      return small(seed) ? seed : null;
    };
    const roots = new Set<Element>();
    for (const e of scope.querySelectorAll('[role="status"],[aria-busy="true"],[data-typing],[data-loading],[data-streaming]')) {
      const t = cleanText(e);
      if (e !== scope && !e.closest(LOAD_EXCL) && isVisible(e) && (!t || LOAD_TXT.test(t) || LOAD_PHRASE.test(t))) roots.add(e);
    }
    const log = scope.matches('[role="log"]') ? scope : (scope.querySelector('[role="log"]') || scope), kids = [...log.children];
    const edge = [...new Set([...kids.slice(0, 4), ...kids.slice(-8)])];
    for (const row of new Set([...edge.flatMap((e) => (e.matches('[data-message-item]') ? [e] : [...e.querySelectorAll('[data-message-item]')])).slice(-8), ...edge.filter((e) => !e.querySelector('[data-message-item]'))])) {
      const rowTxt = cleanText(row);
      if (rowTxt.length > 32 && !LOAD_PHRASE.test(rowTxt)) continue;
      const rr = row.getBoundingClientRect();
      for (const e of row.querySelectorAll('div,span,svg')) {
        if (e.closest(LOAD_EXCL) || (e.tagName.toLowerCase() !== 'svg' && (e.childElementCount < 2 || e.childElementCount > 4))) continue;
        const r = e.getBoundingClientRect(), t = cleanText(e);
        if (small(e) && r.left <= rr.left + Math.min(160, rr.width * 0.35) && (!t || LOAD_TXT.test(t) || LOAD_PHRASE.test(t)) && isDots(e)) roots.add(e);
      }
    }
    for (const rt of roots) {
      const cl = [rt, ...rt.querySelectorAll('span,div,i,b,em,svg')].find(isDots);
      let cap = cl ? pick(cl) : null;
      if (!cap) {
        const fit = [rt, ...rt.querySelectorAll('div,span,section,article')].filter((e) => small(e) && isVisible(e) && !e.querySelector(MEDIA_FORM));
        const inner = fit.filter((e) => !fit.some((o) => o !== e && e.contains(o)));
        if (inner.length) cap = pick(inner[inner.length - 1]);
      }
      if (!cap || cap === document.body || cap === document.documentElement || cap.querySelector(`${MEDIA_FORM},[data-mcb-msg-surface],[data-message-role]`)) continue;
      const surf = cap.closest('[data-mcb-msg-surface]');
      if (surf && !(surf.getAttribute('data-mcb-msg-surface') === 'assistant' && document.documentElement.classList.contains('mcb-msg-ai-transparent'))) continue;
      next.add(cap);
    }
    syncAttrSet(this.loadingSet, next, 'data-mcb-loading-bubble');
  }

  markFloatingChatControls(): void {
    const next = new Set<Element>();
    for (const b of document.querySelectorAll('[data-pel-click="chat_scroll_to_bottom"],[data-hatch-chat-scroll-affordance="true"] button')) {
      if (!b.closest(`${DIALOG_OWN},[data-message-item]`) && isVisible(b)) next.add(b);
    }
    const scope = document.getElementById('hatch-chat-scroll') || document.querySelector<HTMLElement>('[role="log"]'), comp = findComposer();
    if (scope && comp) {
      const pane = findChatPane(scope), ar = (findComposerCard(comp, pane.rect.width) || comp).getBoundingClientRect();
      if (ar.width >= 40 && ar.height >= 10) {
        const chain = new Set<Element>(); for (let c: Element | null = scope; c; c = c.parentElement) chain.add(c);
        let root: Element = document.body; for (let c: Element | null = comp; c; c = c.parentElement) if (chain.has(c)) { root = c; break; }
        const labelRe = /查看更多|跳到底部|回到底部|新消息|\d+\s*条(?:新)?消息|\d+\s*(?:new\s*)?messages?|scroll\s*to\s*bottom|jump\s*to\s*bottom/i;
        for (const el of root.querySelectorAll('button,[role="button"],a')) {
          if (next.has(el) || el.closest(`${OWN},${MODAL},aside,nav,header,[data-mcb-bg-card],[data-mcb-code-toolbar],[data-mcb-actions],[data-message-item],pre,code`) || !isVisible(el)) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 18 || r.height < 18 || r.width > 220 || r.height > 72) continue;
          const lbl = `${cleanText(el)} ${el.getAttribute('aria-label') || ''} ${(el as HTMLElement).title || ''} ${el.querySelector('[aria-label]')?.getAttribute('aria-label') || ''}`;
          const gap = ar.top - r.bottom, cx = (r.left + r.right) / 2, svg = el.querySelector('svg');
          const posOk = Math.abs(cx - (pane.rect.left + pane.rect.width / 2)) <= pane.rect.width * 0.22 || (pane.rect.right - r.right <= 140 && r.left >= pane.rect.left + pane.rect.width * 0.45);
          if (labelRe.test(lbl) || (gap >= -8 && gap <= 180 && posOk && hasRadius(getComputedStyle(el)) && !!svg && /down|arrow|chevron|bottom|向下|底部/i.test(`${lbl} ${svg.getAttribute('class') || ''} ${svg.getAttribute('aria-label') || ''}`))) next.add(el);
        }
      }
    }
    syncAttrSet(this.scrollBtnSet, next, 'data-mcb-scroll-bottom');
  }

  getChat(): ChatSnapshot & { via: string } {
    const scroll = findScrollContainer(), chat = scroll || findMessageLog() || document;
    const preview = (el: Element): string => {
      let raw = cleanText(el.querySelector('[data-message-accessibility-surrogate]'));
      if (!raw && el.querySelector('.mcb-code-bar')) { const c = el.cloneNode(true) as Element; c.querySelectorAll('.mcb-code-bar').forEach((b) => b.remove()); raw = cleanText(c); }
      else if (!raw) raw = cleanText(el);
      return raw.replace(/^(用户消息|助手消息|你|You)\s*[:：]\s*/i, '').trim();
    };
    for (const sel of USER_SELS) {
      const hits = [...chat.querySelectorAll<HTMLElement>(sel)].filter((e) => !e.closest(`${OWN},[data-hatch-status-panel-surface]`) && (preview(e) || e.dataset.messageId));
      if (hits.length) {
        const uniq = [...new Set(hits)];
        return { scroll, via: sel, questions: uniq.filter((e) => !uniq.some((o) => o !== e && o.contains(e) && cleanText(o) === cleanText(e))).map((element) => ({ element, text: preview(element) || '图片或附件' })) };
      }
    }
    return { scroll, via: 'none', questions: [] };
  }

  dispose(): void { this.scrollRO?.disconnect(); this.observedScroll = null; }
}
