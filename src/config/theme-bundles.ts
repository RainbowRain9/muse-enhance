import { clamp, colorLuminance, formatFontFamily, normalizeHex } from '../core/utils';
import type { MsgBorderStyle, MsgShadowStyle, MuseConfig, ThemeMode } from '../types/config';
import { DEFAULTS } from './defaults';
import { BG_PRESETS, FONT_PRESETS, MONO_PRESETS, PHYCAT_THEMES } from './presets';

/**
 * 主题预设包只联动“外观”字段，不改动聊天列宽、Timeline 等布局偏好。
 * 顺序即设置面板中的展示顺序；每套内置主题同时提供浅色/深色双模配色。
 */
export const THEME_KEYS = [
  'bubbles', 'polish',
  'bgMode', 'bgPreset', 'bgColor', 'bgImageUrl', 'bgHasLocal', 'bgLocalMeta', 'bgScope',
  'bgOverlay', 'bgToneOverlay', 'bgOverlayTone', 'bgBlur', 'bgFit', 'bgPos', 'bgGlass',
  'msgPreset', 'msgAiMode', 'msgAiColor', 'msgAiColor2', 'msgAiOpacity',
  'msgUserMode', 'msgUserColor', 'msgUserColor2', 'msgUserOpacity',
  'msgBlur', 'msgSaturate', 'msgRadius', 'msgBorder', 'msgShadow', 'msgSyncComposer',
  'phycat', 'phycatTheme', 'phycatCallout', 'phycatMark', 'phycatHeading', 'phycatWatermark',
  'fontPreset', 'customFont', 'monoPreset', 'customMono', 'fontScope',
  'fontSize', 'lineHeight', 'letterSpacing', 'loadWebFont', 'customFontUrl',
] as const;

export type ThemeKey = (typeof THEME_KEYS)[number];
export type ThemePatch = Partial<Pick<MuseConfig, ThemeKey>>;
export type ThemeTone = 'light' | 'dark';
export type MaterialId = 'minimal' | 'paper' | 'frosted' | 'crystal';

export interface SurfaceMaterial {
  id: MaterialId;
  label: string;
  desc: string;
  aiFrameless: boolean;
  aiOpacity: number;
  blur: number;
  saturate: number;
  border: MsgBorderStyle;
  shadow: MsgShadowStyle;
}

/**
 * 正交气泡材质：仅调节光学质感（无框 / 透明度 / 模糊 / 描边 / 阴影），
 * 保留当前主题的配色、背景、圆角、Phycat 与字体。
 */
export const SURFACE_MATERIALS: readonly SurfaceMaterial[] = [
  {
    id: 'minimal',
    label: '无框排版',
    desc: 'AI 去底融于背景，保留提问胶囊',
    aiFrameless: true,
    aiOpacity: 0,
    blur: 0,
    saturate: 100,
    border: 'subtle',
    shadow: 'none',
  },
  {
    id: 'paper',
    label: '温润实卡',
    desc: '高可读柔光卡片，保留当前配色',
    aiFrameless: false,
    aiOpacity: 88,
    blur: 8,
    saturate: 112,
    border: 'subtle',
    shadow: 'soft',
  },
  {
    id: 'frosted',
    label: '冰透磨砂',
    desc: '均衡半透毛玻璃，保留当前配色',
    aiFrameless: false,
    aiOpacity: 64,
    blur: 16,
    saturate: 140,
    border: 'subtle',
    shadow: 'soft',
  },
  {
    id: 'crystal',
    label: '液态晶透',
    desc: '强模糊镜面高光，保留当前配色',
    aiFrameless: false,
    aiOpacity: 42,
    blur: 24,
    saturate: 168,
    border: 'luminous',
    shadow: 'float',
  },
];

export interface ThemeBundle {
  id: string;
  label: string;
  description: string;
  light: ThemePatch;
  dark: ThemePatch;
}

export interface CustomTheme {
  id: string;
  label: string;
  createdAt: string;
  tone: ThemeTone;
  patch: ThemePatch;
}

export interface ThemeBackup {
  id: string;
  at: string;
  label: string;
  activeThemeId?: string;
  patch: ThemePatch;
}

export interface ThemePreview {
  tone: ThemeTone;
  aiFrameless: boolean;
  userRadius: number;
  background: string;
  accent: string;
  accent2: string;
  bubbleAi: string;
  bubbleUser: string;
  ink: string;
  muted: string;
}

const CUSTOM_KEY = 'muse-chat-beautify:themes:v1';
const BACKUP_KEY = 'muse-chat-beautify:theme-backups:v1';
const MAX_CUSTOM = 24;
const MAX_BACKUPS = 5;

