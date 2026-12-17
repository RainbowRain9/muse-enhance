import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS, STORE_KEY } from '../src/config/defaults';
import type { RuntimeHandle } from '../src/runtime';
import { runtimeCss, settingsCss } from '../src/styles';
import { mountSettings } from '../src/ui/settings';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

afterEach(() => {
  document.body.innerHTML = '';
  document.documentElement.className = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('slider scrubbing hot path (operation counts, no wall clock)', () => {
  it('coalesces save + token apply to one frame and settles exactly once', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      frames[id - 1] = () => {};
    });
    const applyTokens = vi.fn(),
      settleTokens = vi.fn();
    const runtime = {
      applyTokens,
      settleTokens,
      getSampledBgRgb: () => null,
      getBgLoadError: () => '',
      getLocalBgUrl: () => '',
    } as unknown as RuntimeHandle;
    const cfg = { ...DEFAULTS };
    const ui = mountSettings('test', cfg, undefined, undefined, runtime)!;
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const slider = document.getElementById('mcb-fontsize-range') as HTMLInputElement;
    const badge = document.getElementById('mcb-fontsize-val')!;
    for (let i = 0; i < 40; i++) {
      slider.value = String(13 + (i % 8) * 0.5);
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    }
    // Badge paints synchronously with the last value; nothing saved/applied yet.
    expect(badge.textContent).toBe(`${cfg.fontSize}px`);
    expect(applyTokens).not.toHaveBeenCalled();
    expect(setItem.mock.calls.filter(([k]) => k === STORE_KEY)).toHaveLength(0);
    for (const cb of frames.splice(0)) cb(0);
    expect(applyTokens).toHaveBeenCalledTimes(1);
    expect(applyTokens).toHaveBeenCalledWith('fontSize');
    expect(setItem.mock.calls.filter(([k]) => k === STORE_KEY)).toHaveLength(1);
    slider.dispatchEvent(new Event('change', { bubbles: true }));
    expect(settleTokens).toHaveBeenCalledTimes(1);
    ui.dispose();
  });
});

