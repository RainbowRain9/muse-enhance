// @vitest-environment happy-dom
/**
 * Batch 3 performance regressions: commit grading, streaming prescreen, plugin onRefresh
 * throttling, floating/scrims throttling and theme-observer self-trigger filtering.
 * Assertions are operation counts / marking equivalence, not wall-clock thresholds.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { codeBlockPlugin } from '../src/features/code-block';
import { mdPreviewPlugin } from '../src/features/md-preview';
import { timelinePlugin } from '../src/features/timeline';
import { bootRuntime, type RuntimeHandle } from '../src/runtime';
import { DomEngine, isVisible } from '../src/runtime/dom-engine';
import { prescreenRow } from '../src/runtime/dom-find';
import type { MuseConfig } from '../src/types/config';
import { mountSettings } from '../src/ui/settings';
import { arb, forAll } from './pbt';
import { rect } from './helpers';

const tick = async () => {
  await Promise.resolve();
  await Promise.resolve();
};
const frames = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

/** Count querySelectorAll calls (document + elements) and getComputedStyle calls while fn runs. */
function countOps() {
  const state = { qsa: 0, cs: 0, selectors: [] as string[] };
  const elQsa = Element.prototype.querySelectorAll,
    docQsa = document.querySelectorAll,
    cs = window.getComputedStyle;
  const elQs = Element.prototype.querySelector,
    docQs = document.querySelector;
  Element.prototype.querySelectorAll = function (this: Element, s: string) {
    state.qsa++;
    state.selectors.push(s);
    return elQsa.call(this, s);
  } as typeof elQsa;
  Element.prototype.querySelector = function (this: Element, s: string) {
    state.qsa++;
    state.selectors.push(s);
    return elQs.call(this, s);
  } as typeof elQs;
  document.querySelectorAll = ((s: string) => {
    state.qsa++;
    state.selectors.push(s);
    return docQsa.call(document, s);
  }) as typeof docQsa;
  document.querySelector = ((s: string) => {
    state.qsa++;
    state.selectors.push(s);
    return docQs.call(document, s);
  }) as typeof docQs;
  window.getComputedStyle = ((el: Element, p?: string | null) => {
    state.cs++;
    return cs.call(window, el, p);
  }) as typeof cs;
  return {
    state,
    restore() {
      Element.prototype.querySelectorAll = elQsa;
      Element.prototype.querySelector = elQs;
      document.querySelectorAll = docQsa;
      document.querySelector = docQs;
      window.getComputedStyle = cs;
    },
  };
}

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
  codeBlockPlugin.dispose?.();
  mdPreviewPlugin.dispose?.();
  timelinePlugin.dispose?.();
  vi.restoreAllMocks();
});

function chatFixture(cfg: MuseConfig) {
  document.body.innerHTML = `<main><div id="hatch-chat-scroll" role="log">
    <div data-message-item="1" data-message-role="assistant" id="row">
      <div id="bubble" style="border-radius:14px;background-color:#ffffff"><p>${'流式正文内容。'.repeat(40)}</p></div>
      <div id="actions" style="display:none"><button aria-label="回复">↩</button></div>
    </div></div><textarea id="composer"></textarea></main>`;
  const scroll = document.getElementById('hatch-chat-scroll')!,
    row = document.getElementById('row')!;
  const bubble = document.getElementById('bubble')!,
    actions = document.getElementById('actions')!;
  rect(scroll, 0, 0, 1000, 800);
  rect(row, 0, 0, 800, 600);
  rect(bubble, 0, 0, 700, 500);
  rect(actions, 0, 510, 80, 24);
  rect(document.getElementById('composer')!, 0, 680, 700, 60);
  rt = bootRuntime({ config: cfg });
  rt.refreshNow();
  return { scroll, row, bubble, actions };
}

