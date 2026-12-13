import type { CodeBlockConfig, EntryMode, MuseConfig } from '../types/config';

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
  width: 1180,
  timeline: true,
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
};
