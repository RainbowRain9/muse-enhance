import { EDITOR, OWN, ROW, bounds, loadingRows, setVars, syncAttrSet, syncScrollAnchor as syncAnchorAttr } from '../core/dom';
import { NARROW_MAX_WIDTH } from '../config/defaults';
import { saveRuntimeHints } from '../core/storage';
import { clamp } from '../core/utils';
import type { ChatSnapshot, MuseConfig } from '../types/config';
import { DIALOG_OWN, chatScope, cleanText, findChatPane, findComposer, findComposerCard, findMessageLog, findScrollContainer, hasPaintedBgFromStyle, hasRadius, isVisible, px, type PaneRect } from './dom-find';
export { chatScope, cleanText, findChatPane, findComposer, findMessageLog, findScrollContainer, hasPaintedBgFromStyle, isVisible, px, type PaneRect } from './dom-find';

const BG_ATTRS = { clear: 'data-mcb-bg-clear', pseudo: 'data-mcb-bg-clear-pseudo', side: 'data-mcb-bg-side', card: 'data-mcb-bg-card', header: 'data-mcb-bg-header', dock: 'data-mcb-composer-dock' };
const bgSets = () => ({ clear: new Set<Element>(), pseudo: new Set<Element>(), side: new Set<Element>(), card: new Set<Element>(), header: new Set<Element>(), dock: new Set<Element>() });
const csOfEl = (el: Element, p?: string | null) => getComputedStyle(el, p);
const noPtr = (el: Element) => el.classList.contains('pointer-events-none') || csOfEl(el).pointerEvents === 'none';
const qsa = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelectorAll<T>(s);
const MODAL = '[role="dialog"],[role="alertdialog"],[aria-modal="true"]';
const FORM = `button,input,select,[role="button"],${EDITOR}`;
const INTERACTIVE = `${FORM},a,img,video,canvas,iframe,[role="img"]`;
const MEDIA_FORM = `p,img,video,canvas,pre,table,blockquote,${FORM}`;
const BG_PROTECT = `${OWN},${MODAL},[role="menu"],[role="listbox"],[role="tooltip"],[data-radix-popper-content-wrapper],[data-radix-menu-content],[data-floating-ui-portal],${ROW},[data-mcb-md],[data-mcb-bg-card="1"],[data-mcb-bg-side="1"],pre,code,table,blockquote,${INTERACTIVE},svg,[role="switch"],[role="tab"]`;
const LOAD_EXCL = `${OWN},pre,code,table,blockquote,${FORM},[data-mcb-code-toolbar],[data-mcb-actions]`;
const LOAD_TXT = /^[\s.·•…,，、。!?！？:：;；\-–—]*$/;
const LOAD_PHRASE = /^(?:loading|generating|thinking|working|please\s*wait|正在生成|正在思考|加载中|生成中|请稍候)[\s.…·•]*$/i;
const TOOLBAR = '[data-mcb-actions],[role="toolbar"],[data-slot*="action" i]';
const ACTION_RE = /react|reaction|reply|more|表情|回复|更多/i;
const MEDIA_WRAP = '[data-hatch-thread-media],[data-hatch-video-wrapper]';
const ACTION_CONTENT = 'video,canvas,pre,table,blockquote,[data-message-role],[data-mcb-msg-surface],[data-mcb-native-bubble],.hatch-chat-groupable-bubble';
const SURF_ATTRS = ['data-mcb-msg-surface', 'data-mcb-msg-pad', 'data-mcb-msg-inner-clear', 'data-mcb-native-bubble'] as const;
const markers = (attrs: readonly string[]) => attrs.map(a => `[${a}]`).join(',');
const textCache = () => { const c = new Map<Element, string>(); return (e: Element) => c.get(e) ?? c.set(e, cleanText(e)).get(e)!; };
const SURF_MARKERS = markers(SURF_ATTRS);
const ACT_ATTRS = ['data-mcb-actions', 'data-mcb-actions-mode', 'data-mcb-actions-parent', 'data-mcb-action-done'] as const;
const USER_SELS = [
  '[data-message-item][data-message-role="user"]', '[data-message-role="user"]', '[data-message-author-role="user"]',
  '[data-role="user"]', '[data-author="user"]', '[data-sender="user"]', '[data-testid*="user-message" i]',
  '[data-testid*="user_message" i]', '[class*="user-message" i]', '[class*="userMessage" i]', '[aria-label*="You said" i]', '[aria-label*="你的消息"]',
];

const rmAttrs = (el: Element, attrs: readonly string[]) => { for (const a of attrs) el.removeAttribute(a); };
const clearMarkers = (attrs: readonly string[]) => { for (const el of document.querySelectorAll(markers(attrs))) rmAttrs(el, attrs); };

