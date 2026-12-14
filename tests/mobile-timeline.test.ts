// @vitest-environment happy-dom
/**
 * Mobile / narrow Timeline guard:
 * - the rail entry retracts from safe edges and every opened panel stays inside [0, viewportWidth];
 * - the composer, safe area and a half-screen settings Peek constrain the usable area;
 * - small / <=640px layouts open a real full-width bottom sheet (62dvh, scrim, scroll lock, 44px rows)
 *   while desktop keeps its position/offset preference and dispose leaves no residue.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootRuntime } from '../src/runtime';
import { DEFAULTS } from '../src/config/defaults';
import { findBlockingOverlay } from '../src/core/overlay';
import { timelinePlugin } from '../src/features/timeline';
import {
  chatBounds, composerTop, DRAWER_BREAKPOINT, DRAWER_MAX_RATIO, mobileDock, peekPanel,
  RAIL_WIDTH, SAFE_EDGE, sidePanels, timelineLayout, TOUCH_INSET, TOUCH_TARGET, usesDrawer,
} from '../src/features/timeline/layout';
import timelineCss from '../src/features/timeline/style.css?inline';
import { TimelineView } from '../src/features/timeline/view';
import type { ChatSnapshot, MuseConfig } from '../src/types/config';

const srcQuestions = ['第一条', '第二条', '图片或附件'];
const setViewport = (width: number, height = 844): void => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
};
const rect = (el: Element, x: number, y: number, w: number, h: number): void => {
  Object.defineProperty(el, 'getBoundingClientRect', { configurable: true, value: () => new DOMRect(x, y, w, h) });
};
const button = (selector: string): HTMLButtonElement => document.querySelector<HTMLButtonElement>(selector)!;
const q = <T extends Element = HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;

function questions(count = srcQuestions.length, host?: HTMLElement): ChatSnapshot['questions'] {
  return srcQuestions.slice(0, count).map((text) => {
    const element = document.createElement('article');
    element.textContent = text;
    host?.appendChild(element);
    return { element, text };
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  document.head.innerHTML = '';
  document.body.replaceChildren();
  document.documentElement.className = '';
  document.documentElement.removeAttribute('style');
  setViewport(1024, 768);
});

afterEach(() => {
  timelinePlugin.dispose?.();
  document.documentElement.classList.remove('mcb-timeline-lock');
  document.documentElement.removeAttribute('style');
  document.body.replaceChildren();
  document.head.innerHTML = '';
  localStorage.clear();
  vi.restoreAllMocks();
  setViewport(1024, 768);
});

describe('Timeline I6 bounds on both sides, offsets and narrow/overlapped layouts', () => {
  it('keeps the rail inset and every opened panel inside [0, viewportWidth]', () => {
    for (const viewportWidth of [320, 390, 640, 1024]) {
      const box = { left: 72, right: viewportWidth - 116, top: 0, bottom: 678 };
      for (const timelinePosition of ['left', 'right'] as const) {
        for (const timelineOffset of [4, 8, 12, 32]) {
          const l = timelineLayout(box, { ...DEFAULTS, timelinePosition, timelineOffset }, viewportWidth);
          expect(l).not.toBeNull();
          const layout = l!;
          const railRight = layout.left + RAIL_WIDTH;
          const openRight = (timelinePosition === 'left') === (layout.panelSide === 'start');
          const panelLeft = openRight ? railRight + 8 : layout.left - 8 - layout.panelWidth;
          const panelRight = openRight ? railRight + 8 + layout.panelWidth : layout.left - 8;
          expect(layout.left).toBeGreaterThanOrEqual(SAFE_EDGE);
          expect(railRight).toBeLessThanOrEqual(viewportWidth - SAFE_EDGE);
          expect(panelLeft).toBeGreaterThanOrEqual(0);
          expect(panelRight).toBeLessThanOrEqual(viewportWidth);
          expect(panelRight).toBeGreaterThanOrEqual(panelLeft);
          if (!layout.small) expect(layout.panelWidth).toBeGreaterThanOrEqual(218);
        }
      }
    }
  });

  it('insets a 4px preference to the 8px safe edge and drops the rail when no room is left', () => {
    const box = { left: 72, right: 908, top: 0, bottom: 678 };
    const right = timelineLayout(box, { ...DEFAULTS, timelineOffset: 4 })!;
    expect(right.left + RAIL_WIDTH).toBe(box.right - SAFE_EDGE);
    const left = timelineLayout({ ...box, left: 0 }, { ...DEFAULTS, timelinePosition: 'left', timelineOffset: 4 })!;
    expect(left.left).toBe(SAFE_EDGE);
    expect(timelineLayout({ left: 0, right: 38, top: 0, bottom: 678 }, DEFAULTS, 320)).toBeNull();
    expect(timelineLayout({ ...box, bottom: 162 }, DEFAULTS, 1024)).toBeNull();
  });

  it('keeps chatBounds ordered under overlapping left/right side panels and hidden panels', () => {
    document.body.innerHTML = `<main data-hatch-pane-frame>
      <div data-hatch-chat-content><div id="hatch-chat-scroll"></div></div>
      <aside id="left-side"></aside><aside id="right-side" data-hatch-status-panel-surface></aside>
    </main>`;
    const scroll = q('#hatch-chat-scroll');
    const pane = scroll.parentElement!;
    const leftSide = q('#left-side');
    const rightSide = q('#right-side');
    rect(scroll, 72, 0, 848, 678);
    rect(pane, 72, 0, 848, 720);
    rect(leftSide, 0, 0, 120, 720);
    rect(rightSide, 820, 0, 300, 720);
    const sides = sidePanels(pane);
    expect(sides).toEqual(expect.arrayContaining([leftSide, rightSide]));
    expect(chatBounds(scroll, pane, sides)).toEqual({ left: 120, right: 820, top: 0, bottom: 678 });
    rect(leftSide, 0, 0, 700, 720);
    rect(rightSide, 600, 0, 320, 720);
    expect(chatBounds(scroll, pane, sides)).toEqual({ left: 700, right: 700, top: 0, bottom: 678 });
    leftSide.hidden = true;
    expect(chatBounds(scroll, pane, sides)).toEqual({ left: 72, right: 600, top: 0, bottom: 678 });
    rightSide.hidden = true;
    expect(chatBounds(scroll, pane, sides)).toEqual({ left: 72, right: 920, top: 0, bottom: 678 });
  });

  it('reserves the composer top and the mobile peek drawer from the usable area', () => {
    document.body.innerHTML = `<div id="mcb-root" class="mcb-v2 mcb-v2-peek"><div id="mcb-settings"></div></div>
      <div data-hatch-pane-frame><div data-hatch-chat-content><div id="hatch-chat-scroll"></div></div>
      <div data-hatch-chat-composer-anchor><textarea id="editor"></textarea></div></div>`;
    setViewport(1024, 768);
    const scroll = q('#hatch-chat-scroll');
    const pane = scroll.parentElement!;
    const editor = q('#editor');
    const settings = q('#mcb-settings');
    rect(scroll, 72, 0, 848, 678);
    rect(pane, 72, 0, 848, 720);
    rect(editor, 16, 600, 358, 80);
    rect(settings, 640, 20, 360, 700);
    expect(peekPanel()).toBe(settings);
    expect(composerTop(pane)).toBe(600);
    expect(chatBounds(scroll, pane, [])).toEqual({ left: 72, right: 640, top: 0, bottom: 592 });
    // A text field in the header is not a bottom composer and must not collapse the column.
    rect(editor, 16, 60, 358, 32);
    expect(chatBounds(scroll, pane, [])).toEqual({ left: 72, right: 640, top: 0, bottom: 678 });
    settings.hidden = true;
    expect(chatBounds(scroll, pane, [])).toEqual({ left: 72, right: 920, top: 0, bottom: 678 });
  });
});

describe('mobile dock geometry', () => {
  it('insets the entry above the composer and caps the sheet at 62% of the viewport', () => {
    expect(mobileDock(390, 844)).toEqual({
      right: TOUCH_INSET, bottom: TOUCH_INSET, left: 390 - TOUCH_INSET - TOUCH_TARGET,
      top: 844 - TOUCH_INSET - TOUCH_TARGET, size: TOUCH_TARGET, maxHeight: Math.floor(844 * DRAWER_MAX_RATIO),
    });
    const composer = mobileDock(390, 844, 700)!;
    expect(composer.bottom).toBe(844 - 700 + TOUCH_INSET);
    expect(composer.top + composer.size).toBe(700 - TOUCH_INSET);
    expect(composer.maxHeight).toBe(Math.floor(844 * DRAWER_MAX_RATIO));
  });

  it('moves left of a visible mobile peek drawer, or hides when only a sliver remains', () => {
    const dock = mobileDock(800, 600, null, 332)!;
    expect(dock.right).toBe(800 - 332 + TOUCH_INSET);
    expect(dock.left + dock.size).toBe(332 - TOUCH_INSET);
    expect(mobileDock(390, 844, null, 20)).toBeNull();
    expect(mobileDock(390, 844, null, 0)).toBeNull();
  });

  it('refuses zero/short viewports instead of clamping the trigger under an edge', () => {
    expect(mobileDock(0, 844)).toBeNull();
    expect(mobileDock(390, 0)).toBeNull();
    expect(mobileDock(390, 60)).toBeNull();
    expect(mobileDock(40, 844)).toBeNull();
  });

  it('switches to the drawer exactly at the <=640px breakpoint or a small layout', () => {
    expect(usesDrawer(false, DRAWER_BREAKPOINT)).toBe(true);
    expect(usesDrawer(false, DRAWER_BREAKPOINT + 1)).toBe(false);
    expect(usesDrawer(true, 1280)).toBe(true);
  });
});

describe('mobile sheet styles', () => {
  it('renders a real full-width 62dvh sheet with safe-area padding and a light scrim', () => {
    expect(timelineCss).toContain('max-height: 62dvh');
    expect(timelineCss).toMatch(/#mcb-timeline\[data-drawer="true"\]\[data-open="true"\][^{]*\{[^}]*left:\s*0; right:\s*0; top:\s*auto; bottom:\s*var\(--mcb-vv-bottom, 0px\); width:\s*100%/);
    expect(timelineCss).toMatch(/#mcb-timeline\[data-drawer="true"\] \.mcb-directory[^{]*\{[^}]*padding:[^;]*env\(safe-area-inset-bottom/);
    expect(timelineCss).toContain('env(safe-area-inset-right');
    expect(timelineCss).toContain('env(safe-area-inset-left');
    expect(timelineCss).toMatch(/#mcb-timeline-scrim[^{]*\{[^}]*background:\s*rgb\(15 23 42 \/ \.18\)/);
  });

  it('hides the fixed entry/pin, keeps 44px targets and locks background scroll', () => {
    expect(timelineCss).toMatch(/#mcb-timeline\[data-drawer="true"\]\[data-open="true"\] \.mcb-rail \{ display: none; \}/);
    expect(timelineCss).toMatch(/#mcb-timeline\[data-drawer="true"\] #mcb-list-pin \{ display: none; \}/);
    expect(timelineCss).toMatch(/#mcb-timeline #mcb-list-close \{ display: none; \}/);
    expect(timelineCss).toMatch(/#mcb-timeline\[data-drawer="true"\] #mcb-list-close \{ display: inline-flex; \}/);
    expect(timelineCss).toMatch(/#mcb-timeline\[data-drawer="true"\] \.mcb-item \{ min-height: 44px/);
    expect(timelineCss).toContain('font-size: 16px');
    expect(timelineCss).toContain('html.mcb-timeline-lock body { overflow: hidden !important');
    expect(timelineCss).toContain('touch-action: pan-y');
    expect(timelineCss).toContain('overscroll-behavior: contain');
    expect(timelineCss).toContain('blur(12px) saturate(120%)');
  });
});

function viewFixture(drawer = true) {
  const jump = vi.fn(), edge = vi.fn();
  const view = new TimelineView(jump, edge);
  document.body.append(view.scrim, view.nav);
  view.nav.hidden = false;
  view.setQuestions(questions());
  view.configure({ ...DEFAULTS, timelinePosition: 'left' });
  view.setDrawer(drawer);
  return { view, jump, edge };
}

describe('mobile sheet interaction', () => {
  it('opens with a scrim and scroll lock, ignores its own scrim as a blocking overlay, and closes from it', () => {
    setViewport(390, 844);
    const { view } = viewFixture();
    view.scrim.style.position = 'fixed';
    rect(view.scrim, 0, 0, 390, 844);
    expect(findBlockingOverlay()).toBeNull();
    button('#mcb-timeline-open').click();
    expect(q('#mcb-panel-list').hidden).toBe(false);
    expect(view.nav.dataset.open).toBe('true');
    expect(view.scrim.hidden).toBe(false);
    expect(document.documentElement.classList.contains('mcb-timeline-lock')).toBe(true);
    expect(findBlockingOverlay()).toBeNull();
    // Touch taps fire pointerdown before click; hiding the scrim on pointerdown would let click pass through to the page.
    view.scrim.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
    expect(view.scrim.hidden).toBe(false);
    expect(q('#mcb-panel-list').hidden).toBe(false);
    const bodyClick = vi.fn();
    document.body.addEventListener('click', bodyClick, { once: true });
    view.scrim.click();
    expect(bodyClick).not.toHaveBeenCalled();
    expect(q('#mcb-panel-list').hidden).toBe(true);
    expect(view.nav.dataset.open).toBeUndefined();
    expect(view.scrim.hidden).toBe(true);
    expect(document.documentElement.classList.contains('mcb-timeline-lock')).toBe(false);
    view.dispose();
  });

  it('closes on a question tap and scrim even after the directory was pinned on desktop', () => {
    setViewport(390, 844);
    const { view, jump } = viewFixture(false);
    button('#mcb-timeline-open').click();
    button('#mcb-list-pin').click();
    expect(button('#mcb-list-pin').getAttribute('aria-pressed')).toBe('true');
    view.setDrawer(true);
    expect(button('#mcb-list-pin').getAttribute('aria-pressed')).toBe('false');
    button('#mcb-timeline-open').click();
    button('#mcb-list-pin').click();
    expect(button('#mcb-list-pin').getAttribute('aria-pressed')).toBe('false');
    button('.mcb-item[data-index="2"]').click();
    expect(jump).toHaveBeenCalledWith(2);
    expect(q('#mcb-panel-list').hidden).toBe(true);
    expect(view.scrim.hidden).toBe(true);
    button('#mcb-timeline-open').click();
    view.scrim.click();
    expect(q('#mcb-panel-list').hidden).toBe(true);
    view.dispose();
  });

  it('keeps search focus and the soft keyboard usable without closing the sheet', () => {
    setViewport(390, 844);
    const { view, jump } = viewFixture();
    button('#mcb-timeline-open').click();
    const input = q<HTMLInputElement>('#mcb-panel-list input');
    input.focus();
    expect(document.activeElement).toBe(input);
    input.value = '第二条';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect([...document.querySelectorAll<HTMLElement>('.mcb-item')].filter((item) => !item.hidden)).toHaveLength(1);
    expect(q('.mcb-txt mark').textContent).toBe('第二条');
    input.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(q('#mcb-panel-list').hidden).toBe(false);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(jump).toHaveBeenCalledWith(1);
    expect(q('#mcb-panel-list').hidden).toBe(true);
    expect(view.scrim.hidden).toBe(true);
    view.dispose();
  });

  it('closes with Escape and returns focus to the fixed entry', () => {
    setViewport(390, 844);
    const { view } = viewFixture();
    button('#mcb-timeline-open').click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(q('#mcb-panel-list').hidden).toBe(true);
    expect(document.activeElement).toBe(button('#mcb-timeline-open'));
    view.dispose();
  });

  it('removes the sheet, scrim and lock from dispose', () => {
    setViewport(390, 844);
    const { view } = viewFixture();
    button('#mcb-timeline-open').click();
    view.dispose();
    expect(document.getElementById('mcb-timeline')).toBeNull();
    expect(document.getElementById('mcb-timeline-scrim')).toBeNull();
    expect(document.documentElement.classList.contains('mcb-timeline-lock')).toBe(false);
  });
});

type ChatContext = {
  getConfig: () => MuseConfig;
  isDark: () => boolean;
  getChat: () => ChatSnapshot;
};

function mountChat(config: Partial<MuseConfig> = {}): { scroll: HTMLElement; config: MuseConfig; ctx: ChatContext } {
  document.body.innerHTML = '<div id="mcb-root"></div><div id="hatch-chat-scroll"></div>';
  const scroll = q('#hatch-chat-scroll');
  rect(scroll, 72, 0, 848, 678);
  Object.defineProperty(scroll, 'scrollHeight', { configurable: true, value: 2000 });
  Object.defineProperty(scroll, 'clientHeight', { configurable: true, value: 678 });
  Object.defineProperty(scroll, 'scrollTop', { configurable: true, value: 0, writable: true });
  const items = questions(3, scroll);
  items.forEach(({ element }, i) => rect(element, 72, 100 + i * 300, 848, 200));
  const full = { ...DEFAULTS, ...config };
  const ctx: ChatContext = { getConfig: () => ({ ...full }), isDark: () => false, getChat: () => ({ scroll, questions: items }) };
  timelinePlugin.onRefresh!(ctx);
  return { scroll, config: full, ctx };
}

describe('mobile Timeline integration', () => {
  it('keeps the entry and focused search above a visual-only keyboard and tracks panning', async () => {
    setViewport(390, 844);
    const original = Object.getOwnPropertyDescriptor(window, 'visualViewport');
    const vv = Object.assign(new EventTarget(), { height: 844, offsetTop: 0 });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    const runtime = bootRuntime({ config: { ...DEFAULTS } });
    const style = document.documentElement.style;
    try {
      mountChat();
      const anchor = document.createElement('div'); anchor.setAttribute('data-hatch-chat-composer-anchor', '');
      const editor = document.createElement('textarea'); anchor.appendChild(editor); document.body.appendChild(anchor);
      rect(editor, 16, 700, 358, 80);
      const nav = q('#mcb-timeline');
      await vi.waitFor(() => expect(nav.style.getPropertyValue('--tl-entry-bottom')).toBe('160px'));
      button('#mcb-timeline-open').click();
      const search = q<HTMLInputElement>('#mcb-panel-list input'); search.focus();
      vv.height = 500; vv.dispatchEvent(new Event('resize'));
      expect(innerHeight).toBe(844);
      expect(style.getPropertyValue('--mcb-vv-height')).toBe('500px');
      expect(style.getPropertyValue('--mcb-vv-bottom')).toBe('344px');
      await vi.waitFor(() => expect(nav.style.getPropertyValue('--tl-entry-bottom')).toBe('16px'));
      expect(timelineCss).toContain('calc(var(--tl-entry-bottom, 16px) + var(--mcb-vv-bottom, 0px)');
      expect(timelineCss).toContain('min(62dvh, calc(var(--mcb-vv-height, 100dvh) * .62))');
      vv.offsetTop = 250; vv.dispatchEvent(new Event('scroll'));
      expect(style.getPropertyValue('--mcb-vv-bottom')).toBe('94px');
      await vi.waitFor(() => expect(nav.style.getPropertyValue('--tl-entry-bottom')).toBe('66px'));
      expect(nav.dataset.open).toBe('true'); expect(document.activeElement === search).toBe(true);
      vv.height = 844; vv.offsetTop = 0; vv.dispatchEvent(new Event('resize'));
      expect(style.getPropertyValue('--mcb-vv-bottom')).toBe('0px');
      await vi.waitFor(() => expect(nav.style.getPropertyValue('--tl-entry-bottom')).toBe('160px'));
    } finally {
      runtime.dispose(); vv.dispatchEvent(new Event('resize'));
      if (original) Object.defineProperty(window, 'visualViewport', original); else Reflect.deleteProperty(window, 'visualViewport');
    }
    expect(style.getPropertyValue('--mcb-vv-height')).toBe('');
    expect(style.getPropertyValue('--mcb-vv-bottom')).toBe('');
  });

  it('portals the 44px entry outside transformed hosts, lifts it above the composer and opens the sheet', async () => {
    setViewport(390, 844);
    mountChat();
    q('#mcb-root').style.transform = 'translateX(24px)';
    const nav = q('#mcb-timeline');
    await vi.waitFor(() => expect(nav.hidden).toBe(false));
    expect(nav.dataset.drawer).toBe('true');
    expect(nav.dataset.small).toBe('true');
    expect(nav.parentElement).toBe(document.body);
    expect(nav.closest('#mcb-root,[data-hatch-chat-content]')).toBeNull();
    expect(q('#mcb-timeline-scrim').parentElement).toBe(document.body);
    expect(nav.style.getPropertyValue('--tl-rail')).toBe(`${TOUCH_TARGET}px`);
    expect(nav.style.getPropertyValue('--tl-entry-right')).toBe(`${TOUCH_INSET}px`);
    expect(nav.style.getPropertyValue('--tl-entry-bottom')).toBe(`${TOUCH_INSET}px`);
    expect(document.documentElement.style.getPropertyValue('--mcb-timeline-reserve')).toBe('');

    const anchor = document.createElement('div');
    anchor.setAttribute('data-hatch-chat-composer-anchor', '');
    const editor = document.createElement('textarea');
    anchor.appendChild(editor);
    document.body.appendChild(anchor);
    rect(editor, 16, 700, 358, 80);
    window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(nav.style.getPropertyValue('--tl-entry-bottom')).toBe(`${844 - 700 + TOUCH_INSET}px`));

    button('#mcb-timeline-open').click();
    const scrim = q('#mcb-timeline-scrim');
    scrim.style.position = 'fixed';
    rect(scrim, 0, 0, 390, 844);
    expect(q('#mcb-panel-list').hidden).toBe(false);
    expect(nav.dataset.open).toBe('true');
    expect(scrim.hidden).toBe(false);
    expect(document.documentElement.classList.contains('mcb-timeline-lock')).toBe(true);
    expect(findBlockingOverlay()).toBeNull();
    // A measure pass must not mistake the full-bleed self scrim for a blocking app overlay.
    window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(nav.hidden).toBe(false));
    expect(nav.dataset.open).toBe('true');
    expect(q('#mcb-panel-list').hidden).toBe(false);

    button('.mcb-item[data-index="0"]').click();
    await vi.waitFor(() => expect(q('#mcb-panel-list').hidden).toBe(true));
    expect(nav.dataset.open).toBeUndefined();
    expect(scrim.hidden).toBe(true);
    expect(document.documentElement.classList.contains('mcb-timeline-lock')).toBe(false);
  });

  it('uses the bottom sheet for a small desktop chat even above the 640px breakpoint', async () => {
    setViewport(1280, 800);
    mountChat();
    const nav = q('#mcb-timeline');
    rect(q('#hatch-chat-scroll'), 72, 0, 300, 678);
    window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(nav.dataset.drawer).toBe('true'));
    expect(nav.parentElement).toBe(document.body);
    expect(nav.style.getPropertyValue('--tl-entry-right')).toBe(`${TOUCH_INSET}px`);
    expect(document.documentElement.style.getPropertyValue('--mcb-timeline-reserve')).toBe('');
  });

  it('docks above the bottom Peek sheet instead of hiding the phone entry', async () => {
    setViewport(390, 844); mountChat();
    const root = q('#mcb-root'), nav = q('#mcb-timeline');
    const panel = document.createElement('div'); panel.id = 'mcb-settings'; root.append(panel);
    rect(panel, 0, 456, 390, 388); root.classList.add('mcb-v2-peek');
    await vi.waitFor(() => expect(nav.style.getPropertyValue('--tl-entry-bottom')).toBe(`${388 + TOUCH_INSET}px`));
    expect(nav.hidden).toBe(false);
    root.classList.remove('mcb-v2-peek');
    await vi.waitFor(() => expect(nav.style.getPropertyValue('--tl-entry-bottom')).toBe(`${TOUCH_INSET}px`));
  });

  it('places the entry left of a half-screen peek drawer and hides it when only a sliver remains', async () => {
    setViewport(600, 600);
    mountChat();
    const nav = q('#mcb-timeline');
    const root = q('#mcb-root');
    const settings = document.createElement('div');
    settings.id = 'mcb-settings';
    root.classList.add('mcb-v2', 'mcb-v2-peek');
    root.appendChild(settings);
    rect(settings, 300, 0, 300, 600);
    const scroll = q('#hatch-chat-scroll');
    rect(scroll, 0, 0, 300, 500);
    window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(nav.dataset.drawer).toBe('true'));
    expect(nav.style.getPropertyValue('--tl-entry-right')).toBe(`${600 - 300 + TOUCH_INSET}px`);
    rect(settings, 20, 0, 380, 600);
    window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(nav.hidden).toBe(true));
    expect(q('#mcb-timeline-scrim').hidden).toBe(true);
  });

  it('restores the desktop rail and the original preference after rotating back, then disposes cleanly', async () => {
    setViewport(390, 844);
    const { config } = mountChat({ timelinePosition: 'left', timelineOffset: 16 });
    const nav = q('#mcb-timeline');
    await vi.waitFor(() => expect(nav.hidden).toBe(false));
    expect(nav.dataset.drawer).toBe('true');
    button('#mcb-timeline-open').click();
    expect(nav.dataset.open).toBe('true');

    setViewport(1024, 768);
    window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(nav.dataset.drawer).toBe('false'));
    expect(nav.hidden).toBe(false);
    expect(nav.style.left).toBe('88px');
    expect(q('#mcb-root').contains(nav)).toBe(true);
    expect(nav.style.getPropertyValue('--tl-entry-right')).toBe('');
    expect(nav.style.getPropertyValue('--tl-entry-bottom')).toBe('');
    expect(nav.dataset.position).toBe('left');
    expect(config.timelinePosition).toBe('left');
    expect(config.timelineOffset).toBe(16);
    expect(q('#mcb-timeline-scrim').hidden).toBe(true);
    expect(document.documentElement.classList.contains('mcb-timeline-lock')).toBe(false);
    expect(document.documentElement.style.getPropertyValue('--mcb-timeline-reserve')).not.toBe('');

    timelinePlugin.dispose!();
    expect(document.getElementById('mcb-timeline')).toBeNull();
    expect(document.getElementById('mcb-timeline-scrim')).toBeNull();
    expect(document.getElementById('mcb-timeline-style')).toBeNull();
    expect(document.documentElement.classList.contains('mcb-timeline-lock')).toBe(false);
    expect(document.documentElement.style.getPropertyValue('--mcb-timeline-reserve')).toBe('');
  });

  it('closes the sheet and unlocks scroll when a real fullscreen dialog appears', async () => {
    setViewport(390, 844);
    mountChat();
    const nav = q('#mcb-timeline');
    const scrim = q('#mcb-timeline-scrim');
    await vi.waitFor(() => expect(nav.hidden).toBe(false));
    button('#mcb-timeline-open').click();
    expect(document.documentElement.classList.contains('mcb-timeline-lock')).toBe(true);

    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.style.position = 'fixed';
    rect(dialog, 0, 0, 390, 844);
    document.body.appendChild(dialog);
    await vi.waitFor(() => expect(nav.hidden).toBe(true));
    expect(q('#mcb-panel-list').hidden).toBe(true);
    expect(scrim.hidden).toBe(true);
    expect(document.documentElement.classList.contains('mcb-timeline-lock')).toBe(false);

    dialog.remove();
    await vi.waitFor(() => expect(nav.hidden).toBe(false));
    expect(nav.dataset.drawer).toBe('true');
  });
});
