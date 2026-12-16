import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import {
  BUILT_IN_THEMES,
  SURFACE_MATERIALS,
  THEME_KEYS,
  activeThemeLabel,
  addCustomTheme,
  applyBuiltInTheme,
  applyCustomTheme,
  applyCustomThemeTone,
  applyMaterialOverlay,
  applyThemeEntry,
  applyThemePatch,
  clearStaleActiveTheme,
  findActiveTheme,
  getBuiltInTheme,
  getThemeBundleOrCustom,
  isCustomTheme,
  loadCustomThemes,
  loadThemeBackups,
  matchesTheme,
  popThemeBackup,
  pushThemeBackup,
  removeCustomTheme,
  resolveCustomThemePatch,
  resolveThemePatch,
  sameThemePatch,
  sanitizeThemePatch,
  syncActiveThemeForTone,
  themeIsBound,
  themePatch,
  themePreview,
  themeTone,
  updateCustomThemeSlot,
  type CustomTheme,
  type ThemePatch,
} from '../src/config/theme-bundles';
import { createThemeBundleControls } from '../src/ui/theme-bundles';
import { loadConfig, saveConfig } from '../src/core/storage';
import type { MuseConfig } from '../src/types/config';

const CUSTOM_KEY = 'muse-chat-beautify:themes:v1';
const BACKUP_KEY = 'muse-chat-beautify:theme-backups:v1';
const NOW_ISO = '2026-12-13T04:00:00.000Z';
const THEME_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const BUILT_IN_IDS = new Set(BUILT_IN_THEMES.map((theme) => theme.id));

function seedCustomThemes(records: unknown[]): void {
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(records));
}

function makeCustom(overrides: Partial<CustomTheme> & Pick<CustomTheme, 'id'>): CustomTheme {
  return { label: overrides.id, createdAt: '2025-06-01T00:00:00.000Z', fallbackThemeId: 'default', ...overrides };
}

