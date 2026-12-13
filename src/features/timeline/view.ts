import type { ChatSnapshot, TimelineConfig } from '../../types/config';

const IC = {
  list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/>',
  top: '<path d="M5 4h14m-7 16V8m-5 5 5-5 5 5"/>',
  bottom: '<path d="M5 20h14M12 4v12m-5-5 5 5 5-5"/>',
  pin: '<path d="m14 3 7 7-3.5.5-4 4-.5 4L5.5 11l4-.5 4-4L14 3ZM9 15l-6 6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
};
const ico = (k: keyof typeof IC) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg>`;

function reveal(box: HTMLElement, child: HTMLElement): void {
  const top = child.offsetTop, bottom = top + child.offsetHeight;
  if (top < box.scrollTop) box.scrollTop = Math.max(0, top - 5);
  else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight + 5;
}

export class TimelineView {
  readonly nav = document.createElement('nav');
  private readonly panel: HTMLElement; private readonly ticks: HTMLElement; private readonly list: HTMLElement;
  private readonly toggle: HTMLButtonElement; private readonly pin: HTMLButtonElement;
  private readonly search: HTMLInputElement; private readonly clear: HTMLButtonElement;
  private readonly count: HTMLElement; private readonly empty: HTMLElement;
  private active = -1; private pinned = false; private clickOpen = false;
  private hoverTimer?: ReturnType<typeof setTimeout>;
  private titles: string[] = [];
  private rows: { tick: HTMLButtonElement; item: HTMLButtonElement; text: HTMLElement }[] = [];
  private readonly abort = new AbortController();

  constructor(jump: (i: number) => void, edge: (bottom: boolean) => void) {
    const nav = this.nav;
    nav.id = 'mcb-timeline'; nav.hidden = true; nav.dataset.mcbGen = '1'; nav.setAttribute('aria-label', 'Timeline 提问目录');
    nav.innerHTML = `<div class="mcb-rail"><button id="mcb-timeline-open" type="button" aria-label="提问目录" aria-expanded="false" aria-controls="mcb-panel-list">${ico('list')}</button><div id="mcb-ticks"></div></div><div id="mcb-panel-list" hidden><div class="mcb-directory"><div class="mcb-list-head"><strong>提问目录</strong><span id="mcb-list-count"></span><button id="mcb-jump-top" type="button" aria-label="回到顶部" title="回到顶部">${ico('top')}</button><button id="mcb-jump-bottom" type="button" aria-label="直达底部" title="直达底部">${ico('bottom')}</button><button id="mcb-list-pin" type="button" aria-label="固定目录" aria-pressed="false" title="固定目录">${ico('pin')}</button></div><div class="mcb-list-search">${ico('search')}<input type="search" aria-label="搜索当前对话的提问" placeholder="搜索提问" autocomplete="off" spellcheck="false"><button type="button" aria-label="清空搜索" hidden>${ico('close')}</button></div><div id="mcb-list-body"></div><div class="mcb-list-empty" role="status" hidden>没有匹配的提问</div></div></div>`;
    const q = <T extends Element = HTMLElement>(s: string) => nav.querySelector<T>(s)!;
    this.toggle = q('#mcb-timeline-open'); this.panel = q('#mcb-panel-list'); this.ticks = q('#mcb-ticks');
    this.list = q('#mcb-list-body'); this.pin = q('#mcb-list-pin'); this.search = q('input');
    this.clear = q('.mcb-list-search button'); this.count = q('#mcb-list-count'); this.empty = q('.mcb-list-empty');

    q('#mcb-jump-top').addEventListener('click', () => { edge(false); this.afterJump(); });
    q('#mcb-jump-bottom').addEventListener('click', () => { edge(true); this.afterJump(); });
    this.toggle.addEventListener('click', (e) => {
      if (!this.panel.hidden && (this.clickOpen || this.pinned)) this.close();
      else { this.open(true); if (e.detail === 0) this.search.focus({ preventScroll: true }); }
    });
    this.pin.addEventListener('click', () => { this.setPinned(!this.pinned); this.clickOpen = false; });
    nav.addEventListener('pointerenter', (e) => {
      clearTimeout(this.hoverTimer);
      if (nav.dataset.trigger === 'hover' && e.pointerType !== 'touch' && this.panel.hidden) this.hoverTimer = setTimeout(() => this.open(false), 100);
    });
    nav.addEventListener('pointerleave', () => {
      clearTimeout(this.hoverTimer);
      if (!this.clickOpen && !this.pinned) this.hoverTimer = setTimeout(() => { if (!this.panel.contains(document.activeElement) && !this.pinned && !this.clickOpen) this.close(); }, 180);
    });
    const { signal } = this.abort;
    document.addEventListener('pointerdown', (e) => { if (!this.pinned && !nav.contains(e.target as Node)) this.close(); }, { capture: true, signal });
    nav.addEventListener('focusout', (e) => { if (!this.pinned && e.relatedTarget && !nav.contains(e.relatedTarget as Node)) this.close(); });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || this.panel.hidden) return;
      const inside = nav.contains(document.activeElement);
      if (inside) { e.preventDefault(); e.stopPropagation(); }
      if (inside && this.search.value) this.resetSearch();
      else { this.close(); if (inside) this.toggle.focus({ preventScroll: true }); }
    }, { signal, capture: true });
    this.search.addEventListener('input', () => this.filter());
    this.clear.addEventListener('click', () => this.resetSearch());
    this.panel.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      const fromSearch = e.target === this.search;
      if (!fromSearch && !this.list.contains(e.target as Node)) return;
      const m = this.rows.filter(({ item }) => !item.hidden);
      if (fromSearch && e.key === 'Enter') { e.preventDefault(); m[0]?.item.click(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const i = m.findIndex(({ item }) => item === e.target);
        ((e.key === 'ArrowDown' ? m[i + 1] : m[fromSearch ? m.length - 1 : i - 1])?.item ?? this.search).focus();
      }
    });
    for (const box of [this.ticks, this.list]) {
      box.addEventListener('click', (e) => {
        const t = (e.target as Element).closest<HTMLButtonElement>('[data-index]');
        if (!t) return;
        if (box === this.ticks && this.panel.hidden && nav.dataset.trigger === 'click') { this.open(true); return; }
        jump(Number(t.dataset.index)); this.afterJump();
      });
    }
  }

  private setPinned(v: boolean) { this.pinned = v; this.pin.setAttribute('aria-pressed', String(v)); this.pin.title = v ? '取消固定' : '固定目录'; }
  private open(click: boolean) {
    clearTimeout(this.hoverTimer); if (this.nav.hidden) return;
    this.clickOpen = click; this.panel.hidden = false; this.toggle.setAttribute('aria-expanded', 'true');
    if (!this.search.value && this.rows[this.active]) reveal(this.list, this.rows[this.active].item);
  }
  private afterJump() { if (!this.pinned) { if (this.panel.contains(document.activeElement)) this.toggle.focus({ preventScroll: true }); this.close(); } }
  close() {
    clearTimeout(this.hoverTimer); if (this.panel.hidden) return;
    this.panel.hidden = true; this.clickOpen = false; this.setPinned(false); this.toggle.setAttribute('aria-expanded', 'false');
    if (this.search.value) { this.search.value = ''; this.filter(); }
  }
  private resetSearch() { this.search.value = ''; this.filter(); this.search.focus({ preventScroll: true }); }

  private filter() {
    const q = this.search.value.trim().toLowerCase();
    if (q && !this.panel.hasAttribute('data-filtered')) this.panel.style.setProperty('--tl-start-height', `${this.panel.offsetHeight}px`);
    this.panel.toggleAttribute('data-filtered', !!q);
    let matches = 0;
    this.rows.forEach(({ item, text }, i) => {
      const title = this.titles[i], s = q ? title.toLowerCase().indexOf(q) : 0;
      item.hidden = s === -1; if (item.hidden) return;
      matches++;
      if (q) {
        const mk = document.createElement('mark'); mk.textContent = title.slice(s, s + q.length);
        text.replaceChildren((s > 12 ? '…' : '') + title.slice(Math.max(0, s - 12), s), mk, title.slice(s + q.length, s + q.length + 120));
      } else text.textContent = title.slice(0, 180);
    });
    this.list.scrollTop = 0; this.clear.hidden = !this.search.value; this.empty.hidden = matches !== 0;
    this.count.textContent = q ? `${matches} 条匹配` : `${this.rows.length} 条`;
  }

  configure(cfg: TimelineConfig) { this.nav.dataset.position = cfg.timelinePosition; this.nav.dataset.trigger = cfg.timelineTrigger; this.nav.dataset.compact = String(cfg.timelineCompact); }

  setQuestions(questions: ChatSnapshot['questions']) {
    if (questions.length === this.titles.length && questions.every((q, i) => q.text === this.titles[i])) return;
    this.titles = questions.map((q) => q.text);
    const tf = document.createDocumentFragment(), lf = document.createDocumentFragment();
    this.rows = questions.map(({ text: title }, i) => {
      const tick = document.createElement('button'), item = document.createElement('button');
      tick.type = item.type = 'button'; tick.tabIndex = -1; tick.className = 'mcb-tick'; item.className = 'mcb-item';
      tick.dataset.index = item.dataset.index = String(i); tick.setAttribute('aria-label', `跳转到第 ${i + 1} 条提问`);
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

  dispose() { this.abort.abort(); clearTimeout(this.hoverTimer); this.nav.remove(); }
}
