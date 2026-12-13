import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import {
  BUILT_IN_THEMES,
  THEME_KEYS,
  addCustomTheme,
  applyThemePatch,
  findActiveTheme,
  loadCustomThemes,
  loadThemeBackups,
  matchesTheme,
  popThemeBackup,
  pushThemeBackup,
  removeCustomTheme,
  sanitizeThemePatch,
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
  it('ships complete, uniquely identified presets with a matching default', () => {
    expect(BUILT_IN_THEMES).toHaveLength(11);
    expect(new Set(BUILT_IN_THEMES.map((theme) => theme.id)).size).toBe(BUILT_IN_THEMES.length);
    expect(new Set(BUILT_IN_THEMES.map((theme) => theme.label)).size).toBe(BUILT_IN_THEMES.length);
    for (const theme of BUILT_IN_THEMES) {
      expect(THEME_KEYS.every((key) => key in theme.patch)).toBe(true);
      expect(theme.description.length).toBeGreaterThan(0);
      expect(themeTone(theme.patch)).toBe(theme.tone);
      const preview = themePreview(theme.patch);
      expect(preview.tone).toBe(theme.tone);
      expect(preview.background.length).toBeGreaterThan(0);
      expect(preview.accent).toMatch(/^#[0-9a-f]{6}$/i);
      expect(preview.bubbleAi).toMatch(/^rgba\(/);
    }
    expect(findActiveTheme({ ...DEFAULTS })).toBe('default');

    for (const [id, phycatTheme, tone] of [
      ['claude-warm', 'terracotta', 'light'],
      ['gemini-light', 'sky', 'light'],
      ['codex-light', 'mono', 'light'],
      ['chatgpt-dark', 'mono', 'dark'],
    ] as const) {
      const bundle = BUILT_IN_THEMES.find((theme) => theme.id === id)!;
      expect(bundle).toBeDefined();
      expect(bundle.tone).toBe(tone);
      expect(bundle.patch).toMatchObject({
        bgMode: 'color',
        bgScope: 'global',
        msgAiMode: 'transparent',
        msgAiOpacity: 0,
        phycatTheme,
      });
      expect(themePreview(bundle.patch).aiFrameless).toBe(true);
    }
  });

  it('applies a preset, restores the pre-switch snapshot and keeps a bounded backup stack', () => {
    const cfg = { ...DEFAULTS };
    const aurora = BUILT_IN_THEMES.find((theme) => theme.id === 'aurora-glass')!;
    pushThemeBackup(cfg);
    applyThemePatch(cfg, aurora.patch);
    expect(cfg).toMatchObject({ bgPreset: 'aurora-mist', msgPreset: 'crystal', fontSize: 15, phycatTheme: 'sky' });
    expect(findActiveTheme(cfg)).toBe('aurora-glass');

    const backup = popThemeBackup()!;
    expect(backup.patch.bgPreset).toBe(DEFAULTS.bgPreset);
    applyThemePatch(cfg, backup.patch);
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
  it('applies presets, saves a custom theme, restores the backup and deletes custom cards', () => {
    const cfg = { ...DEFAULTS };
    const commit = vi.fn();
    const controls = createThemeBundleControls(cfg, commit);
    document.body.append(controls.controls);

    const aurora = document.querySelector<HTMLButtonElement>('.mcb-theme-card[data-theme-id="aurora-glass"]')!;
    const codex = document.querySelector<HTMLButtonElement>('.mcb-theme-card[data-theme-id="codex-light"]')!;
    expect(aurora).not.toBeNull();
    expect(codex.querySelector('.mcb-theme-thumb-ai')!.classList.contains('is-frameless')).toBe(true);
    expect(aurora.querySelector('.mcb-theme-thumb-ai')!.classList.contains('is-frameless')).toBe(false);
    aurora.click();
    expect(commit).toHaveBeenCalledTimes(1);
    expect(cfg.bgPreset).toBe('aurora-mist');
    const activeAurora = document.querySelector<HTMLButtonElement>('.mcb-theme-card[data-theme-id="aurora-glass"]')!;
    expect(activeAurora.classList.contains('is-active')).toBe(true);
    expect(activeAurora.getAttribute('aria-pressed')).toBe('true');
    expect(loadThemeBackups()).toHaveLength(1);

    document.querySelector<HTMLButtonElement>('#mcb-theme-save')!.click();
    expect(document.querySelector<HTMLElement>('#mcb-theme-save-form')!.hidden).toBe(false);
    const input = document.querySelector<HTMLInputElement>('#mcb-theme-name')!;
    input.value = '我的极光';
    document.querySelector<HTMLButtonElement>('#mcb-theme-save-ok')!.click();
    expect(loadCustomThemes()).toHaveLength(1);
    expect(loadCustomThemes()[0].label).toBe('我的极光');
    const customCard = document.querySelector<HTMLElement>('.mcb-theme-card-wrap .mcb-theme-del')!.closest<HTMLElement>('.mcb-theme-card-wrap')!;
    expect(customCard.querySelector('.mcb-theme-name')!.textContent).toBe('我的极光');

    document.querySelector<HTMLButtonElement>('#mcb-theme-restore')!.click();
    expect(commit).toHaveBeenCalledTimes(2);
    expect(cfg.bgPreset).toBe(DEFAULTS.bgPreset);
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

  it('switches the active card back to custom when an underlying control changes', () => {
    const cfg = { ...DEFAULTS, ...BUILT_IN_THEMES.find((theme) => theme.id === 'forest-minimal')!.patch };
    const controls = createThemeBundleControls(cfg, vi.fn());
    document.body.append(controls.controls);
    const forest = document.querySelector<HTMLButtonElement>('.mcb-theme-card[data-theme-id="forest-minimal"]')!;
    expect(forest.classList.contains('is-active')).toBe(true);

    cfg.bgBlur = 3;
    controls.sync();
    expect(forest.classList.contains('is-active')).toBe(false);
    expect(document.querySelector('.mcb-theme-card.is-active')).toBeNull();
  });
});
