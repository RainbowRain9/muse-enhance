import { afterExit, queryIn } from '../../core/dom';
import { icon as svgIcon } from '../../core/icons';
import { trapTab } from '../../ui/controls';
import type { ChatSnapshot, TimelineConfig } from '../../types/config';

const IC = {
  list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/>',
  top: '<path d="M5 4h14m-7 16V8m-5 5 5-5 5 5"/>',
  bottom: '<path d="M5 20h14M12 4v12m-5-5 5 5 5-5"/>',
  pin: '<path d="m14 3 7 7-3.5.5-4 4-.5 4L5.5 11l4-.5 4-4L14 3ZM9 15l-6 6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
};
const ico = (k: keyof typeof IC) => svgIcon(IC[k]);

function reveal(box: HTMLElement, child: HTMLElement): void {
  const top = child.offsetTop, bottom = top + child.offsetHeight;
  if (top < box.scrollTop) box.scrollTop = Math.max(0, top - 5);
  else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight + 5;
}

export class TimelineView {
  readonly nav = document.createElement('nav');
  /** Scrim lives outside the transformed chat/root host so it can cover the real visual viewport. */
  readonly scrim = document.createElement('div');
  /** The visible pill: it glides between dock spots while the nav itself only carries the dock coordinates. */
  readonly rail: HTMLElement;
  private readonly panel: HTMLElement; private readonly ticks: HTMLElement; private readonly list: HTMLElement;
  private readonly toggle: HTMLButtonElement; private readonly pin: HTMLButtonElement; private readonly closeBtn: HTMLButtonElement;
  private readonly search: HTMLInputElement; private readonly clear: HTMLButtonElement;
  private readonly count: HTMLElement; private readonly empty: HTMLElement;
  private active = -1; private pinned = false; private clickOpen = false; private drawer = false;
  private hoverTimer?: ReturnType<typeof setTimeout>;
  private suppressClickUntil = 0;
  private titles: string[] = []; private searches: string[] = [];
  private rows: { tick: HTMLButtonElement; item: HTMLButtonElement; text: HTMLElement }[] = [];
  private readonly abort = new AbortController();

