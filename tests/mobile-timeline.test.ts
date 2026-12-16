// @vitest-environment happy-dom
/**
 * Mobile / narrow Timeline guard:
 * - every opened panel stays inside [0, viewportWidth] whatever the sidebar overlap;
 * - the phone handle rests mid-screen on the chosen edge, inside the safe area, the chat band and whatever transient
 *   surfaces (keyboard, bottom Peek sheet, composer) leave free; it can be dragged and remembers side and height;
 * - small / <=640px layouts open a real full-width bottom sheet (62dvh, scrim, scroll lock, 44px rows) with Muse's
 *   native Sheet motion, while desktop keeps its position/offset preference and dispose leaves no residue.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountStyle } from '../src/core/dom';
import { bootRuntime } from '../src/runtime';
import { DEFAULTS } from '../src/config/defaults';
import { findBlockingOverlay } from '../src/core/overlay';
import { timelinePlugin } from '../src/features/timeline';
import {
  chatBounds,
  composerTop,
  dockFraction,
  dragDock,
  DRAWER_BREAKPOINT,
  mobileDock,
  peekPanel,
  RAIL_WIDTH,
  SAFE_EDGE,
  sidePanels,
  timelineLayout,
  TOUCH_INSET,
  TOUCH_TARGET,
  usesDrawer,
} from '../src/features/timeline/layout';
import timelineCss from '../src/features/timeline/style.css?inline';
import { TimelineView } from '../src/features/timeline/view';
import type { ChatSnapshot, FeatureContext, MuseConfig } from '../src/types/config';
import { rect } from './helpers';

const srcQuestions = ['第一条', '第二条', '图片或附件'];
const setViewport = (width: number, height = 844): void => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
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
  const span = { lo: 0, hi: 390 },
    chat = { lo: 128, hi: 668 };
  const mid = (vh: number) => SAFE_EDGE + (vh - 2 * SAFE_EDGE - TOUCH_TARGET) / 2;

  it('rests at the exact middle of the screen on the configured edge, kept inside the chat band', () => {
    expect(mobileDock(390, 844, span, chat, 'right', 0.5)).toEqual({
      left: 390 - TOUCH_INSET - TOUCH_TARGET,
      top: mid(844),
      size: TOUCH_TARGET,
    });
    expect(mobileDock(390, 844, span, chat, 'left', 0.5)).toMatchObject({ left: TOUCH_INSET, top: mid(844) });
    // Shares outside [0, 1] and non-numbers behave like their clamped / default value.
    expect(mobileDock(390, 844, span, chat, 'right', 1)).toMatchObject({ top: chat.hi - TOUCH_TARGET });
    expect(mobileDock(390, 844, span, chat, 'right', 0)).toMatchObject({ top: chat.lo });
    expect(mobileDock(390, 844, span, chat, 'right', 7)!.top).toBe(chat.hi - TOUCH_TARGET);
    expect(mobileDock(390, 844, span, chat, 'right', NaN)).toEqual(mobileDock(390, 844, span, chat, 'right', 0.5));
  });

  it('only lifts a low handle above the keyboard or a bottom Peek sheet, then puts it back', () => {
    // A 46dvh Peek sheet covers everything below 456; a handle dragged to 90% rests lower, so it gives way to exactly 456.
    expect(mobileDock(390, 844, span, chat, 'right', 0.9)!.top).toBeGreaterThan(456 - TOUCH_TARGET);
    expect(mobileDock(390, 844, span, chat, 'right', 0.9, { lo: 0, hi: 456 })!.top + TOUCH_TARGET).toBe(456);
    // The default mid-screen spot already clears the sheet, so it does not move at all.
    expect(mobileDock(390, 844, span, chat, 'right', 0.5, { lo: 0, hi: 456 })).toEqual(
      mobileDock(390, 844, span, chat, 'right', 0.5),
    );
    // A keyboard makes the room end 8px below the top of the keys.
    expect(mobileDock(390, 844, span, chat, 'right', 0.9, { lo: 0, hi: 500 - SAFE_EDGE })!.top + TOUCH_TARGET).toBe(
      500 - SAFE_EDGE,
    );
  });

  it('moves left of a side Peek drawer, or hides when only a sliver remains', () => {
    const half = { lo: 0, hi: 300 },
      band = { lo: 8, hi: 592 };
    expect(mobileDock(600, 600, half, band, 'right', 0.5)).toMatchObject({ left: 300 - TOUCH_INSET - TOUCH_TARGET });
    expect(mobileDock(600, 600, half, band, 'left', 0.5)!.left).toBe(TOUCH_INSET);
    const sliver = { lo: 0, hi: 20 };
    expect(mobileDock(600, 600, sliver, band, 'right', 0.5)).toBeNull();
    expect(mobileDock(600, 600, sliver, band, 'left', 0.5)).toBeNull();
  });

  it('refuses zero/short viewports and bands that cannot hold the handle instead of clamping it under an edge', () => {
    expect(mobileDock(0, 844, span, chat, 'right', 0.5)).toBeNull();
    expect(mobileDock(390, 0, span, chat, 'right', 0.5)).toBeNull();
    expect(mobileDock(390, 50, span, { lo: 0, hi: 50 }, 'right', 0.5)).toBeNull();
    expect(mobileDock(40, 844, { lo: 0, hi: 40 }, chat, 'right', 0.5)).toBeNull();
    expect(mobileDock(390, 844, span, { lo: 0, hi: 40 }, 'right', 0.5)).toBeNull();
    expect(mobileDock(390, 844, span, chat, 'right', 0.5, { lo: 0, hi: 40 })).toBeNull();
    // 60px is exactly the handle plus both safe edges.
    expect(mobileDock(390, 60, span, { lo: 0, hi: 60 }, 'right', 0.5)).toMatchObject({ top: SAFE_EDGE });
  });

  it('drags freely inside the room and converts the dropped height back into the same share', () => {
    const d = mobileDock(390, 844, span, chat, 'right', 0.5)!;
    expect(dragDock(d, -500, -500, span, chat)).toMatchObject({ left: span.lo, top: chat.lo });
    expect(dragDock(d, 500, 500, span, chat)).toMatchObject({
      left: span.hi - TOUCH_TARGET,
      top: chat.hi - TOUCH_TARGET,
    });
    expect(dragDock(d, -30, 40, span, chat)).toMatchObject({ left: d.left - 30, top: d.top + 40 });
    expect(dragDock(d, 0, 0, span, { lo: 0, hi: 40 })).toBeNull();
    expect(dockFraction(400, 844)).toBe(0.5);
    expect(dockFraction(-20, 844)).toBe(0);
    expect(dockFraction(5000, 844)).toBe(1);
    expect(dockFraction(120, 60)).toBe(0.5);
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
    expect(timelineCss).toMatch(
      /#mcb-timeline\[data-drawer="true"\]\[data-open="true"\][^{]*\{[^}]*left:\s*0; right:\s*0; top:\s*auto; bottom:\s*var\(--mcb-vv-bottom, 0px\); width:\s*100%/,
    );
    expect(timelineCss).toMatch(
      /#mcb-timeline\[data-drawer="true"\] \.mcb-directory[^{]*\{[^}]*padding:[^;]*env\(safe-area-inset-bottom/,
    );
    expect(timelineCss).toContain('env(safe-area-inset-right');
    expect(timelineCss).toContain('env(safe-area-inset-left');
    expect(timelineCss).toMatch(/#mcb-timeline-scrim[^{]*\{[^}]*background:\s*rgb\(15 23 42 \/ \.18\)/);
  });

  it('hides the fixed entry/pin, keeps 44px targets and locks background scroll', () => {
    expect(timelineCss).toMatch(
      /#mcb-timeline\[data-drawer="true"\]\[data-open="true"\] \.mcb-rail \{ display: none; \}/,
    );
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

  it('docks the handle by transform on a 44px hit area around a 28px pill that never scrolls the page', () => {
    expect(timelineCss).toMatch(
      /#mcb-timeline\[data-drawer="true"\]\s*\{[^}]*left: 0; top: 0;[^}]*transform: translate\(var\(--tl-x, 50vw\), var\(--tl-y, 50vh\)\)/,
    );
    expect(timelineCss).not.toContain('--tl-entry-right');
    expect(timelineCss).toMatch(/#mcb-timeline\[data-drawer="true"\] #mcb-timeline-open\s*\{[^}]*touch-action: none/);
    expect(timelineCss).toMatch(
      /\[data-small="true"\] \.mcb-rail\s*\{[^}]*height: var\(--tl-rail\)[^}]*background: #0000/,
    );
    expect(timelineCss).toMatch(/\.mcb-rail::before\s*\{[^}]*inset: 0 var\(--tl-inset\)/);
    expect(timelineCss).toContain('--tl-inset: 8px');
  });

  it('stacks the handle button above the pill, so its icon stays crisp and the whole pill is tappable', () => {
    // Found in a real browser: the pill is a positioned pseudo-element of .mcb-rail, which paints over the static
    // button and blurs its icon away with backdrop-filter, and hit-tests to the container instead of the button.
    mountStyle('mcb-timeline-style', timelineCss);
    const pick = (drawer: boolean, dragging: boolean) => {
      const view = new TimelineView(vi.fn(), vi.fn());
      document.body.append(view.nav);
      view.nav.dataset.drawer = String(drawer);
      view.nav.dataset.small = String(drawer);
      view.nav.toggleAttribute('data-dragging', dragging);
      // Computed style is live: read it while the handle is still mounted.
      const { zIndex, position } = getComputedStyle(button('#mcb-timeline-open'));
      view.dispose();
      return { z: zIndex, position };
    };
    // Stacked above the pill (z-index: auto = 0) in every drawer state, dragging included.
    for (const dragging of [false, true]) expect(pick(true, dragging)).toEqual({ z: '1', position: 'relative' });
    // Desktop keeps its plain button inside the painted rail (happy-dom leaves the initial values empty).
    expect(pick(false, false)).toEqual({ z: '', position: '' });
    // The pill itself never leaves the default layer (z-index: auto = 0), in the rule that paints it.
    const pill =
      /#mcb-timeline\[data-drawer="true"\]\[data-small="true"\] \.mcb-rail::before\s*\{[^}]*\}/.exec(
        timelineCss,
      )?.[0] ?? '';
    expect(pill).toMatch(/content: ''/);
    expect(pill).not.toMatch(/z-index/);
  });

  it("plays Muse's native Sheet motion and takes no touches while leaving", () => {
    expect(timelineCss).toMatch(
      /#mcb-timeline\[data-drawer="true"\]\[data-open="true"\]\s*\{[^}]*animation: mcb-tl-sheet-in \.5s cubic-bezier\(\.4,0,\.2,1\)/,
    );
    const leaving =
      /#mcb-timeline\[data-drawer="true"\]\[data-open="true"\]\[data-state="closed"\]\s*\{[^}]*\}/.exec(
        timelineCss,
      )?.[0] ?? '';
    expect(leaving).toMatch(/pointer-events: none/);
    expect(leaving).toMatch(/animation: mcb-tl-sheet-out \.3s cubic-bezier\(\.4,0,\.2,1\) forwards/);
    // The sheet only slides, like Muse's own: opaque at both ends, while the scrim fades.
    expect(timelineCss).toContain('@keyframes mcb-tl-sheet-in { from { transform: translateY(100%); } }');
    expect(timelineCss).toContain('@keyframes mcb-tl-sheet-out { to { transform: translateY(100%); } }');
    expect(timelineCss).toContain('@keyframes mcb-tl-fade-out { to { opacity: 0; } }');
    expect(timelineCss).toMatch(
      /#mcb-timeline-scrim\[data-state="closed"\]\s*\{[^}]*animation: mcb-tl-fade-out \.15s ease forwards/,
    );
    // Both live under the no-preference query, so reduced motion hides at once.
    const motion = timelineCss.slice(timelineCss.indexOf('@media (prefers-reduced-motion: no-preference)'));
    expect(motion).toContain('mcb-tl-sheet-in');
    expect(motion).toContain('mcb-tl-sheet-out');
  });
});

function viewFixture(drawer = true) {
  const jump = vi.fn(),
    edge = vi.fn();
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
  setConfig?: FeatureContext['setConfig'];
};

function mountChat(config: Partial<MuseConfig> = {}): {
  scroll: HTMLElement;
  config: MuseConfig;
  ctx: ChatContext;
  persist: ReturnType<typeof vi.fn>;
} {
  document.body.innerHTML = '<div id="mcb-root"></div><div id="hatch-chat-scroll"></div>';
  const scroll = q('#hatch-chat-scroll');
  rect(scroll, 72, 0, 848, 678);
  Object.defineProperty(scroll, 'scrollHeight', { configurable: true, value: 2000 });
  Object.defineProperty(scroll, 'clientHeight', { configurable: true, value: 678 });
  Object.defineProperty(scroll, 'scrollTop', { configurable: true, value: 0, writable: true });
  const items = questions(3, scroll);
  items.forEach(({ element }, i) => {
    rect(element, 72, 100 + i * 300, 848, 200);
  });
  const full = { ...DEFAULTS, ...config },
    persist = vi.fn();
  const ctx: ChatContext = {
    getConfig: () => ({ ...full }),
    isDark: () => false,
    getChat: () => ({ scroll, questions: items }),
    setConfig: persist,
  };
  timelinePlugin.onRefresh!(ctx);
  return { scroll, config: full, ctx, persist };
}

const pointer = (el: Element, type: string, x: number, y: number) =>
  el.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 7,
      isPrimary: true,
      button: 0,
      clientX: x,
      clientY: y,
    }),
  );
const frames = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
const spotOf = (nav: HTMLElement) => [nav.style.getPropertyValue('--tl-x'), nav.style.getPropertyValue('--tl-y')];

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
      const anchor = document.createElement('div');
      anchor.setAttribute('data-hatch-chat-composer-anchor', '');
      const editor = document.createElement('textarea');
      anchor.appendChild(editor);
      document.body.appendChild(anchor);
      rect(editor, 16, 700, 358, 80);
      const nav = q('#mcb-timeline'),
        spot = () => [nav.style.getPropertyValue('--tl-x'), nav.style.getPropertyValue('--tl-y')];
      await vi.waitFor(() => expect(spot()).toEqual(['330px', '400px']));
      button('#mcb-timeline-open').click();
      const search = q<HTMLInputElement>('#mcb-panel-list input');
      search.focus();
      vv.height = 500;
      vv.dispatchEvent(new Event('resize'));
      expect(innerHeight).toBe(844);
      expect(style.getPropertyValue('--mcb-vv-height')).toBe('500px');
      expect(style.getPropertyValue('--mcb-vv-bottom')).toBe('344px');
      // A mouse-class viewport re-centres the handle inside the shrunken visual viewport.
      await vi.waitFor(() => expect(spot()).toEqual(['330px', '228px']));
      expect(timelineCss).toContain('min(62dvh, calc(var(--mcb-vv-height, 100dvh) * .62))');
      vv.offsetTop = 250;
      vv.dispatchEvent(new Event('scroll'));
      expect(style.getPropertyValue('--mcb-vv-bottom')).toBe('94px');
      await vi.waitFor(() => expect(spot()).toEqual(['330px', '228px']));
      expect(nav.dataset.open).toBe('true');
      expect(document.activeElement === search).toBe(true);
      vv.height = 844;
      vv.offsetTop = 0;
      vv.dispatchEvent(new Event('resize'));
      expect(style.getPropertyValue('--mcb-vv-bottom')).toBe('0px');
      await vi.waitFor(() => expect(spot()).toEqual(['330px', '400px']));
    } finally {
      runtime.dispose();
      vv.dispatchEvent(new Event('resize'));
      if (original) Object.defineProperty(window, 'visualViewport', original);
      else Reflect.deleteProperty(window, 'visualViewport');
    }
    expect(style.getPropertyValue('--mcb-vv-height')).toBe('');
    expect(style.getPropertyValue('--mcb-vv-bottom')).toBe('');
  });

  it('keeps a touch handle still when the soft keyboard only shrinks the visual viewport', async () => {
    setViewport(390, 844);
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: /(?:hover:\s*none|pointer:\s*coarse)/.test(query),
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        }) as unknown as MediaQueryList,
    );
    const original = Object.getOwnPropertyDescriptor(window, 'visualViewport');
    const vv = Object.assign(new EventTarget(), { height: 844, offsetTop: 0 });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    try {
      mountChat();
      const nav = q('#mcb-timeline'),
        y = () => nav.style.getPropertyValue('--tl-y');
      await vi.waitFor(() => expect(y()).toBe('400px'));
      // The keyboard covers the lower 344px: the mid-screen handle is still visible, so it must not move.
      vv.height = 500;
      vv.dispatchEvent(new Event('resize'));
      await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
      expect(y()).toBe('400px');
      // Panning the page up by 250px covers the handle's spot: it gives way just enough and returns when the pan ends.
      vv.offsetTop = 250;
      vv.dispatchEvent(new Event('scroll'));
      await vi.waitFor(() => expect(y()).toBe('384px'));
      vv.offsetTop = 0;
      vv.dispatchEvent(new Event('scroll'));
      await vi.waitFor(() => expect(y()).toBe('400px'));
      // A width change is a rotation, not a keyboard: the remembered full height starts over (landscape stays a drawer).
      vv.height = 330;
      setViewport(844, 330);
      window.dispatchEvent(new Event('resize'));
      vv.dispatchEvent(new Event('resize'));
      await vi.waitFor(() =>
        expect(nav.style.getPropertyValue('--tl-x')).toBe(`${844 - TOUCH_INSET - TOUCH_TARGET}px`),
      );
      expect(y()).toBe(`${SAFE_EDGE + (330 - 2 * SAFE_EDGE - TOUCH_TARGET) / 2}px`);
    } finally {
      vv.dispatchEvent(new Event('resize'));
      if (original) Object.defineProperty(window, 'visualViewport', original);
      else Reflect.deleteProperty(window, 'visualViewport');
    }
  });

  it('portals the 44px entry outside transformed hosts, rests it mid-screen and opens the sheet', async () => {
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
    expect(nav.style.getPropertyValue('--tl-x')).toBe(`${390 - TOUCH_INSET - TOUCH_TARGET}px`);
    expect(nav.style.getPropertyValue('--tl-y')).toBe(`${SAFE_EDGE + (844 - 2 * SAFE_EDGE - TOUCH_TARGET) / 2}px`);
    expect(nav.style.left).toBe('');
    expect(nav.style.top).toBe('');
    expect(document.documentElement.style.getPropertyValue('--mcb-timeline-reserve')).toBe('');

    const anchor = document.createElement('div');
    anchor.setAttribute('data-hatch-chat-composer-anchor', '');
    const editor = document.createElement('textarea');
    anchor.appendChild(editor);
    document.body.appendChild(anchor);
    rect(editor, 16, 700, 358, 80);
    window.dispatchEvent(new Event('resize'));
    // A composer mounting below leaves the mid-screen spot alone: the handle no longer jumps up to sit on it.
    await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    expect(nav.style.getPropertyValue('--tl-y')).toBe(`${SAFE_EDGE + (844 - 2 * SAFE_EDGE - TOUCH_TARGET) / 2}px`);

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
    expect(nav.style.getPropertyValue('--tl-x')).toBe(`${1280 - TOUCH_INSET - TOUCH_TARGET}px`);
    expect(nav.style.getPropertyValue('--tl-y')).toBe(`${SAFE_EDGE + (800 - 2 * SAFE_EDGE - TOUCH_TARGET) / 2}px`);
    expect(document.documentElement.style.getPropertyValue('--mcb-timeline-reserve')).toBe('');
  });

  it('keeps the handle where it was dragged and only lifts it above a bottom Peek sheet', async () => {
    setViewport(390, 844);
    mountChat({ timelineDock: 90 });
    const root = q('#mcb-root'),
      nav = q('#mcb-timeline'),
      y = () => nav.style.getPropertyValue('--tl-y');
    // 90% of the screen travel is 8 + .9 * 784 = 713.6, held 8px above the composer-less chat bottom at 678.
    await vi.waitFor(() => expect(y()).toBe(`${678 - TOUCH_TARGET}px`));
    const panel = document.createElement('div');
    panel.id = 'mcb-settings';
    root.append(panel);
    rect(panel, 0, 456, 390, 388);
    root.classList.add('mcb-v2-peek');
    await vi.waitFor(() => expect(y()).toBe(`${456 - TOUCH_TARGET}px`));
    expect(nav.hidden).toBe(false);
    root.classList.remove('mcb-v2-peek');
    await vi.waitFor(() => expect(y()).toBe(`${678 - TOUCH_TARGET}px`));
  });

  it('lifts a mid-screen handle just above a composer that grows into its spot, then lets it back down', async () => {
    setViewport(390, 844);
    mountChat();
    const nav = q('#mcb-timeline'),
      y = () => nav.style.getPropertyValue('--tl-y');
    await vi.waitFor(() => expect(y()).toBe('400px'));
    const anchor = document.createElement('div');
    anchor.setAttribute('data-hatch-chat-composer-anchor', '');
    const editor = document.createElement('textarea');
    anchor.appendChild(editor);
    document.body.appendChild(anchor);
    // An expanded composer (attachments, long draft) reaches up to 430: its 8px gap leaves the handle at 430 - 8 - 44.
    rect(editor, 16, 430, 358, 414);
    window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(y()).toBe(`${430 - 8 - TOUCH_TARGET}px`));
    rect(editor, 16, 700, 358, 80);
    window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(y()).toBe('400px'));
  });

  it('drags the handle, snaps it to the nearer edge on drop and persists the side and the height', async () => {
    setViewport(390, 844);
    const { persist } = mountChat();
    const nav = q('#mcb-timeline'),
      open = button('#mcb-timeline-open');
    const spot = () => spotOf(nav);
    await vi.waitFor(() => expect(spot()).toEqual(['330px', '400px']));
    // The finger starts in the middle of the 44px handle and wanders 5px: that is still a tap.
    pointer(open, 'pointerdown', 352, 422);
    pointer(open, 'pointermove', 348, 426);
    expect(nav.hasAttribute('data-dragging')).toBe(false);
    expect(spot()).toEqual(['330px', '400px']);
    // Past the 6px slop it follows the finger under pointer capture, across to the left half and up the screen.
    pointer(open, 'pointermove', 60, 150);
    expect(nav.hasAttribute('data-dragging')).toBe(true);
    expect(open.hasPointerCapture(7)).toBe(true);
    expect(spot()).toEqual(['38px', '128px']);
    // A layout refresh in the middle of a drag must not pull the handle back to its dock.
    window.dispatchEvent(new Event('resize'));
    await frames();
    expect(spot()).toEqual(['38px', '128px']);
    expect(persist).not.toHaveBeenCalled();
    pointer(open, 'pointerup', 60, 150);
    expect(nav.hasAttribute('data-dragging')).toBe(false);
    // Left of the screen midline, at (128 - 8) / 784 = 15% of the travel; snapped 16px in from the left edge.
    expect(persist).toHaveBeenCalledTimes(1);
    expect(persist).toHaveBeenCalledWith({ timelineDock: 15, timelinePosition: 'left' });
    expect(spot()).toEqual(['16px', '126px']);
    // The click that follows a drag must not also open the sheet.
    open.click();
    expect(q('#mcb-panel-list').hidden).toBe(true);
    expect(nav.dataset.open).toBeUndefined();
  });

  it('returns the handle untouched when a drag is cancelled and does not save anything', async () => {
    setViewport(390, 844);
    const { persist } = mountChat();
    const nav = q('#mcb-timeline'),
      open = button('#mcb-timeline-open');
    await vi.waitFor(() => expect(nav.style.getPropertyValue('--tl-y')).toBe('400px'));
    pointer(open, 'pointerdown', 352, 422);
    pointer(open, 'pointermove', 300, 600);
    expect(nav.style.getPropertyValue('--tl-y')).toBe('578px');
    pointer(open, 'pointercancel', 300, 600);
    expect(nav.hasAttribute('data-dragging')).toBe(false);
    expect(nav.style.getPropertyValue('--tl-y')).toBe('400px');
    expect(persist).not.toHaveBeenCalled();
  });

  it('snaps back onto the right edge for a drag released on the right half and saves nothing when nothing changed', async () => {
    setViewport(390, 844);
    const { persist } = mountChat();
    const nav = q('#mcb-timeline'),
      open = button('#mcb-timeline-open');
    await vi.waitFor(() => expect(nav.style.getPropertyValue('--tl-y')).toBe('400px'));
    pointer(open, 'pointerdown', 352, 422);
    pointer(open, 'pointermove', 200, 422);
    expect(nav.style.getPropertyValue('--tl-x')).toBe('178px');
    pointer(open, 'pointerup', 200, 422);
    // Released well left of the handle but still right of the screen midline, at the same height as before.
    expect(persist).not.toHaveBeenCalled();
    expect(spotOf(nav)).toEqual(['330px', '400px']);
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
    expect(nav.style.getPropertyValue('--tl-x')).toBe(`${300 - TOUCH_INSET - TOUCH_TARGET}px`);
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
    expect(nav.style.getPropertyValue('--tl-x')).toBe('');
    expect(nav.style.getPropertyValue('--tl-y')).toBe('');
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