describe('batch3 commit grading', () => {
  it('slider/picker input previews via tokens only; release settles with one full apply', async () => {
    const cfg: MuseConfig = { ...DEFAULTS, bubbles: true };
    chatFixture(cfg);
    let appearances = 0;
    rt?.dispose();
    rt = bootRuntime({
      config: cfg,
      onAppearance: () => {
        appearances++;
      },
    });
    const ui = mountSettings('test', cfg, undefined, rt.applyAppearance, rt)!;
    const blur = document.querySelector<HTMLInputElement>('#mcb-msg-blur')!;
    for (let v = 4; v <= 20; v += 2) {
      blur.value = String(v);
      blur.dispatchEvent(new Event('input', { bubbles: true }));
    }
    expect(appearances).toBe(0); // no full applyAppearance while scrubbing
    expect(document.getElementById('mcb-msg-blur-val')?.textContent).toBe('20px'); // badge paints synchronously
    await frames(); // save + token apply coalesce to one frame
    expect(document.documentElement.style.getPropertyValue('--mcb-msg-backdrop')).toContain('blur(20px)'); // live preview
    blur.dispatchEvent(new Event('change', { bubbles: true }));
    expect(appearances).toBe(1); // exactly one settling full apply

    const picker = document.querySelector<HTMLInputElement>('#mcb-msg-ai-picker')!;
    for (const c of ['#112233', '#223344', '#334455']) {
      picker.value = c;
      picker.dispatchEvent(new Event('input', { bubbles: true }));
    }
    expect(appearances).toBe(1);
    expect(cfg.msgAiColor).toBe('#334455');
    picker.dispatchEvent(new Event('change', { bubbles: true }));
    expect(appearances).toBe(2);

    // Resting state equals a further full apply (zero attribute churn on steady state).
    const snapshot = () =>
      [
        document.documentElement.className,
        document.documentElement.getAttribute('style'),
        document.querySelectorAll('[data-mcb-msg-surface]').length,
        document.querySelectorAll('[data-mcb-actions]').length,
      ].join('|');
    const before = snapshot();
    rt.applyAppearance();
    expect(snapshot()).toBe(before);
    ui.close();
  });
});

describe('batch3 streaming prescreen', () => {
  it('prescreenRow: plain appends into a surfaced row are clean, candidates/text are dirty (property)', () => {
    const row = document.createElement('div'),
      bubble = document.createElement('div');
    row.append(bubble);
    document.body.append(row);
    const kinds = {
      plain: () => Object.assign(document.createElement('p'), { textContent: '普通流式文本' }),
      highlight: () => Object.assign(document.createElement('p'), { textContent: '看 ==重点== 这里' }),
      callout: () => {
        const b = document.createElement('blockquote');
        b.innerHTML = '<p>[!tip] 提示</p>';
        return b;
      },
      button: () => document.createElement('button'),
      media: () => document.createElement('img'),
    } as const;
    forAll(
      arb.tuple(arb.constantFrom(...(Object.keys(kinds) as (keyof typeof kinds)[])), arb.bool()),
      ([kind, hasInner]) => {
        const node = kinds[kind]();
        const m = { type: 'childList', addedNodes: [node], removedNodes: [] } as unknown as MutationRecord;
        const hit = prescreenRow(row, bubble, m, true, () => hasInner);
        expect(hit.dirty).toBe(kind !== 'plain' || !hasInner);
        expect(hit.phy).toBe(kind === 'highlight' || kind === 'callout');
      },
      { runs: 20 },
    );
    // Minimal counterexample: characterData forming a highlight must be dirty even when surfaced.
    const text = document.createTextNode('==重点==');
    const m = { type: 'characterData', target: text } as unknown as MutationRecord;
    expect(prescreenRow(row, bubble, m, true, () => true)).toEqual({ dirty: true, phy: true });
  });

  it('plain streaming batches do no row scans; callout/highlight/new row/action still mark', async () => {
    const cfg: MuseConfig = { ...DEFAULTS, bubbles: true, phycat: true };
    const { scroll, bubble, actions } = chatFixture(cfg);
    expect(bubble.dataset.mcbMsgSurface).toBe('assistant');
    expect(actions.dataset.mcbActions).toBe('true');
    await frames();

    const ops = countOps();
    for (let i = 0; i < 20; i++) {
      const p = document.createElement('p');
      p.textContent = `第 ${i} 批普通流式文本，没有标记语法。`;
      bubble.append(p);
      await tick();
    }
    ops.restore();
    expect(ops.state.cs).toBe(0); // no style reads for plain tokens
    expect(ops.state.qsa).toBeLessThanOrEqual(40); // <=2 cheap added-node checks per batch, no row rescan

    const bq = document.createElement('blockquote');
    bq.innerHTML = '<p>[!tip] 流式出现的提示框</p>';
    bubble.append(bq);
    await tick();
    expect(bq.classList.contains('mcb-callout')).toBe(true);

    const p = document.createElement('p');
    p.textContent = '流式 ==高亮== 出现';
    bubble.append(p);
    await tick();
    expect(p.querySelector('mark.mcb-phycat-mark')?.textContent).toBe('高亮');

    const p2 = document.createElement('p');
    const node = document.createTextNode('先普通');
    p2.append(node);
    bubble.append(p2);
    await tick();
    node.nodeValue = '改成 ==字符数据高亮==';
    await tick();
    expect(p2.querySelector('mark.mcb-phycat-mark')?.textContent).toBe('字符数据高亮');

    const row2 = document.createElement('div');
    row2.dataset.messageItem = '2';
    row2.dataset.messageRole = 'assistant';
    row2.innerHTML =
      '<div style="border-radius:14px;background-color:#ffffff"><p>新行正文内容足够长用于表面标记判断</p></div><div style="display:none"><button aria-label="更多">…</button></div>';
    rect(row2, 0, 620, 800, 120);
    rect(row2.firstElementChild!, 0, 620, 700, 80);
    rect(row2.lastElementChild!, 0, 710, 80, 24);
    scroll.append(row2);
    await tick();
    expect(row2.querySelector('[data-mcb-msg-surface]')).not.toBeNull();
    expect(row2.querySelector('[data-mcb-actions]')).not.toBeNull();
  });
});

