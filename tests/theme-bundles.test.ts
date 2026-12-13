import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import {
  BUILT_IN_THEMES,
  SURFACE_MATERIALS,
  THEME_KEYS,
  addCustomTheme,
  applyBuiltInTheme,
  applyMaterialOverlay,
  applyThemePatch,
  findActiveTheme,
  getBuiltInTheme,
  loadCustomThemes,
  loadThemeBackups,
  matchesTheme,
  popThemeBackup,
  pushThemeBackup,
  removeCustomTheme,
  resolveThemePatch,
  sanitizeThemePatch,
  syncActiveThemeForTone,
  themePatch,
  themePreview,
  themeTone,
} from '../src/config/theme-bundles';
import { createThemeBundleControls } from '../src/ui/theme-bundles';

const CUSTOM_KEY = 'muse-chat-beautify:themes:v1';
const BACKUP_KEY = 'muse-chat-beautify:theme-backups:v1';

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-13T12:00:00+08:00'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
  localStorage.clear();
});

describe('theme bundles', () => {
  it('ships complete dual-mode light/dark presets with a matching default', () => {
    expect(BUILT_IN_THEMES).toHaveLength(9);
    expect(SURFACE_MATERIALS).toHaveLength(4);
    expect(new Set(BUILT_IN_THEMES.map((theme) => theme.id)).size).toBe(BUILT_IN_THEMES.length);
    expect(new Set(BUILT_IN_THEMES.map((theme) => theme.label)).size).toBe(BUILT_IN_THEMES.length);

    for (const theme of BUILT_IN_THEMES) {
      expect(theme.description.length).toBeGreaterThan(0);
      for (const tone of ['light', 'dark'] as const) {
        const patch = resolveThemePatch(theme, tone);
        expect(THEME_KEYS.every((key) => key in patch)).toBe(true);
        expect(themeTone(patch, tone)).toBe(tone);
        const preview = themePreview(patch, tone);
        expect(preview.tone).toBe(tone);
        expect(preview.background.length).toBeGreaterThan(0);
        expect(preview.accent).toMatch(/^#[0-9a-f]{6}$/i);
        expect(preview.bubbleAi).toMatch(/^rgba\(/);
      }
    }
    expect(findActiveTheme({ ...DEFAULTS })).toBe('default');

    for (const [id, phycatTheme, lightBg, darkBg] of [
      ['claude', 'terracotta', '#faf9f5', '#262624'],
      ['gemini', 'sky', '#faf9f9', '#131314'],
      ['codex', 'mono', '#ffffff', '#212121'],
    ] as const) {
      const bundle = getBuiltInTheme(id)!;
      expect(bundle).toBeDefined();
      expect(bundle.light).toMatchObject({
        bgMode: 'color', bgColor: lightBg, bgScope: 'global', msgAiMode: 'transparent', msgAiOpacity: 0, phycatTheme,
      });
      expect(bundle.dark).toMatchObject({
        bgMode: 'color', bgColor: darkBg, bgScope: 'global', msgAiMode: 'transparent', msgAiOpacity: 0, phycatTheme,
      });
      expect(themePreview(bundle.light, 'light').aiFrameless).toBe(true);
      expect(themePreview(bundle.dark, 'dark').aiFrameless).toBe(true);
    }
  });

  it('auto-switches bound dual-mode themes on light/dark change while preserving orthogonal surface material', () => {
    const cfg = { ...DEFAULTS };
    const claude = getBuiltInTheme('claude')!;
    applyBuiltInTheme(cfg, claude, 'light');
    expect(cfg).toMatchObject({ activeThemeId: 'claude', bgColor: '#faf9f5', msgUserColor: '#ece7dc', msgPreset: 'minimal', msgAiMode: 'transparent' });

    // 叠加正交磨砂材质：保留 Claude 配色与绑定状态
    applyMaterialOverlay(cfg, 'frosted');
    expect(cfg).toMatchObject({
      activeThemeId: 'claude',
      bgColor: '#faf9f5',
      msgUserColor: '#ece7dc',
      phycatTheme: 'terracotta',
      fontPreset: 'noto-serif',
      msgPreset: 'frosted',
      msgAiMode: 'color',
      msgBlur: 16,
    });
    expect(findActiveTheme(cfg, [], 'light')).toBe('claude');

    // 系统/站点切深色：自动切至 Claude 深色，同时保留用户的磨砂材质选择
    expect(syncActiveThemeForTone(cfg, true)).toBe(true);
    expect(cfg).toMatchObject({
      activeThemeId: 'claude',
      bgColor: '#262624',
      msgUserColor: '#30302e',
      phycatTheme: 'terracotta',
      msgPreset: 'frosted',
      msgAiMode: 'color',
      msgBlur: 16,
    });

    // 锁定始终浅色时，站点深色下也强制回浅色
    cfg.themeMode = 'light';
    expect(syncActiveThemeForTone(cfg, true)).toBe(true);
    expect(cfg.bgColor).toBe('#faf9f5');

    // 手动改背景色后自动解绑，后续切明暗不再覆写自定义配色
    cfg.themeMode = 'auto';
    cfg.bgColor = '#123456';
    expect(syncActiveThemeForTone(cfg, true)).toBe(false);
    expect(cfg.activeThemeId).toBe('');
    expect(cfg.bgColor).toBe('#123456');
  });

  it('applies a preset, restores the pre-switch snapshot and keeps a bounded backup stack', () => {
    const cfg = { ...DEFAULTS };
    const aurora = getBuiltInTheme('aurora-glass')!;
    pushThemeBackup(cfg);
    applyBuiltInTheme(cfg, aurora, 'light');
    expect(cfg).toMatchObject({ bgPreset: 'aurora-mist', msgPreset: 'crystal', fontSize: 15, phycatTheme: 'sky', activeThemeId: 'aurora-glass' });
    expect(findActiveTheme(cfg, [], 'light')).toBe('aurora-glass');

    const backup = popThemeBackup()!;
    expect(backup.patch.bgPreset).toBe(DEFAULTS.bgPreset);
    applyThemePatch(cfg, backup.patch);
    cfg.activeThemeId = backup.activeThemeId || '';
    expect(cfg).toMatchObject({ bgPreset: DEFAULTS.bgPreset, msgPreset: DEFAULTS.msgPreset, fontSize: DEFAULTS.fontSize });
    expect(findActiveTheme(cfg)).toBe('default');

    pushThemeBackup(cfg);
    pushThemeBackup(cfg);
    expect(loadThemeBackups()).toHaveLength(1);
    for (let i = 1; i <= 8; i++) pushThemeBackup({ ...DEFAULTS, bgBlur: i });
    expect(loadThemeBackups()).toHaveLength(5);
    expect(loadThemeBackups()[0].patch.bgBlur).toBe(8);
    expect(popThemeBackup()?.patch.bgBlur).toBe(8);
  });

  it('captures custom CSS only for import backups and restores it with the snapshot', () => {
    const cfg = { ...DEFAULTS, customCss: '.old { color: #111; }', customCssEnabled: true, customCssLive: true };
    pushThemeBackup(cfg);
    expect(loadThemeBackups()[0]).not.toHaveProperty('customCss');

    const backup = pushThemeBackup(cfg, '导入前', { includeCss: true });
    expect(backup).toMatchObject({ customCss: '.old { color: #111; }', customCssEnabled: true, customCssLive: true });
    expect(loadThemeBackups()[0]).toMatchObject({ customCss: '.old { color: #111; }' });

    // 相同主题与相同 CSS 的重复导入备份必须去重。
    expect(pushThemeBackup(cfg, '导入前', { includeCss: true }).id).toBe(backup.id);
    expect(loadThemeBackups()).toHaveLength(2);

    // 恢复按钮必须把导入前的 CSS 源码与启用状态一起还原。
    cfg.customCss = '.new { color: #222; }'; cfg.customCssEnabled = false; cfg.customCssLive = false;
    const controls = createThemeBundleControls(cfg, vi.fn(), () => false);
    document.body.append(controls.controls);
    document.querySelector<HTMLButtonElement>('#mcb-theme-restore')!.click();
    expect(cfg).toMatchObject({ customCss: '.old { color: #111; }', customCssEnabled: true, customCssLive: true });
  });

  it('stores custom themes and sanitizes corrupt or out-of-range data', () => {
    const cfg = { ...DEFAULTS, bgMode: 'preset' as const, bgPreset: 'warm-paper', bgBlur: 6 };
    const saved = addCustomTheme('  我的暖纸  ', cfg);
    expect(saved.label).toBe('我的暖纸');
    expect(loadCustomThemes()[0]).toMatchObject({ id: saved.id, label: '我的暖纸' });
    expect(findActiveTheme(cfg)).toBe(saved.id);
    removeCustomTheme(saved.id);
    expect(loadCustomThemes()).toHaveLength(0);

    localStorage.setItem(CUSTOM_KEY, JSON.stringify([{
      id: 'bad',
      label: '越界主题',
      patch: { bgBlur: 999, bgOverlay: -20, msgAiColor: 'not-a-color', phycatTheme: 'nope', bgMode: 'preset' },
    }]));
    const sanitized = loadCustomThemes()[0];
    expect(sanitized.patch).toMatchObject({ bgBlur: 24, bgOverlay: 0, msgAiColor: '#ffffff', bgMode: 'preset' });
    expect('phycatTheme' in sanitized.patch).toBe(false);

    expect(sanitizeThemePatch(null)).toBeNull();
    expect(sanitizeThemePatch({ unknown: true })).toBeNull();
    localStorage.setItem(BACKUP_KEY, '{"not":"an array"}');
    expect(loadThemeBackups()).toEqual([]);
  });

  it('keeps only theme fields in snapshots so layout preferences survive a restore', () => {
    const cfg = { ...DEFAULTS, width: 1480, timelinePosition: 'left' as const, timelineWidth: 400 };
    const patch = themePatch(cfg);
    expect('width' in patch).toBe(false);
    expect('timelinePosition' in patch).toBe(false);
    const target = { ...DEFAULTS, width: 960, timelinePosition: 'right' as const };
    applyThemePatch(target, patch);
    expect(target.width).toBe(960);
    expect(target.timelinePosition).toBe('right');
    expect(matchesTheme(target, patch)).toBe(true);
  });
});

describe('theme bundle controls', () => {
  it('applies dual-mode presets, switches themeMode in-place, saves custom themes, restores and deletes', () => {
    let pageDark = false;
    const cfg = { ...DEFAULTS };
    const commit = vi.fn();
    const controls = createThemeBundleControls(cfg, commit, () => pageDark);
    document.body.append(controls.controls);

    const aurora = document.querySelector<HTMLButtonElement>('.mcb-theme-card[data-theme-id="aurora-glass"]')!;
    const codex = document.querySelector<HTMLButtonElement>('.mcb-theme-card[data-theme-id="codex"]')!;
    expect(aurora).not.toBeNull();
    expect(codex.querySelector('.mcb-theme-thumb-ai')!.classList.contains('is-frameless')).toBe(true);
    expect(aurora.querySelector('.mcb-theme-thumb-ai')!.classList.contains('is-frameless')).toBe(false);

    // 切「始终深色」时原地刷新缩略图且同步应用深色版
    codex.click();
    expect(cfg.bgColor).toBe('#ffffff');
    expect(codex.querySelector<HTMLElement>('.mcb-theme-thumb')!.dataset.tone).toBe('light');

    document.querySelector<HTMLButtonElement>('#mcb-theme-mode-seg button[data-theme-mode="dark"]')!.click();
    expect(cfg.themeMode).toBe('dark');
    expect(cfg.bgColor).toBe('#212121');
    expect(codex.isConnected).toBe(true);
    expect(codex.querySelector<HTMLElement>('.mcb-theme-thumb')!.dataset.tone).toBe('dark');

    // 切回跟随系统 + 浅色页面
    document.querySelector<HTMLButtonElement>('#mcb-theme-mode-seg button[data-theme-mode="auto"]')!.click();
    expect(cfg.bgColor).toBe('#ffffff');

    // 模拟页面变暗后调用 sync，缩略图原地切深色
    pageDark = true;
    controls.sync();
    expect(codex.querySelector<HTMLElement>('.mcb-theme-thumb')!.dataset.tone).toBe('dark');
    pageDark = false;
    controls.sync();

    aurora.click();
    expect(cfg.bgPreset).toBe('aurora-mist');
    expect(aurora.classList.contains('is-active')).toBe(true);
    expect(aurora.getAttribute('aria-pressed')).toBe('true');

    document.querySelector<HTMLButtonElement>('#mcb-theme-save')!.click();
    expect(document.querySelector<HTMLElement>('#mcb-theme-save-form')!.hidden).toBe(false);
    const input = document.querySelector<HTMLInputElement>('#mcb-theme-name')!;
    input.value = '我的极光';
    document.querySelector<HTMLButtonElement>('#mcb-theme-save-ok')!.click();
    expect(loadCustomThemes()).toHaveLength(1);
    expect(loadCustomThemes()[0].label).toBe('我的极光');

    document.querySelector<HTMLButtonElement>('#mcb-theme-restore')!.click();
    expect(cfg.bgColor).toBe('#ffffff');
    expect(loadCustomThemes()).toHaveLength(1);

    const restoredCustom = document.querySelector<HTMLElement>('.mcb-theme-card-wrap .mcb-theme-del')!.closest<HTMLElement>('.mcb-theme-card-wrap')!;
    const del = restoredCustom.querySelector<HTMLButtonElement>('.mcb-theme-del')!;
    del.click();
    expect(loadCustomThemes()).toHaveLength(1);
    del.click();
    expect(loadCustomThemes()).toHaveLength(0);
    expect(document.querySelector('.mcb-theme-card[data-theme-id^="custom-"]')).toBeNull();
    controls.sync();
  });

  it('keeps active theme on orthogonal material tweak, and detaches when palette changes', () => {
    const cfg = { ...DEFAULTS };
    applyBuiltInTheme(cfg, getBuiltInTheme('claude')!, 'light');
    const controls = createThemeBundleControls(cfg, vi.fn(), () => false);
    document.body.append(controls.controls);
    const claude = document.querySelector<HTMLButtonElement>('.mcb-theme-card[data-theme-id="claude"]')!;
    expect(claude.classList.contains('is-active')).toBe(true);

    applyMaterialOverlay(cfg, 'frosted');
    controls.sync();
    expect(claude.classList.contains('is-active')).toBe(true);

    cfg.bgColor = '#eef4ff';
    controls.sync();
    expect(claude.classList.contains('is-active')).toBe(false);
    expect(cfg.activeThemeId).toBe('');
  });
});
