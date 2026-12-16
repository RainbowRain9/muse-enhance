// @vitest-environment happy-dom
/**
 * Mobile default-native entry guard.
 *
 * At 360×780 / 390×844 / 430×932 the default `native` preference must still expose a
 * tappable entry: an anchored 36px topbar icon (Muse's own top-bar button size) when a call control exists, otherwise the
 * safe floating fallback. These tests click the real button, verify it opens the real
 * settings surface, recover after a blocking overlay closes, and survive resize.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { mountSettings, type SettingsHandle } from '../src/ui/settings';

const PHONES = [
  { width: 360, height: 780 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
] as const;

let handle: SettingsHandle | null = null;
let viewport = { width: 390, height: 844 };

const setViewport = (width: number, height: number): void => {
  viewport = { width, height };
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
};

const mockRect = (el: Element, x: number, y: number, width: number, height: number): void => {
  Object.defineProperty(el, 'getBoundingClientRect', {
    configurable: true,
    value: () => new DOMRect(x, y, width, height),
  });
};

const q = <T extends Element = HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;

function mount(anchor: boolean): void {
  if (anchor) {
    const call = document.createElement('button');
    call.type = 'button';
    call.setAttribute('aria-label', '语音通话');
    mockRect(call, Math.round(viewport.width * 0.6), 12, 32, 32);
    document.body.appendChild(call);
  }
  // The shipped default must keep exposing an entry on phones without any config change.
  expect(DEFAULTS.entryMode).toBe('native');
  handle = mountSettings('0.16.0', { ...DEFAULTS, entryMode: 'native' });
  expect(handle).not.toBeNull();
}

function visibleEntry(): HTMLButtonElement {
  const topbar = q<HTMLButtonElement>('#mcb-trigger-topbar');
  const fallback = q<HTMLButtonElement>('#mcb-trigger-fallback');
  const shown = !topbar.hidden ? topbar : fallback;
  expect(shown.hidden).toBe(false);
  return shown;
}

function expectOnScreen(btn: HTMLButtonElement): void {
  const width = parseFloat(btn.style.width) || 36;
  const height = parseFloat(btn.style.height) || 36;
  const right = parseFloat(btn.style.right);
  const top = parseFloat(btn.style.top);
  expect(Number.isFinite(right)).toBe(true);
  expect(Number.isFinite(top)).toBe(true);
  expect(width).toBe(36);
  expect(height).toBe(36);
  expect(viewport.width - right - width).toBeGreaterThanOrEqual(0);
  expect(right).toBeGreaterThanOrEqual(0);
  expect(top).toBeGreaterThanOrEqual(0);
  expect(top + height).toBeLessThanOrEqual(viewport.height);
}

function settingsOpen(): boolean {
  return q('#mcb-settings').hidden === false && q('#mcb-backdrop').hidden === false;
}

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  document.documentElement.className = '';
  document.documentElement.removeAttribute('style');
  document.documentElement.removeAttribute('data-theme');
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
  document.documentElement.removeAttribute('style');
  setViewport(1024, 768);
});

describe('default native entry on phones', () => {
  for (const phone of PHONES) {
    it(`${phone.width}×${phone.height}: anchored topbar entry is tappable and opens settings`, () => {
      setViewport(phone.width, phone.height);
      mount(true);
      const entry = visibleEntry();
      expect(entry.id).toBe('mcb-trigger-topbar');
      expect(handle!.getTriggerTarget()).toBe('topbar');
      expectOnScreen(entry);
      expect(settingsOpen()).toBe(false);

      entry.click();
      expect(settingsOpen()).toBe(true);
      expect(entry.getAttribute('aria-expanded')).toBe('true');
      entry.click();
      expect(settingsOpen()).toBe(false);
      expect(entry.getAttribute('aria-expanded')).toBe('false');
    });

    it(`${phone.width}×${phone.height}: no anchor still shows a tappable safe fallback`, () => {
      setViewport(phone.width, phone.height);
      mount(false);
      const entry = visibleEntry();
      expect(entry.id).toBe('mcb-trigger-fallback');
      expect(handle!.getTriggerTarget()).toBe('floating');
      expectOnScreen(entry);
      expect(settingsOpen()).toBe(false);

      entry.click();
      expect(settingsOpen()).toBe(true);
      expect(entry.getAttribute('aria-expanded')).toBe('true');
    });
  }

  it('hides the entry under a blocking overlay and restores a working click at every phone size', async () => {
    setViewport(PHONES[0].width, PHONES[0].height);
    mount(false);
    const entry = visibleEntry();

    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.style.position = 'fixed';
    for (const phone of PHONES) {
      setViewport(phone.width, phone.height);
      window.dispatchEvent(new Event('resize'));
      await vi.waitFor(() => expect(entry.hidden).toBe(false));

      mockRect(dialog, 0, 0, phone.width, phone.height);
      document.body.appendChild(dialog);
      await vi.waitFor(() => expect(entry.hidden).toBe(true));

      dialog.remove();
      await vi.waitFor(() => expect(entry.hidden).toBe(false));
      expect(entry.id).toBe('mcb-trigger-fallback');
      entry.click();
      expect(settingsOpen()).toBe(true);
      handle!.close();
    }
  });

  it('repositions the anchored entry after resize and keeps opening settings', async () => {
    setViewport(PHONES[0].width, PHONES[0].height);
    mount(true);
    const call = q<HTMLButtonElement>('button[aria-label="语音通话"]');
    expect(visibleEntry().id).toBe('mcb-trigger-topbar');

    for (const phone of [PHONES[1], PHONES[2], PHONES[0]]) {
      setViewport(phone.width, phone.height);
      const anchorX = Math.round(phone.width * 0.6);
      mockRect(call, anchorX, 12, 32, 32);
      window.dispatchEvent(new Event('resize'));
      await vi.waitFor(() => {
        const topbar = q<HTMLButtonElement>('#mcb-trigger-topbar');
        expect(topbar.hidden).toBe(false);
        // Stale coordinates from the previous phone would fail this exact reposition check.
        expect(parseFloat(topbar.style.right)).toBe(phone.width - anchorX + 8);
        expectOnScreen(topbar);
      });
      expect(handle!.getTriggerTarget()).toBe('topbar');
      visibleEntry().click();
      expect(settingsOpen()).toBe(true);
      handle!.close();
      expect(settingsOpen()).toBe(false);
    }
  });

  it('keeps the unanchored fallback tappable when the phone viewport changes', async () => {
    setViewport(PHONES[0].width, PHONES[0].height);
    mount(false);

    for (const phone of [PHONES[1], PHONES[2], PHONES[0]]) {
      setViewport(phone.width, phone.height);
      window.dispatchEvent(new Event('resize'));
      await vi.waitFor(() => {
        const fallback = q<HTMLButtonElement>('#mcb-trigger-fallback');
        expect(fallback.hidden).toBe(false);
        expectOnScreen(fallback);
      });
      expect(handle!.getTriggerTarget()).toBe('floating');
      visibleEntry().click();
      expect(settingsOpen()).toBe(true);
      handle!.close();
      expect(settingsOpen()).toBe(false);
    }
  });
});