describe('batch3 plugin onRefresh throttling', () => {
  it('code-block onRefresh rescans only on route/config change, not row-external refresh', async () => {
    const cfg: MuseConfig = { ...DEFAULTS, codeBlocks: true };
    document.body.innerHTML =
      '<div data-message-item="1" data-message-role="assistant"><pre><code class="language-ts">const a = 1;</code></pre></div>';
    const ctx = { getConfig: () => ({ ...cfg }), isDark: () => false };
    codeBlockPlugin.init!(ctx);
    await frames();
    const ops = countOps();
    codeBlockPlugin.onRefresh!(ctx);
    codeBlockPlugin.onRefresh!(ctx);
    ops.restore();
    expect(ops.state.selectors.filter((s) => s.includes('pre'))).toHaveLength(0);
    history.pushState({}, '', '/c/batch3-route');
    const ops2 = countOps();
    codeBlockPlugin.onRefresh!(ctx);
    ops2.restore();
    expect(ops2.state.selectors.some((s) => s.includes('pre'))).toBe(true);
    history.pushState({}, '', '/');
  });

  it('md-preview onRefresh skips the candidate scan while its signature is unchanged', async () => {
    const cfg: MuseConfig = { ...DEFAULTS, mdPreview: true, mdPreviewPhycat: true };
    document.body.innerHTML = `<div class="bg-fill-primary"><div class="overflow-y-auto"><div class="prose">
      <h1>文件标题</h1><p>第一段正文内容足够长。</p><p>第二段正文内容也足够长。</p></div></div></div>`;
    const ctx = { getConfig: () => ({ ...cfg }), isDark: () => false };
    mdPreviewPlugin.onRefresh!(ctx);
    expect(document.querySelector('[data-mcb-md="1"]')).not.toBeNull();
    const ops = countOps();
    mdPreviewPlugin.onRefresh!(ctx);
    ops.restore();
    // One cheap candidate-count query (+ scoped Phycat enhance), no isMarkdownPreview rich scan.
    expect(ops.state.selectors.filter((s) => s.includes('h1,h2'))).toHaveLength(0);
    expect(ops.state.qsa).toBeLessThanOrEqual(4);
  });

  it('timeline onRefresh with the same question set does no view work; getChat preview is capped', async () => {
    const cfg: MuseConfig = { ...DEFAULTS, timeline: true };
    document.body.innerHTML = '<div id="mcb-root"></div><div id="hatch-chat-scroll"></div>';
    const scroll = document.getElementById('hatch-chat-scroll')!;
    rect(scroll, 72, 0, 848, 678);
    const questions = [0, 1].map((i) => ({
      element: Object.assign(document.createElement('div'), { textContent: `问题 ${i}` }),
      text: `问题 ${i}`,
    }));
    const ctx = { getConfig: () => ({ ...cfg }), isDark: () => false, getChat: () => ({ scroll, questions }) };
    timelinePlugin.onRefresh!(ctx);
    await frames();
    const ops = countOps();
    timelinePlugin.onRefresh!(ctx);
    ops.restore();
    expect(ops.state.qsa).toBe(0);

    const engine = new DomEngine(() => cfg);
    document.body.innerHTML = `<div id="hatch-chat-scroll"><div data-message-role="user"><div class="mcb-code-bar">复制 下载</div><p>${'长'.repeat(5000)}</p></div></div>`;
    const { questions: qs } = engine.getChat();
    expect(qs).toHaveLength(1);
    expect(qs[0].text.length).toBeLessThanOrEqual(512);
    expect(qs[0].text).not.toContain('复制');
    engine.dispose();
  });
});

