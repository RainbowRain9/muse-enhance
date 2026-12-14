import { clamp, normalizeHex } from '../core/utils';
import type { CodeBlockConfig, EntryMode, MdPreviewConfig, MuseConfig, TimelineConfig } from '../types/config';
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

export const CODE_BLOCK_DEFAULTS: CodeBlockConfig = {
  codeBlocks: true,
  codeMacDots: true,
  codeLineNumbers: true,
  codeWrap: false,
  codeFoldAfter: 40,
  codeTheme: 'auto',
};
export const MD_PREVIEW_DEFAULTS: MdPreviewConfig = {
  mdPreview: true,
  mdPreviewPhycat: true,
  mdPreviewWidth: 0,
};
export const MAX_CODE_FOLD_AFTER = 200;
export const MAX_CUSTOM_CSS = 32768;

/** v0.13.0 的 rail/both 不再覆盖主界面；旧双入口只保留额外的通话胶囊。 */
export function normalizeEntryMode(raw: unknown): EntryMode {
  if (raw === 'topbar' || raw === 'both') return 'topbar';
  if (raw === 'floating') return 'floating';
  return 'native';
}

export const STORE_KEY = 'muse-chat-beautify:v1';
/** Shared phone breakpoint: entry trigger, native host, DOM width release and Timeline drawer. */
export const NARROW_MAX_WIDTH = 640;
export const MIN_WIDTH = 820;
export const MAX_WIDTH = 1680;
export const WIDTH_PRESETS = [960, 1100, 1180, 1320, 1480] as const;

export const DEFAULTS: MuseConfig = {
  ...CODE_BLOCK_DEFAULTS,
  ...TIMELINE_DEFAULTS,
  ...MD_PREVIEW_DEFAULTS,
  width: 1180,
  bubbles: true,
  polish: true,
  chatSuggestions: true,
  chatSuggestionStyle: 'rail',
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
  chatSuggestionStyle: new Set(['rail', 'pill', 'soft']),
};

// Slider step is a UI increment, not the precision of an imported value (e.g. lineHeight 1.78).
export const RANGES = {
  width: [MIN_WIDTH, MAX_WIDTH, 20], mdPreviewWidth: [660, 1200, 20], codeFoldAfter: [0, MAX_CODE_FOLD_AFTER, 1],
  timelineOffset: [...TIMELINE_RANGES.timelineOffset, 1], timelineWidth: [...TIMELINE_RANGES.timelineWidth, 4],
  bgOverlay: [0, 90, 5], bgBlur: [0, 24, 1], msgAiOpacity: [0, 100, 2], msgUserOpacity: [10, 100, 2],
  msgBlur: [0, 32, 1], msgSaturate: [100, 200, 5], msgRadius: [6, 26, 1],
  fontSize: [12.5, 20, 0.5], lineHeight: [1.35, 2.1, 0.05], letterSpacing: [0, 0.08, 0.005],
} as const;
export function sanitizeConfigNumber(key: keyof MuseConfig, n: number): number {
  if (key === 'bgToneOverlay') key = 'bgOverlay';
  if (!Object.hasOwn(RANGES, key)) return n;
  const [min, max] = RANGES[key as keyof typeof RANGES];
  if (key === 'fontSize' && n < 13 || key === 'lineHeight' && n < 1.4 || key === 'mdPreviewWidth' && n < 680) return 0;
  const scale = key === 'fontSize' ? 2 : key === 'lineHeight' ? 100 : key === 'letterSpacing' ? 1000 : 1;
  return clamp(Math.round(n * scale) / scale, min, max);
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
