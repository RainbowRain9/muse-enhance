import type { CodeBlockConfig, EntryMode, MuseConfig, TimelineConfig } from '../types/config';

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
    ? Math.min(max, Math.max(min, Math.round(value))) : TIMELINE_DEFAULTS[key];
}

export const CODE_BLOCK_DEFAULTS: CodeBlockConfig = {
  codeBlocks: true,
  codeMacDots: true,
  codeLineNumbers: true,
  codeWrap: false,
  codeFoldAfter: 40,
};
export const MAX_CODE_FOLD_AFTER = 200;

export function normalizeCodeFoldAfter(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(MAX_CODE_FOLD_AFTER, Math.round(value)))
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
  themeMode: 'auto',
  activeThemeId: '',
};
