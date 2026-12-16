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
    expect(settingsCss).toMatch(/#mcb-settings \.mcb-btn \{[^}]*padding: 4px 11px; min-height: 30px;/);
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
      /\[data-mcb-file-card\] \{ max-width: min\(560px, 88%\) !important; max-height: 420px; overflow: auto;/,
    );
  });
});
