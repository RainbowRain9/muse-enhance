import { TIMELINE_DEFAULTS } from '../../config/defaults';
import { isBlockingOverlayOpen } from '../../core/overlay';
import type { ChatSnapshot, FeatureContext, FeaturePlugin, TimelineConfig } from '../../types/config';
import { chatBounds, RAIL_WIDTH, sidePanels, timelineLayout } from './layout';
import { edgeScrollTop, isAtBottom, isReversedScroll, jumpScrollTop, scrollLimit } from './scroll';
import css from './style.css?inline';
import { TimelineView } from './view';

const keys = Object.keys(TIMELINE_DEFAULTS) as (keyof TimelineConfig)[];
const behavior = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');

class Timeline {
  private readonly view = new TimelineView((i) => this.jump(i), (b) => this.edge(b));
  private readonly sheet = document.createElement('style');
  private readonly resize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.schedule()) : null;
  private readonly layoutObs = new MutationObserver((rs) => this.schedule(rs.some((r) => r.type === 'childList')));
  private readonly events = new AbortController();
  private readonly pane: HTMLElement | null;
  private sides: HTMLElement[] = [];
  private questions: ChatSnapshot['questions'] = [];
  private config: TimelineConfig = TIMELINE_DEFAULTS;
  private route = location.href;
  private frame = 0; private measure = true; private rebind = false; private reversed = false;
  private flash?: HTMLElement; private flashTimer?: ReturnType<typeof setTimeout>;

  constructor(private readonly root: HTMLElement, private readonly scroll: HTMLElement) {
    this.pane = scroll.closest('[data-hatch-chat-content],[data-hatch-chat-composer-anchor]');
    this.sheet.id = 'mcb-timeline-style'; this.sheet.textContent = css;
    (document.head || document.documentElement).appendChild(this.sheet);
    root.appendChild(this.view.nav);
    const { signal } = this.events;
    window.addEventListener('resize', () => this.schedule(true), { signal, passive: true });
    document.addEventListener('fullscreenchange', () => this.schedule(), { signal });
    document.addEventListener('scroll', (e) => {
      if (e.target === scroll) this.schedule(false, false);
      else if (e.target === document || (e.target instanceof Element && e.target.contains(scroll))) this.schedule();
    }, { capture: true, signal, passive: true });
    this.observeLayout();
  }

  private observeLayout() {
    this.layoutObs.disconnect(); this.resize?.disconnect();
    this.sides = sidePanels(this.pane ?? this.scroll);
    const watch = (n: HTMLElement) => { this.resize?.observe(n); this.layoutObs.observe(n, { attributes: true, attributeFilter: ['class', 'style', 'hidden', 'aria-hidden'], childList: true }); };
    this.resize?.observe(this.scroll);
    for (let n: HTMLElement | null = this.pane ?? this.scroll; n && n !== document.body; n = n.parentElement) { watch(n); if (n.hasAttribute('data-hatch-full-page-shell')) break; }
    for (const s of this.sides) watch(s);
    this.layoutObs.observe(this.root, { attributes: true, attributeFilter: ['class'], childList: true });
    const st = document.getElementById('mcb-settings');
    if (st) this.layoutObs.observe(st, { attributes: true, attributeFilter: ['hidden'] });
    this.layoutObs.observe(document.body, { childList: true });
    for (const c of document.body.children) {
      if (!(c instanceof HTMLElement) || c === this.root || c.id === 'mcb-bg-layer' || c.contains(this.scroll) || /^(SCRIPT|STYLE|LINK)$/.test(c.tagName)) continue;
      this.layoutObs.observe(c, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-hidden', 'data-state', 'open', 'style', 'class'] });
    }
  }

  matches = (root: HTMLElement, scroll: HTMLElement) => this.root === root && this.scroll === scroll && this.pane === scroll.closest('[data-hatch-chat-content],[data-hatch-chat-composer-anchor]');

  refresh(questions: ChatSnapshot['questions'], config: TimelineConfig) {
    if (location.href !== this.route) { this.route = location.href; this.view.close(); }
    if (!this.view.nav.isConnected) this.root.appendChild(this.view.nav);
    if (!this.sheet.isConnected) (document.head || document.documentElement).appendChild(this.sheet);
    this.questions = questions; this.view.setQuestions(questions); this.configure(config);
  }

  configure(config: TimelineConfig) { this.config = config; this.view.configure(config); this.schedule(); }

  private schedule(rebind = false, measure = true) {
    this.rebind ||= rebind; this.measure ||= measure;
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (this.rebind) this.observeLayout();
      if (this.measure) this.place();
      this.rebind = this.measure = false; this.track();
    });
  }

  private place() {
    const nav = this.view.nav;
    if (isBlockingOverlayOpen()) { nav.hidden = true; this.view.close(); return; }
    this.reversed = isReversedScroll(this.scroll);
    const l = timelineLayout(chatBounds(this.scroll, this.pane, this.sides), this.config, innerWidth);
    nav.hidden = !l;
    if (!l) { this.view.close(); document.documentElement.style.removeProperty('--mcb-timeline-reserve'); return; }
    nav.style.left = `${l.left}px`; nav.style.top = `${l.top}px`;
    nav.style.setProperty('--tl-width', `${l.panelWidth}px`); nav.style.setProperty('--tl-height', `${l.maxHeight}px`); nav.style.setProperty('--tl-rail', `${RAIL_WIDTH}px`);
    nav.dataset.small = String(l.small); nav.dataset.panelSide = l.panelSide;
    const res = `${2 * (RAIL_WIDTH + this.config.timelineOffset + 6)}px`, s = document.documentElement.style;
    if (s.getPropertyValue('--mcb-timeline-reserve') !== res) s.setProperty('--mcb-timeline-reserve', res);
  }

  private track() {
    const n = this.questions.length;
    if (this.view.nav.hidden || !n) return;
    if (isAtBottom(this.scroll.scrollTop, scrollLimit(this.scroll), this.reversed)) { this.view.highlight(n - 1); return; }
    const rect = this.scroll.getBoundingClientRect(), probe = rect.top + rect.height * 0.38;
    const desc = n > 1 && this.questions[0].element.getBoundingClientRect().top > this.questions[n - 1].element.getBoundingClientRect().top;
    let lo = 0, hi = n;
    while (lo < hi) { const mid = (lo + hi) >>> 1, top = this.questions[mid].element.getBoundingClientRect().top; if (desc ? top > probe : top <= probe) lo = mid + 1; else hi = mid; }
    this.view.highlight(desc ? Math.min(n - 1, lo) : Math.max(0, lo - 1));
  }

  private jump(index: number) {
    const target = this.questions[index]?.element;
    if (!target?.isConnected) return;
    const rect = this.scroll.getBoundingClientRect();
    this.scroll.scrollTo({ top: jumpScrollTop({ scrollTop: this.scroll.scrollTop, scrollHeight: this.scroll.scrollHeight, clientHeight: this.scroll.clientHeight, containerTop: rect.top, targetTop: target.getBoundingClientRect().top, offset: Math.min(92, rect.height * 0.2), reversed: this.reversed }), behavior: behavior() });
    this.view.highlight(index); this.clearFlash();
    const el = target.querySelector<HTMLElement>('[data-mcb-msg-surface="user"]') ?? target.querySelector<HTMLElement>('[data-mcb-msg-surface]') ?? target;
    this.flash = el; el.classList.add('mcb-flash');
    this.flashTimer = setTimeout(() => this.clearFlash(), 1200);
  }

  private clearFlash() { clearTimeout(this.flashTimer); this.flash?.classList.remove('mcb-flash'); this.flash = undefined; }
  private edge(bottom: boolean) { this.scroll.scrollTo({ top: edgeScrollTop(this.reversed, bottom, scrollLimit(this.scroll)), behavior: behavior() }); }

  dispose() {
    this.events.abort(); this.resize?.disconnect(); this.layoutObs.disconnect(); cancelAnimationFrame(this.frame);
    this.clearFlash(); this.view.dispose(); this.sheet.remove(); document.documentElement.style.removeProperty('--mcb-timeline-reserve');
  }
}

let current: Timeline | undefined, previous: TimelineConfig = TIMELINE_DEFAULTS;
const dispose = () => { current?.dispose(); current = undefined; };
function refresh(ctx: FeatureContext) {
  previous = ctx.getConfig();
  const root = document.getElementById('mcb-root');
  if (!root || !previous.timeline || !ctx.getChat) return dispose();
  const { scroll, questions } = ctx.getChat();
  if (!scroll || questions.length < 2) return dispose();
  if (!current?.matches(root, scroll)) { dispose(); current = new Timeline(root, scroll); }
  current.refresh(questions, previous);
}

export const timelinePlugin: FeaturePlugin = {
  id: 'timeline', name: 'Timeline 提问目录', onRefresh: refresh,
  onAppearance(ctx) {
    const next = ctx.getConfig();
    if (previous.timeline !== next.timeline) return refresh(ctx);
    if (current && keys.some((k) => previous[k] !== next[k])) current.configure(next);
    previous = next;
  },
  dispose,
};
