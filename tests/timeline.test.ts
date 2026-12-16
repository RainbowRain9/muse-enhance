import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS, STORE_KEY } from '../src/config/defaults';
import { exportConfigToJson, parseImportedConfig } from '../src/core/config-io';
import { loadConfig } from '../src/core/storage';
import { timelinePlugin } from '../src/features/timeline';
import { chatBounds, RAIL_WIDTH, sidePanels, timelineLayout } from '../src/features/timeline/layout';
import { edgeScrollTop, isAtBottom, isReversedScroll, jumpScrollTop } from '../src/features/timeline/scroll';
import { TimelineView } from '../src/features/timeline/view';

const box = { left: 72, right: 908, top: 0, bottom: 678 };
const questions = ['第一条', '较长的提问'.repeat(50) + 'Test <img>', '图片或附件'].map((text) => ({
  element: document.createElement('article'),
  text,
}));
const button = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!;

afterEach(() => {
  timelinePlugin.dispose?.();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('Timeline docking', () => {
  it('keeps the rail and the inward-opening panel inside the chat on either side', () => {
    const right = timelineLayout(box, DEFAULTS)!;
    expect(right.left + RAIL_WIDTH).toBe(box.right - DEFAULTS.timelineOffset);
    expect(right.top).toBe(339);
    expect(right.left - right.panelWidth - 8).toBeGreaterThan(box.left);
    const left = timelineLayout(box, { ...DEFAULTS, timelinePosition: 'left', timelineOffset: 16 })!;
    expect(left.left).toBe(88);
    expect(left.left + RAIL_WIDTH + left.panelWidth + 8).toBeLessThan(box.right);
  });

  it('shrinks the panel to fit, then keeps the rail when only an overlay sliver remains', () => {
    const small = timelineLayout({ ...box, right: 392 }, { ...DEFAULTS, timelineWidth: 420 })!;
    expect(small.small).toBe(true);
    expect(small.panelWidth).toBeLessThan(320 - RAIL_WIDTH);
    // 浮层侧栏压窄聊天区时仍保留按钮入口，面板翻向空间更大的一侧。
    const sliver = timelineLayout({ left: 0, right: 140, top: 0, bottom: 600 }, DEFAULTS, 500)!;
    expect(sliver).toMatchObject({ small: true, panelSide: 'end' });
    expect(sliver.panelWidth).toBeLessThanOrEqual(500 - 16);
    expect(timelineLayout({ ...box, right: 100 }, DEFAULTS)).toBeNull();
    expect(timelineLayout({ ...box, bottom: 162 }, DEFAULTS)).toBeNull();
  });

  it('accounts for scrollbars, overlay panels and hidden panels without using the message column', () => {
    document.body.innerHTML =
      '<main data-hatch-pane-frame><div data-hatch-chat-content><div id="hatch-chat-scroll"><aside></aside></div></div><aside data-hatch-status-panel-surface></aside></main>';
    const scroll = document.getElementById('hatch-chat-scroll')!;
    const pane = scroll.parentElement!;
    const side = document.querySelector<HTMLElement>('[data-hatch-status-panel-surface]')!;
    vi.spyOn(scroll, 'getBoundingClientRect').mockReturnValue(new DOMRect(72, 0, 848, 678));
    vi.spyOn(scroll, 'clientWidth', 'get').mockReturnValue(836);
    vi.spyOn(pane, 'getBoundingClientRect').mockReturnValue(new DOMRect(72, 0, 848, 720));
    vi.spyOn(side, 'getBoundingClientRect').mockReturnValue(new DOMRect(700, 0, 360, 720));
    const sides = sidePanels(pane);
    expect(sides).toHaveLength(1);
    expect(chatBounds(scroll, pane, sides).right).toBe(700);
    side.hidden = true;
    expect(chatBounds(scroll, pane, sides)).toEqual(box);
  });
});

describe('Timeline interaction', () => {
  it('finds text beyond the preview, preserves the original index and does not inject HTML', () => {
    const jump = vi.fn();
    const view = new TimelineView(jump, vi.fn());
    document.body.append(view.nav);
    view.nav.hidden = false;
    view.setQuestions(questions);
    view.configure(DEFAULTS);
    view.highlight(2);
    expect(button('.mcb-item[aria-current]').dataset.index).toBe('2');
    button('#mcb-timeline-open').click();
    const input = document.querySelector('input')!;
    input.value = 'test <img>';
    input.dispatchEvent(new Event('input'));
    expect(document.querySelectorAll('.mcb-item:not([hidden])')).toHaveLength(1);
    expect(document.querySelector('.mcb-txt mark')?.textContent).toBe('Test <img>');
    expect(document.querySelector('img')).toBeNull();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(jump).toHaveBeenCalledWith(1);
    expect(button('#mcb-timeline-open').getAttribute('aria-expanded')).toBe('false');
    view.dispose();
  });

  it('keeps a pinned panel open through jumps and closes it with Escape', () => {
    const edge = vi.fn();
    const view = new TimelineView(vi.fn(), edge);
    view.nav.hidden = false;
    document.body.append(view.nav);
    view.setQuestions(questions);
    button('#mcb-timeline-open').click();
    button('#mcb-list-pin').click();
    button('#mcb-jump-bottom').click();
    expect(edge).toHaveBeenCalledWith(true);
    expect(button('#mcb-panel-list').hidden).toBe(false);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(button('#mcb-panel-list').hidden).toBe(true);
    view.dispose();
  });

  it('repositions the same instance, switches conversations, and cleans up on disable', async () => {
    document.body.innerHTML = '<div id="mcb-root"></div><div id="hatch-chat-scroll"></div>';
    const scroll = document.getElementById('hatch-chat-scroll')!;
    const rect = vi.spyOn(scroll, 'getBoundingClientRect').mockReturnValue(new DOMRect(72, 0, 848, 678));
    const config = { ...DEFAULTS };
    const ctx = { getConfig: () => ({ ...config }), isDark: () => false, getChat: () => ({ scroll, questions }) };
    timelinePlugin.onRefresh!(ctx);
    const nav = document.getElementById('mcb-timeline')!;
    await vi.waitFor(() => expect(nav.style.left).toBe('882px'));
    rect.mockReturnValue(new DOMRect(72, 0, 600, 678));
    window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(nav.style.left).toBe('634px'));
    config.timelinePosition = 'left';
    timelinePlugin.onAppearance!(ctx);
    await vi.waitFor(() => expect(nav.style.left).toBe('80px'));
    timelinePlugin.onRefresh!(ctx);
    expect(document.querySelectorAll('#mcb-timeline')).toHaveLength(1);
    const next = document.createElement('div');
    scroll.replaceWith(next);
    timelinePlugin.onRefresh!({ ...ctx, getChat: () => ({ scroll: next, questions }) });
    expect(nav.isConnected).toBe(false);
    config.timeline = false;
    timelinePlugin.onAppearance!(ctx);
    expect(document.querySelector('#mcb-timeline, #mcb-timeline-style')).toBeNull();
    expect(document.documentElement.style.getPropertyValue('--mcb-timeline-reserve')).toBe('');
  });
});

describe('Timeline overlay avoidance and flash target', () => {
  it('hides the rail while a full-viewport dialog is open and restores it after the dialog closes', async () => {
    document.body.innerHTML = '<div id="mcb-root"></div><div id="hatch-chat-scroll"></div>';
    const scroll = document.getElementById('hatch-chat-scroll')!;
    vi.spyOn(scroll, 'getBoundingClientRect').mockReturnValue(new DOMRect(72, 0, 848, 678));
    const config = { ...DEFAULTS };
    const ctx = {
      getConfig: () => ({ ...config }),
      isDark: () => false,
      getChat: () => ({ scroll, questions }),
    };
    timelinePlugin.onRefresh!(ctx);
    const nav = document.getElementById('mcb-timeline')!;
    await vi.waitFor(() => expect(nav.hidden).toBe(false));
    expect(nav.style.left).toBe('882px');
    expect(document.documentElement.style.getPropertyValue('--mcb-timeline-reserve')).not.toBe('');

    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.style.position = 'fixed';
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, window.innerWidth, window.innerHeight));
    document.body.appendChild(dialog);

    await vi.waitFor(() => expect(nav.hidden).toBe(true));
    // 临时灯箱隐藏目录时保留列宽预留，防止底层聊天列抖动重排。
    expect(document.documentElement.style.getPropertyValue('--mcb-timeline-reserve')).not.toBe('');

    dialog.remove();
    await vi.waitFor(() => expect(nav.hidden).toBe(false));
    expect(nav.style.left).toBe('882px');
    expect(document.documentElement.style.getPropertyValue('--mcb-timeline-reserve')).not.toBe('');
  });

  it('reacts to a nested portal lightbox and fullscreenchange events', async () => {
    document.body.innerHTML =
      '<div id="mcb-root"></div><main><div id="hatch-chat-scroll"></div></main><div id="portal-root" data-radix-portal></div>';
    const scroll = document.getElementById('hatch-chat-scroll')!;
    const portal = document.getElementById('portal-root')!;
    vi.spyOn(scroll, 'getBoundingClientRect').mockReturnValue(new DOMRect(72, 0, 848, 678));
    const config = { ...DEFAULTS };
    timelinePlugin.onRefresh!({
      getConfig: () => ({ ...config }),
      isDark: () => false,
      getChat: () => ({ scroll, questions }),
    });
    const nav = document.getElementById('mcb-timeline')!;
    await vi.waitFor(() => expect(nav.hidden).toBe(false));

    // 复用常驻 Portal 容器挂载无 role 全屏灯箱
    const lightbox = document.createElement('div');
    lightbox.style.position = 'fixed';
    vi.spyOn(lightbox, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, window.innerWidth, window.innerHeight),
    );
    portal.appendChild(lightbox);
    await vi.waitFor(() => expect(nav.hidden).toBe(true));

    lightbox.remove();
    await vi.waitFor(() => expect(nav.hidden).toBe(false));

    // 原生全屏 API 切换
    const media = document.createElement('div');
    document.body.appendChild(media);
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: media });
    document.dispatchEvent(new Event('fullscreenchange'));
    await vi.waitFor(() => expect(nav.hidden).toBe(true));

    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null });
    document.dispatchEvent(new Event('fullscreenchange'));
    await vi.waitFor(() => expect(nav.hidden).toBe(false));
    Reflect.deleteProperty(document, 'fullscreenElement');
  });

  it('flashes the inner user surface instead of the outer message row', async () => {
    document.body.innerHTML = '<div id="mcb-root"></div><div id="hatch-chat-scroll"></div>';
    const scroll = document.getElementById('hatch-chat-scroll')!;
    vi.spyOn(scroll, 'getBoundingClientRect').mockReturnValue(new DOMRect(72, 0, 848, 678));
    const row = document.createElement('div');
    row.setAttribute('data-message-item', '');
    row.setAttribute('data-message-role', 'user');
    row.innerHTML = '<div id="inner" data-mcb-msg-surface="user">第一个提问</div>';
    const second = document.createElement('div');
    second.setAttribute('data-message-item', '');
    second.innerHTML = '<div>第二个提问</div>';
    scroll.append(row, second);
    const flashQuestions = [
      { element: row, text: '第一个提问' },
      { element: second, text: '第二个提问' },
    ];
    const config = { ...DEFAULTS };
    timelinePlugin.onRefresh!({
      getConfig: () => ({ ...config }),
      isDark: () => false,
      getChat: () => ({ scroll, questions: flashQuestions }),
    });
    const nav = document.getElementById('mcb-timeline')!;
    await vi.waitFor(() => expect(nav.hidden).toBe(false));

    button('.mcb-item[data-index="0"]').click();

    const inner = document.getElementById('inner')!;
    expect(inner.classList.contains('mcb-flash')).toBe(true);
    expect(row.classList.contains('mcb-flash')).toBe(false);
    expect(document.querySelectorAll('.mcb-flash')).toHaveLength(1);
  });
});