const MATERIAL_IDS = new Set<string>(SURFACE_MATERIALS.map((item) => item.id));

/** 判定当前配置是否仍属于某套内置主题的配色骨架（忽略正交材质微调）。 */
const PALETTE_KEYS: readonly ThemeKey[] = [
  'bgMode', 'bgPreset', 'bgColor', 'bgImageUrl', 'bgHasLocal',
  'phycatTheme', 'fontPreset', 'monoPreset', 'msgUserMode', 'msgUserColor',
];

const ENUM_KEYS: Partial<Record<ThemeKey, readonly string[]>> = {
  bgMode: ['off', 'preset', 'color', 'image'],
  bgScope: ['chat', 'global'],
  bgOverlayTone: ['auto', 'light', 'dark'],
  bgFit: ['cover', 'contain', 'tile'],
  bgPos: ['center', 'top', 'bottom'],
  msgPreset: ['auto', 'frosted', 'crystal', 'tinted', 'paper', 'minimal', 'custom'],
  msgAiMode: ['auto', 'color', 'gradient', 'transparent'],
  msgUserMode: ['auto', 'color', 'gradient', 'native'],
  msgBorder: ['none', 'subtle', 'luminous'],
  msgShadow: ['none', 'soft', 'float'],
  phycatTheme: PHYCAT_THEMES.map((theme) => theme.id),
  fontPreset: FONT_PRESETS.map((font) => font.id),
  monoPreset: MONO_PRESETS.map((font) => font.id),
  fontScope: ['chat', 'global'],
};

const COLOR_KEYS = new Set<ThemeKey>(['bgColor', 'msgAiColor', 'msgAiColor2', 'msgUserColor', 'msgUserColor2']);

export function resolveEffectiveTone(mode: ThemeMode, pageDark: boolean): ThemeTone {
  if (mode === 'light') return 'light';
  if (mode === 'dark') return 'dark';
  return pageDark ? 'dark' : 'light';
}

export function resolveThemePatch(theme: ThemeBundle, tone: ThemeTone): ThemePatch {
  return tone === 'dark' ? theme.dark : theme.light;
}

export function getBuiltInTheme(id: string): ThemeBundle | undefined {
  return BUILT_IN_THEMES.find((theme) => theme.id === id);
}

/** 仅叠加正交表面材质，绝不覆盖当前主题的配色、背景、圆角与字体。 */
export function applyMaterialOverlay(cfg: MuseConfig, materialId: MaterialId): void {
  const mat = SURFACE_MATERIALS.find((item) => item.id === materialId);
  if (!mat) return;
  cfg.msgPreset = mat.id;
  if (mat.aiFrameless) {
    cfg.msgAiMode = 'transparent';
    cfg.msgAiOpacity = 0;
  } else {
    if (cfg.msgAiMode === 'transparent') {
      cfg.msgAiMode = cfg.bgMode === 'off' ? 'auto' : 'color';
    }
    cfg.msgAiOpacity = mat.aiOpacity;
  }
  cfg.msgBlur = mat.blur;
  cfg.msgSaturate = mat.saturate;
  cfg.msgBorder = mat.border;
  cfg.msgShadow = mat.shadow;
}

/** 从当前配置截取主题字段，作为自定义主题或切换备份的快照。 */
export function themePatch(cfg: MuseConfig): ThemePatch {
  const patch: Partial<Record<ThemeKey, unknown>> = {};
  for (const key of THEME_KEYS) patch[key] = cfg[key];
  return patch as ThemePatch;
}

/** 只覆盖补丁中存在的字段，避免旧备份把后来新增的配置项重置。 */
export function applyThemePatch(cfg: MuseConfig, patch: ThemePatch): void {
  const target = cfg as unknown as Record<ThemeKey, unknown>;
  const source = patch as unknown as Record<ThemeKey, unknown>;
  for (const key of THEME_KEYS) {
    if (key in source) target[key] = source[key];
  }
}

/** 应用内置双模主题并绑定 activeThemeId，支持在明暗切换时保留正交材质微调。 */
export function applyBuiltInTheme(
  cfg: MuseConfig,
  theme: ThemeBundle,
  tone: ThemeTone,
  preserveMaterial = false,
): void {
  const prevMaterial = preserveMaterial && MATERIAL_IDS.has(cfg.msgPreset)
    ? (cfg.msgPreset as MaterialId)
    : null;
  const targetPatch = resolveThemePatch(theme, tone);
  applyThemePatch(cfg, targetPatch);
  cfg.activeThemeId = theme.id;
  if (prevMaterial && targetPatch.msgPreset && prevMaterial !== targetPatch.msgPreset) {
    applyMaterialOverlay(cfg, prevMaterial);
  }
}

