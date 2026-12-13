import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS, STORE_KEY } from '../src/config/defaults';
import { exportConfigToJson, parseImportedConfig } from '../src/core/config-io';
import { loadConfig } from '../src/core/storage';
import { timelinePlugin } from '../src/features/timeline';
import { chatBounds, RAIL_WIDTH, sidePanels, timelineLayout } from '../src/features/timeline/layout';
import { TimelineView } from '../src/features/timeline/view';

const box = { left: 72, right: 908, top: 0, bottom: 678 };
const questions = ['第一条', '较长的提问'.repeat(50) + 'Test <img>', '图片或附件'].map((text) => ({
  element: document.createElement('article'), text,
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
    document.body.innerHTML = '<main data-hatch-pane-frame><div data-hatch-chat-content><div id="hatch-chat-scroll"><aside></aside></div></div><aside data-hatch-status-panel-surface></aside></main>';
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

it('migrates old Timeline preferences, clamps dimensions and rejects unsupported imports', () => {
  localStorage.setItem(STORE_KEY, JSON.stringify({ timeline: false }));
  expect(loadConfig()).toMatchObject({ timeline: false, timelinePosition: 'right', timelineTrigger: 'hover' });
  const config = { ...DEFAULTS, timelinePosition: 'left' as const, timelineOffset: -5, timelineWidth: 1234 };
  const imported = parseImportedConfig(exportConfigToJson(config));
  expect(imported).toMatchObject({ ok: true, patch: { timelinePosition: 'left', timelineOffset: 4, timelineWidth: 420 } });
  expect(parseImportedConfig('{"timelinePosition":"middle","timelineTrigger":"unknown"}').ok).toBe(false);
});