export class DomEngine {
  private readonly bg = bgSets();
  private readonly loadingSet = new Set<Element>(); private readonly scrollBtnSet = new Set<Element>();
  private readonly sendBtnSet = new Set<Element>();
  private readonly scrimSet = new Set<Element>(); private readonly unveilSet = new Set<Element>();
  private observedScroll: HTMLElement | null = null; private anchorEl: HTMLElement | null = null;
  private readonly scrollRO: ResizeObserver | null;

  constructor(private readonly getCfg: () => MuseConfig) {
    this.scrollRO = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.updateAvailableWidth(this.observedScroll)) : null;
  }

  private lastBgLeft = -1; private lastBgWidth = -1;
  syncScrollAnchor = (scrollEl: HTMLElement | null, down = false): void => { this.anchorEl = syncAnchorAttr(scrollEl, this.anchorEl, down); };

  updateBgBounds(scrollEl: HTMLElement | null, knownRect?: PaneRect): void {
    const doc = document.documentElement;
    if (this.getCfg().bgScope === 'global') { setVars(doc, { bgLeft: '0px', bgWidth: '100vw' }); return; }
    const r = knownRect ?? findChatPane(scrollEl).rect;
    if (r.width >= 200) {
      const left = Math.max(0, Math.round(r.left)), width = Math.round(r.width);
      setVars(doc, { bgLeft: `${left}px`, bgWidth: `${width}px` });
      if (left !== this.lastBgLeft || width !== this.lastBgWidth) { this.lastBgLeft = left; this.lastBgWidth = width; saveRuntimeHints({ bgLeft: left, bgWidth: width }); }
    }
  }

  updateAvailableWidth(scrollEl: HTMLElement | null): void {
    if (!scrollEl) return;
    const w = scrollEl.clientWidth || Math.floor(bounds(scrollEl).width);
    if (w > 0) document.documentElement.style.setProperty('--mcb-available', innerWidth <= NARROW_MAX_WIDTH ? `max(0px, ${w}px)` : `max(0px, calc(${w}px - var(--mcb-timeline-reserve, 36px)))`);
    this.updateBgBounds(scrollEl);
    this.syncScrollAnchor(scrollEl);
  }

  discoverAndWiden(): HTMLElement | null {
    const scrollEl = findScrollContainer();
    if (!scrollEl) this.syncScrollAnchor(null);
    else {
      this.updateAvailableWidth(scrollEl);
      if (this.scrollRO && this.observedScroll !== scrollEl) { if (this.observedScroll) this.scrollRO.unobserve(this.observedScroll); this.observedScroll = scrollEl; this.scrollRO.observe(scrollEl); }
    }
    const cols = document.querySelectorAll<HTMLElement>('[data-hatch-chat-column]');
    if (cols.length) {
      for (const el of cols) if (!el.dataset.mcbWide && !el.closest(OWN)) el.dataset.mcbWide = 'max';
      return findComposer(true);
    }
    const composer = findComposer(true);
    if (composer) {
      const mid = (r: DOMRect) => r.width >= 520 && r.width <= 1040 && Math.abs(r.left + r.width / 2 - innerWidth / 2) < innerWidth * 0.2;
      for (let d = 0, el: HTMLElement | null = composer; el && el !== document.body && d < 14; d++, el = el.parentElement) {
        if (el.closest(OWN) || el.dataset.mcbWide) continue;
        const cs = getComputedStyle(el), maxW = px(cs.maxWidth), r = bounds(el);
        if (Number.isFinite(maxW) && maxW >= 520 && maxW <= 1040 && mid(r)) el.dataset.mcbWide = 'max';
        else if (d >= 1 && r.width >= 560 && r.width <= 980 && mid(r) && el.parentElement && bounds(el.parentElement).width > r.width + 120 && cs.position !== 'fixed') el.dataset.mcbWide = 'width';
      }
    }
    return composer;
  }

  private syncBg(next: ReturnType<typeof bgSets>): void {
    for (const key of Object.keys(BG_ATTRS) as (keyof typeof BG_ATTRS)[]) syncAttrSet(this.bg[key], next[key], BG_ATTRS[key]);
  }
  clearBgMarkers(): void { this.syncBg(bgSets()); }

  private syncChatScrims(scrollEl: HTMLElement | null, paneEl: HTMLElement | null, pr: PaneRect): void {
    const scrim = new Set<Element>(), unveil = new Set<Element>(), cfg = this.getCfg();
    // No background, no synced-composer glass and no split file preview: nothing to unveil.
    const glass = cfg.msgSyncComposer && (cfg.msgPreset !== 'auto' || cfg.msgAiMode !== 'auto' || cfg.msgUserMode === 'color' || cfg.msgUserMode === 'gradient');
    if (cfg.bgMode === 'off' && !glass && !document.querySelector('[data-mcb-md]')) { syncAttrSet(this.scrimSet, scrim, 'data-mcb-chat-scrim'); syncAttrSet(this.unveilSet, unveil, 'data-mcb-chat-unveil'); return; }
    if (scrollEl && isVisible(scrollEl) && pr.width >= 200 && pr.height >= 200) {
      const comp = findComposer(), skip = `${OWN},${MODAL},[role="menu"],[role="listbox"],[role="tooltip"],[data-radix-popper-content-wrapper],[data-radix-portal],[data-floating-ui-portal],[data-mcb-md],[data-message-item],aside,nav,header,footer`;
      let scope: HTMLElement = paneEl || scrollEl;
      while (scope.parentElement && scope.parentElement !== document.body && bounds(scope.parentElement).width <= pr.width + 64 && !scope.parentElement.querySelector('[data-mcb-md]')) scope = scope.parentElement;
      const sibs = scope.parentElement && scope.parentElement !== document.body ? [...scope.parentElement.children] : [];
      for (const el of [...qsa('div,section,button', scope), ...sibs]) {
        if (el === scrollEl || el.contains(scrollEl) || (comp && el.contains(comp)) || el.closest(skip)) continue;
        const r = bounds(el); // geometry before text/style: most candidates die here
        if (r.width < Math.max(200, pr.width * 0.55) || r.height < Math.max(200, pr.height * 0.45) || r.left < pr.left - 48 || r.right > pr.right + 48) continue;
        if (cleanText(el) || el.querySelector(`${ROW},[data-mcb-md],img,video,canvas,pre,code,table,blockquote,input,textarea,[contenteditable="true"]`)) continue;
        const cs = csOfEl(el);
        if (this.scrimSet.has(el) || el.classList.contains('pointer-events-none') || cs.pointerEvents === 'none' || hasPaintedBgFromStyle(cs) || (cs.backdropFilter && cs.backdropFilter !== 'none')) scrim.add(el);
      }
      if (sibs.some((p) => p !== scope && !p.contains(scrollEl) && isVisible(p) && bounds(p).width >= 220 && bounds(p).height >= 240 && !p.closest(DIALOG_OWN)) || [...document.querySelectorAll('[data-mcb-md],[class*="bg-fill-primary"] > [class*="overflow-y-auto"]')].some((p) => !p.contains(scrollEl) && isVisible(p) && bounds(p).width >= 220)) {
        for (let c: HTMLElement | null = scrollEl; c && c !== document.body && bounds(c).width <= pr.width + 64 && !c.querySelector('[data-mcb-md]'); c = c.parentElement) { const op = parseFloat(csOfEl(c).opacity || '1'); if (this.unveilSet.has(c) || (Number.isFinite(op) && op > 0 && op < 0.92)) unveil.add(c); }
      }
    }
    syncAttrSet(this.scrimSet, scrim, 'data-mcb-chat-scrim');
    syncAttrSet(this.unveilSet, unveil, 'data-mcb-chat-unveil');
  }

  private bgGen = 0; private bgRay = false;
  markBgContainers(includeRaycast = true, gen = 0): void {
    const cfg = this.getCfg(), scrollEl = findScrollContainer(), pane = findChatPane(scrollEl), pr = pane.rect;
    // Same DOM generation as the preceding fast pass: scrims/marking already ran, add only raycast.
    const augment = gen > 0 && gen === this.bgGen && includeRaycast && !this.bgRay && cfg.bgMode !== 'off';
    if (gen) { if (gen !== this.bgGen) { this.bgGen = gen; this.bgRay = false; } if (includeRaycast) this.bgRay = true; }
    if (augment) { const n = bgSets(); for (const k of Object.keys(BG_ATTRS) as (keyof typeof BG_ATTRS)[]) n[k] = new Set(this.bg[k]); this.raycastBg(n, cfg, pr); this.syncBg(n); return; }
    this.syncChatScrims(scrollEl, pane.el, pr);
    if (cfg.bgMode === 'off') { this.clearBgMarkers(); return; }
    this.updateBgBounds(scrollEl, pr);

    const n = bgSets();
    const addClear = (el: Element | null) => this.addClear(n, el);

    if (cfg.bgScope === 'global') {
      for (const s of document.querySelectorAll('aside,nav,[data-hatch-status-panel-surface]')) {
        const r = bounds(s);
        if (!s.closest(DIALOG_OWN) && isVisible(s) && r.height >= 240 && r.width >= 48 && r.width <= 520) n.side.add(s);
      }
    }
    const composer = findComposer();
    const card = (composer ? findComposerCard(composer, pr.width) : null) ?? [...(pane.el?.parentElement || scrollEl?.parentElement || document).querySelectorAll<HTMLElement>('footer')].find((f) => {
      const r = bounds(f);
      return !f.closest(DIALOG_OWN) && isVisible(f) && r.height > 0 && r.height <= 180 && r.left >= pr.left - 24 && r.right <= pr.right + 24 && r.bottom >= innerHeight - 80;
    }) ?? null;
    if (card) {
      n.card.add(card);
      for (let c = card.parentElement, d = 0; c && d < 16 && !c.closest(DIALOG_OWN); c = c.parentElement, d++) {
        const anc = c.hasAttribute('data-hatch-chat-composer-anchor'), cr = bounds(c);
        if (!anc && (c === document.body || c === document.documentElement || c === pane.el || c.hasAttribute('data-hatch-chat-content'))) break;
        if (cr.width >= pr.width * 0.6 || cr.bottom >= innerHeight - 120) { n.dock.add(c); addClear(c); }
        if (anc) break;
      }
      for (const s of card.parentElement?.children ?? []) {
        if (s !== card && s.tagName === 'DIV' && !s.closest(DIALOG_OWN) && !n.card.has(s) && !n.side.has(s) && !n.header.has(s) && (noPtr(s) || (!s.querySelector(INTERACTIVE) && !cleanText(s)))) n.dock.add(s);
      }
    }
    for (const aff of qsa('[data-hatch-chat-scroll-affordance="true"]')) {
      if (aff.closest(DIALOG_OWN)) continue;
      n.dock.add(aff);
      for (const el of qsa('div', aff)) if (!n.card.has(el) && !el.querySelector(INTERACTIVE) && !cleanText(el) && noPtr(el)) n.dock.add(el);
    }
    for (const host of new Set([pane.el, scrollEl?.closest('[data-hatch-chat-content],[data-hatch-chat-composer-anchor],[data-hatch-pane-frame]'), scrollEl?.parentElement].filter(Boolean) as Element[])) {
      for (const el of qsa('div.pointer-events-none,div[style*="pointer-events"],div[style*="--hatch-panel-bg"]', host)) {
        const st = el.getAttribute('style') || '', r = bounds(el);
        if (n.dock.has(el) || n.card.has(el) || el.closest(`${DIALOG_OWN},[data-message-item],aside,nav`) || el.querySelector(INTERACTIVE) || cleanText(el)) continue;
        if ((!st.includes('pointer-events: none') && !noPtr(el)) || (!st.includes('--hatch-panel-bg') && !hasPaintedBgFromStyle(csOfEl(el)))) continue;
        if (r.width >= Math.min(pr.width * 0.45, 280) && r.height > 0 && ((r.top <= pr.top + 80 && r.height <= 180) || (r.bottom >= pr.bottom - 200 && r.height <= 240))) n.dock.add(el);
      }
    }

    for (const sEl of new Set([scrollEl, pane.el].filter(Boolean) as Element[])) {
      addClear(sEl);
      for (let c = sEl.parentElement, d = 0; c && c !== document.body && d < 18 && !c.closest(DIALOG_OWN); c = c.parentElement, d++) addClear(c);
      for (const box of [sEl.parentElement, sEl.parentElement?.parentElement]) {
        if (!box || box === document.body || box === document.documentElement) continue;
        for (const sib of box.children) {
          const r = bounds(sib);
          if (sib === sEl || sib.contains(sEl) || sib.closest(`${DIALOG_OWN},aside,nav`) || !isVisible(sib) || Math.abs(r.left - pr.left) >= 48 || Math.abs(r.width - pr.width) >= 80) continue;
          if (noPtr(sib)) { if (!cleanText(sib) && !sib.querySelector('button,a,input,textarea')) n.dock.add(sib); }
          else if (r.top <= pr.top + 20 && r.height <= 96) n.header.add(sib);
          else if (r.bottom >= pr.bottom - 180) addClear(sib);
        }
      }
    }
    if (includeRaycast) this.raycastBg(n, cfg, pr);
    this.syncBg(n);
  }

  private addClear(n: ReturnType<typeof bgSets>, el: Element | null): void {
    if (el && el !== document.body && el !== document.documentElement && el.id !== 'mcb-bg-layer' && !n.card.has(el) && !n.side.has(el) && !n.header.has(el) && !el.closest(`${OWN},${MODAL}`)) n.clear.add(el);
  }
  private raycastBg(n: ReturnType<typeof bgSets>, cfg: MuseConfig, pr: PaneRect): void {
    const addClear = (el: Element | null) => this.addClear(n, el);
    const sr = cfg.bgScope === 'global' ? { left: 0, top: 0, width: innerWidth, height: innerHeight } : pr;
    if (typeof document.elementsFromPoint === 'function' && sr.width >= 120 && sr.height >= 120) {
      const seen = new Set<Element>();
      for (const xr of [0.1, 0.5, 0.9]) for (const yr of [0.08, 0.5, 0.94]) {
        for (const el of document.elementsFromPoint(clamp(Math.round(sr.left + sr.width * xr), 4, Math.max(4, innerWidth - 5)), clamp(Math.round(sr.top + sr.height * yr), 4, Math.max(4, innerHeight - 5)))) if (el instanceof Element) seen.add(el);
      }
      for (const el of seen) {
        if (el === document.body || el === document.documentElement || el.id === 'mcb-bg-layer' || el.closest(BG_PROTECT)) continue;
        const r = bounds(el);
        if ((cfg.bgScope !== 'global' && (el.closest('aside,nav') || r.right <= pr.left + 16)) || ((!(r.width >= Math.min(sr.width * 0.5, 380) && r.height >= 36) && !(r.height >= sr.height * 0.45 && r.width >= 240)) || (r.width < sr.width * 0.65 && r.height < 180))) continue;
        if (hasPaintedBgFromStyle(getComputedStyle(el))) {
          if (cfg.bgScope === 'global' && r.left <= 16 && r.width >= 140 && r.width <= 400 && r.height >= innerHeight * 0.65) n.side.add(el);
          else if (r.top <= sr.top + 16 && r.height <= 96 && r.width >= sr.width * 0.6 && !n.clear.has(el)) n.header.add(el);
          else addClear(el);
        }
        try { if (['::before', '::after'].some((p) => { const pcs = getComputedStyle(el, p); return pcs.content !== 'none' && pcs.display !== 'none' && hasPaintedBgFromStyle(pcs); })) n.pseudo.add(el); } catch {}
      }
    }
  }

  private hasMsgContent(el: Element, textOf: (e: Element) => string = cleanText): boolean {
    if (el.matches(ACTION_CONTENT) || el.querySelector(ACTION_CONTENT)) return true;
    for (const node of el.querySelectorAll('img,p,div,section,article')) {
      if (node.closest('button,[role="button"]')) continue;
      if (node.tagName === 'IMG') { const r = bounds(node); if (r.width >= 64 && r.height >= 64) return true; }
      else if (node.tagName === 'P') {
        if (textOf(node).length >= 12) return true;
        const b = node.parentElement?.closest('div,section,article');
        if (b) { const cs = getComputedStyle(b); if (hasRadius(cs) && hasPaintedBgFromStyle(cs)) return true; }
      } else if (!node.querySelector('button,[role="button"],a')) {
        const cs = getComputedStyle(node); if (hasRadius(cs) && hasPaintedBgFromStyle(cs)) return true;
      }
    }
    return false;
  }

  markActionBars(targetRows?: Iterable<HTMLElement>): void {
    if (!this.getCfg().bubbles) { clearMarkers(ACT_ATTRS); return; }
    if (!targetRows) {
      for (const el of document.querySelectorAll('[data-mcb-actions]')) {
        if (!el.querySelector('p,img,video,pre,table,blockquote') && !el.closest('.hatch-md-code')) continue;
        rmAttrs(el, ACT_ATTRS); el.closest('[data-message-item]')?.removeAttribute('data-mcb-action-done');
      }
    }
    for (const row of targetRows ?? document.querySelectorAll<HTMLElement>('#hatch-chat-scroll [data-message-item]')) {
      if (!row.isConnected || row.closest(OWN) || (!targetRows && row.dataset.mcbActionDone === '1')) continue;
      const rr = bounds(row), box = new Set<HTMLElement>(), textOf = textCache();
      for (const btn of row.querySelectorAll<HTMLElement>('button')) {
        if (btn.closest('[data-mcb-actions],[data-mcb-gen],[data-mcb-code-toolbar],.hatch-md-code')) continue;
        const br = bounds(btn), ok = ACTION_RE.test(`${btn.getAttribute('aria-label') || ''} ${btn.title || ''}`) || (!!btn.querySelector('svg') && !textOf(btn) && br.width > 0 && rr.right - br.right < 96);
        if (!ok) continue;
        let cur = btn.parentElement, top: HTMLElement | null = null;
        while (cur && cur !== row) {
          if (this.hasMsgContent(cur, textOf) || textOf(cur).length >= 30) break;
          const r = bounds(cur);
          if (r.width > 0 && (r.width > 480 || r.height > 96)) break;
          top = cur; cur = cur.parentElement;
        }
        if (top) box.add(top);
      }
      const marks = [...box].map((c) => { const st = getComputedStyle(c); return { c, hover: st.display === 'none' || st.opacity === '0' && st.pointerEvents === 'none', flex: !!c.parentElement && /flex/.test(getComputedStyle(c.parentElement).display) }; });
      if (box.size) row.dataset.mcbActionDone = '1';
      for (const { c, hover, flex } of marks) {
        if (hover) c.dataset.mcbActionsMode = 'hover';
        c.dataset.mcbActions = 'true';
        if (flex && c.parentElement) c.parentElement.dataset.mcbActionsParent = 'true';
      }
    }
  }

  markMessageSurfaces(targetRows?: Iterable<HTMLElement>): void {
    if (!this.getCfg().bubbles) { clearMarkers(SURF_ATTRS); return; }
    const csMap = new Map<Element, CSSStyleDeclaration>();
    const csOf = (el: Element) => csMap.get(el) ?? csMap.set(el, getComputedStyle(el)).get(el)!;
    const seen = new Set<HTMLElement>();
    const markRow = (cand: HTMLElement) => {
      const row = cand.closest<HTMLElement>('[data-message-role]');
      if (!row) { for (const nested of cand.querySelectorAll<HTMLElement>('[data-message-role]')) markRow(nested); return; }
      if (!row.isConnected || seen.has(row) || row.closest(OWN) || row.parentElement?.closest('[data-message-role]')) return;
      const role = row.dataset.messageRole;
      if (role !== 'assistant' && role !== 'user') return;
      seen.add(row);
      const rr = bounds(row);
      if (rr.width < 40 || rr.height < 18) return;
      const rcs = csOf(row);
      if (rcs.display === 'none' || rcs.visibility === 'hidden') return;

      const textOf = textCache(), rowLen = textOf(row).length;
      const cands = [...row.querySelectorAll<HTMLElement>('div,section,article,button')].filter((el) => {
        if (el !== row && !el.matches('.hatch-chat-groupable-bubble') && el.closest('.hatch-chat-groupable-bubble')) return false;
        if (el.closest(`${OWN},[data-mcb-gen],[data-mcb-code-toolbar],.hatch-md-code,${TOOLBAR},pre,code,table,blockquote,.katex,.MathJax,mjx-container`) || el.querySelector(TOOLBAR)) return false;
        const r = bounds(el);
        if (role === 'assistant' && el.matches(MEDIA_WRAP) && rowLen > textOf(el).length + 16) return false;
        const rem = el.dataset.mcbNativeBubble === role || el.classList.contains('hatch-chat-groupable-bubble');
        if (rem ? (r.width < 16 || r.height < 16) : (r.width < 40 || r.height < 24)) return false;
        if ((el.tagName === 'BUTTON' && (r.width < 140 || r.height < 36 || el.matches('.rounded-10.w-full') || !!el.parentElement?.closest('.hatch-chat-groupable-bubble'))) || (!textOf(el) && el.querySelector('button') && r.height <= 46 && r.width <= 220)) return false;
        const cs = csOf(el), rad = rem || hasRadius(cs);
        const media = !!el.querySelector('img,video,canvas') && r.width < rr.width * 0.9 && rad;
        if (!(rem || hasPaintedBgFromStyle(cs) || media) || (!rad && r.width > rr.width * 0.96)) return false;
        return !(!rem && role === 'assistant' && rowLen > 24 && textOf(el).length < 4 && !el.querySelector('img,svg,canvas,video'));
      });
      const candSet = new Set<Element>(cands), hasInner = new Set<Element>();
      for (const el of cands) for (let a = el.parentElement; a && a !== row; a = a.parentElement) if (candSet.has(a)) hasInner.add(a);
      const inner = cands.filter((el) => !hasInner.has(el));
      const targets = inner.length ? inner : (row.querySelector('[data-mcb-actions]') ? [] : [row]);
      const tSet = new Set<Element>(targets);
      for (const el of [row, ...row.querySelectorAll(SURF_MARKERS)]) if (!tSet.has(el)) rmAttrs(el, SURF_ATTRS);
      for (const t of targets) {
        if (t.hasAttribute('data-mcb-msg-inner-clear')) t.removeAttribute('data-mcb-msg-inner-clear');
        for (const el of t.querySelectorAll('[data-mcb-msg-inner-clear]')) el.removeAttribute('data-mcb-msg-inner-clear');
        const cs = csOf(t);
        const tight = px(cs.paddingLeft) < 4 && px(cs.paddingTop) < 4 && !t.matches(MEDIA_WRAP) && !t.querySelector('img,video,canvas');
        if (t !== row) t.dataset.mcbNativeBubble = role; t.dataset.mcbMsgSurface = role;
        if (tight) t.dataset.mcbMsgPad = '1'; else t.removeAttribute('data-mcb-msg-pad');
        if (role !== 'assistant') continue;
        const tr = bounds(t), clears: HTMLElement[] = [];
        if (tr.width < 120 || tr.height < 36) continue;
        for (const ch of t.children) {
          if (ch.matches('pre,code,table,blockquote,button,[role="toolbar"],[data-mcb-actions]')) continue;
          const r = bounds(ch), ccs = csOf(ch);
          if (r.width >= tr.width * 0.9 && r.height >= tr.height * 0.85 && px(ccs.borderTopWidth) === 0 && hasPaintedBgFromStyle(ccs)) clears.push(ch as HTMLElement);
        }
        for (const ch of clears) ch.dataset.mcbMsgInnerClear = '1';
      }
    };
    for (const cand of targetRows ?? document.querySelectorAll<HTMLElement>('[data-message-role]')) markRow(cand);
  }

  markLoadingBubbles(): void {
    const next = new Set<Element>(), scope = chatScope();
    if (!scope) { syncAttrSet(this.loadingSet, next, 'data-mcb-loading-bubble'); return; }
    const small = (e: Element, r = bounds(e)) => r.width >= 8 && r.width <= 220 && r.height >= 8 && r.height <= 64;
    const isDots = (e: Element): boolean => {
      if (e.tagName.toLowerCase() === 'svg') { const s = e.querySelectorAll('circle,rect,ellipse'), r = bounds(e); return s.length >= 2 && s.length <= 4 && !e.querySelector('path,polygon,text') && r.width > 0 && r.width <= 96 && r.height > 0 && r.height <= 40; }
      const kids = [...e.children]; if (kids.length < 2 || kids.length > 4) return false;
      const sm = kids.filter((k) => { const r = bounds(k); return r.width > 0 && r.width <= 12 && r.height > 0 && r.height <= 12; });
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
    const kids = (scope.matches('[role="log"]') ? scope : scope.querySelector('[role="log"]') || scope).children;
    const edge = loadingRows(kids);
    for (const row of edge) {
      const rowTxt = cleanText(row);
      if (rowTxt.length > 32 && !LOAD_PHRASE.test(rowTxt)) continue;
      const rr = bounds(row);
      for (const e of row.querySelectorAll('div,span,svg')) {
        if (e.closest(LOAD_EXCL) || (e.tagName.toLowerCase() !== 'svg' && (e.childElementCount < 2 || e.childElementCount > 4))) continue;
        const r = bounds(e), t = cleanText(e);
        if (small(e, r) && r.left <= rr.left + Math.min(160, rr.width * 0.35) && (!t || LOAD_TXT.test(t) || LOAD_PHRASE.test(t)) && isDots(e)) roots.add(e);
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

  /** Mark the composer send button for accent theming. Label first (发送/send/submit, incl.
   * type=submit); unlabelled fallback is the screenshot shape — rightmost filled circle with
   * an svg and no text on the card's right half. Mic/attach/stop are excluded by label, so a
   * send button that turns into 停止 while streaming loses the mark instead of staying accent. */
  private markComposerSend(comp: HTMLElement | null, paneW: number): void {
    const next = new Set<Element>();
    const card = comp ? findComposerCard(comp, paneW) || comp.closest('[data-hatch-chat-composer-anchor]') || comp.parentElement : null;
    if (comp && card) {
      const cr = bounds(card);
      const btns = [...card.querySelectorAll<HTMLElement>('button,[role="button"]')]
        .filter((b) => !b.closest(OWN) && !b.contains(comp) && isVisible(b));
      const label = (b: HTMLElement) => `${b.getAttribute('aria-label') || ''} ${b.title || ''} ${b.getAttribute('data-pel-click') || ''} ${b.getAttribute('data-testid') || ''} ${cleanText(b)}`;
      const excluded = (b: HTMLElement) => /语音|voice|mic|录音|停止|stop|附件|attach|upload|添加|plus|模型|model/i.test(label(b));
      const labelled = btns.filter((b) => !excluded(b) && (/发送|send|submit/i.test(label(b)) || (b as HTMLButtonElement).type === 'submit'));
      const pick = labelled.sort((a, b) => bounds(b).right - bounds(a).right)[0] ?? btns.filter((b) => {
        if (excluded(b) || cleanText(b) || !b.querySelector('svg')) return false;
        const r = bounds(b), cs = getComputedStyle(b);
        return r.width >= 24 && r.width <= 64 && r.height >= 24 && r.height <= 64
          && Math.abs(r.width - r.height) <= Math.max(r.width, r.height) * 0.34
          && (r.left + r.right) / 2 > cr.left + cr.width / 2
          && hasRadius(cs, Math.min(r.width, r.height) * 0.4) && hasPaintedBgFromStyle(cs);
      }).sort((a, b) => bounds(b).right - bounds(a).right)[0];
      if (pick) next.add(pick);
    }
    syncAttrSet(this.sendBtnSet, next, 'data-mcb-send');
  }

  private floating?: Element[]; private knownFloating = new Set<Element>(); private labelFloating = new Set<Element>();
  markFloatingChatControls(rescan = true): void {
    if (rescan) this.floating = undefined;
    const next = new Set<Element>();
    for (const b of document.querySelectorAll('[data-pel-click="chat_scroll_to_bottom"],[data-hatch-chat-scroll-affordance="true"] button')) {
      if (!b.closest(`${DIALOG_OWN},[data-message-item]`) && isVisible(b)) next.add(b);
    }
    if (!rescan) { // scroll frame: visibility of known/label-matched candidates only, no composer/pane/label scans
      for (const el of [...this.knownFloating, ...this.labelFloating]) {
        const r = bounds(el);
        if (el.isConnected && r.width >= 18 && r.height >= 18 && r.width <= 220 && r.height <= 72 && isVisible(el)) next.add(el);
      }
      syncAttrSet(this.scrollBtnSet, next, 'data-mcb-scroll-bottom');
      return;
    }
    const scope = chatScope(), comp = findComposer();
    this.markComposerSend(comp, scope ? findChatPane(scope).rect.width : innerWidth);
    if (scope && comp) {
      const pane = findChatPane(scope), ar = (findComposerCard(comp, pane.rect.width) || comp).getBoundingClientRect();
      if (ar.width >= 40 && ar.height >= 10) {
        let root = scope;
        while (root.parentElement && !root.contains(comp)) root = root.parentElement;
        this.floating ??= [...root.querySelectorAll(`:is(button,[role="button"],a):not(:is(${ROW},${OWN},[data-mcb-gen]) *)`)];
        const labelRe = /查看更多|[跳回]到底部|新消息|\d+\s*(?:条消息|(?:new\s*)?messages?)|(?:scroll|jump)\s*to\s*bottom/i;
        this.labelFloating.clear();
        for (const el of this.floating) {
          if (!el.isConnected || next.has(el) || el.closest(`${MODAL},aside,nav,header,[data-mcb-bg-card],[data-mcb-code-toolbar],[data-mcb-actions],pre,code`)) continue;
          const lbl = `${cleanText(el)} ${el.getAttribute('aria-label') || ''} ${(el as HTMLElement).title || ''} ${el.querySelector('[aria-label]')?.getAttribute('aria-label') || ''}`;
          if (labelRe.test(lbl)) this.labelFloating.add(el); // may appear on scroll even if hidden now
          const r = bounds(el);
          if (!isVisible(el) || r.width < 18 || r.height < 18 || r.width > 220 || r.height > 72) continue;
          const gap = ar.top - r.bottom, cx = (r.left + r.right) / 2, svg = el.querySelector('svg');
          const posOk = Math.abs(cx - (pane.rect.left + pane.rect.width / 2)) <= pane.rect.width * 0.22 || (pane.rect.right - r.right <= 140 && r.left >= pane.rect.left + pane.rect.width * 0.45);
          if (labelRe.test(lbl) || (gap >= -8 && gap <= 180 && posOk && hasRadius(getComputedStyle(el)) && !!svg && /down|arrow|chevron|bottom|向下|底部/i.test(`${lbl} ${svg.getAttribute('class') || ''} ${svg.getAttribute('aria-label') || ''}`))) next.add(el);
        }
      }
    }
    this.knownFloating = new Set(next);
    syncAttrSet(this.scrollBtnSet, next, 'data-mcb-scroll-bottom');
  }

  // 提问文本采集缓存（astra P1-3）：按元素缓存全文，dirty 行/路由切换精确失效，
  // 无关刷新不再对全部用户消息做 TreeWalker 全文提取。Map 在每次采集时剪掉已断开元素。
  private questionText = new Map<Element, string>();
  invalidateQuestions(rows?: Iterable<Element>): void {
    if (!rows) { this.questionText.clear(); return; }
    for (const el of [...this.questionText.keys()])
      for (const row of rows) if (row === el || row.contains(el) || el.contains(row)) { this.questionText.delete(el); break; }
  }

  getChat(): ChatSnapshot & { via: string } {
    const scroll = findScrollContainer(), chat = scroll || findMessageLog() || document;
    for (const el of [...this.questionText.keys()]) if (!el.isConnected) this.questionText.delete(el);
    // Preview title is truncated to 512 chars, but search text stays FULL: a keyword past the
    // preview head must still match (batch-3 head-only search was reverted for this).
    const fullText = (el: Element): string => {
      const sur = el.querySelector('[data-message-accessibility-surrogate]');
      let raw = sur ? (sur.textContent || '') : '';
      if (!raw) {
        const skipBar = !!el.querySelector('.mcb-code-bar'), walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode())
          if (!skipBar || !n.parentElement?.closest('.mcb-code-bar')) raw += `${n.nodeValue} `;
      }
      return raw.replace(/\s+/g, ' ').trim().replace(/^(用户消息|助手消息|你|You)\s*[:：]\s*/i, '');
    };
    const cachedText = (el: Element): string => {
      const hit = this.questionText.get(el);
      if (hit !== undefined) return hit;
      const text = fullText(el);
      this.questionText.set(el, text);
      return text;
    };
    for (const sel of USER_SELS) {
      const questions: ChatSnapshot['questions'] = [];
      for (const element of chat.querySelectorAll<HTMLElement>(sel)) {
        const parent = element.parentElement?.closest(sel);
        const searchText = cachedText(element), text = searchText.slice(0, 512);
        if (element.closest(`${OWN},[data-hatch-status-panel-surface]`) || (parent && chat.contains(parent) && cachedText(parent) === searchText)) continue;
        if (text || element.dataset.messageId) questions.push({ element, text: text || '图片或附件', searchText: searchText || '图片或附件' });
      }
      if (questions.length) return { scroll, via: sel, questions };
    }
    return { scroll, via: 'none', questions: [] };
  }
  dispose(): void { this.questionText.clear(); this.scrollRO?.disconnect(); this.observedScroll = null; this.anchorEl?.removeAttribute('data-mcb-no-anchor'); this.anchorEl = null; syncAttrSet(this.sendBtnSet, new Set(), 'data-mcb-send'); }
}
