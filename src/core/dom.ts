export function mountStyle(id: string, css = ''): HTMLStyleElement {
  const sheet = document.createElement('style');
  sheet.id = id; sheet.dataset.mcbGen = '1'; sheet.textContent = css;
  return (document.head || document.documentElement).appendChild(sheet);
}
export const bounds = (el: Element) => el.getBoundingClientRect();
export const OWN = '#mcb-root,#mcb-bg-layer,#mcb-native-embed,#mcb-timeline,#mcb-export,#mcb-export-copy,#mcb-export-select'; // own UI: never a blocking overlay (I8)
export const ROW = '[data-message-item],[data-message-role]';
export const DIALOG = '[role="dialog"],[aria-modal="true"],dialog[open]';
export const EDITOR = 'textarea,[contenteditable]:not([contenteditable="false"]),[role="textbox"]';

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

/**
 * CSS drives a surface's enter/leave motion from `data-state` (Muse's own convention); this only keeps a leaving surface
 * mounted until its own exit animations end, and hides it at once when none runs (reduced motion, engines without them).
 */
export function afterExit(el: HTMLElement, hide: () => void): void {
  const own = () => (typeof el.getAnimations === 'function' ? el.getAnimations() : []).filter((a) => a.playState === 'running');
  const last = Math.max(0, ...own().map((a) => Number(a.effect?.getComputedTiming().endTime)).filter(Number.isFinite));
  // Only a surface marked closed may be hidden: an reopened one must never be tucked away by a stale call.
  if (el.dataset.state !== 'closed') return;
  if (!(last > 0)) { hide(); return; }
  let timer = 0;
  const done = () => { clearTimeout(timer); for (const ev of ['animationend', 'animationcancel']) el.removeEventListener(ev, onEnd); if (el.dataset.state === 'closed') hide(); };
  const onEnd = (e: Event) => { if (e.target === el && (e.type === 'animationcancel' || !own().length)) done(); };
  timer = window.setTimeout(done, last + 80);
  for (const ev of ['animationend', 'animationcancel']) el.addEventListener(ev, onEnd);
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

export const scrollLimit = (scroll: HTMLElement): number => Math.max(0, scroll.scrollHeight - scroll.clientHeight);

export function isReversedScroll(scroll: HTMLElement): boolean {
  if (scroll.scrollTop < 0) return true;
  const { flexDirection } = getComputedStyle(scroll);
  return flexDirection === 'column-reverse' || flexDirection === 'row-reverse';
}

export const isAtBottom = (scrollTop: number, max: number, reversed: boolean): boolean =>
  max > 0 && (reversed ? scrollTop >= -2 : scrollTop >= max - 2);

export interface ScrollAnchorMetrics {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  reversed: boolean;
  scrollingDown: boolean;
}

/** Suppress browser scroll anchoring near the visual top or during downward scroll so column-reverse chats don't snap back up. */
export function shouldSuppressScrollAnchor({ scrollTop, scrollHeight, clientHeight, reversed, scrollingDown }: ScrollAnchorMetrics): boolean {
  const max = Math.max(0, scrollHeight - clientHeight);
  if (max <= 0 || isAtBottom(scrollTop, max, reversed)) return false;
  if (scrollingDown) return true;
  const topEdge = reversed ? -max : 0;
  return scrollTop - topEdge <= Math.max(240, Math.round(clientHeight * 0.6));
}

export function syncScrollAnchor(scrollEl: HTMLElement | null, prev: HTMLElement | null, scrollingDown = false): HTMLElement | null {
  if (prev && prev !== scrollEl) prev.removeAttribute('data-mcb-no-anchor');
  if (!scrollEl?.isConnected) return null;
  const suppress = shouldSuppressScrollAnchor({
    scrollTop: scrollEl.scrollTop, scrollHeight: scrollEl.scrollHeight, clientHeight: scrollEl.clientHeight,
    reversed: isReversedScroll(scrollEl), scrollingDown,
  });
  if (suppress) {
    if (scrollEl.getAttribute('data-mcb-no-anchor') !== '1') scrollEl.setAttribute('data-mcb-no-anchor', '1');
    return scrollEl;
  }
  if (scrollEl.hasAttribute('data-mcb-no-anchor')) scrollEl.removeAttribute('data-mcb-no-anchor');
  return null;
}

export function watchScrollAnchor(
  getScroll: () => HTMLElement | null,
  onSync: (sc: HTMLElement | null, down: boolean) => void,
  signal: AbortSignal,
) {
  let downUntil = 0, timer: ReturnType<typeof setTimeout> | undefined, lastEl: HTMLElement | null = null, lastTop = 0, touchY: number | null = null;
  const apply = (sc: HTMLElement | null, down: boolean) => {
    if (down) {
      downUntil = Date.now() + 600;
      clearTimeout(timer);
      timer = setTimeout(() => { if (!signal.aborted) onSync(getScroll(), Date.now() < downUntil); }, 620);
    }
    onSync(sc, down || Date.now() < downUntil);
  };
  const cancelDown = (sc: HTMLElement | null) => { downUntil = 0; clearTimeout(timer); onSync(sc, false); };
  const reset = () => { downUntil = 0; lastEl = null; touchY = null; clearTimeout(timer); };
  signal.addEventListener('abort', reset, { once: true });
  document.addEventListener('wheel', (e) => {
    const sc = getScroll();
    if (!sc || !(e.target instanceof Node) || !sc.contains(e.target)) return;
    if (e.deltaY > 0) apply(sc, true);
    else if (e.deltaY < 0) cancelDown(sc);
  }, { capture: true, passive: true, signal });
  document.addEventListener('touchstart', (e) => { touchY = e.touches[0]?.clientY ?? null; }, { capture: true, passive: true, signal });
  document.addEventListener('touchmove', (e) => {
    const y = e.touches[0]?.clientY;
    if (y == null) return;
    const delta = touchY != null ? touchY - y : 0;
    touchY = y;
    const sc = getScroll();
    if (!sc || !(e.target instanceof Node) || !sc.contains(e.target)) return;
    if (delta > 2) apply(sc, true);
    else if (delta < -2) cancelDown(sc);
  }, { capture: true, passive: true, signal });
  document.addEventListener('keydown', (e) => {
    if (e.target instanceof Element && e.target.closest(`${EDITOR},input,select,${OWN}`)) return;
    if (/^(?:ArrowDown|PageDown|End| )$/.test(e.key)) apply(getScroll(), true);
    else if (/^(?:ArrowUp|PageUp|Home)$/.test(e.key)) cancelDown(getScroll());
  }, { capture: true, passive: true, signal });
  return {
    onScroll: (sc: HTMLElement | null) => {
      const down = !!sc && lastEl === sc && sc.scrollTop > lastTop + 0.5;
      if (sc) { lastEl = sc; lastTop = sc.scrollTop; }
      apply(sc, down);
    },
    reset,
  };
}

/** Re-evaluate the tab stops after tab changes, filtering and disclosure toggles. */
export function trapTab(event: KeyboardEvent, panel: HTMLElement): void {
  const stops = [...panel.querySelectorAll<HTMLElement>('button,input,textarea,select,summary,a[href],[tabindex]')]
    .filter(el => el.tabIndex >= 0 && !el.matches(':disabled,input[type=hidden]') && !el.closest('[hidden],[inert]') &&
      (!el.closest('details:not([open])') || el.tagName === 'SUMMARY') && getComputedStyle(el).display !== 'none');
  const first = stops[0], last = stops.at(-1);
  if (!first || (panel.contains(event.target as Node) && document.activeElement !== (event.shiftKey ? first : last))) return;
  event.preventDefault(); (event.shiftKey ? last! : first).focus({ preventScroll: true });
}
