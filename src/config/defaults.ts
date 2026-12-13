import { clamp, normalizeHex } from '../core/utils';
import type { CodeBlockConfig, EntryMode, MuseConfig, TimelineConfig } from '../types/config';
import { BG_PRESETS, FONT_PRESETS, MONO_PRESETS, PHYCAT_THEMES } from './presets';

export const TIMELINE_DEFAULTS: TimelineConfig = {
  timeline: true,
  timelinePosition: 'right',
  timelineTrigger: 'hover',
  timelineOffset: 8,
  timelineWidth: 336,
  timelineCompact: false,
};
export const TIMELINE_RANGES = { timelineOffset: [4, 32], timelineWidth: [260, 420] } as const;

export function normalizeTimelineSize(key: keyof typeof TIMELINE_RANGES, value: unknown): number {
  const [min, max] = TIMELINE_RANGES[key];
  return typeof value === 'number' && Number.isFinite(value)
    ? clamp(Math.round(value), min, max) : TIMELINE_DEFAULTS[key];
}

export const CODE_BLOCK_DEFAULTS: CodeBlockConfig = {
  codeBlocks: true,
  codeMacDots: true,
  codeLineNumbers: true,
  codeWrap: false,
  codeFoldAfter: 40,
  codeTheme: 'auto',
};
export const MAX_CODE_FOLD_AFTER = 200;
export const MAX_CUSTOM_CSS = 32768;

export function normalizeCodeFoldAfter(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? clamp(Math.round(value), 0, MAX_CODE_FOLD_AFTER)
    : CODE_BLOCK_DEFAULTS.codeFoldAfter;
}

/** v0.13.0 的 rail/both 不再覆盖主界面；旧双入口只保留额外的通话胶囊。 */
export function normalizeEntryMode(raw: unknown): EntryMode {
  if (raw === 'topbar' || raw === 'both') return 'topbar';
  if (raw === 'floating') return 'floating';
  return 'native';
}

export const STORE_KEY = 'muse-chat-beautify:v1';
export const MIN_WIDTH = 820;
export const MAX_WIDTH = 1680;
export const WIDTH_PRESETS = [960, 1100, 1180, 1320, 1480] as const;

export const DEFAULTS: MuseConfig = {
  ...CODE_BLOCK_DEFAULTS,
  ...TIMELINE_DEFAULTS,
  width: 1180,
  bubbles: true,
  polish: true,
  fontPreset: 'default',
  customFont: '',
  monoPreset: 'default',
  customMono: '',
  fontScope: 'chat',
  fontSize: 0,
  lineHeight: 0,
  letterSpacing: 0,
  loadWebFont: true,
  customFontUrl: '',
  bgMode: 'off',
  bgPreset: 'aurora-mist',
  bgColor: '#f6f3ec',
  bgImageUrl: '',
  bgHasLocal: false,
  bgLocalMeta: '',
  bgScope: 'chat',
  bgOverlay: 45,
  bgToneOverlay: 0,
  bgOverlayTone: 'auto',
  bgBlur: 0,
  bgFit: 'cover',
  bgPos: 'center',
  bgGlass: true,
  msgPreset: 'auto',
  msgAiMode: 'auto',
  msgAiColor: '#ffffff',
  msgAiColor2: '#eef2ff',
  msgAiOpacity: 64,
  msgUserMode: 'auto',
  msgUserColor: '#4d6bfe',
  msgUserColor2: '#8b5cf6',
  msgUserOpacity: 22,
  msgBlur: 16,
  msgSaturate: 145,
  msgRadius: 16,
  msgBorder: 'luminous',
  msgShadow: 'soft',
  msgSyncComposer: true,
  phycat: true,
  phycatTheme: 'mint',
  phycatCallout: true,
  phycatMark: true,
  phycatHeading: true,
  phycatWatermark: true,
  entryMode: 'native',
  settingsPeek: false,
  customCssEnabled: false,
  customCss: '',
  customCssLive: false,
  themeMode: 'auto',
  activeThemeId: '',
};

export const COLOR_CONFIG_KEYS = new Set<keyof MuseConfig>([
  'bgColor', 'msgAiColor', 'msgAiColor2', 'msgUserColor', 'msgUserColor2',
]);

