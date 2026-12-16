import { expect, it, vi } from 'vitest';
import { DEFAULTS, STORE_KEY } from '../src/config/defaults';
import { resolvePhycatPalette } from '../src/config/phycat-palettes';
import { getBgPreset } from '../src/config/presets';
import { hexToRgb, parseRgb, rgbaStr, wcagContrast, type RgbTuple } from '../src/core/utils';
import { loadConfig } from '../src/core/storage';
import { ACCENT_SURFACE, fitContrast } from '../src/runtime/tokens';

/** Menu commands keyed by title: call history on the mock itself does not survive between tests. */
const menuCommands = new Map<string, () => void>();
vi.mock('$', () => ({
  GM_registerMenuCommand: vi.fn((title: string, run: () => void) => {
    menuCommands.set(title, run);
  }),
}));

it('keeps a single settings panel and its preferences across legacy shortcuts and native dialog reuse', async () => {
  localStorage.setItem(STORE_KEY, JSON.stringify({ width: 1180, entryMode: 'rail' }));
  document.body.innerHTML = `
    <div role="dialog" hidden>
      <div><h2>设置</h2><nav><button>通用</button><button>浏览器</button><button>法律信息</button></nav></div>
      <div><button aria-label="关闭">×</button><section>原生设置内容</section></div>
    </div>`;
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
  const key = (code: string, repeat = false) =>
    document.dispatchEvent(
      new KeyboardEvent('keydown', { altKey: true, bubbles: true, cancelable: true, code, repeat }),
    );
  await import('../src/main');
  const settings = document.getElementById('mcb-settings')!;
  const button = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!;
  expect(document.getElementById('mcb-v2-style')?.textContent).toContain('#mcb-settings');
  expect(getComputedStyle(settings).display).toBe('none');
  expect(document.querySelector('#mcb-native-nav-btn, .mcb-trigger:not([hidden])')).toBeNull();
  key('Comma');
  expect(settings.hidden).toBe(false);
  expect(getComputedStyle(settings).display).toBe('flex');
  const images = document.getElementById('mcb-bg-image-wrap')!;
  expect(images.hidden).toBe(true);
  expect(images.matches('#mcb-settings [hidden]')).toBe(true);
  expect(getComputedStyle(images).display).toBe('none');
  key('Comma', true);
  expect(settings.hidden).toBe(false);
  key('Comma');
  expect(getComputedStyle(settings).display).toBe('none');

  dialog.hidden = false;
  await vi.waitFor(() => expect(button('#mcb-native-nav-btn')).toBeTruthy());
  button('#mcb-native-nav-btn').click();
  button('[data-v2-tab="general"]').click();
  button('[data-entry="floating"]').click();
  document.getElementById('mcb-v2-default-peek')!.click();
  key('KeyW');
  key('KeyT');
  expect(loadConfig()).toMatchObject({ entryMode: 'floating', settingsPeek: true, width: 1320, timeline: false });

  dialog.hidden = true;
  await vi.waitFor(() => expect(settings.parentElement?.id).toBe('mcb-root'));
  expect(settings.hidden).toBe(true);
  expect(dialog.querySelector('.mcb-native-host-active, [data-mcb-gen]')).toBeNull();
  key('Comma');
  expect(settings.parentElement?.classList.contains('mcb-v2-peek')).toBe(true);
  button('#mcb-reset').click();
  await vi.waitFor(() => expect(loadConfig()).toEqual(DEFAULTS));
  expect(button('[data-entry="native"]').getAttribute('aria-pressed')).toBe('true');
  expect(document.querySelector('.mcb-trigger:not([hidden])')).toBeNull();
});

