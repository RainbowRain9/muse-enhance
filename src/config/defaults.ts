import { clamp, normalizeHex } from '../core/utils';
import type { ApprovalConfig, CodeBlockConfig, EntryMode, ExportConfig, MdPreviewConfig, MuseConfig, PanelConfig, TimelineConfig } from '../types/config';
import { BG_PRESETS, FONT_PRESETS, MONO_PRESETS, PHYCAT_THEMES } from './presets';

export const TIMELINE_DEFAULTS: TimelineConfig = {
  timeline: true,
  timelinePosition: 'right',
  timelineTrigger: 'hover',
  timelineOffset: 8,
  timelineWidth: 300,
  timelineCompact: false,
  timelineStyle: 'glass',
  timelineFollow: true, timelineMode: 'auto', timelineColor: '#ffffff', timelineColor2: '#eef2ff',
  timelineOpacity: 70, timelineBlur: 26, timelineSaturate: 145, timelineRadius: 16,
  timelineBorder: 'subtle', timelineShadow: 'soft',
  timelineDock: 50,
};
export const TIMELINE_RANGES = { timelineOffset: [4, 32], timelineWidth: [260, 300] } as const;
export const PANEL_DEFAULTS: PanelConfig = {
  panelEnabled: true,
  panelFollow: true, panelMode: 'auto', panelColor: '#ffffff', panelColor2: '#eef2ff',
  panelOpacity: 70, panelBlur: 26, panelSaturate: 145, panelRadius: 16,
  panelBorder: 'subtle', panelShadow: 'soft',
  rowActive: true,
  rowActiveStyle: 'both',
  rowActiveOpacity: 28,
};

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
/** 与上游 muse-auto-approve 1.6.0 的 SETTINGS_DEFAULTS 逐项对照：enabled:true + mode:'trusted'、preferAlways、openBackground:true、includeActions:false。 */
export const APPROVAL_DEFAULTS: ApprovalConfig = {
  approvalMode: 'trusted',
  approvalActions: false,
  approvalAlways: true,
  approvalBackground: true,
};
export const EXPORT_DEFAULTS: ExportConfig = {
  exportFormat: 'markdown',
  exportFrontmatter: true,
  exportTimestamps: false,
  exportMessageActions: true,
  // v0.24 多风格：默认阅读长图 + 模板推荐配色，升级后默认视觉不变（S3）。
  exportLayout: 'reader',
  exportPalette: 'default',
  exportPaletteId: '',
  exportTone: 'auto',
  exportFont: 'auto',
  exportFontSize: 0,
  exportLineHeight: 0,
  exportPngWidth: 1080,
  exportPdfPaper: 'a4',
  exportPdfMargin: 14,
  exportDensity: 'normal',
  exportMdStyle: 'standard',
  exportRememberStyle: true,
};
export const MAX_CODE_FOLD_AFTER = 200;
export const MAX_CUSTOM_CSS = 32768;

/** v0.13.0 的 rail/both 不再覆盖主界面；旧双入口只保留额外的通话胶囊。 */
export function normalizeEntryMode(raw: unknown): EntryMode {
  if (raw === 'topbar' || raw === 'both') return 'topbar';
  if (raw === 'floating') return 'floating';
  return 'native';
}

export const THEME_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const STORE_KEY = 'muse-chat-beautify:v1';
/** Shared phone breakpoint: entry trigger, native host, DOM width release and Timeline drawer. */
export const NARROW_MAX_WIDTH = 640;
export const MIN_WIDTH = 820;
export const MAX_WIDTH = 1680;
export const WIDTH_PRESETS = [960, 1100, 1180, 1320, 1480] as const;

export const DEFAULTS: MuseConfig = {
  ...CODE_BLOCK_DEFAULTS,
  ...TIMELINE_DEFAULTS,
  ...PANEL_DEFAULTS,
  ...MD_PREVIEW_DEFAULTS,
  ...APPROVAL_DEFAULTS,
  ...EXPORT_DEFAULTS,
  width: 1180,
  bubbles: true,
  polish: true,
  chatSuggestions: true,
  chatSuggestionStyle: 'rail',
  fontPreset: 'default',
  customFont: '',
  monoPreset: 'default',
  customMono: '',
  fontScope: 'global',
  fontSize: 0, fontWeight: 400,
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
  bgScope: 'global',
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
  phycatCustomId: '',
  phycatH1Align: 'left',
  phycatH2Style: 'twin',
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
  themeOriginId: '',
};

