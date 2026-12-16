// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALL_CONFIG_KEYS,
  configDiagnostics,
  DEFAULTS,
  MAX_CUSTOM_CSS,
  sanitizeConfigPatch,
} from '../src/config/defaults';
import { deleteLocalBgRecord, loadLocalBgRecord, saveLocalBgRecord } from '../src/core/storage';
import { hexToRgb, mixRgb, wcagContrast, type RgbTuple } from '../src/core/utils';
import { TimelineView } from '../src/features/timeline/view';
import { bootRuntime, type RuntimeHandle } from '../src/runtime';
import { DomEngine } from '../src/runtime/dom-engine';
import { enhancePhycat, revertCallouts } from '../src/runtime/phycat';
import { computeReadableFg, readableSurface, resolveMessageStyleTokens } from '../src/runtime/tokens';
import { codeCss, runtimeCss, settingsCss, timelineCss } from '../src/styles';
import type { MuseConfig } from '../src/types/config';
import { mountSettings } from '../src/ui/settings';
import { arb, forAll } from './pbt';

const cfg = (patch: Partial<MuseConfig> = {}): MuseConfig => ({ ...DEFAULTS, ...patch });
let rt: RuntimeHandle | undefined;
beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  document.documentElement.className = '';
  document.documentElement.removeAttribute('style');
  delete document.documentElement.dataset.theme;
});
afterEach(() => {
  rt?.dispose();
  rt = undefined;
  vi.restoreAllMocks();
});