/** Full theme patch derived from DEFAULTS so slot semantics match a real snapshot. */
function customSlot(overrides: ThemePatch = {}): ThemePatch {
  return { ...themePatch(DEFAULTS), ...overrides };
}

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
      ['gemini', 'sky', '#faf9f9', '#131314'],
      ['codex', 'mono', '#ffffff', '#212121'],
    ] as const) {
      const bundle = getBuiltInTheme(id)!;
      expect(bundle).toBeDefined();
      expect(bundle.light).toMatchObject({
        bgMode: 'color',
        bgColor: lightBg,
        bgScope: 'global',
        msgAiMode: 'transparent',
        msgAiOpacity: 0,
        phycatTheme,
      });
      expect(bundle.dark).toMatchObject({
        bgMode: 'color',
        bgColor: darkBg,
        bgScope: 'global',
        msgAiMode: 'transparent',
        msgAiOpacity: 0,
        phycatTheme,
      });
      expect(themePreview(bundle.light, 'light').aiFrameless).toBe(true);
      expect(themePreview(bundle.dark, 'dark').aiFrameless).toBe(true);
    }

    // Claude is a translucent warm card since 2026-12-16 (Rain's exported state), not frameless.
    const claude = getBuiltInTheme('claude')!;
    for (const tone of ['light', 'dark'] as const) {
      expect(claude[tone]).toMatchObject({
        bgMode: 'color',
        bgScope: 'global',
        msgPreset: 'custom',
        msgAiMode: 'color',
        msgAiOpacity: 24,
        msgUserMode: 'color',
        msgUserOpacity: 90,
        msgBlur: 16,
        msgSaturate: 160,
        msgRadius: 19,
        msgBorder: 'subtle',
        msgShadow: 'soft',
        phycatTheme: 'golden',
        phycatH1Align: 'center',
        fontPreset: 'noto-serif',
        fontSize: 15,
        lineHeight: 1.85,
        letterSpacing: 0.005,
        timelineOpacity: 14,
        timelineBlur: 22,
        timelineRadius: 15,
        timelineBorder: 'luminous',
        timelineShadow: 'float',
      });
      expect(themePreview(claude[tone], tone).aiFrameless).toBe(false);
    }
  });

  it('auto-switches bound dual-mode themes on light/dark change while preserving orthogonal surface material', () => {
    const cfg = { ...DEFAULTS };
    const claude = getBuiltInTheme('claude')!;
    applyBuiltInTheme(cfg, claude, 'light');
    expect(cfg).toMatchObject({
      activeThemeId: 'claude',
      bgColor: '#faf9f5',
      msgUserColor: '#ece7dc',
      msgPreset: 'custom',
      msgAiMode: 'color',
      phycatTheme: 'golden',
      fontSize: 15,
    });

    // 叠加正交磨砂材质：保留 Claude 配色与绑定状态
    applyMaterialOverlay(cfg, 'frosted');
    expect(cfg).toMatchObject({
      activeThemeId: 'claude',
      bgColor: '#faf9f5',
      msgUserColor: '#ece7dc',
      phycatTheme: 'golden',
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
      phycatTheme: 'golden',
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
    expect(cfg).toMatchObject({
      bgPreset: 'aurora-mist',
      msgPreset: 'crystal',
      fontSize: 15,
      // Rain's exported light state (2026-12-16) is now the shipped default of this theme.
      fontPreset: 'noto-serif',
      monoPreset: 'maple',
      fontWeight: 450,
      lineHeight: 1.7,
      letterSpacing: 0.01,
      phycatTheme: 'mint',
      timelineFollow: true,
      msgAiColor: '#ffffff',
      msgUserColor: '#5b8cff',
      msgUserColor2: '#b47cff',
      msgAiOpacity: 54,
      msgUserOpacity: 30,
      msgBlur: 24,
      msgSaturate: 165,
      msgRadius: 20,
      activeThemeId: 'aurora-glass',
    });
    expect(findActiveTheme(cfg, [], 'light')).toBe('aurora-glass');

    const backup = popThemeBackup()!;
    expect(backup.patch.bgPreset).toBe(DEFAULTS.bgPreset);
    applyThemePatch(cfg, backup.patch);
    cfg.activeThemeId = backup.activeThemeId || '';
    expect(cfg).toMatchObject({
      bgPreset: DEFAULTS.bgPreset,
      msgPreset: DEFAULTS.msgPreset,
      fontSize: DEFAULTS.fontSize,
    });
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
    cfg.customCss = '.new { color: #222; }';
    cfg.customCssEnabled = false;
    cfg.customCssLive = false;
    const controls = createThemeBundleControls(cfg, vi.fn(), () => false);
    document.body.append(controls.controls);
    document.querySelector<HTMLButtonElement>('#mcb-theme-restore')!.click();
    expect(cfg).toMatchObject({ customCss: '.old { color: #111; }', customCssEnabled: true, customCssLive: true });
  });

  it('stores custom themes and sanitizes corrupt or out-of-range data', () => {
    const cfg = { ...DEFAULTS, bgMode: 'preset' as const, bgPreset: 'warm-paper', bgBlur: 6 };
    const saved = addCustomTheme('  我的暖纸  ', cfg);
    expect(saved.label).toBe('我的暖纸');
    expect(saved.light).toBeDefined();
    expect(saved.dark).toBeUndefined();
    expect(loadCustomThemes()[0]).toMatchObject({ id: saved.id, label: '我的暖纸' });
    expect(findActiveTheme(cfg)).toBe(saved.id);
    removeCustomTheme(saved.id);
    expect(loadCustomThemes()).toHaveLength(0);

    localStorage.setItem(
      CUSTOM_KEY,
      JSON.stringify([
        {
          id: 'bad',
          label: '越界主题',
          patch: { bgBlur: 999, bgOverlay: -20, msgAiColor: 'not-a-color', phycatTheme: 'nope', bgMode: 'preset' },
        },
      ]),
    );
    const sanitized = loadCustomThemes()[0];
    expect(sanitized.light).toMatchObject({ bgBlur: 24, bgOverlay: 0, msgAiColor: '#ffffff', bgMode: 'preset' });
    expect('phycatTheme' in sanitized.light!).toBe(false);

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

  it('migrates legacy { patch, tone } records into deterministic single slots', () => {
    seedCustomThemes([
      {
        id: 'old-light',
        label: ' 旧浅色 ',
        createdAt: '2025-01-02T03:04:05.000Z',
        tone: 'light',
        patch: { bgMode: 'color', bgColor: '#faf9f5' },
      },
      {
        id: 'old-dark',
        label: '旧深色',
        createdAt: '2025-01-03T03:04:05.000Z',
        tone: 'dark',
        patch: { bgMode: 'color', bgColor: '#14161a' },
      },
      {
        id: 'derived-dark',
        label: '标注浅色但底色深',
        createdAt: '2025-01-04T03:04:05.000Z',
        tone: 'light',
        patch: { bgMode: 'color', bgColor: '#14161a' },
      },
      {
        id: 'off-dark',
        label: '关闭背景深色',
        createdAt: '2025-01-05T03:04:05.000Z',
        tone: 'dark',
        patch: { bgMode: 'off', bgBlur: 8 },
      },
      { id: 'empty', label: '空补丁', tone: 'light', patch: {} },
      { id: 'dup', label: '重复一', createdAt: '2025-01-06T03:04:05.000Z', tone: 'light', patch: { bgBlur: 4 } },
      { id: 'dup', label: '重复二', createdAt: '2025-01-07T03:04:05.000Z', tone: 'light', patch: { bgBlur: 5 } },
      { id: 'claude', label: '冒名内置', createdAt: '2025-01-08T03:04:05.000Z', tone: 'light', patch: { bgBlur: 6 } },
      {
        id: 'bad-fallback',
        label: '坏回退',
        createdAt: '2025-01-09T03:04:05.000Z',
        tone: 'light',
        patch: { bgBlur: 7 },
        fallbackThemeId: 'missing',
      },
      { id: 'no-created', label: '无时间', tone: 'light', patch: { bgBlur: 9 } },
    ]);
    const rawBefore = localStorage.getItem(CUSTOM_KEY);
    const themes = loadCustomThemes();

    expect(themes).toHaveLength(9);
    const byLabel = (label: string): CustomTheme => themes.find((theme) => theme.label === label)!;

    const light = byLabel('旧浅色');
    expect(light.id).toBe('old-light');
    expect(light.createdAt).toBe('2025-01-02T03:04:05.000Z');
    expect(light.fallbackThemeId).toBe('default');
    expect(light.light).toEqual({ bgMode: 'color', bgColor: '#faf9f5' });
    expect(light.dark).toBeUndefined();

    const dark = byLabel('旧深色');
    expect(dark.light).toBeUndefined();
    expect(dark.dark).toEqual({ bgMode: 'color', bgColor: '#14161a' });

    // 旧 tone 标注与 patch 推导冲突时，以 themeTone(patch) 为准。
    const derived = byLabel('标注浅色但底色深');
    expect(derived.light).toBeUndefined();
    expect(derived.dark).toEqual({ bgMode: 'color', bgColor: '#14161a' });

    // bgMode=off 无法从 patch 判定色调，保留旧 tone=dark。
    const offDark = byLabel('关闭背景深色');
    expect(offDark.light).toBeUndefined();
    expect(offDark.dark).toEqual({ bgMode: 'off', bgBlur: 8 });

    expect(themes.find((theme) => theme.label === '空补丁')).toBeUndefined();

    const dupes = themes.filter((theme) => theme.label === '重复一' || theme.label === '重复二');
    expect(dupes.map((theme) => theme.id)).toEqual(['dup', 'dup-2']);
    expect(dupes.map((theme) => theme.label)).toEqual(['重复一', '重复二']);

    const impersonator = byLabel('冒名内置');
    expect(impersonator.id).toBe('custom-migrated-1');
    expect(BUILT_IN_IDS.has(impersonator.id)).toBe(false);

    expect(byLabel('坏回退').fallbackThemeId).toBe('default');
    expect(byLabel('无时间').createdAt).toBe(NOW_ISO);

    expect(new Set(themes.map((theme) => theme.id)).size).toBe(themes.length);
    for (const theme of themes) {
      expect(theme.id).toMatch(THEME_ID_RE);
      expect(BUILT_IN_IDS.has(theme.id)).toBe(false);
      expect(isCustomTheme(theme)).toBe(true);
      expect('patch' in theme).toBe(false);
      expect('tone' in theme).toBe(false);
    }

    // 只做内存归一化：重复读取结果稳定，且不会回写 localStorage。
    expect(loadCustomThemes()).toEqual(themes);
    expect(localStorage.getItem(CUSTOM_KEY)).toBe(rawBefore);
  });

  it('caps custom themes at 24 and keeps only non-empty slots from new-format records', () => {
    seedCustomThemes(
      Array.from({ length: 30 }, (_, index) => ({
        id: `seed-${index}`,
        label: `种子 ${index}`,
        createdAt: `2025-02-${String((index % 28) + 1).padStart(2, '0')}T00:00:00.000Z`,
        tone: index % 2 === 0 ? 'light' : 'dark',
        patch: { bgMode: 'color', bgColor: index % 2 === 0 ? '#f0f0f0' : '#101010' },
      })),
    );
    const capped = loadCustomThemes();
    expect(capped).toHaveLength(24);
    expect(capped[0].id).toBe('seed-0');
    expect(capped[23].id).toBe('seed-23');
    expect(new Set(capped.map((theme) => theme.id)).size).toBe(24);
    for (const theme of capped) {
      expect(theme.id).toMatch(THEME_ID_RE);
      expect(BUILT_IN_IDS.has(theme.id)).toBe(false);
    }
    expect(capped.filter((theme) => theme.light)).toHaveLength(12);
    expect(capped.filter((theme) => theme.dark)).toHaveLength(12);

    seedCustomThemes([
      { id: 'empty-dual', label: '空双槽', light: {}, dark: {} },
      { id: 'dark-only', label: '仅深槽', light: {}, dark: { bgBlur: 6 } },
      { id: 'light-only', label: '仅浅槽', light: { bgBlur: 4 }, dark: {} },
      { id: 'dual', label: '双槽', light: { bgBlur: 4 }, dark: { bgBlur: 6 } },
      { id: 'dual', label: '重复双槽', light: { bgBlur: 8 } },
    ]);
    const parsed = loadCustomThemes();
    expect(parsed.map((theme) => theme.id)).toEqual(['dark-only', 'light-only', 'dual', 'dual-2']);

    const darkOnly = parsed[0];
    expect(darkOnly.light).toBeUndefined();
    expect(darkOnly.dark).toEqual({ bgBlur: 6 });
    expect(resolveCustomThemePatch(darkOnly, 'light')).toEqual(getBuiltInTheme('default')!.light);

    const lightOnly = parsed[1];
    expect(lightOnly.light).toEqual({ bgBlur: 4 });
    expect(lightOnly.dark).toBeUndefined();

    const dual = parsed[2];
    // partial 槽位也会先铺 fallback 全量底，再覆盖槽位自身的键。
    expect(resolveCustomThemePatch(dual, 'light')).toEqual({ ...getBuiltInTheme('default')!.light, ...dual.light });
    expect(resolveCustomThemePatch(dual, 'dark')).toEqual({ ...getBuiltInTheme('default')!.dark, ...dual.dark });

    // 带 light/dark 键的自定义记录必须仍由 createdAt 判别，防止 'light' in theme 回归。
    expect(parsed.every((theme) => isCustomTheme(theme) && !('patch' in theme))).toBe(true);
    expect(loadCustomThemes()).toEqual(parsed);
  });

  it('resolves missing custom slots from the named built-in fallback and BASE', () => {
    for (const builtIn of BUILT_IN_THEMES) {
      const theme = makeCustom({ id: `fallback-${builtIn.id}`, light: { bgBlur: 3 }, fallbackThemeId: builtIn.id });
      expect(resolveCustomThemePatch(theme, 'dark')).toEqual(builtIn.dark);
      expect(resolveCustomThemePatch(theme, 'light')).toEqual({ ...builtIn.light, ...theme.light });
    }

    const missing = makeCustom({ id: 'fallback-missing', light: { bgBlur: 3 }, fallbackThemeId: 'missing' });
    expect(resolveCustomThemePatch(missing, 'dark')).toEqual(themePatch(DEFAULTS));

    const danglingCustom = makeCustom({
      id: 'fallback-custom',
      light: { bgBlur: 3 },
      fallbackThemeId: 'another-custom',
    });
    expect(resolveCustomThemePatch(danglingCustom, 'dark')).toEqual(themePatch(DEFAULTS));

    const noFallback = makeCustom({ id: 'fallback-none', light: { bgBlur: 3 } });
    expect(resolveCustomThemePatch(noFallback, 'dark')).toEqual(getBuiltInTheme('default')!.dark);

    const dual = makeCustom({
      id: 'fallback-dual',
      light: { bgBlur: 3 },
      dark: { bgBlur: 5 },
      fallbackThemeId: 'claude',
    });
    const claude = getBuiltInTheme('claude')!;
    expect(resolveCustomThemePatch(dual, 'light')).toEqual({ ...claude.light, ...dual.light });
    expect(resolveCustomThemePatch(dual, 'dark')).toEqual({ ...claude.dark, ...dual.dark });
    expect(resolveThemePatch(dual, 'light')).toEqual({ ...claude.light, ...dual.light });
  });

  it('keeps a single-slot custom theme bound while its dark tone falls back to the named built-in', () => {
    const cfg: MuseConfig = { ...DEFAULTS };
    const claude = getBuiltInTheme('claude')!;
    const theme = makeCustom({
      id: 'single-light',
      label: '单槽浅色',
      light: customSlot({ bgColor: '#faf9f5' }),
      fallbackThemeId: 'claude',
    });

    applyCustomTheme(cfg, theme, 'light');
    expect(cfg.activeThemeId).toBe(theme.id);
    expect(cfg.bgColor).toBe('#faf9f5');

    expect(syncActiveThemeForTone(cfg, true, [theme])).toBe(true);
    expect(cfg.bgColor).toBe(claude.dark.bgColor);
    expect(cfg.activeThemeId).toBe(theme.id);
    expect(themeIsBound(cfg, theme)).toBe(true);

    expect(syncActiveThemeForTone(cfg, false, [theme])).toBe(true);
    expect(cfg.bgColor).toBe('#faf9f5');
    expect(cfg.activeThemeId).toBe(theme.id);

    cfg.bgColor = '#123456';
    expect(syncActiveThemeForTone(cfg, true, [theme])).toBe(false);
    expect(cfg.activeThemeId).toBe('');
    expect(cfg.bgColor).toBe('#123456');
  });

  it('fills missing keys from the fallback theme when a partial slot switches to its missing tone', () => {
    const cfg: MuseConfig = { ...DEFAULTS };
    const claude = getBuiltInTheme('claude')!;
    const theme = makeCustom({
      id: 'partial-fallback',
      label: '部分槽回退',
      // 旧数据/外部写入可能只含少数键；缺失侧回退时必须补齐 fallback 全量值。
      light: { bgMode: 'color', bgColor: '#faf9f5' },
      fallbackThemeId: 'claude',
    });

    applyCustomTheme(cfg, theme, 'light');
    expect(cfg.bgColor).toBe('#faf9f5');

    expect(syncActiveThemeForTone(cfg, true, [theme])).toBe(true);
    expect(cfg.activeThemeId).toBe(theme.id);
    expect(sameThemePatch(cfg, claude.dark)).toBe(true);
    expect(cfg).toMatchObject({
      bgColor: '#262624',
      fontPreset: 'noto-serif',
      fontSize: 15,
      msgPreset: 'custom',
      msgRadius: 19,
      msgAiColor: '#2d2c29',
    });
  });

  it('uses the current tone for custom binding so reverting to the fallback palette unbinds', () => {
    const cfg: MuseConfig = { ...DEFAULTS };
    const theme = makeCustom({
      id: 'revert-to-default',
      label: '改回默认',
      light: customSlot({ bgColor: '#faf9f5' }),
      fallbackThemeId: 'default',
    });

    applyCustomTheme(cfg, theme, 'light');
    cfg.bgColor = DEFAULTS.bgColor;

    // 双槽兜底仍会命中 default dark（与浅色默认外观相同），但当前浅色槽位已不匹配。
    expect(themeIsBound(cfg, theme)).toBe(true);
    expect(themeIsBound(cfg, theme, 'light')).toBe(false);
    expect(findActiveTheme(cfg, [theme], 'light')).toBe('default');

    expect(syncActiveThemeForTone(cfg, true, [theme], 'light')).toBe(false);
    expect(cfg.activeThemeId).toBe('');
    expect(cfg.bgColor).toBe(DEFAULTS.bgColor);
  });

  it('does not treat a minimal partial slot as a wildcard when checking binding', () => {
    const theme = makeCustom({
      id: 'minimal-partial',
      label: '极简 partial',
      light: { bgBlur: 4 },
      fallbackThemeId: 'default',
    });

    // 缺失键由 fallback 补齐后，只有默认外观的调色板才算绑定。
    expect(themeIsBound({ ...DEFAULTS }, theme, 'light')).toBe(true);
    const claudeCfg: MuseConfig = { ...DEFAULTS, ...getBuiltInTheme('claude')!.light };
    expect(themeIsBound(claudeCfg, theme, 'light')).toBe(false);
    expect(findActiveTheme(claudeCfg, [theme], 'light')).toBe('claude');
  });

  it('clears stale activeThemeId before persistence and reports whether it changed', () => {
    const missing: MuseConfig = { ...DEFAULTS, activeThemeId: 'missing-theme' };
    expect(clearStaleActiveTheme(missing, 'light')).toBe(true);
    expect(missing.activeThemeId).toBe('');

    const bound: MuseConfig = { ...DEFAULTS };
    applyBuiltInTheme(bound, getBuiltInTheme('claude')!, 'light');
    expect(clearStaleActiveTheme(bound, 'light')).toBe(false);
    expect(bound.activeThemeId).toBe('claude');
  });

  it('keeps the chosen preset as the other tone of a variant saved after unbinding edits, across a reload', () => {
    const claude = getBuiltInTheme('claude')!,
      gemini = getBuiltInTheme('gemini')!;
    const cfg: MuseConfig = { ...DEFAULTS };
    applyBuiltInTheme(cfg, claude, 'light');
    // 反例：只换一次 AI 气泡色就解绑；旧实现另存后深色回退到「原版增强」。
    cfg.msgAiColor = '#123456';
    expect(clearStaleActiveTheme(cfg, 'light')).toBe(true);
    saveConfig(cfg);
    const saved = addCustomTheme('我的 Claude', loadConfig(), 'light');
    expect(saved).toMatchObject({ fallbackThemeId: 'claude' });
    expect(saved.dark).toBeUndefined();
    expect(sameThemePatch(resolveCustomThemePatch(saved, 'dark'), claude.dark)).toBe(true);

    // 对称：深色微调另存后，浅色沿用该预设的浅色。
    applyBuiltInTheme(cfg, gemini, 'dark');
    cfg.phycatTheme = 'forest';
    clearStaleActiveTheme(cfg, 'dark');
    const night = addCustomTheme('我的 Gemini', cfg, 'dark');
    expect(night.fallbackThemeId).toBe('gemini');
    expect(night.light).toBeUndefined();
    expect(sameThemePatch(resolveCustomThemePatch(night, 'light'), gemini.light)).toBe(true);

    // 旧配置没有来源记录时，仍以当时绑定的主题为准。
    const legacy: MuseConfig = { ...DEFAULTS };
    applyBuiltInTheme(legacy, claude, 'light');
    legacy.themeOriginId = '';
    expect(addCustomTheme('旧配置', legacy, 'light').fallbackThemeId).toBe('claude');
  });

  it('lets a variant inherit what its custom source shows on the other tone, slot included', () => {
    const tokyo = getBuiltInTheme('tokyo-night')!,
      cfg: MuseConfig = { ...DEFAULTS };
    applyBuiltInTheme(cfg, tokyo, 'light');
    const single = addCustomTheme('单槽来源', cfg, 'light');
    applyThemeEntry(cfg, single, 'light');
    cfg.msgAiColor = '#abcdef';
    clearStaleActiveTheme(cfg, 'light');
    const fromSingle = addCustomTheme('单槽的变体', cfg, 'light');
    expect(fromSingle).toMatchObject({ fallbackThemeId: 'tokyo-night' });
    expect(fromSingle.dark).toBeUndefined();

    // 来源自己调过深色槽：变体带走这一槽，只靠 fallbackThemeId 回不到它。
    applyThemeEntry(cfg, single, 'dark');
    cfg.msgRadius = 9;
    const dual = updateCustomThemeSlot(single.id, cfg, 'dark')!;
    applyThemeEntry(cfg, dual, 'light');
    cfg.msgAiColor = '#123456';
    clearStaleActiveTheme(cfg, 'light');
    const fromDual = addCustomTheme('双槽的变体', cfg, 'light');
    expect(fromDual).toMatchObject({ fallbackThemeId: 'tokyo-night', dark: dual.dark });
    expect(resolveCustomThemePatch(fromDual, 'dark')).toEqual({ ...tokyo.dark, ...dual.dark });
  });

  it('hot-switches dual-slot custom themes while preserving an explicit surface material', () => {
    const tokyo = getBuiltInTheme('tokyo-night')!;
    const cfg: MuseConfig = { ...DEFAULTS };
    // 真实路径：先保存 light 槽，再用 updateCustomThemeSlot 补齐 dark 槽。
    applyThemePatch(cfg, tokyo.light);
    const created = addCustomTheme('东京自定义', cfg, 'light');
    applyThemePatch(cfg, tokyo.dark);
    const theme = updateCustomThemeSlot(created.id, cfg, 'dark')!;
    expect(theme.light).toEqual(tokyo.light);
    expect(theme.dark).toEqual(tokyo.dark);
    expect(theme.fallbackThemeId).toBe('default');

    applyCustomTheme(cfg, theme, 'light');
    expect(cfg.msgPreset).toBe('frosted');
    const lightSnap = themePatch(cfg);

    expect(syncActiveThemeForTone(cfg, true, [theme])).toBe(true);
    expect(cfg.msgPreset).toBe('crystal');
    expect(cfg.msgAiOpacity).toBe(78);

    expect(syncActiveThemeForTone(cfg, false, [theme])).toBe(true);
    expect(sameThemePatch(themePatch(cfg), lightSnap)).toBe(true);
    expect(cfg.msgPreset).toBe('frosted');

    // 显式正交材质在 tone 热切时保留，不被槽位材质覆盖。
    applyMaterialOverlay(cfg, 'paper');
    expect(syncActiveThemeForTone(cfg, true, [theme])).toBe(true);
    expect(cfg.msgPreset).toBe('paper');
    expect(cfg.msgAiOpacity).toBe(88);
    expect(cfg.msgSaturate).toBe(112);

    // 手动改调色板字段后解绑，后续 tone 同步不再覆写用户配色。
    cfg.bgColor = '#123456';
    expect(syncActiveThemeForTone(cfg, true, [theme])).toBe(false);
    expect(cfg.activeThemeId).toBe('');

    // 仅材质不同的双槽：无显式材质时必须切到 dark 槽材质；显式 paper 时保持且无键可写。
    const materialOnly = makeCustom({
      id: 'material-only',
      label: '仅材质不同',
      light: customSlot({
        msgPreset: 'frosted',
        msgAiOpacity: 64,
        msgBlur: 16,
        msgSaturate: 140,
        msgBorder: 'subtle',
        msgShadow: 'soft',
      }),
      dark: customSlot({
        msgPreset: 'crystal',
        msgAiOpacity: 42,
        msgBlur: 24,
        msgSaturate: 168,
        msgBorder: 'luminous',
        msgShadow: 'float',
      }),
    });
    const cfg2: MuseConfig = { ...DEFAULTS };
    applyCustomTheme(cfg2, materialOnly, 'light');
    // 同 tone 重载不得触发 apply。
    expect(applyCustomThemeTone(cfg2, materialOnly, 'light')).toBe(false);
    expect(syncActiveThemeForTone(cfg2, true, [materialOnly])).toBe(true);
    expect(cfg2.msgPreset).toBe('crystal');
    expect(cfg2.msgAiOpacity).toBe(42);
    expect(cfg2.msgBlur).toBe(24);

    applyMaterialOverlay(cfg2, 'paper');
    expect(syncActiveThemeForTone(cfg2, false, [materialOnly])).toBe(false);
    expect(cfg2.msgPreset).toBe('paper');
    expect(cfg2.msgAiOpacity).toBe(88);
  });

  it('preserves user non-palette tweaks when a dual-slot custom theme switches tone', () => {
    const shared = { bubbles: true, fontSize: 15, bgBlur: 0, msgRadius: 16 };
    const theme = makeCustom({
      id: 'non-palette',
      label: '非调色板保留',
      light: customSlot({ ...shared, bgColor: '#faf9f5' }),
      dark: customSlot({ ...shared, bgColor: '#14161a' }),
    });
    const cfg: MuseConfig = { ...DEFAULTS };
    applyCustomTheme(cfg, theme, 'light');
    cfg.bubbles = false;
    cfg.fontSize = 18;
    cfg.bgBlur = 9;
    cfg.msgRadius = 22;

    expect(syncActiveThemeForTone(cfg, true, [theme])).toBe(true);
    expect(cfg.bgColor).toBe('#14161a');
    expect(cfg.bubbles).toBe(false);
    expect(cfg.fontSize).toBe(18);
    expect(cfg.bgBlur).toBe(9);
    expect(cfg.msgRadius).toBe(22);

    // 同 tone 重载不产生任何写入。
    expect(syncActiveThemeForTone(cfg, true, [theme])).toBe(false);
    expect(cfg.bubbles).toBe(false);
    expect(cfg.fontSize).toBe(18);
    expect(cfg.bgBlur).toBe(9);
    expect(cfg.msgRadius).toBe(22);

    expect(syncActiveThemeForTone(cfg, false, [theme])).toBe(true);
    expect(cfg.bgColor).toBe('#faf9f5');
    expect(cfg.bubbles).toBe(false);
    expect(cfg.fontSize).toBe(18);
    expect(cfg.bgBlur).toBe(9);
    expect(cfg.msgRadius).toBe(22);

    // 两槽 fontSize 不同、用户改成第三值时，切 tone 仍保留第三值（逐键覆盖）。
    const perKey = makeCustom({
      id: 'per-key-font',
      label: '逐键覆盖',
      light: customSlot({ bgColor: '#faf9f5', fontSize: 14 }),
      dark: customSlot({ bgColor: '#14161a', fontSize: 16 }),
    });
    const cfg2: MuseConfig = { ...DEFAULTS };
    applyCustomTheme(cfg2, perKey, 'light');
    cfg2.fontSize = 18;
    expect(syncActiveThemeForTone(cfg2, true, [perKey])).toBe(true);
    expect(cfg2.bgColor).toBe('#14161a');
    expect(cfg2.fontSize).toBe(18);
  });

  it('applies saved custom slots verbatim so non-canonical material values survive add and update', () => {
    const cfg: MuseConfig = {
      ...DEFAULTS,
      msgPreset: 'frosted',
      msgAiOpacity: 86,
      msgBlur: 16,
      msgSaturate: 130,
      msgBorder: 'subtle',
      msgShadow: 'soft',
    };
    const created = addCustomTheme('材质幂等', cfg, 'light');
    applyThemeEntry(cfg, created, 'light', false);
    expect(sameThemePatch(themePatch(cfg), created.light!)).toBe(true);
    expect(cfg.msgAiOpacity).toBe(86);
    expect(cfg.msgSaturate).toBe(130);
    expect(cfg.msgPreset).toBe('frosted');

    cfg.msgPreset = 'crystal';
    cfg.msgAiOpacity = 78;
    cfg.msgBlur = 20;
    cfg.msgSaturate = 140;
    cfg.msgBorder = 'luminous';
    cfg.msgShadow = 'float';
    const updated = updateCustomThemeSlot(created.id, cfg, 'dark')!;
    applyThemeEntry(cfg, updated, 'dark', false);
    expect(updated.light).toEqual(created.light);
    expect(sameThemePatch(themePatch(cfg), updated.dark!)).toBe(true);
    expect(cfg.msgAiOpacity).toBe(78);
    expect(cfg.msgSaturate).toBe(140);
    expect(loadCustomThemes()[0].dark!.msgAiOpacity).toBe(78);
    expect(loadCustomThemes()[0].dark!.msgSaturate).toBe(140);
  });

  it('updates only the targeted slot while preserving identity and persisting the list', () => {
    const cfg: MuseConfig = { ...DEFAULTS };
    applyBuiltInTheme(cfg, getBuiltInTheme('claude')!, 'light');
    const created = addCustomTheme(`  ${'A'.repeat(30)}  `, cfg, 'light');
    expect(created.label).toBe('A'.repeat(24));
    expect(created.fallbackThemeId).toBe('claude');
    expect(created.light).toBeDefined();
    expect(created.dark).toBeUndefined();
    expect(loadCustomThemes()).toHaveLength(1);

    const lightBefore = { ...created.light! };
    const createdAt = created.createdAt;

    cfg.bgColor = '#202020';
    cfg.bubbles = false;
    cfg.fontSize = 17;
    const updatedDark = updateCustomThemeSlot(created.id, cfg, 'dark')!;
    expect(updatedDark).toMatchObject({ id: created.id, label: created.label, createdAt, fallbackThemeId: 'claude' });
    expect(updatedDark.light).toEqual(lightBefore);
    expect(updatedDark.dark).toMatchObject({ bgColor: '#202020', bubbles: false, fontSize: 17 });

    const stored = loadCustomThemes();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toEqual(updatedDark);
    expect(JSON.parse(localStorage.getItem(CUSTOM_KEY)!)).toHaveLength(1);

    cfg.bgColor = '#303030';
    const updatedLight = updateCustomThemeSlot(created.id, cfg, 'light')!;
    expect(updatedLight.dark).toEqual(updatedDark.dark);
    expect(updatedLight.light).toMatchObject({ bgColor: '#303030' });
    expect(updatedLight.label).toBe(created.label);
    expect(updatedLight.createdAt).toBe(createdAt);
    expect(updatedLight.fallbackThemeId).toBe('claude');

    const rawBefore = localStorage.getItem(CUSTOM_KEY);
    expect(updateCustomThemeSlot('missing-theme', cfg, 'light')).toBeUndefined();
    expect(localStorage.getItem(CUSTOM_KEY)).toBe(rawBefore);
  });

  it('removes custom themes and clears stale active bindings, including after backup restore', () => {
    const cfg: MuseConfig = { ...DEFAULTS };
    const created = addCustomTheme('待删除', cfg, 'light');
    applyThemeEntry(cfg, created, 'light', false);
    expect(cfg.activeThemeId).toBe(created.id);
    const backup = pushThemeBackup(cfg, '删除前');
    expect(backup.activeThemeId).toBe(created.id);

    removeCustomTheme(created.id);
    expect(loadCustomThemes()).toHaveLength(0);
    expect(syncActiveThemeForTone(cfg, true)).toBe(false);
    expect(cfg.activeThemeId).toBe('');

    applyThemePatch(cfg, backup.patch);
    cfg.activeThemeId = backup.activeThemeId || '';
    expect(syncActiveThemeForTone(cfg, true)).toBe(false);
    expect(cfg.activeThemeId).toBe('');
  });

  it('prefers explicit bindings and built-in matches over custom themes that fall back to default', () => {
    const baseCustom = makeCustom({ id: 'base-custom', label: '默认同款', light: { ...themePatch(DEFAULTS) } });
    expect(findActiveTheme({ ...DEFAULTS }, [baseCustom])).toBe('default');

    const darkOnly = makeCustom({
      id: 'dark-only-custom',
      label: '仅深槽',
      dark: { bgBlur: 6 },
      fallbackThemeId: 'default',
    });
    expect(findActiveTheme({ ...DEFAULTS }, [darkOnly])).toBe('default');

    const cfg: MuseConfig = { ...DEFAULTS };
    applyThemePatch(cfg, getBuiltInTheme('claude')!.light);
    const claudeTwin = makeCustom({
      id: 'claude-twin',
      label: 'Claude 同款',
      light: { ...getBuiltInTheme('claude')!.light },
    });
    expect(findActiveTheme(cfg, [claudeTwin])).toBe('claude');

    cfg.activeThemeId = claudeTwin.id;
    expect(themeIsBound(cfg, claudeTwin)).toBe(true);
    expect(findActiveTheme(cfg, [claudeTwin])).toBe(claudeTwin.id);

    const explicit = makeCustom({ id: 'explicit-custom', label: '显式绑定', light: { ...themePatch(DEFAULTS) } });
    const bound: MuseConfig = { ...DEFAULTS, activeThemeId: 'explicit-custom' };
    expect(themeIsBound(bound, explicit)).toBe(true);
    expect(findActiveTheme(bound, [explicit])).toBe('explicit-custom');
    expect(activeThemeLabel(bound, [explicit])).toBe('显式绑定');

    // 内置命中时不读取自定义存储。
    localStorage.setItem(CUSTOM_KEY, 'not-json');
    expect(getThemeBundleOrCustom('claude')).toBe(getBuiltInTheme('claude'));
    expect(getThemeBundleOrCustom('missing-theme')).toBeUndefined();
    expect(getThemeBundleOrCustom('base-custom', [baseCustom])).toBe(baseCustom);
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

    const restoredCustom = document
      .querySelector<HTMLElement>('.mcb-theme-card-wrap .mcb-theme-del')!
      .closest<HTMLElement>('.mcb-theme-card-wrap')!;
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

  it('shows slot-aware save hints, creates a light-slot custom theme and keeps non-canonical materials verbatim', () => {
    const pageDark = false;
    const cfg: MuseConfig = { ...DEFAULTS };
    applyBuiltInTheme(cfg, getBuiltInTheme('claude')!, 'light');
    cfg.msgPreset = 'frosted';
    cfg.msgAiOpacity = 86;
    cfg.msgBlur = 16;
    cfg.msgSaturate = 130;
    cfg.msgBorder = 'subtle';
    cfg.msgShadow = 'soft';
    const commit = vi.fn();
    const controls = createThemeBundleControls(cfg, commit, () => pageDark);
    document.body.append(controls.controls);

    const saveBtn = document.querySelector<HTMLButtonElement>('#mcb-theme-save')!;
    saveBtn.click();
    const form = document.querySelector<HTMLElement>('#mcb-theme-save-form')!;
    expect(form.hidden).toBe(false);
    expect(document.querySelector('#mcb-theme-save-hint')!.textContent).toBe('保存为浅色模式');
    const target = document.querySelector<HTMLSelectElement>('#mcb-theme-save-target')!;
    expect(target).not.toBeNull();
    expect(target.getAttribute('aria-label')).toBe('保存目标');
    expect(target.options[0].value).toBe('');
    expect(target.options[0].textContent).toBe('新建自定义主题');
    const nameInput = document.querySelector<HTMLInputElement>('#mcb-theme-name')!;
    expect(nameInput.hidden).toBe(false);
    expect(document.querySelector('#mcb-theme-save-ok')!.textContent).toBe('保存');

    const cancel = document.querySelector<HTMLButtonElement>('#mcb-theme-save-cancel')!;
    expect(cancel.textContent).toBe('取消');
    cancel.click();
    expect(form.hidden).toBe(true);
    expect(nameInput.value).toBe('');
    expect(target.value).toBe('');

    saveBtn.click();
    nameInput.value = '我的浅色';
    document.querySelector<HTMLButtonElement>('#mcb-theme-save-ok')!.click();
    const saved = loadCustomThemes()[0];
    expect(saved.label).toBe('我的浅色');
    expect(saved.light).toBeDefined();
    expect(saved.dark).toBeUndefined();
    expect(saved.fallbackThemeId).toBe('claude');
    expect(cfg.activeThemeId).toBe(saved.id);
    expect(cfg.msgAiOpacity).toBe(86);
    expect(cfg.msgSaturate).toBe(130);
    expect(sameThemePatch(themePatch(cfg), saved.light!)).toBe(true);
    expect(commit).toHaveBeenCalled();
    expect(document.querySelector('#mcb-theme-status')!.textContent).toBe('已保存「我的浅色」');

    const card = document.querySelector<HTMLButtonElement>(`.mcb-theme-card[data-theme-id="${saved.id}"]`)!;
    expect(card).not.toBeNull();
    expect(card.dataset.custom).toBe('1');
    expect(card.dataset.slots).toBe('light');
    expect(card.querySelector('.mcb-theme-badge')!.textContent).toBe('浅');
    expect(card.querySelector('.mcb-theme-name')!.textContent).toBe('我的浅色');
    expect(card.querySelector('.mcb-theme-desc')!.textContent).toBe('自定义搭配');
    expect(card.querySelector('.mcb-theme-slot-note')!.textContent).toBe('仅浅色 · 深色回退「Claude」');
    expect(card.querySelector<HTMLElement>('.mcb-theme-thumb')!.dataset.tone).toBe('light');
    expect(card.classList.contains('is-active')).toBe(true);

    // 切到始终深色后，自定义单槽主题回退到 Claude 深色，保存提示同步为深色槽位。
    document.querySelector<HTMLButtonElement>('#mcb-theme-mode-seg button[data-theme-mode="dark"]')!.click();
    expect(cfg.bgColor).toBe(getBuiltInTheme('claude')!.dark.bgColor);
    saveBtn.click();
    expect(document.querySelector('#mcb-theme-save-hint')!.textContent).toBe('保存为深色模式');
  });

  it('restores the origin with a backup and re-points it to the inherited preset when the source theme is deleted', () => {
    const cfg: MuseConfig = { ...DEFAULTS },
      claude = getBuiltInTheme('claude')!;
    applyBuiltInTheme(cfg, claude, 'light');
    const controls = createThemeBundleControls(cfg, vi.fn(), () => false);
    document.body.append(controls.controls);
    controls.backup('换主题前');
    applyBuiltInTheme(cfg, getBuiltInTheme('gemini')!, 'light');
    expect(cfg.themeOriginId).toBe('gemini');

    // 调色解绑后恢复备份：外观与来源一起回到切换前。
    cfg.msgAiColor = '#123456';
    controls.sync();
    expect(cfg.activeThemeId).toBe('');
    document.querySelector<HTMLButtonElement>('#mcb-theme-restore')!.click();
    expect(cfg).toMatchObject({ themeOriginId: 'claude', msgAiColor: claude.light.msgAiColor });
    expect(addCustomTheme('恢复后另存', cfg, 'light').fallbackThemeId).toBe('claude');

    // 删除正作为来源的自定义主题：来源改指向它继承的内置预设。
    document.querySelector<HTMLButtonElement>('#mcb-theme-save')!.click();
    document.querySelector<HTMLInputElement>('#mcb-theme-name')!.value = '来源';
    document.querySelector<HTMLButtonElement>('#mcb-theme-save-ok')!.click();
    expect(cfg.themeOriginId).toBe(loadCustomThemes()[0].id);
    cfg.msgAiColor = '#123456';
    controls.sync();
    const del = document.querySelector<HTMLButtonElement>('.mcb-theme-del')!;
    del.click();
    del.click();
    expect(cfg.themeOriginId).toBe('claude');
    expect(addCustomTheme('删除后另存', cfg, 'light').fallbackThemeId).toBe('claude');
  });

  it('unbinds a custom theme when the current tone reverts to the fallback palette', () => {
    const pageDark = false;
    const cfg: MuseConfig = { ...DEFAULTS, bgColor: '#faf9f5' };
    const controls = createThemeBundleControls(cfg, vi.fn(), () => pageDark);
    document.body.append(controls.controls);

    document.querySelector<HTMLButtonElement>('#mcb-theme-save')!.click();
    document.querySelector<HTMLInputElement>('#mcb-theme-name')!.value = '浅色自定义';
    document.querySelector<HTMLButtonElement>('#mcb-theme-save-ok')!.click();
    const saved = loadCustomThemes()[0];
    expect(saved.light!.bgColor).toBe('#faf9f5');
    expect(cfg.activeThemeId).toBe(saved.id);

    // 手动把背景改回 fallback（默认主题）的浅色值：当前浅色槽位不再匹配，必须解绑。
    cfg.bgColor = DEFAULTS.bgColor;
    controls.sync();
    expect(cfg.activeThemeId).toBe('');
    expect(
      document
        .querySelector<HTMLButtonElement>(`.mcb-theme-card[data-theme-id="${saved.id}"]`)!
        .classList.contains('is-active'),
    ).toBe(false);
  });

  it('updates the selected dark slot from the form without touching the light slot or canonicalizing materials', () => {
    const cfg: MuseConfig = { ...DEFAULTS };
    applyBuiltInTheme(cfg, getBuiltInTheme('claude')!, 'light');
    const created = addCustomTheme('双模', cfg, 'light');
    applyBuiltInTheme(cfg, getBuiltInTheme('claude')!, 'dark');
    const pageDark = true;
    const controls = createThemeBundleControls(cfg, vi.fn(), () => pageDark);
    document.body.append(controls.controls);
    controls.sync();

    document.querySelector<HTMLButtonElement>('#mcb-theme-save')!.click();
    expect(document.querySelector('#mcb-theme-save-hint')!.textContent).toBe('保存为深色模式');
    const target = document.querySelector<HTMLSelectElement>('#mcb-theme-save-target')!;
    const option = [...target.options].find((item) => item.value === created.id);
    expect(option).toBeDefined();
    expect(option!.textContent).toBe('更新：双模');
    target.value = created.id;
    target.dispatchEvent(new Event('change'));
    expect(document.querySelector('#mcb-theme-save-hint')!.textContent).toBe('更新深色槽位');
    expect(document.querySelector<HTMLInputElement>('#mcb-theme-name')!.hidden).toBe(true);
    expect(document.querySelector('#mcb-theme-save-ok')!.textContent).toBe('更新');

    cfg.msgPreset = 'crystal';
    cfg.msgAiOpacity = 78;
    cfg.msgBlur = 20;
    cfg.msgSaturate = 140;
    cfg.msgBorder = 'luminous';
    cfg.msgShadow = 'float';
    document.querySelector<HTMLButtonElement>('#mcb-theme-save-ok')!.click();

    const stored = loadCustomThemes()[0];
    expect(stored.id).toBe(created.id);
    expect(stored.light).toEqual(created.light);
    expect(stored.dark).toBeDefined();
    expect(stored.dark!.msgAiOpacity).toBe(78);
    expect(stored.dark!.msgSaturate).toBe(140);
    expect(stored.dark!.msgAiOpacity).not.toBe(42);
    expect(stored.dark!.msgSaturate).not.toBe(168);
    expect(cfg.msgAiOpacity).toBe(78);
    expect(cfg.msgSaturate).toBe(140);
    expect(sameThemePatch(themePatch(cfg), stored.dark!)).toBe(true);
    expect(document.querySelector('#mcb-theme-status')!.textContent).toBe('已更新「双模」的深色槽位');

    const card = document.querySelector<HTMLButtonElement>(`.mcb-theme-card[data-theme-id="${created.id}"]`)!;
    expect(card.dataset.slots).toBe('dual');
    expect(card.querySelector('.mcb-theme-badge')!.textContent).toBe('双模');
    expect(card.querySelector<HTMLElement>('.mcb-theme-thumb')!.dataset.tone).toBe('dark');

    // 切回浅色：缩略图 tone 与背景跟随 light 槽位。
    document.querySelector<HTMLButtonElement>('#mcb-theme-mode-seg button[data-theme-mode="light"]')!.click();
    const thumb = card.querySelector<HTMLElement>('.mcb-theme-thumb')!;
    expect(thumb.dataset.tone).toBe('light');
    const expected = document.createElement('span');
    expected.style.background = themePreview(stored.light!, 'light').background;
    expect(thumb.style.background).toBe(expected.style.background);
  });

  it('deletes custom themes with two-step confirmation, clears stale bindings and renders labels as plain text', () => {
    const cfg: MuseConfig = { ...DEFAULTS };
    const created = addCustomTheme('待删除', cfg, 'light');
    applyThemeEntry(cfg, created, 'light', false);
    pushThemeBackup(cfg, '删除前');
    const commit = vi.fn();
    const controls = createThemeBundleControls(cfg, commit, () => false);
    document.body.append(controls.controls);

    const card = document.querySelector<HTMLButtonElement>(`.mcb-theme-card[data-theme-id="${created.id}"]`)!;
    expect(card.classList.contains('is-active')).toBe(true);
    const wrap = card.closest<HTMLElement>('.mcb-theme-card-wrap')!;
    const del = wrap.querySelector<HTMLButtonElement>('.mcb-theme-del')!;
    expect(del.getAttribute('aria-label')).toBe('删除 待删除');
    expect(del.title).toBe('删除自定义主题');

    del.click();
    expect(del.classList.contains('is-confirm')).toBe(true);
    expect(del.title).toBe('再点确认删除');
    expect(loadCustomThemes()).toHaveLength(1);
    vi.advanceTimersByTime(2600);
    expect(del.classList.contains('is-confirm')).toBe(false);
    expect(del.title).toBe('删除自定义主题');
    expect(loadCustomThemes()).toHaveLength(1);

    del.click();
    del.click();
    expect(loadCustomThemes()).toHaveLength(0);
    expect(document.querySelector(`.mcb-theme-card[data-theme-id="${created.id}"]`)).toBeNull();
    expect(cfg.activeThemeId).toBe('');
    expect(commit).toHaveBeenCalled();
    expect(document.querySelector('#mcb-theme-status')!.textContent).toBe('已删除 待删除');

    // 恢复指向已删除自定义 id 的备份时，sync 必须安全清空绑定。
    document.querySelector<HTMLButtonElement>('#mcb-theme-restore')!.click();
    expect(cfg.activeThemeId).toBe('');

    // label 只允许 textContent：不得注入 HTML 元素。
    document.querySelector<HTMLButtonElement>('#mcb-theme-save')!.click();
    const nameInput = document.querySelector<HTMLInputElement>('#mcb-theme-name')!;
    nameInput.value = '<b>我的</b>';
    document.querySelector<HTMLButtonElement>('#mcb-theme-save-ok')!.click();
    const saved = loadCustomThemes()[0];
    expect(saved.label).toBe('<b>我的</b>');
    const savedCard = document.querySelector<HTMLButtonElement>(`.mcb-theme-card[data-theme-id="${saved.id}"]`)!;
    expect(savedCard.querySelector('.mcb-theme-name')!.textContent).toBe('<b>我的</b>');
    expect(savedCard.querySelector('b')).toBeNull();
    expect(savedCard.querySelector('.mcb-theme-desc')!.textContent).toBe('自定义搭配');

    document.querySelector<HTMLButtonElement>('#mcb-theme-save')!.click();
    const target = document.querySelector<HTMLSelectElement>('#mcb-theme-save-target')!;
    const option = [...target.options].find((item) => item.value === saved.id);
    expect(option).toBeDefined();
    expect(option!.textContent).toBe('更新：<b>我的</b>');
    expect(option!.querySelector('b')).toBeNull();
  });
});