describe('batch3 floating / scrims / theme observer', () => {
  it('scroll-frame floating only re-checks known candidates; isVisible checks size before style', () => {
    const cfg: MuseConfig = { ...DEFAULTS };
    document.body.innerHTML =
      '<main><div id="hatch-chat-scroll"></div><textarea></textarea><button>跳到底部</button></main>';
    const main = document.querySelector('main')!,
      editor = main.querySelector('textarea')!,
      button = main.querySelector('button')!;
    rect(editor, 0, 680, 360, 60);
    rect(button, 150, 625, 0, 40); // hidden at rescan time
    const engine = new DomEngine(() => cfg);
    engine.markFloatingChatControls();
    expect(button.hasAttribute('data-mcb-scroll-bottom')).toBe(false);
    rect(button, 150, 625, 40, 40); // appears on scroll: label-matched candidate must still mark
    engine.markFloatingChatControls(false);
    expect(button.hasAttribute('data-mcb-scroll-bottom')).toBe(true);
    const ops = countOps();
    rect(button, 150, 625, 0, 40);
    engine.markFloatingChatControls(false);
    expect(button.hasAttribute('data-mcb-scroll-bottom')).toBe(false);
    rect(button, 150, 625, 40, 40);
    engine.markFloatingChatControls(false);
    expect(button.hasAttribute('data-mcb-scroll-bottom')).toBe(true);
    ops.restore();
    expect(ops.state.selectors.some((s) => s.includes('textarea') || s.includes('contenteditable'))).toBe(false);

    const el = document.createElement('div');
    document.body.append(el);
    rect(el, 0, 0, 0, 0);
    const ops2 = countOps();
    expect(isVisible(el)).toBe(false);
    ops2.restore();
    expect(ops2.state.cs).toBe(0);
    engine.dispose();
  });

  it('scrims skip when bg off with no glass/preview, run for split preview and bg on; fast+full merge', () => {
    const cfg: MuseConfig = { ...DEFAULTS, bgMode: 'off' };
    document.body.innerHTML = `<main><div id="frame" data-hatch-pane-frame="1"><div id="content" data-hatch-chat-content="1" style="opacity:.35">
      <div id="hatch-chat-scroll" role="log"><div data-message-item="1" data-message-role="assistant"><p>Chat</p></div></div></div>
      <div id="scrim" class="pointer-events-none" style="background-color:rgba(255,255,255,.75)"></div></div></main>`;
    const frame = document.getElementById('frame')!,
      content = document.getElementById('content')!;
    const scroll = document.getElementById('hatch-chat-scroll')!,
      scrim = document.getElementById('scrim')!;
    for (const el of [frame, content, scrim]) rect(el, 48, 0, 642, 1001);
    rect(scroll, 48, 48, 642, 900);
    const engine = new DomEngine(() => cfg);
    engine.markBgContainers(false);
    expect(scrim.hasAttribute('data-mcb-chat-scrim')).toBe(false); // bg off, no glass, no preview: skipped

    const preview = document.createElement('div');
    preview.setAttribute('data-mcb-md', '1');
    rect(preview, 690, 0, 788, 1001);
    document.querySelector('main')!.append(preview);
    engine.markBgContainers(false);
    expect(scrim.getAttribute('data-mcb-chat-scrim')).toBe('1'); // split preview still unveils

    cfg.bgMode = 'preset';
    engine.markBgContainers(false, 7);
    const ops = countOps();
    engine.markBgContainers(true, 7); // same generation: raycast only, no scrims rescan
    ops.restore();
    expect(ops.state.selectors.filter((s) => s === 'div,section,button')).toHaveLength(0);
    expect(scrim.getAttribute('data-mcb-chat-scrim')).toBe('1');
    engine.dispose();
  });

  it('theme observer ignores own var/class writes, reacts to host dark and external style clear', async () => {
    const cfg: MuseConfig = { ...DEFAULTS, bubbles: true, polish: true, phycat: true };
    chatFixture(cfg);
    await frames();
    const doc = document.documentElement;
    const ops = countOps();
    doc.style.setProperty('--mcb-msg-radius', '18px');
    doc.classList.add('mcb-own-write');
    doc.classList.remove('mcb-own-write');
    await tick();
    ops.restore();
    expect(ops.state.cs).toBe(0); // no detectDark probe for own writes
    expect(doc.classList.contains('mcb-dark')).toBe(false);

    doc.classList.add('dark');
    await tick();
    expect(doc.classList.contains('mcb-dark')).toBe(true);
    doc.classList.replace('dark', 'light');
    await tick();
    expect(doc.classList.contains('mcb-dark')).toBe(false);

    doc.style.removeProperty('--mcb-width');
    doc.style.setProperty('--host-var', '1');
    await tick();
    expect(doc.style.getPropertyValue('--mcb-width')).not.toBe(''); // wiped vars reapplied
  });
});
