// @vitest-environment happy-dom
/**
 * Mobile / touch runtime guard:
 * - coarse pointers reveal hover-only action bars at a quiet opacity while desktop keeps hover semantics;
 * - taps mark the target row, scrolling supplements visible rows through an IntersectionObserver
 *   (incremental, no per-frame full scan) and everything is disconnectable;
 * - <=640px releases the real column width, caps live blur for touch scrolling and protects
 *   tables / display math from widening the transcript.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { bootRuntime, type RuntimeHandle } from '../src/runtime';
import { DomEngine } from '../src/runtime/dom-engine';
import { capBackdropForTouch, TOUCH_BLUR_CAP, TOUCH_SATURATE_CAP } from '../src/runtime/tokens';
import codeCss from '../src/features/code-block/style.css?inline';
import type { MuseConfig } from '../src/types/config';
import { arb, forAll } from './pbt';

class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  readonly observed = new Set<Element>();
  disconnected = false;
  constructor(
    private readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit,
  ) {
    FakeIntersectionObserver.instances.push(this);
  }
  observe(target: Element): void {
    this.observed.add(target);
  }
  unobserve(target: Element): void {
    this.observed.delete(target);
  }
  disconnect(): void {
    this.disconnected = true;
    this.observed.clear();
  }
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
  emit(entries: Array<{ target: Element; isIntersecting: boolean }>): void {
    const records = entries.map((e) => ({
      target: e.target,
      isIntersecting: e.isIntersecting,
      intersectionRatio: e.isIntersecting ? 1 : 0,
    })) as unknown as IntersectionObserverEntry[];
    this.callback(records, this as unknown as IntersectionObserver);
  }
}

let runtime: RuntimeHandle | undefined;
const tick = (ms = 48) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function stubTouchMedia(touch: boolean): void {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: touch && /(?:hover:\s*none|pointer:\s*coarse)/.test(query),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }) as unknown as MediaQueryList,
  );
}

function setViewportWidth(width: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
}

function mockRect(el: Element, left: number, top: number, width: number, height: number): void {
  Object.defineProperty(el, 'getBoundingClientRect', {
    configurable: true,
    value: () => new DOMRect(left, top, width, height),
  });
}

function mountChat(count = 2): { scroll: HTMLElement; rows: HTMLElement[] } {
  const scroll = document.createElement('div');
  scroll.id = 'hatch-chat-scroll';
  scroll.setAttribute('role', 'log');
  scroll.style.opacity = '1';
  document.body.appendChild(scroll);
  const rows: HTMLElement[] = [];
  for (let i = 0; i < count; i++) {
    const row = document.createElement('div');
    row.dataset.messageItem = String(i);
    row.dataset.messageRole = 'user';
    row.style.opacity = '1';
    row.innerHTML =
      '<div class="bubble" style="border-radius:12px;background-color:#fff;opacity:1"><p>移动端消息正文内容用于触控回归测试</p></div>' +
      '<div class="actions" style="display:none"><button type="button" aria-label="回复">↩</button></div>';
    mockRect(row, 0, 100 + i * 80, 390, 72);
    mockRect(row.children[0], 20, 100 + i * 80, 300, 48);
    mockRect(row.children[1], 20, 150 + i * 80, 72, 24);
    mockRect(row.querySelector('button')!, 24, 152 + i * 80, 40, 20);
    scroll.appendChild(row);
    rows.push(row);
  }
  mockRect(scroll, 0, 0, 390, 700);
  return { scroll, rows };
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  document.documentElement.className = '';
  document.documentElement.removeAttribute('style');
  document.documentElement.removeAttribute('data-theme');
  setViewportWidth(1024);
  FakeIntersectionObserver.instances = [];
});

afterEach(() => {
  runtime?.dispose();
  runtime = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('touch action bars', () => {
  it('reveals hover-only bars at .72 on coarse pointers and keeps the rule scoped to enabled bubbles', () => {
    stubTouchMedia(true);
    const config: MuseConfig = { ...DEFAULTS };
    runtime = bootRuntime({ config });
    const css = document.getElementById('mcb-style')?.textContent || '';
    expect(document.documentElement.classList.contains('mcb-bubbles')).toBe(true);
    expect(css).toMatch(/\[data-mcb-actions-mode="hover"\][^{]*\{[^}]*opacity:\s*\.72[^}]*pointer-events:\s*auto/);
    expect(css).toContain('html.mcb-bubbles [data-mcb-actions-mode="hover"]');
    expect(css).toMatch(/@media \(hover: none\), \(pointer: coarse\)[\s\S]*touch-action: manipulation/);
  });

  it('[review] detects hidden actions with live bubble CSS on both tap and intersection', async () => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    stubTouchMedia(true);
    const { rows } = mountChat(2);
    const host = document.createElement('style');
    host.textContent = '.actions{display:none;opacity:0;pointer-events:none}';
    document.head.append(host);
    for (const row of rows) {
      row.children[1].removeAttribute('style');
      row.querySelector('button')!.removeAttribute('aria-label');
    }
    runtime = bootRuntime({ config: { ...DEFAULTS } });
    await tick();
    expect(document.documentElement.classList.contains('mcb-bubbles')).toBe(true);
    for (const row of rows) {
      expect(row.querySelector('[data-mcb-actions]')).toBeNull();
      row.querySelector('button')!.setAttribute('aria-label', '回复');
    }
    rows[0].dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    FakeIntersectionObserver.instances[0].emit([{ target: rows[1], isIntersecting: true }]);
    await tick();
    // happy-dom doesn't emulate a coarse pointer; activate the injected media block for the cascade check.
    const css = document.getElementById('mcb-style')!;
    css.textContent = css.textContent!.replace('@media (hover: none), (pointer: coarse)', '@media all');
    for (const row of rows) {
      const bar = row.querySelector<HTMLElement>('.actions')!;
      expect(bar.dataset.mcbActionsMode).toBe('hover');
      const style = getComputedStyle(bar);
      expect(style.display).toBe('flex');
      expect(Number(style.opacity)).toBe(0.72);
      expect(style.pointerEvents).toBe('auto');
    }
  });

  it('[review] disconnects and cancels queued work while disabled, then observes again', async () => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    stubTouchMedia(true);
    const { rows } = mountChat(),
      config = { ...DEFAULTS };
    runtime = bootRuntime({ config });
    await tick();
    const io = FakeIntersectionObserver.instances[0],
      visible = [{ target: rows[0], isIntersecting: true }];
    io.emit(visible);
    config.bubbles = false;
    runtime.applyAppearance();
    const qsa = vi.spyOn(document, 'querySelectorAll');
    io.emit(visible);
    await tick();
    expect(qsa.mock.calls.filter(([sel]) => String(sel).startsWith('[data-mcb-action'))).toHaveLength(0);
    expect(io.disconnected).toBe(true);
    config.bubbles = true;
    runtime.applyAppearance();
    expect(FakeIntersectionObserver.instances.at(-1)!.observed.has(rows[0])).toBe(true);
  });

  it('[review] scroll and assistant streaming avoid scanning historical buttons or questions', async () => {
    const { scroll } = mountChat(200),
      editor = document.createElement('textarea');
    const jump = document.createElement('button');
    jump.textContent = '跳到底部';
    document.body.append(editor, jump);
    mockRect(editor, 0, 700, 390, 80);
    mockRect(jump, 170, 640, 38, 38);
    const answer = document.createElement('div');
    answer.dataset.messageRole = 'assistant';
    scroll.append(answer);
    const snapshots: number[] = [];
    runtime = bootRuntime({ config: { ...DEFAULTS }, onRefresh: (read) => snapshots.push(read().questions.length) });
    await tick();
    expect(snapshots.at(-1)).toBe(200);
    snapshots.length = 0;
    expect(jump.dataset.mcbScrollBottom).toBe('1');
    const queries = vi.spyOn(document.body, 'querySelectorAll');
    const loading = vi.spyOn(DomEngine.prototype, 'markLoadingBubbles');
    for (let i = 0; i < 2; i++) {
      scroll.dispatchEvent(new Event('scroll'));
      await tick();
    }
    expect(loading).not.toHaveBeenCalled();
    expect.soft(queries.mock.calls.filter(([s]) => String(s).includes('button'))).toHaveLength(0);
    for (let i = 0; i < 2; i++) {
      answer.append('stream');
      await tick();
    }
    expect.soft(snapshots).toEqual([]);
    scroll.firstElementChild!.remove();
    await tick();
    expect(snapshots.at(-1)).toBe(199);
  });

  it('marks a tapped row even when bubbles were disabled during the initial pass', async () => {
    stubTouchMedia(true);
    const config: MuseConfig = { ...DEFAULTS, bubbles: false };
    runtime = bootRuntime({ config });
    const { rows } = mountChat(1);
    await tick();
    const row = rows[0];
    expect(row.querySelector('[data-mcb-actions]')).toBeNull();
    config.bubbles = true;
    row.querySelector('button')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    await vi.waitFor(() => {
      expect(row.querySelector('[data-mcb-actions]')?.getAttribute('data-mcb-actions')).toBe('true');
      expect(row.querySelector('[data-mcb-actions]')?.getAttribute('data-mcb-actions-mode')).toBe('hover');
    });
  });

  it('leaves pointer-down marking to the desktop hover path on fine pointers', async () => {
    stubTouchMedia(false);
    const config: MuseConfig = { ...DEFAULTS, bubbles: false };
    runtime = bootRuntime({ config });
    const { rows } = mountChat(1);
    await tick();
    config.bubbles = true;
    rows[0].querySelector('button')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    await tick();
    expect(rows[0].querySelector('[data-mcb-actions]')).toBeNull();
  });
});

describe('touch scroll supplementation', () => {
  it('observes rows incrementally and marks intersecting entries without rescanning on scroll', async () => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    stubTouchMedia(true);
    const { scroll, rows } = mountChat(2);
    runtime = bootRuntime({ config: { ...DEFAULTS } });
    await tick();
    const io = FakeIntersectionObserver.instances[0];
    expect(io).toBeTruthy();
    expect(io.observed.has(rows[0])).toBe(true);
    expect(io.observed.has(rows[1])).toBe(true);
    expect(io.options?.threshold).toBe(0.01);

    runtime.refreshNow();
    await tick();
    const qsa = vi.spyOn(document, 'querySelectorAll');
    scroll.dispatchEvent(new Event('scroll', { bubbles: true }));
    await tick();
    expect(
      qsa.mock.calls.filter(([sel]) => typeof sel === 'string' && sel.includes('[data-message-item]')),
    ).toHaveLength(0);
    qsa.mockRestore();

    const mark = vi.spyOn(DomEngine.prototype, 'markActionBars');
    io.emit([{ target: rows[1], isIntersecting: false }]);
    await tick();
    expect(mark).not.toHaveBeenCalled();
    io.emit([{ target: rows[1], isIntersecting: true }]);
    await vi.waitFor(() => {
      expect(
        mark.mock.calls.some(([targets]) => targets && Array.from(targets as Iterable<HTMLElement>).includes(rows[1])),
      ).toBe(true);
    });
  });

  it('disconnects the observer and drops touch listeners on dispose', async () => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    stubTouchMedia(true);
    const { rows } = mountChat(1);
    runtime = bootRuntime({ config: { ...DEFAULTS } });
    await tick();
    const io = FakeIntersectionObserver.instances[0];
    runtime.dispose();
    runtime = undefined;
    expect(io.disconnected).toBe(true);
    const mark = vi.spyOn(DomEngine.prototype, 'markActionBars');
    rows[0].querySelector('button')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    await tick();
    expect(mark).not.toHaveBeenCalled();
  });

  it('disconnects the previous IntersectionObserver on SPA route switch so detached rows do not leak', async () => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    stubTouchMedia(true);
    const { scroll } = mountChat(1);
    runtime = bootRuntime({ config: { ...DEFAULTS } });
    await tick();
    const firstIo = FakeIntersectionObserver.instances[0];
    expect(firstIo.disconnected).toBe(false);
    const prevHref = window.location.href;
    const nextRow = document.createElement('div');
    nextRow.dataset.messageItem = 'new';
    nextRow.dataset.messageRole = 'user';
    nextRow.innerHTML = '<div class="bubble"><p>新会话内容</p></div>';
    scroll.replaceChildren(nextRow);
    window.history.pushState({}, '', '/chat/next-mobile-route');
    await tick();
    expect(firstIo.disconnected).toBe(true);
    expect(FakeIntersectionObserver.instances.at(-1)?.observed.has(nextRow)).toBe(true);
    window.history.replaceState({}, '', prevHref);
  });
});

describe('narrow viewport layout and touch tokens', () => {
  it('releases the real column width at <=640px but keeps the timeline reserve on desktop', () => {
    stubTouchMedia(false);
    setViewportWidth(390);
    const { scroll } = mountChat(1);
    mockRect(scroll, 0, 0, 390, 700);
    runtime = bootRuntime({ config: { ...DEFAULTS } });
    expect(document.documentElement.style.getPropertyValue('--mcb-available')).toBe('max(0px, 390px)');
    runtime.dispose();
    runtime = undefined;

    document.body.replaceChildren();
    document.documentElement.removeAttribute('style');
    setViewportWidth(1280);
    const wide = mountChat(1).scroll;
    mockRect(wide, 0, 0, 1200, 700);
    runtime = bootRuntime({ config: { ...DEFAULTS } });
    expect(document.documentElement.style.getPropertyValue('--mcb-available')).toContain('var(--mcb-timeline-reserve');
  });

  it('caps only the touch backdrop variables while leaving the configured value intact', () => {
    stubTouchMedia(true);
    runtime = bootRuntime({ config: { ...DEFAULTS, msgBlur: 18, msgSaturate: 160 } });
    const root = document.documentElement.style;
    expect(root.getPropertyValue('--mcb-msg-backdrop')).toBe('blur(18px) saturate(1.60)');
    expect(root.getPropertyValue('--mcb-msg-backdrop-touch')).toBe('blur(10px) saturate(1.20)');
    const css = document.getElementById('mcb-style')?.textContent || '';
    expect(css).toMatch(/@media \(hover: none\), \(pointer: coarse\) \{[^@]*--mcb-ai-backdrop-touch/);
    expect(css).toContain('--mcb-ai-backdrop-touch');
    expect(css).toContain('--mcb-user-backdrop-touch');
    expect(css).toContain('height: 100vh; height: 100lvh');
  });

  it('tightens bubbles, Phycat quotes, callout watermark and table/formula overflow at <=640px', () => {
    stubTouchMedia(true);
    runtime = bootRuntime({ config: { ...DEFAULTS } });
    const css = document.getElementById('mcb-style')?.textContent || '';
    expect(css).toContain(
      '[data-hatch-chat-column], [data-mcb-wide="max"], [data-mcb-wide="width"] { width: 100% !important; max-width: 100% !important; margin-inline: 0 !important; }',
    );
    expect(css).toContain(
      'html.mcb-msg-ai-on:not(.mcb-msg-ai-transparent) [data-mcb-msg-surface="assistant"][data-mcb-msg-pad="1"] { padding: 11px 13px !important; }',
    );
    expect(css).toMatch(/html\.mcb-bubbles \[data-message-role="user"\] \{ max-width: 88%/);
    expect(css).toMatch(/padding: 11px 12px 11px 36px !important/);
    expect(css).toContain('font-size: 54px');
    expect(css).toContain('mjx-container[display="true"]');
    expect(css).toContain('.MathJax_Display');
    expect(css).toContain('overscroll-behavior-x: contain');
  });
});

describe('touch backdrop cap invariants', () => {
  it('clamps and is idempotent for arbitrary configured blur/saturation', () => {
    expect(capBackdropForTouch('none')).toBe('none');
    expect(capBackdropForTouch('blur(14px) saturate(1.45)')).toBe('blur(10px) saturate(1.20)');
    forAll(
      arb.tuple(arb.float(0, 32), arb.float(100, 200)),
      ([blur, sat]) => {
        const input = `blur(${blur.toFixed(2)}px) saturate(${(sat / 100).toFixed(2)})`;
        const out = capBackdropForTouch(input);
        expect(Number(/blur\(([\d.]+)px\)/.exec(out)?.[1])).toBeLessThanOrEqual(TOUCH_BLUR_CAP);
        expect(Number(/saturate\(([\d.]+)\)/.exec(out)?.[1])).toBeLessThanOrEqual(TOUCH_SATURATE_CAP);
        expect(capBackdropForTouch(out)).toBe(out);
      },
      { runs: 200 },
    );
  });
});

describe('code block mobile styles', () => {
  it('uses a 3.5ch gutter, contained x overscroll and larger coarse-pointer controls', () => {
    expect(codeCss).toContain('--mcb-code-gutter: 3.5ch');
    expect(codeCss).toContain('overscroll-behavior-x: contain');
    expect(codeCss).toMatch(
      /@media \(hover: none\), \(pointer: coarse\)[\s\S]*\.mcb-code-bar button \{ min-width: 44px; height: 44px/,
    );
    expect(codeCss).toMatch(
      /\[data-mcb-code-toolbar\] > :is\(button,\[role="button"\],a\[download\]\) \{ min-width: 44px; min-height: 44px/,
    );
  });
});