describe('Timeline reversed scroller', () => {
  it('maps jumps to negative scrollTop in a column-reverse chat container', () => {
    // 真实 Muse：底部 scrollTop = 0，向上滚动为负值，max = 9745。
    expect(
      jumpScrollTop({
        scrollTop: 0,
        scrollHeight: 10423,
        clientHeight: 678,
        containerTop: 0,
        targetTop: -336,
        offset: 92,
        reversed: true,
      }),
    ).toBe(-428);
    expect(
      jumpScrollTop({
        scrollTop: -1088,
        scrollHeight: 10423,
        clientHeight: 678,
        containerTop: 0,
        targetTop: 180,
        offset: 92,
        reversed: true,
      }),
    ).toBe(-1000);
    expect(
      jumpScrollTop({
        scrollTop: 0,
        scrollHeight: 10423,
        clientHeight: 678,
        containerTop: 0,
        targetTop: -9700,
        offset: 92,
        reversed: true,
      }),
    ).toBe(-9745);
    expect(
      jumpScrollTop({
        scrollTop: -100,
        scrollHeight: 10423,
        clientHeight: 678,
        containerTop: 0,
        targetTop: 600,
        offset: 92,
        reversed: true,
      }),
    ).toBe(0);
  });

  it('keeps normal scroller jumps clamped between 0 and max', () => {
    expect(
      jumpScrollTop({
        scrollTop: 500,
        scrollHeight: 2271,
        clientHeight: 665,
        containerTop: 0,
        targetTop: 300,
        offset: 92,
        reversed: false,
      }),
    ).toBe(708);
    expect(
      jumpScrollTop({
        scrollTop: 0,
        scrollHeight: 2271,
        clientHeight: 665,
        containerTop: 0,
        targetTop: -100,
        offset: 92,
        reversed: false,
      }),
    ).toBe(0);
    expect(
      jumpScrollTop({
        scrollTop: 1000,
        scrollHeight: 2271,
        clientHeight: 665,
        containerTop: 0,
        targetTop: 900,
        offset: 92,
        reversed: false,
      }),
    ).toBe(1606);
  });

  it('detects reversed containers from negative scroll or column-reverse style', () => {
    const scroll = document.createElement('div');
    document.body.append(scroll);
    scroll.style.display = 'flex';
    scroll.style.flexDirection = 'column-reverse';
    expect(isReversedScroll(scroll)).toBe(true);
    scroll.style.flexDirection = 'column';
    expect(isReversedScroll(scroll)).toBe(false);
    Object.defineProperty(scroll, 'scrollTop', { value: -120, configurable: true });
    expect(isReversedScroll(scroll)).toBe(true);
  });

  it('routes edge buttons and bottom detection to the right end', () => {
    expect(edgeScrollTop(true, false, 9745)).toBe(-9745);
    expect(edgeScrollTop(true, true, 9745)).toBe(0);
    expect(edgeScrollTop(false, false, 1606)).toBe(0);
    expect(edgeScrollTop(false, true, 1606)).toBe(1606);
    expect(isAtBottom(0, 9745, true)).toBe(true);
    expect(isAtBottom(-9745, 9745, true)).toBe(false);
    expect(isAtBottom(1606, 1606, false)).toBe(true);
    expect(isAtBottom(1600, 1606, false)).toBe(false);
    expect(isAtBottom(0, 0, false)).toBe(false);
  });
});

it('migrates old Timeline preferences, clamps dimensions and rejects unsupported imports', () => {
  localStorage.setItem(STORE_KEY, JSON.stringify({ timeline: false }));
  expect(loadConfig()).toMatchObject({ timeline: false, timelinePosition: 'right', timelineTrigger: 'hover' });
  const config = { ...DEFAULTS, timelinePosition: 'left' as const, timelineOffset: -5, timelineWidth: 1234 };
  const imported = parseImportedConfig(exportConfigToJson(config));
  expect(imported).toMatchObject({
    ok: true,
    patch: { timelinePosition: 'left', timelineOffset: 4, timelineWidth: 300 },
  });
  expect(parseImportedConfig('{"timelinePosition":"middle","timelineTrigger":"unknown"}').ok).toBe(false);
});