const VALID_ENTRY_MODES = new Set(['native', 'topbar', 'floating', 'rail', 'both']);
const ENUM_CONFIG_SETS: Partial<Record<keyof MuseConfig, ReadonlySet<string>>> = {
  bgMode: new Set(['off', 'preset', 'color', 'image']),
  bgPreset: new Set(BG_PRESETS.map((p) => p.id)),
  bgScope: new Set(['chat', 'global']),
  bgOverlayTone: new Set(['auto', 'light', 'dark']),
  bgFit: new Set(['cover', 'contain', 'tile']),
  bgPos: new Set(['center', 'top', 'bottom']),
  msgPreset: new Set(['auto', 'frosted', 'crystal', 'tinted', 'paper', 'minimal', 'custom']),
  msgAiMode: new Set(['auto', 'color', 'gradient', 'transparent']),
  msgUserMode: new Set(['auto', 'color', 'gradient', 'native']),
  msgBorder: new Set(['none', 'subtle', 'luminous']),
  msgShadow: new Set(['none', 'soft', 'float']),
  phycatTheme: new Set(PHYCAT_THEMES.map((t) => t.id)),
  fontPreset: new Set(FONT_PRESETS.map((f) => f.id)),
  monoPreset: new Set(MONO_PRESETS.map((f) => f.id)),
  fontScope: new Set(['chat', 'global']),
  timelinePosition: new Set(['left', 'right']),
  timelineTrigger: new Set(['hover', 'click']),
  codeTheme: new Set(['auto', 'one-dark', 'tokyo-night', 'tokyo-night-day', 'github-dark', 'github-light', 'catppuccin-mocha', 'catppuccin-latte', 'nord']),
  themeMode: new Set(['auto', 'light', 'dark']),
};

/** Single source of truth for numeric clamping across storage, JSON import, and theme patches. */
export function sanitizeConfigNumber(key: keyof MuseConfig, n: number): number {
  switch (key) {
    case 'width': return clamp(Math.round(n), MIN_WIDTH, MAX_WIDTH);
    case 'codeFoldAfter': return normalizeCodeFoldAfter(n);
    case 'timelineWidth':
    case 'timelineOffset': return normalizeTimelineSize(key, n);
    case 'bgOverlay':
    case 'bgToneOverlay': return clamp(Math.round(n), 0, 90);
    case 'bgBlur': return clamp(Math.round(n), 0, 24);
    case 'msgAiOpacity': return clamp(Math.round(n), 0, 100);
    case 'msgUserOpacity': return clamp(Math.round(n), 10, 100);
    case 'msgBlur': return clamp(Math.round(n), 0, 32);
    case 'msgSaturate': return clamp(Math.round(n), 100, 200);
    case 'msgRadius': return clamp(Math.round(n), 6, 26);
    case 'fontSize': return n < 13 ? 0 : clamp(Math.round(n * 2) / 2, 13, 20);
    case 'lineHeight': return n < 1.4 ? 0 : clamp(Math.round(n * 100) / 100, 1.4, 2.1);
    case 'letterSpacing': return clamp(Math.round(n * 1000) / 1000, 0, 0.08);
    default: return n;
  }
}

/** Validates and normalizes an arbitrary record against a chosen subset of MuseConfig keys. */
export function sanitizeConfigPatch<K extends keyof MuseConfig>(
  raw: unknown,
  allowedKeys: readonly K[],
  excludeKeys?: ReadonlySet<string>,
): { patch: Partial<Pick<MuseConfig, K>>; matched: number } {
  const patch: Partial<Record<K, unknown>> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { patch: {}, matched: 0 };
  const source = raw as Record<string, unknown>;
  let matched = 0;

  for (const key of allowedKeys) {
    if (excludeKeys?.has(key) || !(key in source)) continue;
    const value = source[key];
    const fallback = DEFAULTS[key];

    if (typeof fallback === 'boolean') {
      if (typeof value === 'boolean') { patch[key] = value; matched++; }
      continue;
    }
    if (typeof fallback === 'number') {
      if (typeof value === 'number' && Number.isFinite(value)) {
        patch[key] = sanitizeConfigNumber(key, value);
        matched++;
      }
      continue;
    }
    if (typeof value !== 'string') continue;
    // 自定义 CSS 单独限流：超长时截断而非整段丢弃，其余字符串仍保持 2048 上限。
    if (key === 'customCss') {
      patch[key] = value.slice(0, MAX_CUSTOM_CSS);
      matched++;
      continue;
    }
    if (value.length > 2048) continue;
    if (key === 'entryMode') {
      if (!VALID_ENTRY_MODES.has(value)) continue;
      patch[key] = normalizeEntryMode(value);
      matched++;
      continue;
    }
    if (key === 'activeThemeId' && value.length > 64) continue;
    if (COLOR_CONFIG_KEYS.has(key)) {
      patch[key] = normalizeHex(value, String(fallback));
      matched++;
      continue;
    }
    const allowed = ENUM_CONFIG_SETS[key];
    if (allowed) {
      if (allowed.has(value)) { patch[key] = value; matched++; }
      continue;
    }
    patch[key] = value;
    matched++;
  }
  return { patch: patch as Partial<Pick<MuseConfig, K>>, matched };
}

export const ALL_CONFIG_KEYS = Object.keys(DEFAULTS) as (keyof MuseConfig)[];