export const COLOR_CONFIG_KEYS = new Set<keyof MuseConfig>([
  'bgColor', 'msgAiColor', 'msgAiColor2', 'msgUserColor', 'msgUserColor2', 'timelineColor', 'timelineColor2', 'panelColor', 'panelColor2',
]);

const choices = (values: string) => new Set(values.split(' '));
const VALID_ENTRY_MODES = choices('native topbar floating rail both');
const ENUM_CONFIG_SETS: Partial<Record<keyof MuseConfig, ReadonlySet<string>>> = {
  bgMode: choices('off preset color image'),
  bgPreset: new Set(BG_PRESETS.map((p) => p.id)),
  bgScope: choices('chat global'),
  bgOverlayTone: choices('auto light dark'),
  bgFit: choices('cover contain tile'),
  bgPos: choices('center top bottom'),
  msgPreset: choices('auto frosted crystal tinted paper minimal custom'),
  msgAiMode: choices('auto color gradient transparent'),
  msgUserMode: choices('auto color gradient native'),
  msgBorder: choices('none subtle luminous'),
  msgShadow: choices('none soft float'),
  phycatTheme: new Set(PHYCAT_THEMES.map((t) => t.id)),
  phycatH1Align: choices('left center'),
  phycatH2Style: choices('capsule twin'),
  fontPreset: new Set(FONT_PRESETS.map((f) => f.id)),
  monoPreset: new Set(MONO_PRESETS.map((f) => f.id)),
  fontScope: choices('chat global'),
  timelinePosition: choices('left right'),
  timelineTrigger: choices('hover click'),
  timelineStyle: choices('glass solid'),
  timelineMode: choices('auto color gradient transparent'),
  timelineBorder: choices('none subtle luminous'),
  timelineShadow: choices('none soft float'),  codeTheme: choices('auto one-dark tokyo-night tokyo-night-day github-dark github-light catppuccin-mocha catppuccin-latte nord'),
  panelMode: choices('auto color gradient transparent'),
  panelBorder: choices('none subtle luminous'),
  panelShadow: choices('none soft float'),
  rowActiveStyle: choices('both tint ring bar'),
  themeMode: choices('auto light dark'),
  chatSuggestionStyle: choices('rail pill soft'),
  approvalMode: choices('off trusted all'),
  exportFormat: choices('markdown json png pdf'),
  exportLayout: choices('reader phycat bubble document poster terminal'),
  exportPalette: choices('default current phycat custom'),
  exportTone: choices('auto light dark'),
  exportFont: choices('auto chat sans serif noto-serif noto-sans wenkai harmony misans sarasa mono'),
  exportPdfPaper: choices('a4 letter'),
  exportDensity: choices('compact normal relaxed'),
  exportMdStyle: choices('standard note compact'),
};

