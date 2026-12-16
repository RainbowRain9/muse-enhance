// @vitest-environment happy-dom
/**
 * Mobile settings sheet / trigger CSS contract.
 *
 * happy-dom has no layout engine, so these tests assert the real injected stylesheet
 * plus the DOM classes the panel toggles. They deliberately do not pretend to measure
 * viewport geometry, safe-area insets or scroll widths.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { mountSettings, type SettingsHandle } from '../src/ui/settings';
import settingsCss from '../src/styles/settings.css?inline';

type EntryMode = 'native' | 'topbar' | 'floating';

const setViewport = (width: number, height = 844): void => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
};

/** Extract the body of an at-rule (media/container) without depending on whitespace. */
function cssBlock(css: string, marker: RegExp): string {
  const m = marker.exec(css);
  if (!m) return '';
  const open = css.indexOf('{', m.index);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(open + 1, i);
  }
  return '';
}

const PHONE_640 = /@media\s*\(\s*(?:max-width\s*:\s*640px|width\s*<=\s*640px)\s*\)/;
const COARSE = /@media\s*\(\s*hover\s*:\s*none\s*\)\s*,\s*\(\s*pointer\s*:\s*coarse\s*\)/;
const TABS_520 = /@container\s*\(\s*(?:max-width\s*:\s*520px|width\s*<=\s*520px)\s*\)/;
const NARROW_410 = /@container\s*\(\s*(?:max-width\s*:\s*410px|width\s*<=\s*410px)\s*\)/;

let handle: SettingsHandle | null = null;

const injectedCss = (): string => document.getElementById('mcb-v2-style')?.textContent ?? '';

function mount(entryMode: EntryMode = 'floating'): SettingsHandle {
  handle = mountSettings('0.16.0', { ...DEFAULTS, entryMode });
  expect(handle).not.toBeNull();
  return handle!;
}

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  document.documentElement.className = '';
  document.documentElement.removeAttribute('style');
  setViewport(390, 844);
  handle = null;
});

afterEach(() => {
  handle?.close();
  handle = null;
  vi.restoreAllMocks();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  document.documentElement.className = '';
  setViewport(1024, 768);
});