  constructor(jump: (i: number) => void, edge: (bottom: boolean) => void, private readonly onDrag?: (dx: number, dy: number, end?: 'drop' | 'cancel') => void) {
    const nav = this.nav;
    nav.id = 'mcb-timeline'; nav.hidden = true; nav.dataset.mcbGen = '1'; nav.dataset.drawer = 'false'; nav.setAttribute('aria-label', 'Timeline 提问目录');
    const action = (key: 'top' | 'bottom' | 'pin' | 'close', label: string) => {
      const group = key === 'top' || key === 'bottom' ? 'jump' : 'list';
      return `<button id="mcb-${group}-${key}" type="button" aria-label="${label}" title="${label}">${ico(key)}</button>`;
    };
    nav.innerHTML = `<div class="mcb-rail"><button id="mcb-timeline-open" type="button" aria-label="提问目录" aria-expanded="false" aria-controls="mcb-panel-list">${ico('list')}</button><div id="mcb-ticks" aria-hidden="true"></div></div>
      <div id="mcb-panel-list" hidden><div class="mcb-directory">
        <div class="mcb-list-head"><strong>提问目录</strong><span id="mcb-list-count"></span>${action('top', '回到顶部')}${action('bottom', '直达底部')}${action('pin', '固定目录')}${action('close', '关闭提问目录')}</div>
        <div class="mcb-list-search">${ico('search')}<input type="search" aria-label="搜索当前对话的提问" placeholder="搜索提问" autocomplete="off" spellcheck="false"><button type="button" aria-label="清空搜索" hidden>${ico('close')}</button></div>
        <div id="mcb-list-body"></div><div class="mcb-list-empty" role="status" hidden>没有匹配的提问</div>
      </div></div>`;
    const q = queryIn(nav);
    this.toggle = q('#mcb-timeline-open'); this.panel = q('#mcb-panel-list'); this.ticks = q('#mcb-ticks'); this.rail = q('.mcb-rail');
    this.list = q('#mcb-list-body'); this.pin = q('#mcb-list-pin'); this.closeBtn = q('#mcb-list-close'); this.search = q('input');
    this.clear = q('.mcb-list-search button'); this.count = q('#mcb-list-count'); this.empty = q('.mcb-list-empty');
    this.scrim.id = 'mcb-timeline-scrim'; this.scrim.hidden = true; this.scrim.dataset.mcbGen = '1'; this.scrim.setAttribute('aria-hidden', 'true');
    this.setPinned(false);
    this.scrim.onclick = (e) => { e.preventDefault(); e.stopPropagation(); this.close(); };
    this.closeBtn.onclick = () => this.close();

    q('#mcb-jump-top').onclick = () => { edge(false); this.afterJump(); };
    q('#mcb-jump-bottom').onclick = () => { edge(true); this.afterJump(); };
    this.toggle.onclick = (e) => {
      // The click that follows a drag must not also open the sheet.
      if (performance.now() < this.suppressClickUntil) return;
      if (!this.panel.hidden && (this.clickOpen || this.pinned)) this.close();
      else { this.open(true, e.detail === 0); if (e.detail === 0) this.search.focus({ preventScroll: true }); }
    };
    // Pointer capture keeps a drag alive once the finger leaves the 44px handle; under 6px it is still a tap.
    let press: { id: number; x: number; y: number } | null = null;
    const dragging = () => nav.hasAttribute('data-dragging');
    const drop = (e: PointerEvent, cancel: boolean) => {
      if (!press || e.pointerId !== press.id) return;
      press = null;
      if (!dragging()) return;
      delete nav.dataset.dragging; this.suppressClickUntil = performance.now() + 400;
      this.onDrag?.(0, 0, cancel ? 'cancel' : 'drop');
    };
    this.toggle.addEventListener('pointerdown', (e) => { press = this.drawer && e.isPrimary && !e.button ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null; });
    this.toggle.addEventListener('pointermove', (e) => {
      if (!press || e.pointerId !== press.id) return;
      const dx = e.clientX - press.x, dy = e.clientY - press.y;
      if (dragging() || Math.hypot(dx, dy) >= 6) {
        if (!dragging()) { nav.dataset.dragging = ''; try { this.toggle.setPointerCapture(e.pointerId); } catch {} }
        this.onDrag?.(dx, dy);
      }
    });
    this.toggle.addEventListener('pointerup', (e) => drop(e, false));
    this.toggle.addEventListener('pointercancel', (e) => drop(e, true));
    this.toggle.addEventListener('contextmenu', (e) => { if (this.drawer) e.preventDefault(); });
    this.pin.onclick = () => { if (!this.drawer) this.setPinned(!this.pinned); this.clickOpen = false; };
    nav.onpointerenter = (e) => {
      clearTimeout(this.hoverTimer);
      if (nav.dataset.trigger === 'hover' && e.pointerType !== 'touch' && this.panel.hidden) this.hoverTimer = setTimeout(() => this.open(false), 100);
    };
    nav.onpointerleave = () => {
      clearTimeout(this.hoverTimer);
      if (!this.clickOpen && !this.pinned) this.hoverTimer = setTimeout(() => { if (!this.panel.contains(document.activeElement) && !this.pinned && !this.clickOpen) this.close(); }, 180);
    };
    const { signal } = this.abort;
    document.addEventListener('pointerdown', (e) => {
      if (e.target !== this.scrim && !nav.contains(e.target as Node) && (this.drawer || !this.pinned)) this.close();
    }, { capture: true, signal });
    nav.addEventListener('focusout', (e) => { if ((this.drawer || !this.pinned) && e.relatedTarget && !nav.contains(e.relatedTarget as Node)) this.close(); });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || this.panel.hidden) return;
      const inside = nav.contains(document.activeElement);
      if (inside) { e.preventDefault(); e.stopPropagation(); }
      if (inside && this.search.value) this.resetSearch();
      else this.close();
    }, { signal, capture: true });
    this.search.oninput = () => this.filter();
    this.clear.onclick = () => this.resetSearch();
    this.panel.onkeydown = (e) => {
      if (e.isComposing || this.panel.hidden) return;
      if (this.drawer && e.key === 'Tab') return trapTab(e, this.panel);
      const fromSearch = e.target === this.search;
      if (!fromSearch && !this.list.contains(e.target as Node)) return;
      const m = this.rows.filter(({ item }) => !item.hidden);
      if (fromSearch && e.key === 'Enter') { e.preventDefault(); m[0]?.item.click(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const i = m.findIndex(({ item }) => item === e.target);
        ((e.key === 'ArrowDown' ? m[i + 1] : m[fromSearch ? m.length - 1 : i - 1])?.item ?? this.search).focus();
      }
    };
    for (const box of [this.ticks, this.list]) {
      box.addEventListener('click', (e) => {
        const t = (e.target as Element).closest<HTMLButtonElement>('[data-index]');
        if (!t) return;
        if (box === this.ticks && this.panel.hidden && nav.dataset.trigger === 'click') { this.open(true); return; }
        jump(Number(t.dataset.index)); this.afterJump();
      });
    }
  }

  private setPinned(v: boolean) { if (this.drawer && v) v = false; this.pinned = v; this.pin.setAttribute('aria-pressed', String(v)); this.pin.title = v ? '取消固定' : '固定目录'; }
  setDrawer(on: boolean) {
    if (this.drawer === on) return;
    this.drawer = on; this.nav.dataset.drawer = String(on);
    // Mobile drawer is modal; desktop ticks are decorative duplicates of the list (aria-hidden above).
    if (on) { this.panel.setAttribute('role', 'dialog'); this.panel.setAttribute('aria-modal', 'true'); this.panel.setAttribute('aria-label', '提问目录'); }
    else for (const a of ['role', 'aria-modal', 'aria-label']) this.panel.removeAttribute(a);
    if (on) { this.nav.dataset.small = 'true'; this.setPinned(false); }
    this.close();
  }
  private open(click: boolean, keyboard = false) {
    clearTimeout(this.hoverTimer); if (this.nav.hidden) return;
    this.clickOpen = click; this.panel.hidden = false; this.toggle.setAttribute('aria-expanded', 'true');
    if (this.drawer) {
      this.nav.dataset.open = 'true'; this.nav.dataset.state = this.scrim.dataset.state = 'open'; this.scrim.hidden = false;
      document.documentElement.classList.add('mcb-timeline-lock');
      if (click && !keyboard) this.closeBtn.focus({ preventScroll: true });
    }
    if (!this.search.value && this.rows[this.active]) reveal(this.list, this.rows[this.active].item);
  }
  private afterJump() { if (this.drawer || !this.pinned) this.close(); }
  close() {
    clearTimeout(this.hoverTimer);
    document.documentElement.classList.remove('mcb-timeline-lock');
    if (this.panel.hidden) return this.pack(false);
    const hadFocus = this.nav.contains(document.activeElement);
    this.clickOpen = false; this.setPinned(false); this.toggle.setAttribute('aria-expanded', 'false');
    if (this.search.value) { this.search.value = ''; this.filter(); }
    // Muse 的 Sheet 退场：面板先滑出，抓手再回到停靠点；中途重新展开会取消退场并接续。
    if (!this.drawer) return this.pack(hadFocus);
    this.nav.dataset.state = this.scrim.dataset.state = 'closed';
    afterExit(this.nav, () => this.pack(true)); afterExit(this.scrim, () => { this.scrim.hidden = true; });
  }
  /** 把展开的抽屉收回到停靠的抓手。 */
  private pack(refocus: boolean) {
    this.nav.removeAttribute('data-open'); this.nav.removeAttribute('data-state'); this.scrim.hidden = true; this.scrim.removeAttribute('data-state'); this.panel.hidden = true;
    if (refocus && !this.nav.hidden) this.toggle.focus({ preventScroll: true });
  }
  private resetSearch() { this.search.value = ''; this.filter(); this.search.focus({ preventScroll: true }); }

  private filter() {
    const q = this.search.value.trim().toLowerCase();
    if (q && !this.drawer && !this.panel.hasAttribute('data-filtered')) this.panel.style.setProperty('--tl-start-height', `${this.panel.offsetHeight}px`);
    this.panel.toggleAttribute('data-filtered', !!q);
    let matches = 0;
    this.rows.forEach(({ item, text }, i) => {
      const title = this.titles[i], hay = this.searches[i] ?? title, s = q ? hay.toLowerCase().indexOf(q) : 0;
      item.hidden = s === -1; if (item.hidden) return;
      matches++;
      if (q) {
        const mk = document.createElement('mark'); mk.textContent = hay.slice(s, s + q.length);
        text.replaceChildren((s > 12 ? '…' : '') + hay.slice(Math.max(0, s - 12), s), mk, hay.slice(s + q.length, s + q.length + 120));
      } else text.textContent = title.slice(0, 180);
    });
    this.list.scrollTop = 0; this.clear.hidden = !this.search.value; this.empty.hidden = matches !== 0;
    this.count.textContent = q ? `${matches} 条匹配` : `${this.rows.length} 条`;
  }

  configure(cfg: TimelineConfig) { this.nav.dataset.position = cfg.timelinePosition; this.nav.dataset.trigger = cfg.timelineTrigger; this.nav.dataset.compact = String(cfg.timelineCompact); }

  setQuestions(questions: ChatSnapshot['questions']) {
    if (questions.length === this.titles.length && questions.every((q, i) => q.text === this.titles[i] && (q.searchText ?? q.text) === this.searches[i])) return;
    this.titles = questions.map((q) => q.text); this.searches = questions.map((q) => q.searchText ?? q.text);
    const tf = document.createDocumentFragment(), lf = document.createDocumentFragment();
    this.rows = questions.map(({ text: title }, i) => {
      const tick = document.createElement('button'), item = document.createElement('button');
      tick.type = item.type = 'button'; tick.tabIndex = -1; tick.className = 'mcb-tick'; item.className = 'mcb-item';
      tick.dataset.index = item.dataset.index = String(i); tick.setAttribute('aria-hidden', 'true');
      item.title = title; item.innerHTML = `<span class="mcb-no">${String(i + 1).padStart(2, '0')}</span><span class="mcb-txt"></span>`;
      tf.appendChild(tick); lf.appendChild(item);
      return { tick, item, text: item.lastElementChild as HTMLElement };
    });
    this.ticks.replaceChildren(tf); this.list.replaceChildren(lf); this.active = -1; this.filter();
  }

  highlight(index: number) {
    if (this.active === index || !this.rows[index]) return;
    const prev = this.rows[this.active]; prev?.tick.classList.remove('mcb-active'); prev?.item.removeAttribute('aria-current');
    this.active = index;
    const { tick, item } = this.rows[index]; tick.classList.add('mcb-active'); item.setAttribute('aria-current', 'location');
    reveal(this.ticks, tick);
    if (!this.panel.hidden && !this.search.value && !this.list.matches(':hover,:focus-within')) reveal(this.list, item);
  }

  dispose() {
    this.abort.abort(); clearTimeout(this.hoverTimer);
    this.scrim.hidden = true; this.scrim.remove(); document.documentElement.classList.remove('mcb-timeline-lock');
    this.nav.remove();
  }
}
