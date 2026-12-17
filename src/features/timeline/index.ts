import { mountStyle, bounds, setVars, watchViewport } from '../../core/dom';
import { TIMELINE_DEFAULTS } from '../../config/defaults';
import { hostModalOpen, isBlockingOverlayOpen } from '../../core/overlay';
import type { ChatSnapshot, FeatureContext, FeaturePlugin, TimelineConfig } from '../../types/config';
import { chatBounds, composerTop, dockFraction, dragDock, findComposerEditor, mobileDock, peekLimits, RAIL_WIDTH, SAFE_EDGE, sidePanels, timelineLayout, usesDrawer, type MobileDock } from './layout';
import { edgeScrollTop, isAtBottom, isReversedScroll, jumpScrollTop, scrollLimit } from './scroll';
import { timelineCss as css } from '../../styles';
import { TimelineView } from './view';

const PANE = '[data-hatch-chat-content],[data-hatch-chat-composer-anchor]';
const keys = Object.keys(TIMELINE_DEFAULTS) as (keyof TimelineConfig)[];
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Touch devices shrink the viewport for the soft keyboard without a width change, unlike a rotation or a window resize. */
const coarse = () => matchMedia('(hover: none), (pointer: coarse)').matches;
const behavior = (): ScrollBehavior => reduced() ? 'instant' : 'smooth';