describe('phone bottom-sheet styles', () => {
  it('injects the stylesheet once and scopes the 100vw drawer away from embedded mode', () => {
    mount();
    expect(document.querySelectorAll('#mcb-v2-style')).toHaveLength(1);
    expect(injectedCss()).toBe(settingsCss);

    const phone = cssBlock(injectedCss(), PHONE_640);
    expect(phone).not.toBe('');
    // The drawer rule targets the standalone surface only; the embedded host keeps its 100% flow layout.
    expect(phone).toMatch(/#mcb-settings:not\(\.mcb-v2-embedded\)\s*\{[^}]*width:\s*100vw/);
    expect(phone).not.toContain('#mcb-settings.mcb-v2-embedded');
    expect(phone).toMatch(/inset:\s*auto\s+0\s+0/);
    expect(phone).toMatch(/width:\s*100vw/);
    expect(phone).toMatch(/max-width:\s*100%/);
    expect(phone).toMatch(/height:\s*min\(88vh,\s*720px\)/);
    expect(phone).toMatch(/height:\s*min\(88dvh,\s*720px\)/);
    expect(phone).toMatch(/max-height:\s*var\(--mcb-vv-height,\s*none\)/);
    expect(phone.match(/bottom:\s*var\(--mcb-vv-bottom,\s*0px\)/g)).toHaveLength(2);
    expect(phone).toMatch(/border-radius:\s*20px\s+20px\s+0\s+0/);
    expect(phone).toMatch(/padding-bottom:\s*env\(safe-area-inset-bottom\)/);
    expect(phone).toMatch(/transform:\s*none/);
    // Muse's native Sheet motion: the phone only supplies the start transform and its 500ms / 300ms durations.
    expect(phone).toMatch(
      /#mcb-settings:not\(\.mcb-v2-embedded\)\s*\{[^}]*--v2-from:\s*translateY\(100%\)[^}]*--v2-in:\s*\.5s[^}]*--v2-out:\s*\.3s/,
    );
    expect(phone).not.toMatch(/animation:\s*none/);
    expect(phone).toMatch(
      /#mcb-root\.mcb-v2-peek #mcb-settings:not\(\.mcb-v2-embedded\)\s*\{[^}]*--v2-from:\s*translateY\(100%\)/,
    );
    expect(phone).toMatch(/height:\s*46vh/);
    expect(phone).toMatch(/height:\s*46dvh/);
    expect(phone).toMatch(/mcb-v2-scrubbing[^{]*\{[^}]*opacity:\s*\.86/);

    // Desktop and native-embedded layout rules must stay available.
    expect(injectedCss()).toMatch(/#mcb-settings\.mcb-v2-embedded\s*\{[^}]*width:\s*100%/);
    expect(injectedCss()).toMatch(/#mcb-settings:not\(\.mcb-v2-embedded\)\s*\{[^}]*top:\s*50%/);
    expect(injectedCss()).toMatch(/mcb-v2-peek[^{]*#mcb-settings:not\(\.mcb-v2-embedded\)\s*\{[^}]*right:\s*16px/);
  });

  it('wraps Tab and Shift+Tab within the modal and restores the clicked opener on backdrop close', () => {
    mount();
    const opener = document.getElementById('mcb-trigger-fallback')!;
    opener.focus();
    opener.click();
    expect(document.activeElement?.id).toBe('mcb-v2-close');
    expect(injectedCss()).toMatch(/html\.mcb-sheet-lock body\s*\{[^}]*overflow:\s*hidden !important/);
    expect(injectedCss()).toMatch(/#mcb-backdrop\s*\{[^}]*touch-action:\s*none/);
    const first = document.getElementById('mcb-v2-peek-btn')!,
      last = document.getElementById('mcb-bg-reset')!;
    for (const [from, to] of [
      [first, last],
      [last, first],
    ]) {
      from.focus();
      const event = new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey: from === first,
        cancelable: true,
        bubbles: true,
      });
      from.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(document.activeElement?.id).toBe(to.id);
    }
    document.getElementById('mcb-backdrop')!.click();
    expect(document.activeElement?.id).toBe(opener.id);
    expect(document.documentElement.classList.contains('mcb-sheet-lock')).toBe(false);
  });

  it('toggles open, peek and scrubbing state on the real panel without changing embedded markup', () => {
    mount();
    const root = document.getElementById('mcb-root')!;
    const settings = document.getElementById('mcb-settings')!;
    const backdrop = document.getElementById('mcb-backdrop')!;
    expect(settings.hidden).toBe(true);

    handle!.open();
    expect(settings.hidden).toBe(false);
    expect(backdrop.hidden).toBe(false);
    expect(root.classList.contains('mcb-v2-peek')).toBe(false);

    handle!.setPeek(true);
    expect(root.classList.contains('mcb-v2-peek')).toBe(true);
    const peekBtn = document.getElementById('mcb-v2-peek-btn')!;
    expect(peekBtn.getAttribute('aria-pressed')).toBe('true');
    expect(peekBtn.querySelector('span')!.textContent).toBe('居中窗口');

    handle!.setPeek(false);
    expect(root.classList.contains('mcb-v2-peek')).toBe(false);

    const range = settings.querySelector<HTMLInputElement>('input[type="range"]')!;
    range.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(root.classList.contains('mcb-v2-scrubbing')).toBe(true);
    window.dispatchEvent(new Event('pointerup'));
    expect(root.classList.contains('mcb-v2-scrubbing')).toBe(false);

    settings.classList.add('mcb-v2-embedded');
    expect(cssBlock(injectedCss(), PHONE_640)).not.toContain('#mcb-settings.mcb-v2-embedded');
    expect(settings.classList.contains('mcb-v2-embedded')).toBe(true);

    handle!.close();
    expect(settings.hidden).toBe(true);
    expect(backdrop.hidden).toBe(true);
  });
});

describe('narrow entry triggers', () => {
  it("renders a 36px circular topbar icon (Muse's own top-bar button size) with a hidden label while leaving inline coordinates alone", () => {
    const call = document.createElement('button');
    call.type = 'button';
    call.setAttribute('aria-label', '语音通话');
    vi.spyOn(call, 'getBoundingClientRect').mockReturnValue(new DOMRect(300, 12, 32, 32));
    document.body.appendChild(call);

    const h = mount('topbar');
    const topbar = document.getElementById('mcb-trigger-topbar') as HTMLButtonElement;
    expect(topbar.hidden).toBe(false);
    expect(topbar.style.width).toBe('36px');
    expect(topbar.style.height).toBe('36px');
    expect(topbar.querySelector('span')!.hidden).toBe(true);
    expect(h.getTriggerTarget()).toBe('topbar');

    const phone = cssBlock(injectedCss(), PHONE_640);
    expect(phone).toMatch(/#mcb-root #mcb-trigger-topbar\s*\{[^}]*width:\s*36px[^}]*height:\s*36px/);
    expect(phone).toMatch(/#mcb-root #mcb-trigger-topbar\s*>\s*span\s*\{[^}]*display:\s*none/);
    expect(phone).toMatch(/#mcb-root\.mcb-v2 \.mcb-trigger:active\s*\{[^}]*transform:\s*scale\(\.92\)/);
    const rule = /#mcb-root #mcb-trigger-topbar\s*\{([^}]*)\}/.exec(phone)?.[1] ?? '';
    expect(rule).not.toContain('!important');
    expect(rule).not.toMatch(/\b(?:right|top)\s*:/);
  });

  it('moves the floating fallback to the top-right, clears left/bottom and lets inline coordinates win', () => {
    const h = mount('floating');
    const fab = document.getElementById('mcb-trigger-fallback') as HTMLButtonElement;
    expect(fab.hidden).toBe(false);
    expect(fab.style.left).toBe('');
    expect(fab.style.bottom).toBe('');
    expect(fab.style.right).toBe('10px');
    expect(fab.style.top).toBe('10px');
    expect(h.getTriggerTarget()).toBe('floating');

    const phone = cssBlock(injectedCss(), PHONE_640);
    expect(phone).toMatch(
      /#mcb-root #mcb-trigger-fallback\s*\{[^}]*inset:\s*max\(10px,\s*env\(safe-area-inset-top\)\)\s+max\(10px,\s*env\(safe-area-inset-right\)\)\s+auto\s+auto/,
    );
    expect(phone).not.toMatch(/margin-(top|right):\s*env\(safe-area/);
    // Inline top/right already include the measured insets; a second CSS offset is a collision.
    document.documentElement.style.setProperty('--mcb-safe-top', '47px');
    document.documentElement.style.setProperty('--mcb-safe-right', '12px');
    h.refreshHost();
    expect(fab.style.top).toBe('57px');
    expect(fab.style.right).toBe('22px');
    const rule = /#mcb-root #mcb-trigger-fallback\s*\{([^}]*)\}/.exec(phone)?.[1] ?? '';
    expect(rule).not.toContain('!important');
    expect(rule).not.toMatch(/\b(?:left|bottom)\s*:\s*(?:62px|16px)/);
  });
});

describe('phone tab strip and touch controls', () => {
  it('keeps seven tabs in one no-wrap capsule with a hidden scrollbar at <=520', () => {
    mount();
    expect(document.querySelectorAll('.mcb-v2-tab-btn')).toHaveLength(7);
    expect(document.querySelectorAll('.mcb-v2-panel')).toHaveLength(7);

    const tabs = cssBlock(injectedCss(), TABS_520);
    expect(tabs).not.toBe('');
    expect(tabs).toMatch(/\.mcb-v2-top-tabs\s*\{[^}]*display:\s*flex/);
    expect(tabs).toMatch(/\.mcb-v2-top-tabs\s*\{[^}]*flex-wrap:\s*nowrap/);
    expect(tabs).toMatch(/\.mcb-v2-top-tabs\s*\{[^}]*overflow-x:\s*auto/);
    expect(tabs).toMatch(/\.mcb-v2-top-tabs\s*\{[^}]*scrollbar-width:\s*none/);
    expect(tabs).toMatch(/\.mcb-v2-top-tabs\s*\{[^}]*border-radius:\s*999px/);
    expect(tabs).toMatch(/::-webkit-scrollbar\s*\{[^}]*display:\s*none/);
    expect(tabs).toMatch(/\.mcb-v2-tab-btn\s*\{[^}]*flex:\s*(?:0 0 auto|none)/);
    expect(tabs).toMatch(/\.mcb-v2-tab-btn\s*\{[^}]*min-width:\s*64px/);
    // Icons drop out one step earlier (<=640) so six equal cells keep their labels.
    expect(cssBlock(injectedCss(), /@container\s*\(\s*(?:max-width\s*:\s*640px|width\s*<=\s*640px)\s*\)/)).toMatch(
      /\.mcb-v2-tab-btn svg\s*\{[^}]*display:\s*none/,
    );
  });

  it('enlarges range thumbs, button targets and text fields for coarse pointers', () => {
    mount();
    const coarse = cssBlock(injectedCss(), COARSE);
    expect(coarse).not.toBe('');
    expect(coarse).toMatch(/#mcb-settings button\s*\{[^}]*min-height:\s*44px/);
    expect(coarse).toMatch(/#mcb-settings :is\(\.mcb-v2-close-btn,\.mcb-theme-del\)\s*\{[^}]*min-width:\s*44px/);
    expect(coarse).toMatch(
      /input\[type=["']?range["']?\]::-webkit-slider-thumb\s*\{[^}]*width:\s*22px[^}]*height:\s*22px/,
    );
    expect(coarse).toMatch(/input\[type=["']?range["']?\]::-moz-range-thumb\s*\{[^}]*width:\s*22px[^}]*height:\s*22px/);
    expect(coarse).toMatch(
      /#mcb-settings :is\(input\[type=["']?text["']?\],select,textarea\)\s*\{[^}]*font-size:\s*16px/,
    );
    expect(coarse).toMatch(/\.mcb-v2-kbd-grid\s*\{[^}]*opacity:\s*\.55/);
  });
});

describe('360px overflow guards', () => {
  it('contains theme, share, code and custom-CSS controls with shrink/wrap rules', () => {
    setViewport(360, 800);
    mount();
    const settings = document.getElementById('mcb-settings')!;
    expect(settings.querySelector('.mcb-theme-grid')).not.toBeNull();
    expect(settings.querySelector('#mcb-v2-share-btn')).not.toBeNull();
    expect(settings.querySelector('#mcb-code-themes')).not.toBeNull();
    expect(settings.querySelector('#mcb-v2-custom-css')).not.toBeNull();
    expect(settings.querySelectorAll('#mcb-font-preset option').length).toBeGreaterThan(3);

    const css = injectedCss();
    expect(css).toMatch(/#mcb-settings :is\(select,input\[type=["']?text["']?\],textarea\)\s*\{[^}]*min-width:\s*0/);
    // The share action lives in the group title row: fixed-size pill, status text shrinks.
    expect(css).toMatch(/\.mcb-v2-group-title\s*\{[^}]*display:\s*flex/);
    expect(css).toMatch(/\.mcb-v2-title-action\s*\{[^}]*flex:\s*none/);
    expect(css).toMatch(/\.mcb-theme-save-form\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(css).toMatch(/\.mcb-v2-css-actions\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(css).toMatch(/\.mcb-theme-status,\s*\.mcb-v2-io-msg\s*\{[^}]*overflow-wrap:\s*anywhere/);

    const narrow = cssBlock(css, NARROW_410);
    expect(narrow).toMatch(/padding-inline:\s*10px/);
    expect(narrow).toMatch(/\.mcb-v2-card > \.mcb-row\s*\{[^}]*flex-wrap:\s*wrap/);
  });
});