export function matchesTheme(cfg: MuseConfig, patch: ThemePatch): boolean {
  for (const key of THEME_KEYS) {
    if (!(key in patch)) continue;
    if (cfg[key] !== patch[key]) return false;
  }
  return true;
}

export function themePaletteMatches(cfg: MuseConfig, patch: ThemePatch): boolean {
  for (const key of PALETTE_KEYS) {
    if (!(key in patch)) continue;
    if (cfg[key] !== patch[key]) return false;
  }
  return true;
}

export function sameThemePatch(a: ThemePatch, b: ThemePatch): boolean {
  return THEME_KEYS.every((key) => a[key] === b[key]);
}

export function themeTone(patch: ThemePatch, fallback: ThemeTone = 'light'): ThemeTone {
  if (patch.bgMode === 'off') return fallback;
  if (patch.bgMode === 'preset') {
    const preset = BG_PRESETS.find((item) => item.id === patch.bgPreset);
    if (preset) return preset.tone;
  }
  if (patch.bgMode === 'color' && patch.bgColor) {
    return colorLuminance(patch.bgColor) < 0.45 ? 'dark' : 'light';
  }
  return colorLuminance(patch.msgAiColor) < 0.45 ? 'dark' : 'light';
}

function withAlpha(hex: string, opacity: number): string {
  const color = normalizeHex(hex, '#ffffff');
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${clamp(opacity, 0, 1).toFixed(3)})`;
}

function fallbackBackground(tone: ThemeTone): string {
  return tone === 'dark'
    ? 'linear-gradient(160deg, #16181f 0%, #20242e 100%)'
    : 'linear-gradient(160deg, #f8f9fc 0%, #eef1f7 100%)';
}

/** 用主题自身的真实字段生成预览，避免预览与实际应用效果脱节。 */
export function themePreview(patch: ThemePatch, fallbackTone: ThemeTone = 'light'): ThemePreview {
  const tone = themeTone(patch, fallbackTone);
  let background: string;
  if (patch.bgMode === 'preset') {
    background = BG_PRESETS.find((item) => item.id === patch.bgPreset)?.css ?? fallbackBackground(tone);
  } else if (patch.bgMode === 'color') {
    background = normalizeHex(patch.bgColor, tone === 'dark' ? '#14161a' : '#f6f3ec');
  } else if (patch.bgMode === 'image') {
    background = tone === 'dark'
      ? 'linear-gradient(135deg, #1b2130 0%, #2b2440 55%, #152235 100%)'
      : 'linear-gradient(135deg, #dce6ff 0%, #f2e6ff 55%, #dff4ff 100%)';
  } else {
    background = fallbackBackground(tone);
  }
  const phycat = PHYCAT_THEMES.find((theme) => theme.id === patch.phycatTheme) ?? PHYCAT_THEMES[0];
  const palette = tone === 'dark' ? phycat.dark : phycat.light;
  const ai = patch.bgMode === 'off' && patch.msgAiMode === 'auto'
    ? (tone === 'dark' ? '#262b38' : '#ffffff')
    : normalizeHex(patch.msgAiColor, tone === 'dark' ? '#24283b' : '#ffffff');
  const aiFrameless = patch.msgAiMode === 'transparent' || (patch.msgAiOpacity ?? 64) <= 0;
  const user = normalizeHex(patch.msgUserColor, '#4d6bfe');
  const user2 = normalizeHex(patch.msgUserColor2, '#8b5cf6');
  const userOpacity = (patch.msgUserOpacity ?? 22) / 100;
  return {
    tone,
    aiFrameless,
    userRadius: clamp(Math.round(patch.msgRadius ?? 16), 6, 26),
    background,
    accent: palette.primary,
    accent2: palette.secondary,
    bubbleAi: withAlpha(ai, aiFrameless ? 0 : (patch.msgAiOpacity ?? 64) / 100),
    bubbleUser: patch.msgUserMode === 'gradient'
      ? `linear-gradient(135deg, ${withAlpha(user, userOpacity)}, ${withAlpha(user2, userOpacity)})`
      : patch.msgUserMode === 'native'
        ? withAlpha('#8b93a7', 0.18)
        : withAlpha(user, userOpacity),
    ink: tone === 'dark' ? '#eef2ff' : '#202638',
    muted: tone === 'dark' ? 'rgba(238, 242, 255, 0.62)' : 'rgba(32, 38, 56, 0.58)',
  };
}

export function themeFontFamily(patch: ThemePatch): string {
  const family = patch.fontPreset === 'custom'
    ? patch.customFont
    : FONT_PRESETS.find((font) => font.id === patch.fontPreset)?.family;
  return formatFontFamily(family || '', 'sans-serif') || 'sans-serif';
}

function basePatch(overrides: ThemePatch): ThemePatch {
  return { ...themePatch(DEFAULTS), ...overrides };
}

export const BUILT_IN_THEMES: readonly ThemeBundle[] = [
  {
    id: 'default',
    label: '原版增强',
    description: '不覆盖背景与字体，随站点原生明暗自动适配气泡与毛玻璃增强。',
    light: basePatch({}),
    dark: basePatch({}),
  },
  {
    id: 'claude',
    label: 'Claude',
    description: '日间奶油暖纸 / 夜间暖炭暗黑，陶土橙强调、无框正文与思源宋体。',
    light: basePatch({
      bgMode: 'color', bgColor: '#faf9f5', bgScope: 'global', bgToneOverlay: 0, bgBlur: 0, bgGlass: true,
      msgPreset: 'minimal', msgAiMode: 'transparent', msgAiColor: '#fffdf9', msgAiColor2: '#f4f0e8',
      msgAiOpacity: 0, msgUserMode: 'color', msgUserColor: '#ece7dc', msgUserColor2: '#e4ded0',
      msgUserOpacity: 96, msgBlur: 0, msgSaturate: 100, msgRadius: 14, msgBorder: 'none', msgShadow: 'none',
      msgSyncComposer: true, phycatTheme: 'terracotta', fontPreset: 'noto-serif',
      fontSize: 15.5, lineHeight: 1.78, letterSpacing: 0.005,
    }),
    dark: basePatch({
      bgMode: 'color', bgColor: '#262624', bgScope: 'global', bgToneOverlay: 0, bgBlur: 0, bgGlass: true,
      msgPreset: 'minimal', msgAiMode: 'transparent', msgAiColor: '#2d2c29', msgAiColor2: '#353430',
      msgAiOpacity: 0, msgUserMode: 'color', msgUserColor: '#30302e', msgUserColor2: '#3a3936',
      msgUserOpacity: 100, msgBlur: 0, msgSaturate: 100, msgRadius: 14, msgBorder: 'subtle', msgShadow: 'none',
      msgSyncComposer: true, phycatTheme: 'terracotta', fontPreset: 'noto-serif',
      fontSize: 15.5, lineHeight: 1.78, letterSpacing: 0.005,
    }),
  },
  {
    id: 'gemini',
    label: 'Gemini',
    description: '日间柔白 / 夜间深炭画布，大圆角浅灰胶囊、Google 蓝强调与无框排版。',
    light: basePatch({
      bgMode: 'color', bgColor: '#faf9f9', bgScope: 'global', bgToneOverlay: 0, bgBlur: 0, bgGlass: true,
      msgPreset: 'minimal', msgAiMode: 'transparent', msgAiColor: '#ffffff', msgAiColor2: '#f4f6fa',
      msgAiOpacity: 0, msgUserMode: 'color', msgUserColor: '#f2f0f0', msgUserColor2: '#e9eef6',
      msgUserOpacity: 100, msgBlur: 0, msgSaturate: 100, msgRadius: 22, msgBorder: 'none', msgShadow: 'none',
      msgSyncComposer: true, phycatTheme: 'sky', fontPreset: 'noto-sans',
      fontSize: 15, lineHeight: 1.72,
    }),
    dark: basePatch({
      bgMode: 'color', bgColor: '#131314', bgScope: 'global', bgToneOverlay: 0, bgBlur: 0, bgGlass: true,
      msgPreset: 'minimal', msgAiMode: 'transparent', msgAiColor: '#1e1f20', msgAiColor2: '#252729',
      msgAiOpacity: 0, msgUserMode: 'color', msgUserColor: '#282a2c', msgUserColor2: '#303336',
      msgUserOpacity: 100, msgBlur: 0, msgSaturate: 100, msgRadius: 22, msgBorder: 'none', msgShadow: 'none',
      msgSyncComposer: true, phycatTheme: 'sky', fontPreset: 'noto-sans',
      fontSize: 15, lineHeight: 1.72,
    }),
  },
  {
    id: 'codex',
    label: 'Codex / ChatGPT',
    description: '日间纯白极简 / 夜间中性炭灰，单色墨灰强调与等宽代码排版。',
    light: basePatch({
      bgMode: 'color', bgColor: '#ffffff', bgScope: 'global', bgToneOverlay: 0, bgBlur: 0, bgGlass: true,
      msgPreset: 'minimal', msgAiMode: 'transparent', msgAiColor: '#ffffff', msgAiColor2: '#f9f9f9',
      msgAiOpacity: 0, msgUserMode: 'color', msgUserColor: '#f1f1f1', msgUserColor2: '#eaeaea',
      msgUserOpacity: 100, msgBlur: 0, msgSaturate: 100, msgRadius: 14, msgBorder: 'subtle', msgShadow: 'none',
      msgSyncComposer: true, phycatTheme: 'mono', fontPreset: 'pingfang', monoPreset: 'jetbrains',
      fontSize: 14.5, lineHeight: 1.68,
    }),
    dark: basePatch({
      bgMode: 'color', bgColor: '#212121', bgScope: 'global', bgToneOverlay: 0, bgBlur: 0, bgGlass: true,
      msgPreset: 'minimal', msgAiMode: 'transparent', msgAiColor: '#2a2a2a', msgAiColor2: '#303030',
      msgAiOpacity: 0, msgUserMode: 'color', msgUserColor: '#2f2f2f', msgUserColor2: '#383838',
      msgUserOpacity: 100, msgBlur: 0, msgSaturate: 100, msgRadius: 16, msgBorder: 'subtle', msgShadow: 'none',
      msgSyncComposer: true, phycatTheme: 'mono', fontPreset: 'pingfang', monoPreset: 'jetbrains',
      fontSize: 14.5, lineHeight: 1.68,
    }),
  },
  {
    id: 'aurora-glass',
    label: '极光液态玻璃',
    description: '极光晨雾 / 极夜星云双模渐变，搭配高模糊通透液态玻璃气泡。',
    light: basePatch({
      bgMode: 'preset', bgPreset: 'aurora-mist', bgOverlay: 32, bgBlur: 10, bgGlass: true,
      msgPreset: 'crystal', msgAiMode: 'color', msgAiColor: '#ffffff', msgAiColor2: '#eaf3ff',
      msgAiOpacity: 54, msgUserMode: 'gradient', msgUserColor: '#5b8cff', msgUserColor2: '#b47cff',
      msgUserOpacity: 30, msgBlur: 24, msgSaturate: 165, msgRadius: 20, msgBorder: 'luminous', msgShadow: 'float',
      phycatTheme: 'sky', fontPreset: 'pingfang', fontSize: 15, lineHeight: 1.75, letterSpacing: 0.005,
    }),
    dark: basePatch({
      bgMode: 'preset', bgPreset: 'midnight-nebula', bgOverlay: 42, bgBlur: 10, bgGlass: true,
      msgPreset: 'crystal', msgAiMode: 'color', msgAiColor: '#1b1d30', msgAiColor2: '#242742',
      msgAiOpacity: 58, msgUserMode: 'gradient', msgUserColor: '#60a5fa', msgUserColor2: '#c084fc',
      msgUserOpacity: 32, msgBlur: 24, msgSaturate: 155, msgRadius: 20, msgBorder: 'luminous', msgShadow: 'float',
      phycatTheme: 'sky', fontPreset: 'pingfang', fontSize: 15, lineHeight: 1.75, letterSpacing: 0.005,
    }),
  },
  {
    id: 'warm-paper',
    label: '书卷暖纸',
    description: '日间暖纸护眼 / 夜间暖墨夜读，配霞鹜文楷长文阅读排版。',
    light: basePatch({
      bgMode: 'preset', bgPreset: 'warm-paper', bgOverlay: 48, bgBlur: 0, bgGlass: true,
      msgPreset: 'paper', msgAiMode: 'color', msgAiColor: '#fffaf0', msgAiColor2: '#f7ecd8',
      msgAiOpacity: 82, msgUserMode: 'color', msgUserColor: '#c98a4b', msgUserColor2: '#b9783f',
      msgUserOpacity: 22, msgBlur: 8, msgSaturate: 108, msgRadius: 14, msgBorder: 'subtle', msgShadow: 'soft',
      phycatTheme: 'amber', fontPreset: 'lxgw-wenkai', fontSize: 16, lineHeight: 1.85, letterSpacing: 0.01,
    }),
    dark: basePatch({
      bgMode: 'color', bgColor: '#1c1916', bgScope: 'global', bgToneOverlay: 0, bgBlur: 0, bgGlass: true,
      msgPreset: 'paper', msgAiMode: 'color', msgAiColor: '#26221d', msgAiColor2: '#2e2923',
      msgAiOpacity: 88, msgUserMode: 'color', msgUserColor: '#c98a4b', msgUserColor2: '#b9783f',
      msgUserOpacity: 24, msgBlur: 8, msgSaturate: 108, msgRadius: 14, msgBorder: 'subtle', msgShadow: 'soft',
      phycatTheme: 'amber', fontPreset: 'lxgw-wenkai', fontSize: 16, lineHeight: 1.85, letterSpacing: 0.01,
    }),
  },
  {
    id: 'catppuccin',
    label: 'Catppuccin',
    description: '日间 Latte 薰衣草浅色 / 夜间 Mocha 柔和深紫，自动随明暗切换。',
    light: basePatch({
      bgMode: 'color', bgColor: '#eff1f5', bgScope: 'global', bgToneOverlay: 0, bgBlur: 0, bgGlass: true,
      msgPreset: 'frosted', msgAiMode: 'color', msgAiColor: '#ffffff', msgAiColor2: '#e6e9ef',
      msgAiOpacity: 82, msgUserMode: 'color', msgUserColor: '#7287fd', msgUserColor2: '#8839ef',
      msgUserOpacity: 18, msgBlur: 16, msgSaturate: 130, msgRadius: 16, msgBorder: 'subtle', msgShadow: 'soft',
      phycatTheme: 'prune', fontPreset: 'noto-sans', monoPreset: 'jetbrains', fontSize: 15, lineHeight: 1.72,
    }),
    dark: basePatch({
      bgMode: 'preset', bgPreset: 'midnight-nebula', bgOverlay: 56, bgBlur: 6, bgGlass: true,
      msgPreset: 'frosted', msgAiMode: 'color', msgAiColor: '#313244', msgAiColor2: '#45475a',
      msgAiOpacity: 78, msgUserMode: 'color', msgUserColor: '#cba6f7', msgUserColor2: '#b4befe',
      msgUserOpacity: 26, msgBlur: 18, msgSaturate: 130, msgRadius: 16, msgBorder: 'subtle', msgShadow: 'soft',
      phycatTheme: 'prune', fontPreset: 'noto-sans', monoPreset: 'jetbrains', fontSize: 15, lineHeight: 1.72,
    }),
  },
  {
    id: 'tokyo-night',
    label: 'Tokyo Night',
    description: '日间冷灰蓝 Day / 夜间深海蓝紫 Night，代码与长文都清晰耐看。',
    light: basePatch({
      bgMode: 'color', bgColor: '#e1e2e7', bgScope: 'global', bgToneOverlay: 0, bgBlur: 0, bgGlass: true,
      msgPreset: 'frosted', msgAiMode: 'color', msgAiColor: '#f5f6f9', msgAiColor2: '#ebedf2',
      msgAiOpacity: 86, msgUserMode: 'color', msgUserColor: '#2e7de9', msgUserColor2: '#7847bd',
      msgUserOpacity: 18, msgBlur: 16, msgSaturate: 130, msgRadius: 16, msgBorder: 'subtle', msgShadow: 'soft',
      phycatTheme: 'sky', fontPreset: 'noto-sans', monoPreset: 'jetbrains', fontSize: 15, lineHeight: 1.72,
    }),
    dark: basePatch({
      bgMode: 'preset', bgPreset: 'deep-ocean', bgOverlay: 54, bgBlur: 8, bgGlass: true,
      msgPreset: 'crystal', msgAiMode: 'color', msgAiColor: '#24283b', msgAiColor2: '#1f2335',
      msgAiOpacity: 78, msgUserMode: 'color', msgUserColor: '#7aa2f7', msgUserColor2: '#bb9af7',
      msgUserOpacity: 26, msgBlur: 20, msgSaturate: 140, msgRadius: 16, msgBorder: 'luminous', msgShadow: 'float',
      phycatTheme: 'sky', fontPreset: 'noto-sans', monoPreset: 'jetbrains', fontSize: 15, lineHeight: 1.72,
    }),
  },
  {
    id: 'forest-minimal',
    label: '森语极简',
    description: '日间青瓷薄雾 / 夜间森林墨绿，克制安静的自然绿调。',
    light: basePatch({
      bgMode: 'preset', bgPreset: 'celadon-breeze', bgOverlay: 50, bgBlur: 0, bgGlass: true,
      msgPreset: 'paper', msgAiMode: 'color', msgAiColor: '#ffffff', msgAiColor2: '#f3faf7',
      msgAiOpacity: 68, msgUserMode: 'color', msgUserColor: '#10b981', msgUserColor2: '#14b8a6',
      msgUserOpacity: 18, msgBlur: 12, msgSaturate: 120, msgRadius: 12, msgBorder: 'none', msgShadow: 'none',
      phycatTheme: 'forest',
    }),
    dark: basePatch({
      bgMode: 'preset', bgPreset: 'forest-ink', bgOverlay: 48, bgBlur: 0, bgGlass: true,
      msgPreset: 'paper', msgAiMode: 'color', msgAiColor: '#132620', msgAiColor2: '#19322a',
      msgAiOpacity: 72, msgUserMode: 'color', msgUserColor: '#34d399', msgUserColor2: '#2dd4bf',
      msgUserOpacity: 22, msgBlur: 12, msgSaturate: 120, msgRadius: 12, msgBorder: 'subtle', msgShadow: 'none',
      phycatTheme: 'forest',
    }),
  },
];

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function sanitizeNumber(key: ThemeKey, value: number): number {
  switch (key) {
    case 'bgOverlay':
    case 'bgToneOverlay': return clamp(Math.round(value), 0, 90);
    case 'bgBlur': return clamp(Math.round(value), 0, 24);
    case 'msgAiOpacity': return clamp(Math.round(value), 0, 100);
    case 'msgUserOpacity': return clamp(Math.round(value), 10, 100);
    case 'msgBlur': return clamp(Math.round(value), 0, 32);
    case 'msgSaturate': return clamp(Math.round(value), 100, 200);
    case 'msgRadius': return clamp(Math.round(value), 6, 26);
    case 'fontSize': return value < 13 ? 0 : clamp(value, 13, 20);
    case 'lineHeight': return value < 1.4 ? 0 : clamp(Number(value.toFixed(2)), 1.4, 2.1);
    case 'letterSpacing': return clamp(Number(value.toFixed(2)), 0, 0.08);
    default: return value;
  }
}

/** 校验本地存储中的主题补丁，损坏或旧版本数据只保留仍可用的字段。 */
export function sanitizeThemePatch(raw: unknown): ThemePatch | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;
  const patch: Partial<Record<ThemeKey, unknown>> = {};
  let valid = 0;
  for (const key of THEME_KEYS) {
    if (!(key in source)) continue;
    const value = source[key];
    const fallback = DEFAULTS[key];
    if (typeof fallback === 'boolean') {
      if (typeof value === 'boolean') { patch[key] = value; valid++; }
      continue;
    }
    if (typeof fallback === 'number') {
      if (typeof value === 'number' && Number.isFinite(value)) {
        patch[key] = sanitizeNumber(key, value);
        valid++;
      }
      continue;
    }
    if (typeof value !== 'string' || value.length > 2048) continue;
    if (COLOR_KEYS.has(key)) {
      patch[key] = normalizeHex(value, String(fallback));
      valid++;
      continue;
    }
    if (key === 'bgPreset') {
      if (BG_PRESETS.some((preset) => preset.id === value)) { patch[key] = value; valid++; }
      continue;
    }
    const allowed = ENUM_KEYS[key];
    if (allowed) {
      if (allowed.includes(value)) { patch[key] = value; valid++; }
      continue;
    }
    patch[key] = value;
    valid++;
  }
  return valid ? patch as ThemePatch : null;
}

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 忽略隐私模式或配额错误，主题仍可在当前会话内使用。
  }
}

export function loadCustomThemes(): CustomTheme[] {
  const parsed = readJson(CUSTOM_KEY);
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const list: CustomTheme[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const patch = sanitizeThemePatch(record.patch);
    const label = typeof record.label === 'string' ? record.label.trim().slice(0, 24) : '';
    if (!patch || !label) continue;
    const id = typeof record.id === 'string' && record.id && !seen.has(record.id) ? record.id : uid('custom');
    seen.add(id);
    list.push({
      id,
      label,
      createdAt: typeof record.createdAt === 'string' ? record.createdAt : new Date().toISOString(),
      tone: themeTone(patch),
      patch,
    });
    if (list.length >= MAX_CUSTOM) break;
  }
  return list;
}

export function saveCustomThemes(list: CustomTheme[]): void {
  writeJson(CUSTOM_KEY, list.slice(0, MAX_CUSTOM));
}

export function addCustomTheme(label: string, cfg: MuseConfig): CustomTheme {
  const theme: CustomTheme = {
    id: uid('custom'),
    label: label.trim().slice(0, 24),
    createdAt: new Date().toISOString(),
    tone: themeTone(themePatch(cfg)),
    patch: themePatch(cfg),
  };
  saveCustomThemes([theme, ...loadCustomThemes().filter((item) => item.id !== theme.id)]);
  return theme;
}

export function removeCustomTheme(id: string): void {
  saveCustomThemes(loadCustomThemes().filter((item) => item.id !== id));
}

export function loadThemeBackups(): ThemeBackup[] {
  const parsed = readJson(BACKUP_KEY);
  if (!Array.isArray(parsed)) return [];
  const list: ThemeBackup[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const patch = sanitizeThemePatch(record.patch);
    if (!patch) continue;
    list.push({
      id: typeof record.id === 'string' && record.id ? record.id : uid('backup'),
      at: typeof record.at === 'string' ? record.at : new Date().toISOString(),
      label: typeof record.label === 'string' && record.label ? record.label.slice(0, 32) : '切换前外观',
      activeThemeId: typeof record.activeThemeId === 'string' ? record.activeThemeId.slice(0, 64) : undefined,
      patch,
    });
    if (list.length >= MAX_BACKUPS) break;
  }
  return list;
}

export function saveThemeBackups(list: ThemeBackup[]): void {
  writeJson(BACKUP_KEY, list.slice(0, MAX_BACKUPS));
}

/** 切换主题前调用；连续点击同一状态不会重复占用备份栈。 */
export function pushThemeBackup(cfg: MuseConfig, label = '切换前外观'): ThemeBackup {
  const patch = themePatch(cfg);
  const list = loadThemeBackups();
  if (list[0] && sameThemePatch(list[0].patch, patch)) return list[0];
  const backup: ThemeBackup = {
    id: uid('backup'),
    at: new Date().toISOString(),
    label: label.trim().slice(0, 32) || '切换前外观',
    activeThemeId: cfg.activeThemeId || undefined,
    patch,
  };
  saveThemeBackups([backup, ...list]);
  return backup;
}

export function popThemeBackup(): ThemeBackup | undefined {
  const list = loadThemeBackups();
  const [backup, ...rest] = list;
  if (!backup) return undefined;
  saveThemeBackups(rest);
  return backup;
}

/**
 * 响应站点/系统明暗变化：若当前绑定了内置双模主题且配色骨架未被手动改离，
 * 自动切换到目标极性，同时保留用户在 Tab 2 选择的正交气泡质感。
 */
export function syncActiveThemeForTone(cfg: MuseConfig, pageDark: boolean): boolean {
  if (!cfg.activeThemeId) return false;
  const theme = getBuiltInTheme(cfg.activeThemeId);
  if (!theme) {
    cfg.activeThemeId = '';
    return false;
  }
  if (theme.id === 'default') {
    if (!themePaletteMatches(cfg, theme.light)) {
      cfg.activeThemeId = '';
    }
    return false;
  }
  const matchesLight = themePaletteMatches(cfg, theme.light);
  const matchesDark = themePaletteMatches(cfg, theme.dark);
  if (!matchesLight && !matchesDark) {
    cfg.activeThemeId = '';
    return false;
  }
  const targetTone = resolveEffectiveTone(cfg.themeMode, pageDark);
  const targetPatch = resolveThemePatch(theme, targetTone);
  if (themePaletteMatches(cfg, targetPatch)) return false;
  applyBuiltInTheme(cfg, theme, targetTone, true);
  return true;
}

export function findActiveTheme(
  cfg: MuseConfig,
  custom: readonly CustomTheme[] = loadCustomThemes(),
  tone: ThemeTone = 'light',
): string | null {
  if (cfg.activeThemeId) {
    const bound = getBuiltInTheme(cfg.activeThemeId);
    if (bound && (themePaletteMatches(cfg, bound.light) || themePaletteMatches(cfg, bound.dark))) {
      return bound.id;
    }
  }
  for (const theme of BUILT_IN_THEMES) {
    if (matchesTheme(cfg, resolveThemePatch(theme, tone))) return theme.id;
    if (matchesTheme(cfg, resolveThemePatch(theme, tone === 'dark' ? 'light' : 'dark'))) return theme.id;
  }
  for (const theme of custom) {
    if (matchesTheme(cfg, theme.patch)) return theme.id;
  }
  return null;
}

export function activeThemeLabel(
  cfg: MuseConfig,
  custom: readonly CustomTheme[] = loadCustomThemes(),
  tone: ThemeTone = 'light',
): string {
  const id = findActiveTheme(cfg, custom, tone);
  return BUILT_IN_THEMES.find((theme) => theme.id === id)?.label
    ?? custom.find((theme) => theme.id === id)?.label
    ?? '自定义搭配';
}
