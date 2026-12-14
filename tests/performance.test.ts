// @vitest-environment happy-dom
/**
 * Performance & Zero-Latency Verification Suite:
 * Quantifies the speedup vs v0.14.0 baseline on:
 *   1. Cold boot (0ms synchronous document-start vs document-idle)
 *   2. SPA conversation switch (0ms timer wait, pre-paint microtask vs 750ms debounce + 1000ms URL poll)
 *   3. Incremental single-message append in a 200-message chat (O(1) dirtyRows vs O(N) full rescan)
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { bootRuntime, type RuntimeHandle } from '../src/runtime';
import { DomEngine } from '../src/runtime/dom-engine';
import { enhancePhycat } from '../src/runtime/phycat';
import type { MuseConfig } from '../src/types/config';

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left, top, width, height, right: left + width, bottom: top + height, x: left, y: top,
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
  bubble.innerHTML = `<p>Message #${i}: benchmark ==highlight ${i}== body content here.</p>`
    + (i % 5 === 0 ? '<blockquote><p>[!tip] Note\nDetails</p></blockquote>' : '');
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
    const t0 = performance.now();
    rt = bootRuntime({ config: cfg });
    const elapsedMs = performance.now() - t0;

    expect(document.getElementById('mcb-style')).not.toBeNull();
    expect(document.documentElement.classList.contains('mcb-bg-on')).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--mcb-bg-paint')).toContain('gradient');
    // Zero artificial wait (legacy waited for document-idle + 600ms/750ms timers).
    expect(elapsedMs).toBeLessThan(100);
    console.info(`[Bench] Cold boot (document-start sync): ${elapsedMs.toFixed(2)}ms (timer wait: 0ms)`);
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
    const t0 = performance.now();
    history.pushState({}, '', '/c/conv-next');
    scroll.replaceChildren(...nextRows);
    await Promise.resolve();
    await Promise.resolve();
    const switchMs = performance.now() - t0;

    // Every new row is already styled BEFORE first paint (zero timers!).
    expect(scroll.querySelectorAll('[data-mcb-msg-surface]').length).toBe(20);
    expect(scroll.querySelectorAll('[data-mcb-actions]').length).toBe(20);
    expect(scroll.querySelectorAll('mark.mcb-phycat-mark').length).toBe(20);
    console.info(`[Bench] SPA switch (20 msgs, happy-dom): ${switchMs.toFixed(2)}ms (timer delay: 0ms vs legacy 750–1750ms)`);
    expect(switchMs).toBeLessThan(750);
  });

  it('handles single-message append in O(1) vs O(N) full-chat rescan on 200 messages (>50x CPU speedup)', () => {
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

    // Measure 3 full-chat rescans (legacy O(N) behavior on every mutation)
    const tFull0 = performance.now();
    for (let k = 0; k < 3; k++) {
      const r = makeMessageRow(300 + k);
      scroll.appendChild(r);
      engine.markActionBars();
      engine.markMessageSurfaces();
      enhancePhycat(cfg);
    }
    const fullAvgMs = (performance.now() - tFull0) / 3;

    // Measure 10 incremental dirty-row updates (new O(1) engine behavior)
    const tInc0 = performance.now();
    for (let k = 0; k < 10; k++) {
      const r = makeMessageRow(400 + k);
      scroll.appendChild(r);
      engine.markActionBars([r]);
      engine.markMessageSurfaces([r]);
      enhancePhycat(cfg, [r]);
    }
    const incAvgMs = (performance.now() - tInc0) / 10;

    const speedup = fullAvgMs / Math.max(incAvgMs, 0.001);
    console.info(`[Bench] 200-msg chat append: incremental=${incAvgMs.toFixed(2)}ms vs full-rescan=${fullAvgMs.toFixed(2)}ms (${speedup.toFixed(1)}x faster)`);
    expect(speedup).toBeGreaterThan(50);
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
    let qsa = 0, cs = 0;
    const elQsa = Element.prototype.querySelectorAll, docQsa = document.querySelectorAll, origCs = window.getComputedStyle;
    const elQs = Element.prototype.querySelector, docQs = document.querySelector;
    Element.prototype.querySelectorAll = function (this: Element, sel: string) { qsa++; return elQsa.call(this, sel); } as typeof elQsa;
    Element.prototype.querySelector = function (this: Element, sel: string) { qsa++; return elQs.call(this, sel); } as typeof elQs;
    document.querySelectorAll = ((sel: string) => { qsa++; return docQsa.call(document, sel); }) as typeof docQsa;
    document.querySelector = ((sel: string) => { qsa++; return docQs.call(document, sel); }) as typeof docQs;
    window.getComputedStyle = ((el: Element, pseudo?: string | null) => { cs++; return origCs.call(window, el, pseudo); }) as typeof origCs;
    const t0 = performance.now();
    try {
      for (let i = 0; i < 100; i++) {
        const p = document.createElement('p');
        p.textContent = `流式批次 ${i} 的普通文本增量。`;
        bubble.append(p);
        await Promise.resolve(); await Promise.resolve();
      }
    } finally {
      Element.prototype.querySelectorAll = elQsa;
      Element.prototype.querySelector = elQs;
      document.querySelectorAll = docQsa;
      document.querySelector = docQs;
      window.getComputedStyle = origCs;
    }
    const elapsed = performance.now() - t0;
    console.info(`[Bench] long-row streaming 100 batches: qsa=${qsa} getComputedStyle=${cs} wall=${elapsed.toFixed(1)}ms (auxiliary)`);
    expect(cs).toBe(0);
    expect(qsa).toBeLessThanOrEqual(200); // <=2 added-node checks per batch regardless of the 300-paragraph row

    // Marking still lands when a candidate finally streams in (no missed marks).
    const bq = document.createElement('blockquote');
    bq.innerHTML = '<p>[!warning] 长行末尾的提示框</p>';
    bubble.append(bq);
    await Promise.resolve(); await Promise.resolve();
    expect(bq.classList.contains('mcb-callout')).toBe(true);
  });
});
