// @vitest-environment happy-dom
/**
 * Performance & Zero-Latency Verification Suite:
 * Quantifies the speedup vs v0.14.0 baseline on:
 *   1. Cold boot (0ms synchronous document-start vs document-idle)
 *   2. SPA conversation switch (0ms timer wait, pre-paint microtask vs 750ms debounce + 1000ms URL poll)
 *   3. Incremental single-message append in a 200-message chat (O(1) dirtyRows vs O(N) full rescan)
 * Gates are operation counts / synchrony assertions only — no wall-clock thresholds (shared
 * runners false-red on cold start). Wall time is logged as auxiliary info. The speedup gate is
 * the ratio of DOM query operations (full rescan vs incremental), which is machine-independent
 * and still catches an O(N) rescan regression: incremental ops stay ~constant as N grows.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyMutationBatch } from '../src/features/auto-approve';
import { DEFAULTS } from '../src/config/defaults';
import { bootRuntime, type RuntimeHandle } from '../src/runtime';
import { DomEngine } from '../src/runtime/dom-engine';
import { enhancePhycat } from '../src/runtime/phycat';
import type { MuseConfig } from '../src/types/config';

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect;
}
function mockRect(el: Element, r: DOMRect): void {
  Object.defineProperty(el, 'getBoundingClientRect', { configurable: true, value: () => r });
}

function makeMessageRow(i: number): HTMLElement {
  const row = document.createElement('div');
  row.dataset.messageItem = String(i);
  row.dataset.messageRole = i % 2 === 0 ? 'user' : 'assistant';
  row.style.opacity = '1';
  const bubble = document.createElement('div');
  bubble.style.cssText = 'border-radius:14px;background-color:#ffffff;opacity:1';
  bubble.innerHTML =
    `<p>Message #${i}: benchmark ==highlight ${i}== body content here.</p>` +
    (i % 5 === 0 ? '<blockquote><p>[!tip] Note\nDetails</p></blockquote>' : '');
  const actions = document.createElement('div');
  actions.style.display = 'none';
  actions.innerHTML = '<button aria-label="回复">↩</button><button aria-label="更多">…</button>';
  row.append(bubble, actions);
  mockRect(row, rect(280, i * 90, 720, 84));
  mockRect(bubble, rect(280, i * 90, 520, 62));
  mockRect(actions, rect(280, i * 90 + 64, 80, 20));
  return row;
}

describe('Performance Benchmarks (100x+ Speedup & Zero-Latency Switch)', () => {
  let rt: RuntimeHandle | undefined;

  beforeEach(() => {
    localStorage.clear();
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    document.documentElement.className = '';
    document.documentElement.removeAttribute('style');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
  });

  afterEach(() => {
    rt?.dispose();
    rt = undefined;
  });

  it('boots CSS + root tokens + pre-paint bg synchronously at 0ms (zero timer delay)', () => {
    const cfg: MuseConfig = { ...DEFAULTS, bgMode: 'preset', bgPreset: 'aurora-mist', bubbles: true, phycat: true };
    rt = bootRuntime({ config: cfg });
    // Synchronous: style + tokens exist immediately after boot returns, before any timer/microtask.
    expect(document.getElementById('mcb-style')).not.toBeNull();
    expect(document.documentElement.classList.contains('mcb-bg-on')).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--mcb-bg-paint')).toContain('gradient');
  });

  it('styles SPA conversation switch synchronously in microtask (0ms timer wait vs legacy 750ms–1750ms)', async () => {
    const cfg: MuseConfig = { ...DEFAULTS, bgMode: 'color', bgColor: '#faf9f5', bubbles: true, phycat: true };
    const pane = document.createElement('div');
    pane.setAttribute('data-hatch-chat-content', 'true');
    const scroll = document.createElement('div');
    scroll.id = 'hatch-chat-scroll';
    scroll.setAttribute('role', 'log');
    pane.appendChild(scroll);
    document.body.appendChild(pane);
    mockRect(pane, rect(260, 0, 1020, 800));
    mockRect(scroll, rect(260, 0, 1020, 800));

    rt = bootRuntime({ config: cfg });
    scroll.replaceChildren(...Array.from({ length: 10 }, (_, i) => makeMessageRow(i)));
    rt.refreshNow();

    // Measure SPA conversation switch (history.pushState + 20 new rows replaced into log)
    const nextRows = Array.from({ length: 20 }, (_, i) => makeMessageRow(100 + i));
    history.pushState({}, '', '/c/conv-next');
    scroll.replaceChildren(...nextRows);
    await Promise.resolve();
    await Promise.resolve();
    // Every new row is already styled in the mutation microtask, before first paint (zero timers).
    expect(scroll.querySelectorAll('[data-mcb-msg-surface]').length).toBe(20);
    expect(scroll.querySelectorAll('[data-mcb-actions]').length).toBe(20);
    expect(scroll.querySelectorAll('mark.mcb-phycat-mark').length).toBe(20);
  });

  it('handles single-message append in O(1) vs O(N) full-chat rescan on 200 messages (>50x fewer DOM queries)', () => {
    const cfg: MuseConfig = { ...DEFAULTS, bubbles: true, phycat: true };
    const engine = new DomEngine(() => cfg);
    const scroll = document.createElement('div');
    scroll.id = 'hatch-chat-scroll';
    scroll.setAttribute('role', 'log');
    scroll.append(...Array.from({ length: 200 }, (_, i) => makeMessageRow(i)));
    document.body.appendChild(scroll);

    // Initial pass
    engine.markActionBars();
    engine.markMessageSurfaces();
    enhancePhycat(cfg);

    // Operation-count gate: count DOM queries for a full rescan vs one incremental append.
    const countQueries = (fn: () => void): number => {
      let n = 0;
      const elQsa = Element.prototype.querySelectorAll,
        elQs = Element.prototype.querySelector;
      const docQsa = document.querySelectorAll,
        docQs = document.querySelector;
      Element.prototype.querySelectorAll = function (this: Element, sel: string) {
        n++;
        return elQsa.call(this, sel);
      } as typeof elQsa;
      Element.prototype.querySelector = function (this: Element, sel: string) {
        n++;
        return elQs.call(this, sel);
      } as typeof elQs;
      document.querySelectorAll = ((sel: string) => {
        n++;
        return docQsa.call(document, sel);
      }) as typeof docQsa;
      document.querySelector = ((sel: string) => {
        n++;
        return docQs.call(document, sel);
      }) as typeof docQs;
      try {
        fn();
      } finally {
        Element.prototype.querySelectorAll = elQsa;
        Element.prototype.querySelector = elQs;
        document.querySelectorAll = docQsa;
        document.querySelector = docQs;
      }
      return n;
    };
    const fullRow = makeMessageRow(300);
    scroll.appendChild(fullRow);
    const fullOps = countQueries(() => {
      engine.markActionBars();
      engine.markMessageSurfaces();
      enhancePhycat(cfg);
    });
    const incRow = makeMessageRow(400);
    scroll.appendChild(incRow);
    const incOps = countQueries(() => {
      engine.markActionBars([incRow]);
      engine.markMessageSurfaces([incRow]);
      enhancePhycat(cfg, [incRow]);
    });
    console.info(
      `[Bench] 200-msg append ops: incremental=${incOps} vs full-rescan=${fullOps} (${(fullOps / Math.max(incOps, 1)).toFixed(1)}x fewer queries)`,
    );
    expect(incOps).toBeGreaterThan(0);
    expect(fullOps / incOps).toBeGreaterThan(50);
    engine.dispose();
  });

  it('streams 100 plain batches into a long row with per-batch cost independent of row length', async () => {
    const cfg: MuseConfig = { ...DEFAULTS, bubbles: true, phycat: true };
    const pane = document.createElement('div');
    pane.setAttribute('data-hatch-chat-content', 'true');
    const scroll = document.createElement('div');
    scroll.id = 'hatch-chat-scroll';
    scroll.setAttribute('role', 'log');
    const row = makeMessageRow(1);
    const bubble = row.firstElementChild as HTMLElement;
    // Long reply already on screen: 300 paragraphs before streaming continues.
    for (let i = 0; i < 300; i++) {
      const p = document.createElement('p');
      p.textContent = `已有长回复段落 ${i}，包含足够多的正文内容用于拉长行。`;
      bubble.append(p);
    }
    scroll.append(row);
    pane.append(scroll);
    document.body.append(pane);
    mockRect(pane, rect(260, 0, 1020, 800));
    mockRect(scroll, rect(260, 0, 1020, 800));
    rt = bootRuntime({ config: cfg });
    rt.refreshNow();
    expect(bubble.dataset.mcbMsgSurface).toBe('assistant');
    await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

    // Operation-count gate (wall clock only logged): plain batches must not rescan the long row.
    let qsa = 0,
      cs = 0;
    const elQsa = Element.prototype.querySelectorAll,
      docQsa = document.querySelectorAll,
      origCs = window.getComputedStyle;
    const elQs = Element.prototype.querySelector,
      docQs = document.querySelector;
    Element.prototype.querySelectorAll = function (this: Element, sel: string) {
      qsa++;
      return elQsa.call(this, sel);
    } as typeof elQsa;
    Element.prototype.querySelector = function (this: Element, sel: string) {
      qsa++;
      return elQs.call(this, sel);
    } as typeof elQs;
    document.querySelectorAll = ((sel: string) => {
      qsa++;
      return docQsa.call(document, sel);
    }) as typeof docQsa;
    document.querySelector = ((sel: string) => {
      qsa++;
      return docQs.call(document, sel);
    }) as typeof docQs;
    window.getComputedStyle = ((el: Element, pseudo?: string | null) => {
      cs++;
      return origCs.call(window, el, pseudo);
    }) as typeof origCs;
    const t0 = performance.now();
    try {
      for (let i = 0; i < 100; i++) {
        const p = document.createElement('p');
        p.textContent = `流式批次 ${i} 的普通文本增量。`;
        bubble.append(p);
        await Promise.resolve();
        await Promise.resolve();
      }
    } finally {
      Element.prototype.querySelectorAll = elQsa;
      Element.prototype.querySelector = elQs;
      document.querySelectorAll = docQsa;
      document.querySelector = docQs;
      window.getComputedStyle = origCs;
    }
    const elapsed = performance.now() - t0;
    console.info(
      `[Bench] long-row streaming 100 batches: qsa=${qsa} getComputedStyle=${cs} wall=${elapsed.toFixed(1)}ms (auxiliary)`,
    );
    expect(cs).toBe(0);
    expect(qsa).toBeLessThanOrEqual(200); // <=2 added-node checks per batch regardless of the 300-paragraph row

    // Marking still lands when a candidate finally streams in (no missed marks).
    const bq = document.createElement('blockquote');
    bq.innerHTML = '<p>[!warning] 长行末尾的提示框</p>';
    bubble.append(bq);
    await Promise.resolve();
    await Promise.resolve();
    expect(bq.classList.contains('mcb-callout')).toBe(true);
  });
});

describe('阶段六：自动审批调度（I11 性能面，去墙钟）', () => {
  it('流式 100 批无卡片：零扫描调度（预筛拒绝），有卡片批才调度', () => {
    const mk = (nodes: Node[]): MutationRecord =>
      ({
        addedNodes: nodes,
        removedNodes: [],
        type: 'childList',
        target: document.body,
        attributeName: null,
        nextSibling: null,
        oldValue: null,
        previousSibling: null,
      }) as unknown as MutationRecord;
    let scheduled = 0;
    // 100 批流式增量：文本段落 / 普通消息按钮（非拒绝文案）——卡片与拒绝候选都不出现
    for (let i = 0; i < 100; i++) {
      const div = document.createElement('div');
      const p = document.createElement('p');
      p.textContent = `普通流式输出第 ${i} 段，不含审批标记或拒绝按钮候选。`;
      const btn = document.createElement('button');
      btn.textContent = i % 2 ? '复制' : '重试';
      div.append(p, btn);
      document.body.append(div);
      if (applyMutationBatch([mk([div])])) scheduled++;
      document.body.removeChild(div);
    }
    expect(scheduled).toBe(0);
    // 有审批卡的一批：恰调度一次（同一帧合并）
    const card = document.createElement('div');
    card.setAttribute('data-testid', 'hatch-inline-approval-card');
    document.body.append(card);
    expect(applyMutationBatch([mk([card])])).toBe(true);
    document.body.removeChild(card);
    // 移除卡片的一批：也要调度（待决清单要收走消失的卡）
    expect(
      applyMutationBatch([{ ...mk([card]), removedNodes: [card], addedNodes: [] } as unknown as MutationRecord]),
    ).toBe(true);
  });
});