describe('type scale and settings chrome', () => {
  it('panel scale is fixed and isolated from body typography settings', () => {
    expect(settingsCss).toMatch(
      /#mcb-root\.mcb-v2, #mcb-native-embed \{[^}]*font-weight: 400; letter-spacing: normal;/,
    );
    expect(settingsCss).toMatch(/#mcb-settings:not\(\[hidden\]\) \{[^}]*font-size: 13px;/);
    expect(settingsCss).toMatch(/\.mcb-v2-header-left h3 \{[^}]*font-size: 16px;/);
    expect(settingsCss).toMatch(/#mcb-settings label \{ cursor: pointer; font-size: 13px; \}/);
  });
  it('chat headings derive from the body size', () => {
    for (const [tag, ratio] of [
      ['h1', '1.5'],
      ['h2', '1.32'],
      ['h3', '1.18'],
      ['h4', '1.08'],
    ] as const)
      expect(runtimeCss).toContain(
        `html.mcb-font-size-on :is([data-message-item],[data-mcb-md]) ${tag} { --hs: ${ratio}; }`,
      );
  });
  it('buttons are compact and the upload control is a real button', () => {
    expect(settingsCss).toMatch(/#mcb-settings \.mcb-btn \{[^}]*padding: 5px 12px; min-height: 32px;/);
    expect(settingsCss).toMatch(/#mcb-settings \.mcb-seg button \{ padding: 3px 9px; min-height: 26px;/);
    expect(settingsCss).toContain('.mcb-upload-btn:hover');
    expect(settingsCss).toContain('#mcb-settings .mcb-btn:active');
    expect(settingsCss).toContain('.mcb-upload-btn:focus-within');
    const phy = read('src/ui/phycat-controls.ts');
    expect(phy).toContain('class="mcb-btn mcb-upload-btn"');
    expect(phy).not.toContain('<label>上传 .json 文件<input');
  });
});

describe('code header and file preview sizing', () => {
  it('header spans at any depth and native actions are pulled back into flow', () => {
    const css = read('src/features/code-block/style.css');
    expect(css).toContain('.hatch-md-code :has(> .hatch-md-code-header) { width: 100% !important; }');
    expect(css).toMatch(
      /\.hatch-md-code \.hatch-md-code-header \{ width: 100% !important;[^}]*justify-content: space-between !important;/,
    );
    expect(css).toMatch(
      /\[data-mcb-code-toolbar\] :is\(button,\[role="button"\],a\[download\]\):not\(\.mcb-code-bar \*\) \{ position: static !important;/,
    );
    expect(css).toContain(
      '[data-mcb-code-toolbar] > :not(.mcb-code-bar):has(> :is(button,[role="button"],a[download])) { display: flex !important;',
    );
    expect(css).toMatch(/\.mcb-code-language \{ flex: none;/);
  });
  it('marks inline file cards by filename + badge + preview, never plain messages', async () => {
    const { findFileCards } = await import('../src/features/md-preview');
    document.body.innerHTML = `
      <div data-message-item="1"><div class="card">
        <div class="preview">${'母题订正内容预览文字。'.repeat(6)}</div>
        <div class="foot"><span>MD</span><span>母题59例6.11订正稿.md</span><span>MD</span></div>
      </div></div>
      <div data-message-item="2"><p>普通消息提到 notes.md 这个文件名而已，没有预览卡结构。</p></div>`;
    const cards = findFileCards();
    expect(cards).toHaveLength(1);
    expect(cards[0].className).toBe('card');
  });
  it('file previews keep a fixed relative size', () => {
    expect(runtimeCss).toContain(
      'html.mcb-md-preview [data-mcb-md] { max-width: min(var(--mcb-md-width, 760px), 94%); margin-inline: auto; }',
    );
    expect(runtimeCss).toMatch(
      /\[data-mcb-file-card\] \{ display: block; width: 100%; max-width: min\(560px, 100%\) !important; max-height: 420px; overflow: auto;/,
    );
    expect(runtimeCss).toContain(
      '[class*="widget-presentation"]:has([data-mcb-file-card]) { max-width: min(560px, 100%) !important; }',
    );
  });
  it('marks the real host file widget structure at any depth (2026-12-17)', async () => {
    const { findFileCards } = await import('../src/features/md-preview');
    document.body.innerHTML = `
      <div data-message-item="1"><div class="group/widget-presentation inline-flex max-w-full">
        <div class="relative max-w-full min-w-0"><div class="min-w-0 w-full max-w-[36rem]">
          <span class="group/card block max-w-full"><span class="rounded-22 relative block">
            <span class="block p-1 pb-0"><span class="rounded-18 relative block">
              <div class="overflow-hidden"><p>${'文件预览正文内容。'.repeat(8)}</p></div>
            </span></span>
            <span>母题59例6.11订正稿.md</span>
          </span></span>
        </div></div>
      </div></div>`;
    const cards = findFileCards();
    expect(cards).toHaveLength(1);
    expect(cards[0].className).toContain('group/card');
  });
  it('clears file-card marks when preview is disabled or cards are replaced', async () => {
    const { mdPreviewPlugin } = await import('../src/features/md-preview');
    const card = (name: string) =>
      `<div class="card"><div class="preview">${'母题订正内容预览文字。'.repeat(6)}</div><div class="foot"><span>MD</span><span>${name}</span><span>MD</span></div></div>`;
    const cfg = { ...DEFAULTS };
    const ctx = { getConfig: () => cfg } as unknown as Parameters<NonNullable<typeof mdPreviewPlugin.onAppearance>>[0];
    document.body.innerHTML = `<div data-message-item="1">${card('a.md')}</div>`;
    mdPreviewPlugin.onAppearance!(ctx);
    const first = document.querySelector<HTMLElement>('.card')!;
    expect(first.hasAttribute('data-mcb-file-card')).toBe(true);
    document.querySelector('[data-message-item]')!.innerHTML = card('b.md');
    mdPreviewPlugin.onAppearance!(ctx);
    expect(document.querySelector<HTMLElement>('.card')!.hasAttribute('data-mcb-file-card')).toBe(true);
    expect(first.hasAttribute('data-mcb-file-card')).toBe(false);
    cfg.mdPreview = false;
    mdPreviewPlugin.onAppearance!(ctx);
    expect(document.querySelector<HTMLElement>('.card')!.hasAttribute('data-mcb-file-card')).toBe(false);
    mdPreviewPlugin.dispose?.();
  });
});

describe('timeline deep material customization', () => {
  it('sanitizes the new dimensions and keeps defaults following the bubble material', async () => {
    const { ALL_CONFIG_KEYS, sanitizeConfigPatch } = await import('../src/config/defaults');
    expect(DEFAULTS).toMatchObject({
      timelineFollow: true,
      timelineMode: 'auto',
      timelineOpacity: 70,
      timelineBlur: 26,
      timelineSaturate: 145,
      timelineRadius: 16,
      timelineBorder: 'subtle',
      timelineShadow: 'soft',
    });
    const { patch } = sanitizeConfigPatch(
      {
        timelineFollow: false,
        timelineMode: 'gradient',
        timelineColor: '#ABC',
        timelineOpacity: 999,
        timelineBlur: -5,
        timelineRadius: 99,
        timelineBorder: 'bogus',
        timelineShadow: 'float',
      },
      ALL_CONFIG_KEYS,
    );
    expect(patch).toMatchObject({
      timelineFollow: false,
      timelineMode: 'gradient',
      timelineColor: '#aabbcc',
      timelineOpacity: 100,
      timelineBlur: 0,
      timelineRadius: 26,
      timelineShadow: 'float',
    });
    expect(patch.timelineBorder).toBeUndefined();
    const again = sanitizeConfigPatch(patch, ALL_CONFIG_KEYS).patch;
    expect(again).toEqual(patch);
  });
  it('root vars follow bubble material, independent dims, and legacy solid', async () => {
    const { bootRuntime } = await import('../src/runtime');
    const cfg = {
      ...DEFAULTS,
      timelineFollow: true,
      msgAiMode: 'gradient' as const,
      msgAiColor: '#112233',
      msgAiColor2: '#445566',
      msgAiOpacity: 50,
      msgBlur: 10,
      msgSaturate: 120,
      msgRadius: 20,
      msgBorder: 'luminous' as const,
      msgShadow: 'float' as const,
    };
    const rt = bootRuntime({ config: cfg });
    const root = document.documentElement;
    expect(root.style.getPropertyValue('--mcb-tl-bg')).toContain(
      'linear-gradient(135deg, color-mix(in srgb, #112233 50%',
    );
    expect(root.style.getPropertyValue('--mcb-tl-backdrop')).toBe('blur(10px) saturate(120%)');
    expect(root.style.getPropertyValue('--mcb-tl-radius')).toBe('20px');
    Object.assign(cfg, { timelineFollow: false, timelineMode: 'color', timelineColor: '#ff0000', timelineOpacity: 40 });
    rt.applyTokens('timelineOpacity');
    expect(root.style.getPropertyValue('--mcb-tl-bg')).toContain('color-mix(in srgb, #ff0000 40%');
    Object.assign(cfg, { timelineStyle: 'solid', timelineMode: 'auto' });
    rt.applyTokens('timelineOpacity');
    expect(root.style.getPropertyValue('--mcb-tl-bg')).toContain('var(--mcb-tl-paper) 100%');
    expect(root.style.getPropertyValue('--mcb-tl-backdrop')).toContain('blur(0px)');
    rt.dispose();
  });
  it('root timeline vars reference root-defined palette vars, never #mcb-timeline locals', async () => {
    const { resolveTimelineVars } = await import('../src/runtime/tokens');
    const vars = resolveTimelineVars({
      ...DEFAULTS,
      timelineMode: 'auto',
      timelineBorder: 'luminous',
      timelineShadow: 'float',
    });
    const all = Object.values(vars).join(' ');
    expect(all).not.toMatch(/var\(--(?:tp|tt|te|ts)\b/);
    expect(vars.tlBg).toContain('var(--mcb-tl-paper)');
    expect(vars.tlBorder).toContain('var(--mcb-tl-tint)');
    expect(vars.tlShadow).toContain('var(--mcb-tl-shade)');
    const css = read('src/features/timeline/style.css');
    expect(css).toMatch(
      /^html \{[^}]*--mcb-tl-tint: var\(--mcb-accent\);[^}]*--mcb-tl-paper: #fafbff;[^}]*--mcb-tl-edge:[^}]*--mcb-tl-shade:/m,
    );
    expect(css).toMatch(/^html\.mcb-phycat \{[^}]*--mcb-tl-tint:/m);
    expect(css).toMatch(/^html\.mcb-dark \{[^}]*--mcb-tl-paper: #181c28;/m);
  });
  it('light token path only accepts explicit continuous keys', () => {
    const src = read('src/runtime/index.ts');
    expect(src).not.toContain('timeline\\w+');
    expect(src).toContain('timeline(?:Opacity|Blur|Saturate|Radius|Color2?)');
  });
  it('layout tab exposes follow toggle and independent controls', () => {
    const ui = mountSettings('test', { ...DEFAULTS })!;
    expect(document.getElementById('mcb-tl-follow')).not.toBeNull();
    for (const id of [
      'mcb-tl-mode',
      'mcb-tl-op',
      'mcb-tl-blur',
      'mcb-tl-sat',
      'mcb-tl-rad',
      'mcb-tl-border',
      'mcb-tl-shadow',
    ])
      expect(document.getElementById(id), id).not.toBeNull();
    const follow = document.getElementById('mcb-tl-follow') as HTMLInputElement;
    follow.checked = true;
    follow.dispatchEvent(new Event('change', { bubbles: true }));
    expect(document.querySelector('.mcb-timeline-options .mcb-msg-sec')?.hasAttribute('hidden')).toBe(true);
    ui.dispose();
  });
});

describe('side panel material customization', () => {
  it('defaults follow bubble material and sanitizes independent dims', async () => {
    const { ALL_CONFIG_KEYS, sanitizeConfigPatch } = await import('../src/config/defaults');
    expect(DEFAULTS).toMatchObject({
      panelEnabled: true,
      panelFollow: true,
      panelMode: 'auto',
      panelOpacity: 70,
      panelBlur: 26,
      panelSaturate: 145,
      panelRadius: 16,
      panelBorder: 'subtle',
      panelShadow: 'soft',
      rowActive: true,
      rowActiveStyle: 'both',
      rowActiveOpacity: 28,
    });
    const { patch } = sanitizeConfigPatch(
      {
        panelEnabled: false,
        panelFollow: false,
        panelMode: 'gradient',
        panelColor: '#ABC',
        panelColor2: '#123',
        panelOpacity: 999,
        panelBlur: -5,
        panelRadius: 99,
        panelBorder: 'bogus',
        panelShadow: 'float',
        rowActive: false,
        rowActiveStyle: 'bogus',
        rowActiveOpacity: 999,
      },
      ALL_CONFIG_KEYS,
    );
    expect(patch).toMatchObject({
      panelEnabled: false,
      panelFollow: false,
      panelMode: 'gradient',
      panelColor: '#aabbcc',
      panelColor2: '#112233',
      panelOpacity: 100,
      panelBlur: 0,
      panelRadius: 26,
      panelShadow: 'float',
      rowActive: false,
      rowActiveOpacity: 60,
    });
    expect(patch.panelBorder).toBeUndefined();
    expect(patch.rowActiveStyle).toBeUndefined();
    expect(sanitizeConfigPatch(patch, ALL_CONFIG_KEYS).patch).toEqual(patch);
  });
  it('root vars follow bubble material, independent dims and the on toggle', async () => {
    const { bootRuntime } = await import('../src/runtime');
    const cfg = {
      ...DEFAULTS,
      panelFollow: true,
      msgAiMode: 'gradient' as const,
      msgAiColor: '#112233',
      msgAiColor2: '#445566',
      msgAiOpacity: 50,
      msgBlur: 10,
      msgSaturate: 120,
      msgRadius: 20,
      msgBorder: 'luminous' as const,
      msgShadow: 'float' as const,
    };
    const rt = bootRuntime({ config: cfg });
    const root = document.documentElement;
    expect(root.classList.contains('mcb-panel-on')).toBe(true);
    expect(root.style.getPropertyValue('--mcb-pn-bg')).toContain(
      'linear-gradient(135deg, color-mix(in srgb, #112233 50%',
    );
    expect(root.style.getPropertyValue('--mcb-pn-backdrop')).toBe('blur(10px) saturate(120%)');
    expect(root.style.getPropertyValue('--mcb-pn-radius')).toBe('20px');
    Object.assign(cfg, { panelFollow: false, panelMode: 'color', panelColor: '#ff0000', panelOpacity: 40 });
    rt.applyTokens('panelOpacity');
    expect(root.style.getPropertyValue('--mcb-pn-bg')).toContain('color-mix(in srgb, #ff0000 40%');
    Object.assign(cfg, { panelEnabled: false });
    rt.applyAppearance();
    expect(root.classList.contains('mcb-panel-on')).toBe(false);
    rt.dispose();
  });
  it('runtime css styles native side panels and status page with the panel vars', () => {
    expect(runtimeCss).toContain(
      'html.mcb-panel-on :is([data-mcb-bg-side="1"], [data-testid="hatch-side-chats-panel-shell"] nav, [data-hatch-status-panel-surface])',
    );
    expect(runtimeCss).toMatch(/--mcb-pn-tint: var\(--mcb-accent\)/);
    expect(runtimeCss).toMatch(/html\.mcb-phycat \{ --mcb-pn-tint:/);
    expect(runtimeCss).toMatch(/--mcb-pn-paper: #fafbff/);
    expect(runtimeCss).toContain('--mcb-pn-bg');
    expect(runtimeCss).toContain(':not(.mcb-panel-on)');
    // Regression (2026-12-17 real device): flush full-height side list must not get a frame.
    expect(runtimeCss).toContain(
      'html.mcb-panel-on :is([data-mcb-bg-side="1"], [data-testid="hatch-side-chats-panel-shell"] nav) { border: 0 !important; border-radius: 0 !important; box-shadow: none !important; outline: none !important; }',
    );
    expect(runtimeCss).toContain('html.mcb-panel-on [data-hatch-status-panel-surface] {');
    expect(read('src/runtime/style.css')).toMatch(/html\.mcb-dark \{ --mcb-pn-paper: #181c28;/);
  });
  it('layout tab exposes panel toggles and independent controls', () => {
    const ui = mountSettings('test', { ...DEFAULTS })!;
    expect(document.getElementById('mcb-pn-enable')).not.toBeNull();
    expect(document.getElementById('mcb-pn-follow')).not.toBeNull();
    for (const id of [
      'mcb-row-on',
      'mcb-row-style',
      'mcb-row-on-op',
      'mcb-pn-mode',
      'mcb-pn-op',
      'mcb-pn-blur',
      'mcb-pn-sat',
      'mcb-pn-rad',
      'mcb-pn-border',
      'mcb-pn-shadow',
      'mcb-pn-reset',
    ])
      expect(document.getElementById(id), id).not.toBeNull();
    expect(
      [...document.querySelectorAll('.mcb-v2-panel[data-v2-panel="layout"] .mcb-v2-group-title')].map(
        (t) => t.textContent,
      ),
    ).toEqual(['聊天列宽', '侧边面板', 'Timeline 提问目录']);
    const follow = document.getElementById('mcb-pn-follow') as HTMLInputElement;
    follow.checked = true;
    follow.dispatchEvent(new Event('change', { bubbles: true }));
    expect(document.querySelector('.mcb-panel-options .mcb-msg-sec')?.hasAttribute('hidden')).toBe(true);
    // Current-session highlight controls are independent of panel material: visible even while following the bubble.
    const rowStyleRow = document.getElementById('mcb-row-style')!.closest<HTMLElement>('.mcb-row')!;
    const rowOn = document.getElementById('mcb-row-on-op') as HTMLInputElement;
    const rowOnCol = rowOn.closest<HTMLElement>('.mcb-col')!;
    expect(rowStyleRow.hidden).toBe(false);
    expect(rowOnCol.hidden).toBe(false);
    expect(rowOn.value).toBe('28');
    rowOn.value = '0';
    rowOn.dispatchEvent(new Event('input', { bubbles: true }));
    expect(document.getElementById('mcb-row-on-op-val')?.textContent).toBe('0%');
    rowOn.value = '40';
    rowOn.dispatchEvent(new Event('input', { bubbles: true }));
    expect(document.getElementById('mcb-row-on-op-val')?.textContent).toBe('40%');
    // Style choices: both / tint / ring / bar; ring-only has no tint so the opacity slider hides.
    expect(
      [...document.querySelectorAll('#mcb-row-style button')].map((b) => b.getAttribute('data-row-style')),
    ).toEqual(['both', 'tint', 'ring', 'bar']);
    document.querySelector<HTMLButtonElement>('#mcb-row-style [data-row-style="ring"]')!.click();
    expect(rowOnCol.hidden).toBe(true);
    document.querySelector<HTMLButtonElement>('#mcb-row-style [data-row-style="bar"]')!.click();
    expect(rowOnCol.hidden).toBe(false);
    const rowToggle = document.getElementById('mcb-row-on') as HTMLInputElement;
    rowToggle.checked = false;
    rowToggle.dispatchEvent(new Event('change', { bubbles: true }));
    expect(rowStyleRow.hidden).toBe(true);
    expect(rowOnCol.hidden).toBe(true);
    const enable = document.getElementById('mcb-pn-enable') as HTMLInputElement;
    enable.checked = false;
    enable.dispatchEvent(new Event('change', { bubbles: true }));
    expect(document.getElementById('mcb-pn-follow')!.closest<HTMLElement>('.mcb-row')?.hidden).toBe(true);
    ui.dispose();
  });
});

describe('settings panel metrics and productivity layout', () => {
  it('uses one row/control rhythm and fixes wrapped option rows', () => {
    expect(settingsCss).toContain(
      '#mcb-settings :is(.mcb-row,.mcb-col) { padding: 6px 0; border-bottom: 1px solid var(--v2-divider); }',
    );
    expect(settingsCss).toContain('#mcb-settings .mcb-row:not([hidden]) { min-height: 44px; }');
    expect(settingsCss).toContain(
      '#mcb-settings :is(.mcb-row,.mcb-col) :is(.mcb-row,.mcb-col) { padding: 0; border-bottom: 0; }',
    );
    expect(settingsCss).toMatch(/#mcb-settings :is\(select,input\[type="text"\],textarea\) \{[^}]*min-height: 32px;/);
    const ui = mountSettings('test', { ...DEFAULTS })!;
    const options = document.getElementById('mcb-code-options')!;
    expect(options.querySelectorAll(':scope > .mcb-row').length).toBe(3);
    const codeCss = read('src/features/code-block/style.css');
    expect(codeCss).toContain(
      '#mcb-settings .mcb-code-theme-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 8px; }',
    );
    ui.dispose();
  });
  it('groups approval settings into overview, controls and styled folds', () => {
    const ui = mountSettings('test', { ...DEFAULTS })!;
    const prod = document.getElementById('mcb-v2-panel-productivity')!;
    expect(prod.querySelector('.aa-settings > .aa-overview .aa-status')).not.toBeNull();
    expect(prod.querySelector('.aa-settings > .aa-overview .aa-pending-box')).not.toBeNull();
    expect(prod.querySelectorAll('.aa-mode-row .mcb-seg button').length).toBe(3);
    expect(prod.querySelectorAll('.aa-fold > summary').length).toBe(3);
    expect(settingsCss).toMatch(
      /#mcb-settings \.aa-mode-row \.mcb-seg \{ display: grid; grid-template-columns: repeat\(3,minmax\(0,1fr\)\); width: 100%;/,
    );
    expect(settingsCss).toContain('#mcb-settings .aa-fold > summary::before');
    expect(settingsCss).toContain('#mcb-settings :is(.aa-mini, .aa-scopes button)');
    ui.dispose();
  });
  it('places the palette generator as a styled link button in the custom palette header', () => {
    const ui = mountSettings('test', { ...DEFAULTS })!;
    const link = document.querySelector<HTMLAnchorElement>('#mcb-phy-palettes .mcb-col-head .mcb-link-out');
    expect(link).not.toBeNull();
    expect(link?.textContent).toContain('打开配色生成器');
    expect(link?.getAttribute('href')).toBe(
      'https://sumruler.github.io/obsidian-theme-phycat/color-generator/index.html',
    );
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.querySelector('svg')).not.toBeNull();
    expect(settingsCss).toContain('#mcb-settings .mcb-link-out:hover');
    expect(settingsCss).toContain('#mcb-settings .mcb-link-out:active');
    ui.dispose();
  });
});
