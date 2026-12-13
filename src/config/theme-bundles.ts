import { clamp, colorLuminance, formatFontFamily, normalizeHex } from '../core/utils';
import type { MuseConfig } from '../types/config';
import { DEFAULTS } from './defaults';
import { BG_PRESETS, FONT_PRESETS, MONO_PRESETS, PHYCAT_THEMES } from './presets';

/**
 * 主题预设包只联动“外观”字段，不改动聊天列宽、Timeline 等布局偏好。
 * 顺序即设置面板中的展示顺序。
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

export interface ThemeBundle {
  id: string;
  label: string;
  description: string;
  tone: ThemeTone;
  patch: ThemePatch;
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

export function matchesTheme(cfg: MuseConfig, patch: ThemePatch): boolean {
  for (const key of THEME_KEYS) {
    if (!(key in patch)) continue;
    if (cfg[key] !== patch[key]) return false;
  }
  return true;
}

export function sameThemePatch(a: ThemePatch, b: ThemePatch): boolean {
  return THEME_KEYS.every((key) => a[key] === b[key]);
}

export function themeTone(patch: ThemePatch): ThemeTone {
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
    ? 'linear-gradient(160deg, #14161a 0%, #1c2028 100%)'
    : 'linear-gradient(160deg, #f8f9fc 0%, #eef1f7 100%)';
}

/** 用主题自身的真实字段生成预览，避免预览与实际应用效果脱节。 */
export function themePreview(patch: ThemePatch): ThemePreview {
  const tone = themeTone(patch);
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
  const ai = normalizeHex(patch.msgAiColor, tone === 'dark' ? '#24283b' : '#ffffff');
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
    description: '不覆盖背景与字体，保留现有的气泡与毛玻璃增强。',
    tone: 'light',
    patch: basePatch({}),
  },
  {
    id: 'claude-warm',
    label: 'Claude 暖纸',
    description: '奶油纸色、陶土橙强调、无框正文与思源宋体，还原 Claude 阅读感。',
    tone: 'light',
    patch: basePatch({
      bgMode: 'color', bgColor: '#faf9f5', bgScope: 'global', bgToneOverlay: 0, bgBlur: 0, bgGlass: true,
      msgPreset: 'minimal', msgAiMode: 'transparent', msgAiColor: '#faf9f5', msgAiColor2: '#f3f0e8',
      msgAiOpacity: 0, msgUserMode: 'color', msgUserColor: '#ece7dc', msgUserColor2: '#e4ded0',
      msgUserOpacity: 96, msgBlur: 0, msgSaturate: 100, msgRadius: 14, msgBorder: 'none', msgShadow: 'none',
      msgSyncComposer: true, phycatTheme: 'terracotta', fontPreset: 'noto-serif',
      fontSize: 15.5, lineHeight: 1.78, letterSpacing: 0.005,
    }),
  },
  {
    id: 'gemini-light',
    label: 'Gemini 晴白',
    description: '柔白画布、大圆角浅灰胶囊、Google 蓝强调与无框排版，还原 Gemini 质感。',
    tone: 'light',
    patch: basePatch({
      bgMode: 'color', bgColor: '#faf9f9', bgScope: 'global', bgToneOverlay: 0, bgBlur: 0, bgGlass: true,
      msgPreset: 'minimal', msgAiMode: 'transparent', msgAiColor: '#faf9f9', msgAiColor2: '#f2f0f0',
      msgAiOpacity: 0, msgUserMode: 'color', msgUserColor: '#f2f0f0', msgUserColor2: '#e9eef6',
      msgUserOpacity: 100, msgBlur: 0, msgSaturate: 100, msgRadius: 22, msgBorder: 'none', msgShadow: 'none',
      msgSyncComposer: true, phycatTheme: 'sky', fontPreset: 'noto-sans',
      fontSize: 15, lineHeight: 1.72,
    }),
  },
  {
    id: 'codex-light',
    label: 'Codex 极简',
    description: '纯白画布、浅灰胶囊、极简墨灰单色强调与等宽代码，还原 Codex 桌面端。',
    tone: 'light',
    patch: basePatch({
      bgMode: 'color', bgColor: '#ffffff', bgScope: 'global', bgToneOverlay: 0, bgBlur: 0, bgGlass: true,
      msgPreset: 'minimal', msgAiMode: 'transparent', msgAiColor: '#ffffff', msgAiColor2: '#fafafa',
      msgAiOpacity: 0, msgUserMode: 'color', msgUserColor: '#f1f1f1', msgUserColor2: '#eaeaea',
      msgUserOpacity: 100, msgBlur: 0, msgSaturate: 100, msgRadius: 14, msgBorder: 'subtle', msgShadow: 'none',
      msgSyncComposer: true, phycatTheme: 'mono', fontPreset: 'pingfang', monoPreset: 'jetbrains',
      fontSize: 14.5, lineHeight: 1.68,
    }),
  },
  {
    id: 'chatgpt-dark',
    label: 'ChatGPT 暗夜',
    description: '中性炭灰画布、深灰胶囊、无框正文与单色强调，还原 ChatGPT / Codex 深色模式。',
    tone: 'dark',
    patch: basePatch({
      bgMode: 'color', bgColor: '#212121', bgScope: 'global', bgToneOverlay: 0, bgBlur: 0, bgGlass: true,
      msgPreset: 'minimal', msgAiMode: 'transparent', msgAiColor: '#212121', msgAiColor2: '#2a2a2a',
      msgAiOpacity: 0, msgUserMode: 'color', msgUserColor: '#2f2f2f', msgUserColor2: '#383838',
      msgUserOpacity: 100, msgBlur: 0, msgSaturate: 100, msgRadius: 16, msgBorder: 'subtle', msgShadow: 'none',
      msgSyncComposer: true, phycatTheme: 'mono', fontPreset: 'pingfang', monoPreset: 'jetbrains',
      fontSize: 14.5, lineHeight: 1.68,
    }),
  },
  {
    id: 'aurora-glass',
    label: '极光液态玻璃',
    description: '极光渐变、高模糊玻璃气泡，通透轻盈。',
    tone: 'light',
    patch: basePatch({
      bgMode: 'preset', bgPreset: 'aurora-mist', bgOverlay: 32, bgBlur: 10, bgGlass: true,
      msgPreset: 'crystal', msgAiMode: 'color', msgAiColor: '#ffffff', msgAiColor2: '#eaf3ff',
      msgAiOpacity: 54, msgUserMode: 'gradient', msgUserColor: '#5b8cff', msgUserColor2: '#b47cff',
      msgUserOpacity: 30, msgBlur: 24, msgSaturate: 165, msgRadius: 20, msgBorder: 'luminous', msgShadow: 'float',
      phycatTheme: 'sky', fontPreset: 'pingfang', fontSize: 15, lineHeight: 1.75, letterSpacing: 0.005,
    }),
  },
  {
    id: 'warm-paper',
    label: '书卷暖纸',
    description: '暖纸底色与文楷长文排版，适合阅读笔记。',
    tone: 'light',
    patch: basePatch({
      bgMode: 'preset', bgPreset: 'warm-paper', bgOverlay: 48, bgBlur: 0, bgGlass: true,
      msgPreset: 'paper', msgAiMode: 'color', msgAiColor: '#fffaf0', msgAiColor2: '#f7ecd8',
      msgAiOpacity: 82, msgUserMode: 'color', msgUserColor: '#c98a4b', msgUserColor2: '#b9783f',
      msgUserOpacity: 22, msgBlur: 8, msgSaturate: 108, msgRadius: 14, msgBorder: 'subtle', msgShadow: 'soft',
      phycatTheme: 'amber', fontPreset: 'lxgw-wenkai', fontSize: 16, lineHeight: 1.85, letterSpacing: 0.01,
    }),
  },
  {
    id: 'catppuccin-mocha',
    label: 'Catppuccin Mocha',
    description: '深紫底色与低对比气泡，柔和耐看。',
    tone: 'dark',
    patch: basePatch({
      bgMode: 'preset', bgPreset: 'midnight-nebula', bgOverlay: 56, bgBlur: 6, bgGlass: true,
      msgPreset: 'frosted', msgAiMode: 'color', msgAiColor: '#313244', msgAiColor2: '#45475a',
      msgAiOpacity: 78, msgUserMode: 'color', msgUserColor: '#cba6f7', msgUserColor2: '#b4befe',
      msgUserOpacity: 26, msgBlur: 18, msgSaturate: 130, msgRadius: 16, msgBorder: 'subtle', msgShadow: 'soft',
      phycatTheme: 'prune', fontPreset: 'noto-sans', monoPreset: 'jetbrains', fontSize: 15, lineHeight: 1.72,
    }),
  },
  {
    id: 'catppuccin-latte',
    label: 'Catppuccin Latte',
    description: '浅色薰衣草配色，干净柔和。',
    tone: 'light',
    patch: basePatch({
      bgMode: 'preset', bgPreset: 'aurora-mist', bgOverlay: 44, bgBlur: 8, bgGlass: true,
      msgPreset: 'frosted', msgAiMode: 'color', msgAiColor: '#ffffff', msgAiColor2: '#eff1f5',
      msgAiOpacity: 70, msgUserMode: 'color', msgUserColor: '#7287fd', msgUserColor2: '#8839ef',
      msgUserOpacity: 20, msgBlur: 18, msgSaturate: 135, msgRadius: 16, msgBorder: 'subtle', msgShadow: 'soft',
      phycatTheme: 'prune', fontPreset: 'noto-sans', monoPreset: 'jetbrains', fontSize: 15, lineHeight: 1.72,
    }),
  },
  {
    id: 'tokyo-night',
    label: 'Tokyo Night',
    description: '深蓝夜色与蓝紫强调色，代码与长文都清晰。',
    tone: 'dark',
    patch: basePatch({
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
    description: '青瓷背景与无边框气泡，克制安静。',
    tone: 'light',
    patch: basePatch({
      bgMode: 'preset', bgPreset: 'celadon-breeze', bgOverlay: 50, bgBlur: 0, bgGlass: true,
      msgPreset: 'minimal', msgAiMode: 'color', msgAiColor: '#ffffff', msgAiColor2: '#f3faf7',
      msgAiOpacity: 62, msgUserMode: 'color', msgUserColor: '#10b981', msgUserColor2: '#14b8a6',
      msgUserOpacity: 18, msgBlur: 12, msgSaturate: 120, msgRadius: 12, msgBorder: 'none', msgShadow: 'none',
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

export function findActiveTheme(cfg: MuseConfig, custom: readonly CustomTheme[] = loadCustomThemes()): string | null {
  for (const theme of BUILT_IN_THEMES) {
    if (matchesTheme(cfg, theme.patch)) return theme.id;
  }
  for (const theme of custom) {
    if (matchesTheme(cfg, theme.patch)) return theme.id;
  }
  return null;
}

export function activeThemeLabel(cfg: MuseConfig, custom: readonly CustomTheme[] = loadCustomThemes()): string {
  const id = findActiveTheme(cfg, custom);
  return BUILT_IN_THEMES.find((theme) => theme.id === id)?.label
    ?? custom.find((theme) => theme.id === id)?.label
    ?? '自定义搭配';
}