describe('batch4 U4 contrast blind spots (I1 extension)', () => {
  it('computeReadableFg never returns empty and is explicit verified ink', () => {
    forAll(
      arb.record({ fill: arb.rgb(), bg: arb.rgb(), alpha: arb.float(0, 1), dark: arb.bool() }),
      ({ fill, bg, alpha, dark }) => {
        const fg = computeReadableFg(fill, alpha, bg, dark);
        expect(['#ffffff', '#030508']).toContain(fg);
        expect(wcagContrast(mixRgb(bg, fill, alpha), hexToRgb(fg))).toBeGreaterThanOrEqual(4.5);
      },
      { runs: 1000, seed: 4401 },
    );
    // Minimal counterexample: mid-gray where the old code trusted the host ink ('').
    expect(computeReadableFg([148, 148, 148], 1, [148, 148, 148], true)).not.toBe('');
  });

  it('gradient ends: worst end decides and AA holds on both ends for arbitrary endpoints', () => {
    forAll(
      arb.record({ a: arb.rgb(), b: arb.rgb(), bg: arb.rgb(), alpha: arb.float(0.1, 1) }),
      ({ a, b, bg, alpha }) => {
        const r = readableSurface([a, b], alpha, [bg]);
        for (const f of r.fills)
          expect(wcagContrast(mixRgb(bg, f, r.alpha), hexToRgb(r.fg))).toBeGreaterThanOrEqual(4.5);
      },
      { runs: 800, seed: 4402 },
    );
    // Minimal counterexample: black→white gradient defeats any single ink without surface adjustment.
    const t = resolveMessageStyleTokens(
      cfg({ msgUserMode: 'gradient', msgUserColor: '#000000', msgUserColor2: '#ffffff', msgUserOpacity: 100 }),
      false,
      null,
    );
    expect(t.userFg).not.toBe('');
    const ends = [...t.userBg.matchAll(/rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/g)].map(
      (m) => [+m[1], +m[2], +m[3]] as RgbTuple,
    );
    expect(ends).toHaveLength(2);
    for (const e of ends) expect(wcagContrast(e, hexToRgb(t.userFg))).toBeGreaterThanOrEqual(4.5);
  });

  it('image bounds: p10/p90 quantile bounds (not mean) keep AA for arbitrary distributions', () => {
    forAll(
      arb.record({ lo: arb.rgb(), hi: arb.rgb(), fill: arb.rgb(), alpha: arb.float(0.1, 1) }),
      ({ lo, hi, fill, alpha }) => {
        const r = readableSurface([fill], alpha, [lo, hi]);
        for (const bg of [lo, hi])
          expect(wcagContrast(mixRgb(bg, r.fills[0], r.alpha), hexToRgb(r.fg))).toBeGreaterThanOrEqual(4.5);
      },
      { runs: 800, seed: 4403 },
    );
    // Mean is mid-gray but bounds are near-black/near-white: mean-only judgement would fail one side.
    const t = resolveMessageStyleTokens(
      cfg({ bgMode: 'image', bgOverlay: 0, msgAiMode: 'color', msgAiColor: '#808080', msgAiOpacity: 40 }),
      false,
      { mean: [128, 128, 128], lo: [8, 8, 8], hi: [248, 248, 248] },
    );
    const m = t.aiBg.match(/rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/)!;
    const fill: RgbTuple = [+m[1], +m[2], +m[3]];
    for (const bg of [
      [8, 8, 8],
      [248, 248, 248],
    ] as RgbTuple[])
      expect(wcagContrast(mixRgb(bg, fill, +m[4]), hexToRgb(t.aiFg))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('batch4 U5 themeMode贯穿', () => {
  it('始终深/浅 overrides host for mcb-dark (Phycat/accent/panel/Timeline/code), auto follows host', async () => {
    document.documentElement.dataset.theme = 'light';
    const c = cfg({ themeMode: 'dark' });
    rt = bootRuntime({ config: c });
    expect(document.documentElement.classList.contains('mcb-dark')).toBe(true);
    expect(document.getElementById('mcb-phy-vars')?.textContent).toBeTruthy();
    const darkAccent = document.documentElement.style.getPropertyValue('--mcb-accent');
    c.themeMode = 'light';
    rt.applyAppearance();
    expect(document.documentElement.classList.contains('mcb-dark')).toBe(false);
    expect(document.documentElement.style.getPropertyValue('--mcb-accent')).not.toBe(darkAccent);
    c.themeMode = 'auto';
    rt.applyAppearance();
    expect(document.documentElement.classList.contains('mcb-dark')).toBe(false); // host light
    document.documentElement.dataset.theme = 'dark';
    await Promise.resolve();
    await Promise.resolve();
    expect(document.documentElement.classList.contains('mcb-dark')).toBe(true); // host dark, auto unchanged behavior
    c.themeMode = 'light';
    rt.applyAppearance();
    expect(document.documentElement.classList.contains('mcb-dark')).toBe(false);
  });
});

describe('batch4 Timeline full-text search + drawer a11y', () => {
  it('keyword past 512 chars still matches; preview stays truncated', () => {
    const scroll = document.createElement('div');
    scroll.id = 'hatch-chat-scroll';
    const mk = (text: string) => {
      const row = document.createElement('div');
      row.dataset.messageItem = '1';
      row.dataset.messageRole = 'user';
      row.textContent = text;
      scroll.append(row);
      return row;
    };
    mk(`${'长'.repeat(600)} 尾部关键词甲`);
    mk('第二条提问');
    document.body.append(scroll);
    const engine = new DomEngine(() => cfg());
    const { questions } = engine.getChat();
    expect(questions).toHaveLength(2);
    expect(questions[0].text.length).toBeLessThanOrEqual(512);
    expect(questions[0].searchText).toContain('尾部关键词甲');
    const view = new TimelineView(
      () => {},
      () => {},
    );
    document.body.append(view.nav);
    view.setQuestions(questions);
    const search = view.nav.querySelector<HTMLInputElement>('input[type="search"]')!;
    search.value = '尾部关键词甲';
    search.dispatchEvent(new Event('input'));
    const items = [...view.nav.querySelectorAll<HTMLButtonElement>('.mcb-item')];
    expect(items[0].hidden).toBe(false);
    expect(items[0].textContent).toContain('尾部关键词甲');
    expect(items[1].hidden).toBe(true);
    // Desktop ticks are decorative duplicates.
    expect(view.nav.querySelector('#mcb-ticks')?.getAttribute('aria-hidden')).toBe('true');
    view.setDrawer(true);
    const panel = view.nav.querySelector('#mcb-panel-list')!;
    expect(panel.getAttribute('role')).toBe('dialog');
    expect(panel.getAttribute('aria-modal')).toBe('true');
    expect(panel.getAttribute('aria-label')).toBeTruthy();
    view.setDrawer(false);
    expect(panel.hasAttribute('role')).toBe(false);
    view.dispose();
    engine.dispose();
  });
});

describe('batch4 U3 settings a11y + dispose + focus restore', () => {
  it('tabs: id/aria-controls/tabpanel/roving/arrow/Home/End; swatches pressed; dispose zero residue', () => {
    const outside = document.createElement('button');
    outside.textContent = '触发';
    document.body.append(outside);
    const c = cfg({ bgMode: 'color', bgColor: '#f6f3ec' });
    const ui = mountSettings(
      '0.19.3',
      c,
      () => {},
      () => {},
    )!;
    const tabs = [...document.querySelectorAll<HTMLButtonElement>('.mcb-v2-tab-btn')];
    expect(tabs).toHaveLength(7);
    for (const t of tabs) {
      const panel = document.getElementById(t.getAttribute('aria-controls')!)!;
      expect(panel.getAttribute('role')).toBe('tabpanel');
      expect(panel.getAttribute('aria-labelledby')).toBe(t.id);
    }
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1, -1, -1, -1, -1]);
    outside.focus();
    ui.open();
    expect(document.activeElement?.id).toBe('mcb-v2-close');
    tabs[0].focus();
    tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(ui.getActiveTab()).toBe('bubbles');
    expect(document.activeElement).toBe(tabs[1]);
    expect(tabs.map((t) => t.tabIndex)).toEqual([-1, 0, -1, -1, -1, -1, -1]);
    tabs[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(ui.getActiveTab()).toBe('general');
    tabs[5].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(ui.getActiveTab()).toBe('appearance');
    tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(ui.getActiveTab()).toBe('general');
    // Swatches: label + pressed, bg and msg channels both sync.
    ui.switchTab('appearance');
    const sw = [...document.querySelectorAll<HTMLButtonElement>('#mcb-bg-swatches .mcb-swatch')];
    expect(sw.length).toBeGreaterThan(0);
    for (const b of sw) {
      expect(b.getAttribute('aria-label')).toBeTruthy();
      expect(b.hasAttribute('aria-pressed')).toBe(true);
    }
    sw[1].click();
    expect(sw[1].getAttribute('aria-pressed')).toBe('true');
    expect(sw.filter((b) => b.getAttribute('aria-pressed') === 'true')).toHaveLength(1);
    const msgSw = [...document.querySelectorAll<HTMLButtonElement>('#mcb-msg-ai-swatches .mcb-swatch')];
    msgSw[0].click();
    expect(msgSw[0].getAttribute('aria-pressed')).toBe('true');
    // Focus restore on close.
    ui.close();
    expect(document.activeElement).toBe(outside);
    ui.dispose();
    expect(document.getElementById('mcb-settings')).toBeNull();
    expect(document.getElementById('mcb-backdrop')).toBeNull();
    expect(document.getElementById('mcb-v2-style')).toBeNull();
    expect(document.querySelector('.mcb-trigger')).toBeNull();
    expect(document.getElementById('mcb-root')?.classList.contains('mcb-v2')).toBe(false);
    // Global listeners gone: Alt+, must not reopen or throw after dispose.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: ',', code: 'Comma', altKey: true, bubbles: true }));
    expect(document.getElementById('mcb-settings')).toBeNull();
  });
});

describe('batch4 CSS contracts (Safari/touch/motion/forced-colors/range focus)', () => {
  it('every backdrop-filter has -webkit- prefix', () => {
    for (const css of [runtimeCss, timelineCss, settingsCss, codeCss]) {
      const plain = [...css.matchAll(/(?<!-)backdrop-filter:/g)].length;
      const webkit = [...css.matchAll(/-webkit-backdrop-filter:/g)].length;
      expect(webkit).toBe(plain);
    }
  });
  it('coarse-pointer 44px targets, reduced-motion off, forced-colors, range focus ring', () => {
    expect(settingsCss).toMatch(/pointer: coarse\) \{[^}]*#mcb-settings button \{ min-height: 44px/);
    expect(settingsCss).toContain('.mcb-swatch { min-height: 44px');
    expect(settingsCss).toContain('.mcb-row { min-height: 44px');
    expect(timelineCss).toMatch(/pointer: coarse\) \{ #mcb-timeline button \{ min-height: 44px/);
    expect(codeCss).toContain('min-width: 44px; height: 44px');
    for (const css of [settingsCss, runtimeCss, timelineCss, codeCss]) {
      expect(css).toContain('prefers-reduced-motion: reduce');
      expect(css).toContain('forced-colors: active');
    }
    expect(settingsCss).toMatch(/input\[type="range"\]:focus-visible \{ outline: 2px/);
  });
});

describe('batch4 Callout focus', () => {
  it('only +/- marker is focusable with aria-controls/expanded; plain title not in tab order', () => {
    const row = document.createElement('div');
    row.dataset.messageItem = '1';
    row.innerHTML =
      '<blockquote><p>[!tip]- 折叠标题\n正文</p></blockquote><blockquote><p>[!note] 普通标题\n正文</p></blockquote>';
    document.body.append(row);
    enhancePhycat(cfg(), [row]);
    const [foldBq, plainBq] = [...row.querySelectorAll<HTMLElement>('blockquote.mcb-callout')];
    const fold = foldBq.querySelector<HTMLElement>('.mcb-callout-fold')!;
    expect(fold.tabIndex).toBe(0);
    expect(fold.getAttribute('role')).toBe('button');
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    expect(fold.getAttribute('aria-controls')).toBe(foldBq.id);
    expect(foldBq.querySelector('.mcb-callout-title')?.hasAttribute('tabindex')).toBe(false);
    fold.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    expect(foldBq.dataset.mcbCollapsed).toBe('0');
    const plainTitle = plainBq.querySelector<HTMLElement>('.mcb-callout-title')!;
    expect(plainTitle.tabIndex).toBe(-1);
    expect(plainTitle.hasAttribute('role')).toBe(false);
    expect(plainBq.querySelector('.mcb-callout-fold')?.hasAttribute('tabindex')).toBe(false);
    revertCallouts(row);
    expect(foldBq.hasAttribute('id')).toBe(false);
  });
});

describe('batch4 safe() dedup + string diagnostics + setConfig sanitizer shape', () => {
  it('repeated same error reported once in diagnostics', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const c = cfg();
    rt = bootRuntime({
      config: c,
      onRefresh: () => {
        throw new Error('boom');
      },
    });
    rt.refreshNow();
    rt.refreshNow();
    rt.refreshNow();
    const diags = rt.getDiagnostics();
    expect((diags.lastErrors as string[]).filter((e) => e.includes('boom'))).toHaveLength(1);
    expect(err.mock.calls.filter((a) => String(a[2]).includes('boom')).length).toBeLessThanOrEqual(1);
  });
  it('>2048 drop and customCss truncation leave diagnostic records', () => {
    const before = configDiagnostics().length;
    const { patch } = sanitizeConfigPatch(
      { customFont: 'x'.repeat(3000), customCss: 'y'.repeat(MAX_CUSTOM_CSS + 10) },
      ALL_CONFIG_KEYS,
    );
    expect(patch.customFont).toBeUndefined();
    expect(patch.customCss).toHaveLength(MAX_CUSTOM_CSS);
    const diags = configDiagnostics();
    expect(diags.length).toBeGreaterThan(before);
    expect(diags.some((d) => d.includes('customFont'))).toBe(true);
    expect(diags.some((d) => d.includes('customCss'))).toBe(true);
  });
  it('plugin patch sanitization drops illegal values (main setConfig path)', () => {
    const { patch } = sanitizeConfigPatch({ timelineDock: 9999, themeMode: 'hacked', width: 'wide' }, ALL_CONFIG_KEYS);
    expect(patch.timelineDock).toBeLessThanOrEqual(100);
    expect(patch.themeMode).toBeUndefined();
    expect(patch.width).toBeUndefined();
  });
});

describe('batch4 IndexedDB path (hand-written mock, no new dependency)', () => {
  function installFakeIdb() {
    const store = new Map<string, unknown>();
    const req = <T>(result: T) => {
      const r: Record<string, unknown> = { result };
      queueMicrotask(() => (r.onsuccess as () => void)?.());
      return r;
    };
    const db = {
      objectStoreNames: { contains: () => true },
      createObjectStore: () => ({}),
      transaction: () => {
        const tx: Record<string, unknown> = {};
        tx.objectStore = () => ({
          put: (v: unknown, k: string) => {
            store.set(k, v);
            queueMicrotask(() => (tx.oncomplete as () => void)?.());
          },
          get: (k: string) => req(store.get(k)),
          delete: (k: string) => {
            store.delete(k);
            queueMicrotask(() => (tx.oncomplete as () => void)?.());
          },
        });
        return tx;
      },
      close: () => {},
    };
    const fake = { open: () => req(db) };
    Object.defineProperty(window, 'indexedDB', { configurable: true, value: fake });
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: fake });
    return store;
  }
  it('save/load/clear round-trip and failure degradation', async () => {
    installFakeIdb();
    const blob = new Blob(['img'], { type: 'image/png' });
    await saveLocalBgRecord({ blob, name: 'a.png', size: 3 });
    const loaded = await loadLocalBgRecord();
    expect(loaded?.name).toBe('a.png');
    expect(loaded?.size).toBe(3);
    await deleteLocalBgRecord();
    expect(await loadLocalBgRecord()).toBeNull();
    // Failure: no IndexedDB -> load/save reject, delete resolves (caller falls back to ambient).
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: undefined });
    await expect(loadLocalBgRecord()).rejects.toThrow();
    await expect(saveLocalBgRecord({ blob, name: 'a.png', size: 3 })).rejects.toThrow();
    await expect(deleteLocalBgRecord()).resolves.toBeUndefined();
    // Runtime fallback: hint ambient color still paints when the local record cannot load.
    localStorage.setItem('muse-chat-beautify:hints:v1', JSON.stringify({ ambientRgb: [10, 20, 30] }));
    rt = bootRuntime({ config: cfg({ bgMode: 'image', bgHasLocal: true }) });
    await Promise.resolve();
    await Promise.resolve();
    expect(rt.getSampledBgRgb()).toEqual([10, 20, 30]);
  });
});