it('routes Alt+F / Alt+P through the booted app and keeps the accent variables in step with tone and theme', async () => {
  // Continues the app booted above: the config is back at DEFAULTS (Phycat on · mint) and the panel is open.
  const html = document.documentElement,
    settings = document.getElementById('mcb-settings')!;
  const key = (code: string) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { altKey: true, bubbles: true, cancelable: true, code }));
  const active = () => document.querySelector('.mcb-v2-tab-btn.is-active')?.getAttribute('data-v2-tab');
  const cssVar = (name: string) => html.style.getPropertyValue(name).trim();
  const rgb = (css: string): RgbTuple => {
    const m = /^rgba\((\d+), (\d+), (\d+), [\d.]+\)$/.exec(css);
    if (!m) throw new Error(css);
    return [+m[1], +m[2], +m[3]];
  };
  /** The inline accent is exactly what the live config resolves to and is readable on the surface of that tone. */
  const expectAccent = (dark: boolean) => {
    const cfg = loadConfig(),
      tone = dark ? 'dark' : 'light';
    const source = cfg.phycat
      ? resolvePhycatPalette(cfg, dark).primary
      : cfg.bgMode === 'preset'
        ? getBgPreset(cfg.bgPreset).accent
        : cfg.msgUserColor;
    expect(cssVar('--mcb-accent')).toBe(rgbaStr(fitContrast(parseRgb(source)!, ACCENT_SURFACE[tone], 4.5), 1));
    expect(wcagContrast(rgb(cssVar('--mcb-accent')), ACCENT_SURFACE[tone])).toBeGreaterThanOrEqual(4.5);
    expect(wcagContrast(rgb(cssVar('--v2-active-ring')), ACCENT_SURFACE[tone])).toBeGreaterThanOrEqual(3);
    expect(cssVar('--v2-active-bg')).toMatch(dark ? /, 0\.22\)$/ : /, 0\.13\)$/);
  };

  // One seven-column panel; the four accent variables live inline on <html>, not in any stylesheet.
  expect(document.querySelectorAll('#mcb-settings')).toHaveLength(1);
  expect(settings.querySelectorAll('.mcb-v2-tab-btn')).toHaveLength(7);
  for (const name of ['--mcb-accent', '--v2-active-ring', '--v2-active-bg', '--v2-active-fg'])
    expect(cssVar(name)).toMatch(/^rgba\(\d+, \d+, \d+, \d\.\d\d\)$/);
  expectAccent(false);

  // Alt+F opens 字体排版, pressing it again closes; Alt+P opens Markdown.
  key('KeyF');
  expect(settings.hidden).toBe(false);
  expect(active()).toBe('typography');
  key('KeyF');
  expect(settings.hidden).toBe(true);
  key('KeyP');
  expect(settings.hidden).toBe(false);
  expect(active()).toBe('markdown');
  expect(settings.querySelector<HTMLElement>('.mcb-v2-panel[data-v2-panel="markdown"]')!.hidden).toBe(false);
  expect(getComputedStyle(settings).display).toBe('flex');

  // The userscript menu lands on the same columns.
  const menu = (title: string) => menuCommands.get(title)!;
  menu('字体排版 (Alt+F)')();
  expect(active()).toBe('typography');
  menu('Markdown (Alt+P)')();
  expect(active()).toBe('markdown');
  expect([...menuCommands.keys()]).toEqual([
    '打开美化设置 (Alt+,)',
    '外观主题 (Alt+B)',
    '气泡材质 (Alt+M)',
    '字体排版 (Alt+F)',
    'Markdown (Alt+P)',
    '切换聊天宽度 (Alt+W)',
    '开关 Timeline 目录 (Alt+T)',
    '安全模式：紧急停用自定义 CSS',
  ]);

  // Theme switch: picking another Phycat palette re-resolves the accent.
  const mintInk = cssVar('--mcb-accent');
  settings.querySelector<HTMLButtonElement>('[data-phy-theme="vampire"]')!.click();
  expect(loadConfig().phycatTheme).toBe('vampire');
  expectAccent(false);
  expect(cssVar('--mcb-accent')).not.toBe(mintInk);

  // Tone switch: the host page flips to dark and back, and the accent follows the primary of each tone.
  html.dataset.theme = 'dark';
  await vi.waitFor(() => expect(html.classList.contains('mcb-dark')).toBe(true));
  expectAccent(true);
  html.dataset.theme = 'light';
  await vi.waitFor(() => expect(html.classList.contains('mcb-dark')).toBe(false));
  expectAccent(false);
  delete html.dataset.theme;

  // Phycat off: the accent falls back to the user-bubble color, then to the background preset accent.
  settings.querySelector<HTMLInputElement>('#mcb-phy-toggle')!.click();
  expect(loadConfig().phycat).toBe(false);
  const bubbleInk = rgbaStr(fitContrast(hexToRgb(DEFAULTS.msgUserColor), ACCENT_SURFACE.light, 4.5), 1);
  expectAccent(false);
  expect(cssVar('--mcb-accent')).toBe(bubbleInk);
  settings.querySelector<HTMLButtonElement>('#mcb-bg-mode-seg [data-bg-mode="preset"]')!.click();
  expect(loadConfig()).toMatchObject({ bgMode: 'preset', bgPreset: DEFAULTS.bgPreset });
  expectAccent(false);
  expect(cssVar('--mcb-accent')).not.toBe(bubbleInk);
  expect(cssVar('--mcb-accent')).toBe(
    rgbaStr(fitContrast(hexToRgb(getBgPreset(DEFAULTS.bgPreset).accent), ACCENT_SURFACE.light, 4.5), 1),
  );

  document.getElementById('mcb-reset')!.click();
  await vi.waitFor(() => expect(loadConfig()).toEqual(DEFAULTS));
  expectAccent(false);
});