// Slider step is a UI increment, not the precision of an imported value (e.g. lineHeight 1.78).
export const RANGES = {
  width: [MIN_WIDTH, MAX_WIDTH, 20], mdPreviewWidth: [660, 1200, 20], codeFoldAfter: [0, MAX_CODE_FOLD_AFTER, 1],
  timelineOffset: [...TIMELINE_RANGES.timelineOffset, 1], timelineWidth: [...TIMELINE_RANGES.timelineWidth, 4], timelineDock: [0, 100, 1],
  bgOverlay: [0, 90, 5], bgBlur: [0, 24, 1], msgAiOpacity: [0, 100, 2], msgUserOpacity: [10, 100, 2],
  msgBlur: [0, 32, 1], msgSaturate: [100, 200, 5], msgRadius: [6, 26, 1],
  timelineOpacity: [0, 100, 2], timelineBlur: [0, 32, 1], timelineSaturate: [100, 200, 5], timelineRadius: [6, 26, 1],
  panelOpacity: [0, 100, 2], panelBlur: [0, 32, 1], panelSaturate: [100, 200, 5], panelRadius: [6, 26, 1],
  rowActiveOpacity: [0, 60, 2],
  fontSize: [12.5, 20, 0.5], fontWeight: [300, 700, 50], lineHeight: [1.35, 2.1, 0.05], letterSpacing: [0, 0.08, 0.005],
  exportFontSize: [0, 20, 0.5], exportLineHeight: [0, 2, 0.05], exportPngWidth: [480, 1920, 20], exportPdfMargin: [8, 28, 1],
} as const;
export function sanitizeConfigNumber(key: keyof MuseConfig, n: number): number {
  if (key === 'bgToneOverlay') key = 'bgOverlay';
  if (!Object.hasOwn(RANGES, key)) return n;
  // 导出字号/行高 0 = 自动哨兵；非零钳制到区间并按步进吸附（宽度吸附 20）。
  if (key === 'exportFontSize') return n <= 0 ? 0 : clamp(Math.round(n * 2) / 2, 13, 20);
  if (key === 'exportLineHeight') return n <= 0 ? 0 : clamp(Math.round(n * 20) / 20, 1.4, 2);
  const [min, max, step] = RANGES[key as keyof typeof RANGES];
  if (key === 'exportPngWidth') return clamp(Math.round(n / step) * step, min, max);
  if (key === 'fontSize' && n < 13 || key === 'lineHeight' && n < 1.4 || key === 'mdPreviewWidth' && n < 680) return 0;
  const scale = key === 'fontWeight' ? 0.02 : key === 'fontSize' ? 2 : key === 'lineHeight' ? 100 : key === 'letterSpacing' ? 1000 : 1;
  return clamp(Math.round(n * scale) / scale, min, max);
}

// Silent drops/truncations leave a deduped diagnostic record (surfaced via copy-diagnostics).
const configDiags: string[] = [];
export const configDiagnostics = (): string[] => [...configDiags];
const diag = (msg: string) => { if (!configDiags.includes(msg)) { configDiags.push(msg); if (configDiags.length > 20) configDiags.shift(); } };

/** Validates and normalizes an arbitrary record against a chosen subset of MuseConfig keys. */
export function sanitizeConfigPatch<K extends keyof MuseConfig>(
  raw: unknown,
  allowedKeys: readonly K[],
  excludeKeys?: ReadonlySet<string>,
): { patch: Partial<Pick<MuseConfig, K>>; matched: number } {
  const patch: Partial<Record<K, unknown>> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { patch: {}, matched: 0 };
  const source = raw as Record<string, unknown>;
  for (const key of allowedKeys) {
    if (excludeKeys?.has(key) || !Object.hasOwn(source, key)) continue;
    const value = source[key], fallback = DEFAULTS[key];
    if (typeof value !== typeof fallback) continue;
    if (typeof value === 'boolean') patch[key] = value;
    else if (typeof value === 'number' && Number.isFinite(value)) patch[key] = sanitizeConfigNumber(key, value);
    else if (typeof value === 'string') {
      if (key === 'customCss') { if (value.length > MAX_CUSTOM_CSS) diag(`customCss 超过 ${MAX_CUSTOM_CSS} 字符，已截断（原 ${value.length} 字符）`); patch[key] = value.slice(0, MAX_CUSTOM_CSS); continue; }
      if (value.length > 2048 || ((key === 'activeThemeId' || key === 'themeOriginId') && value.length > 64)) { diag(`${key} 字符串超长（${value.length} 字符），已丢弃该字段`); continue; }
      if ((key === 'phycatCustomId' || key === 'exportPaletteId') && value && !THEME_ID_RE.test(value)) continue;
      if (key === 'entryMode' && !VALID_ENTRY_MODES.has(value)) continue;
      if (ENUM_CONFIG_SETS[key]?.has(value) === false) continue;
      patch[key] = key === 'entryMode' ? normalizeEntryMode(value) : COLOR_CONFIG_KEYS.has(key) ? normalizeHex(value, String(fallback)) : value;
    }
  }
  return { patch: patch as Partial<Pick<MuseConfig, K>>, matched: Object.keys(patch).length };
}

export const ALL_CONFIG_KEYS = Object.keys(DEFAULTS) as (keyof MuseConfig)[];
