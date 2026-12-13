import { TIMELINE_DEFAULTS } from '../../config/defaults';
import { isBlockingOverlayOpen } from '../../core/overlay';
import type { ChatSnapshot, FeatureContext, FeaturePlugin, TimelineConfig } from '../../types/config';
import { chatBounds, RAIL_WIDTH, sidePanels, timelineLayout } from './layout';
import { edgeScrollTop, isAtBottom, isReversedScroll, jumpScrollTop, scrollLimit } from './scroll';
import { TimelineView } from './view';
import css from './style.css?inline';

const keys = Object.keys(TIMELINE_DEFAULTS) as (keyof TimelineConfig)[];
const behavior = (): ScrollBehavior => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';

class Timeline {
  private readonly view = new TimelineView((index) => this.jump(index), (bottom) => this.edge(bottom));
  private readonly sheet = document.createElement('style');
  private readonly resize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.schedule()) : null;
  private readonly layoutObserver = new MutationObserver((records) => {
    this.schedule(records.some((record) => record.type === 'childList'));
  });
  private readonly events = new AbortController();
  private readonly root: HTMLElement;
  private readonly scroll: HTMLElement;
  private readonly pane: HTMLElement | null;
  private sides: HTMLElement[] = [];
  private questions: ChatSnapshot['questions'] = [];
  private config: TimelineConfig = TIMELINE_DEFAULTS;
  private route = location.href;
  private frame = 0;
  private measure = true;
  private rebind = false;
  private reversed = false;
  private flash?: HTMLElement;
  private flashTimer?: ReturnType<typeof setTimeout>;

  constructor(root: HTMLElement, scroll: HTMLElement) {
    this.root = root;
    this.scroll = scroll;
    this.pane = scroll.closest('[data-hatch-chat-content], [data-hatch-chat-composer-anchor]');
    this.sheet.id = 'mcb-timeline-style';
    this.sheet.textContent = css;
    (document.head || document.documentElement).appendChild(this.sheet);
    root.appendChild(this.view.nav);
    const { signal } = this.events;
    window.addEventListener('resize', () => this.schedule(true), { signal, passive: true });
    document.addEventListener('scroll', (event) => {
      if (event.target === scroll) this.schedule(false, false);
      else if (event.target === document || (event.target instanceof Element && event.target.contains(scroll))) this.schedule();
    }, { capture: true, signal, passive: true });
    this.observeLayout();
  }

  private observeLayout() {
    this.layoutObserver.disconnect();
    this.resize?.disconnect();
    this.sides = sidePanels(this.pane ?? this.scroll);
    const watch = (node: HTMLElement) => {
      this.resize?.observe(node);
      this.layoutObserver.observe(node, { attributes: true, attributeFilter: ['class', 'style', 'hidden', 'aria-hidden'], childList: true });
    };
    // 只监听布局外壳，不监听流式输出的整棵消息树。
    this.resize?.observe(this.scroll);
    for (let node: HTMLElement | null = this.pane ?? this.scroll; node && node !== document.body; node = node.parentElement) {
      watch(node);
      if (node.hasAttribute('data-hatch-full-page-shell')) break;
    }
    for (const side of this.sides) watch(side);
    this.layoutObserver.observe(this.root, { attributes: true, attributeFilter: ['class'], childList: true });
    const settings = document.getElementById('mcb-settings');
    if (settings) this.layoutObserver.observe(settings, { attributes: true, attributeFilter: ['hidden'] });
    // 全屏灯箱等浮层常以 Portal 直接挂到 body：只看 body 的直接子节点（不 subtree），
    // 挂载/卸载后触发重新布局；卸载后 place() 自然恢复。
    this.layoutObserver.observe(document.body, { childList: true });
  }

  matches(root: HTMLElement, scroll: HTMLElement): boolean {
    return this.root === root && this.scroll === scroll && this.pane === scroll.closest('[data-hatch-chat-content], [data-hatch-chat-composer-anchor]');
  }

  refresh(questions: ChatSnapshot['questions'], config: TimelineConfig) {
    if (location.href !== this.route) {
      this.route = location.href;
      this.view.close();
    }
    if (!this.view.nav.isConnected) this.root.appendChild(this.view.nav);
    if (!this.sheet.isConnected) (document.head || document.documentElement).appendChild(this.sheet);
    this.questions = questions;
    this.view.setQuestions(questions);
    this.configure(config);
  }

  configure(config: TimelineConfig) {
    this.config = config;
    this.view.configure(config);
    this.schedule();
  }

  private schedule(rebind = false, measure = true) {
    this.rebind ||= rebind;
    this.measure ||= measure;
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (this.rebind) this.observeLayout();
      if (this.measure) this.place();
      this.rebind = this.measure = false;
      this.track();
    });
  }

  private place() {
    const nav = this.view.nav;
    // 全屏图片灯箱等阻塞浮层打开时，Timeline 整体让位而不是与浮层比 z-index。
    if (isBlockingOverlayOpen()) {
      nav.hidden = true;
      this.view.close();
      document.documentElement.style.removeProperty('--mcb-timeline-reserve');
      return;
    }
    this.reversed = isReversedScroll(this.scroll);
    const bounds = chatBounds(this.scroll, this.pane, this.sides);
    const layout = timelineLayout(bounds, this.config, innerWidth);
    nav.hidden = !layout;
    if (!layout) {
      this.view.close();
      document.documentElement.style.removeProperty('--mcb-timeline-reserve');
      return;
    }
    nav.style.left = `${layout.left}px`;
    nav.style.top = `${layout.top}px`;
    nav.style.setProperty('--tl-width', `${layout.panelWidth}px`);
    nav.style.setProperty('--tl-height', `${layout.maxHeight}px`);
    nav.style.setProperty('--tl-rail', `${RAIL_WIDTH}px`);
    nav.dataset.small = String(layout.small);
    nav.dataset.panelSide = layout.panelSide;
    // 消息列居中，左右都要为刻度让位；窄屏也不能只留一侧。
    const reserve = 2 * (RAIL_WIDTH + this.config.timelineOffset + 6);
    const style = document.documentElement.style;
    if (style.getPropertyValue('--mcb-timeline-reserve') !== `${reserve}px`) style.setProperty('--mcb-timeline-reserve', `${reserve}px`);
  }

  private track() {
    if (this.view.nav.hidden || !this.questions.length) return;
    const { scroll } = this;
    const max = scrollLimit(scroll);
    if (isAtBottom(scroll.scrollTop, max, this.reversed)) {
      this.view.highlight(this.questions.length - 1);
      return;
    }
    const rect = scroll.getBoundingClientRect();
    const probe = rect.top + rect.height * .38;
    // 提问按 DOM 顺序排列，滚动时只测量对数个位置。
    let lo = 0, hi = this.questions.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.questions[mid].element.getBoundingClientRect().top <= probe) lo = mid + 1;
      else hi = mid;
    }
    this.view.highlight(Math.max(0, lo - 1));
  }

  private jump(index: number) {
    const target = this.questions[index]?.element;
    if (!target?.isConnected) return;
    const rect = this.scroll.getBoundingClientRect();
    const next = jumpScrollTop({
      scrollTop: this.scroll.scrollTop,
      scrollHeight: this.scroll.scrollHeight,
      clientHeight: this.scroll.clientHeight,
      containerTop: rect.top,
      targetTop: target.getBoundingClientRect().top,
      offset: Math.min(92, rect.height * .2),
      reversed: this.reversed,
    });
    this.scroll.scrollTo({ top: next, behavior: behavior() });
    this.view.highlight(index);
    this.clearFlash();
    // 高亮框贴住内层提问气泡；boot-runtime 的 markMessageSurfaces 可能尚未写入标记，此时回退到整行。
    const flashTarget = target.querySelector<HTMLElement>('[data-mcb-msg-surface="user"]')
      ?? target.querySelector<HTMLElement>('[data-mcb-msg-surface]')
      ?? target;
    this.flash = flashTarget;
    flashTarget.classList.add('mcb-flash');
    this.flashTimer = setTimeout(() => this.clearFlash(), 1200);
  }

  private clearFlash() {
    clearTimeout(this.flashTimer);
    this.flash?.classList.remove('mcb-flash');
    this.flash = undefined;
  }

  private edge(bottom: boolean) {
    const max = scrollLimit(this.scroll);
    this.scroll.scrollTo({ top: edgeScrollTop(this.reversed, bottom, max), behavior: behavior() });
  }

  dispose() {
    this.events.abort();
    this.resize?.disconnect();
    this.layoutObserver.disconnect();
    cancelAnimationFrame(this.frame);
    this.clearFlash();
    this.view.dispose();
    this.sheet.remove();
    document.documentElement.style.removeProperty('--mcb-timeline-reserve');
  }
}

let current: Timeline | undefined;
let previous: TimelineConfig = TIMELINE_DEFAULTS;
function dispose() {
  current?.dispose();
  current = undefined;
}
function refresh(ctx: FeatureContext) {
  previous = ctx.getConfig();
  const root = document.getElementById('mcb-root');
  if (!root || !previous.timeline || !ctx.getChat) return dispose();
  const { scroll, questions } = ctx.getChat();
  if (!scroll || questions.length < 2) return dispose();
  if (!current?.matches(root, scroll)) {
    dispose();
    current = new Timeline(root, scroll);
  }
  current.refresh(questions, previous);
}

export const timelinePlugin: FeaturePlugin = {
  id: 'timeline',
  name: 'Timeline 提问目录',
  onRefresh: refresh,
  onAppearance(ctx) {
    const next = ctx.getConfig();
    if (previous.timeline !== next.timeline) return refresh(ctx);
    if (current && keys.some((key) => previous[key] !== next[key])) current.configure(next);
    previous = next;
  },
  dispose,
};