class Timeline {
  private readonly view = new TimelineView((i) => this.jump(i), (b) => this.edge(b), (dx, dy, end) => this.drag(dx, dy, end));
  private readonly sheet = mountStyle('mcb-timeline-style', css);
  private readonly resize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.schedule()) : null;
  private readonly layoutObs = new MutationObserver((rs) => this.schedule(rs.some((r) => r.type === 'childList')));
  private readonly events = new AbortController();
  private readonly pane: HTMLElement | null;
  private sides: HTMLElement[] = [];
  private questions: ChatSnapshot['questions'] = [];
  private config: TimelineConfig = TIMELINE_DEFAULTS;
  private dock: MobileDock | null = null; private dragging = false; private home: MobileDock | null = null; private full = 0; private fullW = 0;
  /** 手机端停靠可用的横向跨度，以及被键盘 / 贴边预览临时压缩后剩余的纵向空间（视口坐标）。 */
  private zone = { vw: 0, vh: 0, span: { lo: 0, hi: 0 }, room: { lo: 0, hi: 0 } };
  private route = location.href;
  private frame = 0; private measure = true; private rebind = false; private reversed = false;
  private flash?: HTMLElement; private flashTimer?: ReturnType<typeof setTimeout>;

  constructor(private readonly root: HTMLElement, private readonly scroll: HTMLElement, private readonly persist?: FeatureContext['setConfig']) {
    this.pane = scroll.closest(PANE);
    this.mount(false);
    const { signal } = this.events;
    window.addEventListener('resize', () => this.schedule(true), { signal, passive: true });
    watchViewport(() => this.schedule(), signal);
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
    const composer = findComposerEditor(this.pane);
    if (composer) this.resize?.observe(composer);
    for (let n: HTMLElement | null = this.pane ?? this.scroll; n && n !== document.body; n = n.parentElement) { watch(n); if (n.hasAttribute('data-hatch-full-page-shell')) break; }
    for (const s of this.sides) watch(s);
    this.layoutObs.observe(this.root, { attributes: true, attributeFilter: ['class'], childList: true });
    const st = document.getElementById('mcb-settings');
    if (st) this.layoutObs.observe(st, { attributes: true, attributeFilter: ['hidden'] });
    this.layoutObs.observe(document.body, { childList: true });
    for (const c of document.body.children) {
      if (!(c instanceof HTMLElement) || c === this.root || c.id === 'mcb-bg-layer' || c.hasAttribute('data-mcb-gen') || c.contains(this.scroll) || /^(SCRIPT|STYLE|LINK)$/.test(c.tagName)) continue;
      this.layoutObs.observe(c, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-hidden', 'data-state', 'open', 'style', 'class'] });
    }
  }

  matches = (root: HTMLElement, scroll: HTMLElement) => this.root === root && this.scroll === scroll && this.pane === scroll.closest(PANE);

  refresh(questions: ChatSnapshot['questions'], config: TimelineConfig) {
    if (location.href !== this.route) { this.route = location.href; this.view.close(); }
    if (!this.view.nav.isConnected || !this.view.scrim.isConnected) this.mount(this.view.nav.dataset.drawer === 'true');
    if (!this.sheet.isConnected) (document.head || document.documentElement).appendChild(this.sheet);
    this.questions = questions; this.view.setQuestions(questions); this.configure(config);
  }

  /** The open sheet must escape transformed/overflowing chat or settings hosts; desktop stays in the root. */
  private mount(drawer: boolean) {
    const body = document.body || this.root, host = drawer ? body : this.root;
    if (this.view.nav.parentElement !== host) host.appendChild(this.view.nav);
    if (this.view.scrim.parentElement !== body) body.appendChild(this.view.scrim);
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
    if (isBlockingOverlayOpen() || hostModalOpen()) { nav.hidden = true; this.view.close(); return; }
    this.reversed = isReversedScroll(this.scroll);
    const vv = window.visualViewport, height = vv?.height || innerHeight, offset = vv?.offsetTop || 0;
    const editorTop = composerTop(this.pane);
    const visibleEditor = editorTop != null && editorTop - offset > height * 0.35 ? editorTop - offset : null;
    const peek = peekLimits(), rest = chatBounds(this.scroll, this.pane, this.sides, editorTop);
    // 贴边预览打开时的可用区另算一份：它只临时钳制停靠点，不改写用户记住的位置。
    const box = peek.top == null && peek.left == null ? rest : chatBounds(this.scroll, this.pane, this.sides, editorTop, peek);
    const l = timelineLayout(box, this.config, innerWidth);
    const drawer = usesDrawer(!!l?.small, innerWidth);
    const limit = peek.top == null ? height : Math.min(height, peek.top - offset);
    // 软键盘只压缩可视区、不改变宽度：停靠点仍按键盘弹出前的整屏高度计算，只有被遮住时才让位。
    if (!(coarse() && innerWidth === this.fullW)) { this.fullW = innerWidth; this.full = height; } else this.full = Math.max(this.full, height);
    const cs = getComputedStyle(document.documentElement), safe = (side: 'left' | 'right') => parseFloat(cs.getPropertyValue(`--mcb-safe-${side}`)) || 0;
    const band = { lo: rest.top - offset, hi: rest.bottom - offset };
    this.zone = { vw: innerWidth, vh: this.full, span: peek.left == null ? { lo: safe('left'), hi: innerWidth - safe('right') } : { lo: 0, hi: peek.left }, room: { lo: Math.max(band.lo, SAFE_EDGE), hi: Math.min(band.hi, limit, visibleEditor ?? height, height - SAFE_EDGE) } };
    const dock = drawer && limit > 0 ? mobileDock(innerWidth, this.full, this.zone.span, band, this.config.timelinePosition, this.config.timelineDock / 100, this.zone.room) : null;
    this.view.setDrawer(drawer);
    this.mount(drawer);
    const reserve = drawer || !l ? '' : `${2 * (RAIL_WIDTH + this.config.timelineOffset + 6)}px`;
    setVars(document.documentElement, { timelineReserve: reserve });
    nav.hidden = drawer ? !dock : !l;
    if (nav.hidden) return this.view.close();
    nav.dataset.small = String(drawer || !!l?.small);
    nav.dataset.panelSide = l?.panelSide ?? 'start';
    if (dock) {
      nav.style.left = nav.style.top = '';
      // 拖动期间坐标归指针管，布局刷新不得把抓手拉回停靠点。
      if (!this.dragging) { const from = this.dock; this.dock = dock; setVars(nav, { x: `${dock.left}px`, y: `${dock.top}px`, rail: `${dock.size}px` }, '--tl-'); this.glide(from, dock); }
    } else if (l) {
      nav.style.left = `${l.left}px`; nav.style.top = `${l.top}px`;
      setVars(nav, { x: '', y: '', width: `${l.panelWidth}px`, height: `${l.maxHeight}px`, rail: `${RAIL_WIDTH}px` }, '--tl-');
    }
  }

  /** FLIP：药丸从原位置滑到导航节点刚拿到的新坐标；导航节点自身不做补间，免得与抽屉退场相互干扰。 */
  private glide(from: MobileDock | null, to: MobileDock) {
    if (!from || from.left === to.left && from.top === to.top || reduced()) return;
    this.view.rail.animate?.([{ transform: `translate(${from.left - to.left}px,${from.top - to.top}px)` }, { transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.15,1,.4,1)' });
  }

  /** 拖动时抓手跟手（以按下时的停靠点为基准）；松手吸附到较近的一侧并把高度占比与左右侧写回配置，取消则原路返回。 */
  private drag = (dx: number, dy: number, end?: 'drop' | 'cancel') => {
    const { span, room, vw, vh } = this.zone;
    if (end) {
      this.dragging = false;
      if (end === 'cancel') { this.dock = this.home; this.home = null; return this.place(); }
      this.home = null;
      const at = this.dock;
      if (!at) return;
      const pct = Math.round(dockFraction(at.top, vh) * 100), side = at.left + at.size / 2 < vw / 2 ? 'left' : 'right';
      if (pct !== this.config.timelineDock || side !== this.config.timelinePosition) {
        this.persist?.({ timelineDock: pct, timelinePosition: side });
        this.config = { ...this.config, timelineDock: pct, timelinePosition: side };
      }
      return this.place();
    }
    const at = (this.home ??= this.dock) && dragDock(this.home, dx, dy, span, room);
    if (!at) return;
    this.dragging = true; this.dock = at;
    setVars(this.view.nav, { x: `${at.left}px`, y: `${at.top}px` }, '--tl-');
  }

  private track() {
    const n = this.questions.length;
    if (this.view.nav.hidden || !n) return;
    if (isAtBottom(this.scroll.scrollTop, scrollLimit(this.scroll), this.reversed)) { this.view.highlight(n - 1); return; }
    const rect = bounds(this.scroll), probe = rect.top + rect.height * 0.38;
    const topAt = (i: number) => bounds(this.questions[i].element).top;
    const desc = n > 1 && topAt(0) > topAt(n - 1);
    let lo = 0, hi = n;
    while (lo < hi) { const mid = (lo + hi) >>> 1, top = topAt(mid); if (desc ? top > probe : top <= probe) lo = mid + 1; else hi = mid; }
    this.view.highlight(desc ? Math.min(n - 1, lo) : Math.max(0, lo - 1));
  }

  private jump(index: number) {
    const target = this.questions[index]?.element;
    if (!target?.isConnected) return;
    const rect = bounds(this.scroll), { scrollTop, scrollHeight, clientHeight } = this.scroll;
    this.scroll.scrollTo({ top: jumpScrollTop({ scrollTop, scrollHeight, clientHeight, containerTop: rect.top, targetTop: bounds(target).top, offset: Math.min(92, rect.height * 0.2), reversed: this.reversed }), behavior: behavior() });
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

let current: Timeline | undefined, previous: TimelineConfig = TIMELINE_DEFAULTS, lastQuestions: ChatSnapshot['questions'] = [], lastHref = '';
const dispose = () => { current?.dispose(); current = undefined; lastQuestions = []; lastHref = ''; };
function refresh(ctx: FeatureContext) {
  const before = previous;
  previous = ctx.getConfig();
  const root = document.getElementById('mcb-root');
  if (!root || !previous.timeline || !ctx.getChat) return dispose();
  const { scroll, questions } = ctx.getChat();
  if (!scroll || questions.length < 2) return dispose();
  // Same route, config and question set: layout/scroll observers already keep placement current.
  if (current?.matches(root, scroll) && location.href === lastHref && keys.every((k) => before[k] === previous[k])
    && questions.length === lastQuestions.length && questions.every((q, i) => q.element === lastQuestions[i].element && q.text === lastQuestions[i].text && q.searchText === lastQuestions[i].searchText)
    && document.getElementById('mcb-timeline')?.isConnected) return;
  if (!current?.matches(root, scroll)) { dispose(); current = new Timeline(root, scroll, ctx.setConfig); }
  // 缓存赋值在 dispose 之后（astra P1-3）：dispose 会清 lastQuestions，先赋值会被抹掉
  lastQuestions = questions; lastHref = location.href;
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
