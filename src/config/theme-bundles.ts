import { readJson, writeJson } from '../core/storage';
import { clamp, colorLuminance, formatFontFamily, hexToRgb, normalizeHex } from '../core/utils';
import type { CodeThemeId, MsgBorderStyle, MsgShadowStyle, MuseConfig, ThemeMode } from '../types/config';
import { DEFAULTS, MAX_CUSTOM_CSS, sanitizeConfigPatch } from './defaults';
import { BG_PRESETS, FONT_PRESETS, getPhycatTheme } from './presets';

export const THEME_GROUPS = {
  bg: ['bgMode', 'bgPreset', 'bgColor', 'bgImageUrl', 'bgHasLocal', 'bgLocalMeta', 'bgScope',
    'bgOverlay', 'bgToneOverlay', 'bgOverlayTone', 'bgBlur', 'bgFit', 'bgPos', 'bgGlass'],
  msg: ['msgPreset', 'msgAiMode', 'msgAiColor', 'msgAiColor2', 'msgAiOpacity',
    'msgUserMode', 'msgUserColor', 'msgUserColor2', 'msgUserOpacity',
    'msgBlur', 'msgSaturate', 'msgRadius', 'msgBorder', 'msgShadow', 'msgSyncComposer'],
  phy: ['phycat', 'phycatTheme', 'phycatCallout', 'phycatMark', 'phycatHeading', 'phycatWatermark'],
  font: ['fontPreset', 'customFont', 'monoPreset', 'customMono', 'fontScope',
    'fontSize', 'lineHeight', 'letterSpacing', 'loadWebFont', 'customFontUrl'],
} as const satisfies Record<string, readonly (keyof MuseConfig)[]>;
export const THEME_KEYS = ['bubbles', 'polish', ...Object.values(THEME_GROUPS).flat()] as const;
export type ThemeKey = (typeof THEME_KEYS)[number];
export type ThemePatch = Partial<Pick<MuseConfig, ThemeKey>>;
export type ThemeTone = 'light' | 'dark';
export type MaterialId = 'minimal' | 'paper' | 'frosted' | 'crystal';

export interface SurfaceMaterial {
  id: MaterialId; label: string; desc: string;
  aiFrameless: boolean; aiOpacity: number; blur: number; saturate: number;
  border: MsgBorderStyle; shadow: MsgShadowStyle;
}
const material = (id: MaterialId, label: string, desc: string, aiOpacity: number, blur: number, saturate: number,
  border: MsgBorderStyle = 'subtle', shadow: MsgShadowStyle = 'soft'): SurfaceMaterial =>
  ({ id, label, desc, aiFrameless: id === 'minimal', aiOpacity, blur, saturate, border, shadow });
export const SURFACE_MATERIALS: readonly SurfaceMaterial[] = [
  material('minimal', '无框排版', 'AI 无底，提问保留胶囊', 0, 0, 100, 'subtle', 'none'),
  material('paper', '温润实卡', '柔光实色卡片', 88, 8, 112),
  material('frosted', '冰透磨砂', '半透毛玻璃', 64, 16, 140),
  material('crystal', '液态晶透', '强模糊与镜面高光', 42, 24, 168, 'luminous', 'float'),
];

export interface ThemeBundle { id: string; label: string; description: string; light: ThemePatch; dark: ThemePatch }
export interface CustomTheme { id: string; label: string; createdAt: string; light?: ThemePatch; dark?: ThemePatch; fallbackThemeId?: string }
export type ThemeEntry = ThemeBundle | CustomTheme;
export const isCustomTheme = (theme: ThemeEntry): theme is CustomTheme => 'createdAt' in theme;
export interface ThemeBackup {
  id: string; at: string; label: string; activeThemeId?: string; codeTheme?: CodeThemeId; patch: ThemePatch;
  /** 仅导入前备份会附带本机自定义 CSS，用于恢复被导入内容覆盖的样式。 */
  customCss?: string; customCssEnabled?: boolean; customCssLive?: boolean;
}
export interface ThemeBackupOptions { includeCss?: boolean }
export interface ThemePreview {
  tone: ThemeTone; aiFrameless: boolean; userRadius: number; background: string;
  accent: string; accent2: string; bubbleAi: string; bubbleUser: string; ink: string; muted: string;
}

const CUSTOM_KEY = 'muse-chat-beautify:themes:v1', BACKUP_KEY = 'muse-chat-beautify:theme-backups:v1';
const MAX_CUSTOM = 24, MAX_BACKUPS = 5;
const MATERIAL_IDS = new Set<string>(SURFACE_MATERIALS.map((m) => m.id));
const MATERIAL_KEYS = ['msgPreset', 'msgAiMode', 'msgAiOpacity', 'msgBlur', 'msgSaturate', 'msgBorder', 'msgShadow'] as const;
const MATERIAL_KEY_SET = new Set<ThemeKey>(MATERIAL_KEYS);
const PALETTE_KEYS: readonly ThemeKey[] = ['bgMode', 'bgPreset', 'bgColor', 'bgImageUrl', 'bgHasLocal', 'phycatTheme', 'fontPreset', 'monoPreset', 'msgAiColor', 'msgUserMode', 'msgUserColor'];

export const resolveEffectiveTone = (mode: ThemeMode, pageDark: boolean): ThemeTone => mode === 'light' ? 'light' : mode === 'dark' ? 'dark' : (pageDark ? 'dark' : 'light');
export function resolveThemePatch(theme: ThemeEntry, tone: ThemeTone): ThemePatch {
  return isCustomTheme(theme) ? resolveCustomThemePatch(theme, tone) : theme[tone];
}
export const getBuiltInTheme = (id: string): ThemeBundle | undefined => BUILT_IN_THEMES.find((t) => t.id === id);

export function applyMaterialOverlay(cfg: MuseConfig, materialId: MaterialId): void {
  const mat = SURFACE_MATERIALS.find((m) => m.id === materialId);
  if (!mat) return;
  cfg.msgPreset = mat.id;
  cfg.msgAiOpacity = mat.aiOpacity;
  if (mat.aiFrameless) cfg.msgAiMode = 'transparent';
  else if (cfg.msgAiMode === 'transparent') cfg.msgAiMode = cfg.bgMode === 'off' ? 'auto' : 'color';
  cfg.msgBlur = mat.blur; cfg.msgSaturate = mat.saturate; cfg.msgBorder = mat.border; cfg.msgShadow = mat.shadow;
}

export function themePatch(cfg: MuseConfig): ThemePatch {
  const patch: Partial<Record<ThemeKey, unknown>> = {};
  for (const k of THEME_KEYS) patch[k] = cfg[k];
  return patch as ThemePatch;
}
export function applyThemePatch(cfg: MuseConfig, patch: ThemePatch): void {
  const dst = cfg as unknown as Record<ThemeKey, unknown>, src = patch as unknown as Record<ThemeKey, unknown>;
  for (const k of THEME_KEYS) if (k in src) dst[k] = src[k];
}
const keptMaterial = (cfg: MuseConfig, theme: ThemeEntry, tone: ThemeTone): MaterialId | null => {
  const other = resolveThemePatch(theme, tone === 'dark' ? 'light' : 'dark');
  return MATERIAL_IDS.has(cfg.msgPreset) && !matchesTheme(cfg, other, MATERIAL_KEYS) ? cfg.msgPreset as MaterialId : null;
};
export function applyThemeEntry(cfg: MuseConfig, theme: ThemeEntry, tone: ThemeTone, preserveMaterial = false): void {
  const prevMat = preserveMaterial ? keptMaterial(cfg, theme, tone) : null;
  applyThemePatch(cfg, resolveThemePatch(theme, tone));
  cfg.activeThemeId = theme.id;
  if (prevMat) applyMaterialOverlay(cfg, prevMat);
}
export function applyBuiltInTheme(cfg: MuseConfig, theme: ThemeBundle, tone: ThemeTone, preserveMaterial = false): void {
  applyThemeEntry(cfg, theme, tone, preserveMaterial);
}
export function applyCustomTheme(cfg: MuseConfig, theme: CustomTheme, tone: ThemeTone, preserveMaterial = false): void {
  applyThemeEntry(cfg, theme, tone, preserveMaterial);
}
export function applyCustomThemeTone(cfg: MuseConfig, theme: CustomTheme, tone: ThemeTone): boolean {
  // 两槽都已补成 fallback 全量 patch；只迁移两槽确实不同且用户尚未覆盖的键。
  const target = resolveCustomThemePatch(theme, tone), other = resolveCustomThemePatch(theme, tone === 'dark' ? 'light' : 'dark');
  const keep = keptMaterial(cfg, theme, tone), patch: Partial<Record<ThemeKey, unknown>> = {};
  for (const k of THEME_KEYS) {
    if (target[k] !== other[k] && cfg[k] === other[k] && !(keep && MATERIAL_KEY_SET.has(k))) patch[k] = target[k];
  }
  cfg.activeThemeId = theme.id;
  if (!Object.keys(patch).length) return false;
  applyThemePatch(cfg, patch as ThemePatch);
  return true;
}
export const matchesTheme = (cfg: MuseConfig, patch: ThemePatch, keys: readonly ThemeKey[] = THEME_KEYS): boolean => keys.every((k) => !(k in patch) || cfg[k] === patch[k]);
export const themePaletteMatches = (cfg: MuseConfig, patch: ThemePatch): boolean => matchesTheme(cfg, patch, PALETTE_KEYS);
// 自定义槽位可能是部分 patch；至少命中一个调色板键才算绑定，避免把缺失键当通配。
const paletteBound = (cfg: MuseConfig, patch: ThemePatch): boolean => {
  let matched = false;
  for (const k of PALETTE_KEYS) {
    if (!(k in patch)) continue;
    if (cfg[k] !== patch[k]) return false;
    matched = true;
  }
  return matched;
};
/** tone 传入当前有效明暗时只校验该侧槽位（含 fallback），避免另一侧 fallback 与当前外观相同导致误绑定。 */
export const themeIsBound = (cfg: MuseConfig, theme: ThemeEntry, tone?: ThemeTone): boolean => {
  if (tone) return isCustomTheme(theme)
    ? paletteBound(cfg, resolveCustomThemePatch(theme, tone))
    : themePaletteMatches(cfg, theme[tone]);
  if (isCustomTheme(theme)) {
    return paletteBound(cfg, resolveCustomThemePatch(theme, 'light')) || paletteBound(cfg, resolveCustomThemePatch(theme, 'dark'));
  }
  return themePaletteMatches(cfg, theme.light) || (theme.id !== 'default' && themePaletteMatches(cfg, theme.dark));
};
export const sameThemePatch = (a: ThemePatch, b: ThemePatch): boolean => THEME_KEYS.every((k) => a[k] === b[k]);

export function themeTone(patch: ThemePatch, fallback: ThemeTone = 'light'): ThemeTone {
  if (patch.bgMode === 'off') return fallback;
  if (patch.bgMode === 'preset') { const p = BG_PRESETS.find((x) => x.id === patch.bgPreset); if (p) return p.tone; }
  if (patch.bgMode === 'color' && patch.bgColor) { const l = colorLuminance(patch.bgColor); if (Number.isFinite(l)) return l < 0.45 ? 'dark' : 'light'; }
  const aiL = colorLuminance(patch.msgAiColor);
  return Number.isFinite(aiL) ? (aiL < 0.45 ? 'dark' : 'light') : fallback;
}

const withAlpha = (hex: string, op: number) => { const [r, g, b] = hexToRgb(hex, '#ffffff'); return `rgba(${r}, ${g}, ${b}, ${clamp(op, 0, 1).toFixed(3)})`; };
const fallbackBg = (t: ThemeTone) => (t === 'dark' ? 'linear-gradient(160deg,#16181f 0%,#20242e 100%)' : 'linear-gradient(160deg,#f8f9fc 0%,#eef1f7 100%)');

export function themePreview(patch: ThemePatch, fallbackTone: ThemeTone = 'light'): ThemePreview {
  const tone = themeTone(patch, fallbackTone);
  const background = patch.bgMode === 'preset' ? (BG_PRESETS.find((p) => p.id === patch.bgPreset)?.css ?? fallbackBg(tone))
    : patch.bgMode === 'color' ? normalizeHex(patch.bgColor, tone === 'dark' ? '#14161a' : '#f6f3ec')
    : patch.bgMode === 'image' ? (tone === 'dark' ? 'linear-gradient(135deg,#1b2130,#2b2440 55%,#152235)' : 'linear-gradient(135deg,#dce6ff,#f2e6ff 55%,#dff4ff)')
    : fallbackBg(tone);
  const pal = getPhycatTheme(patch.phycatTheme)[tone];
  const ai = patch.bgMode === 'off' && patch.msgAiMode === 'auto' ? (tone === 'dark' ? '#262b38' : '#ffffff') : normalizeHex(patch.msgAiColor, tone === 'dark' ? '#24283b' : '#ffffff');
  const aiFrameless = patch.msgAiMode === 'transparent' || (patch.msgAiOpacity ?? 64) <= 0;
  const u1 = normalizeHex(patch.msgUserColor, '#4d6bfe'), u2 = normalizeHex(patch.msgUserColor2, '#8b5cf6'), uOp = (patch.msgUserOpacity ?? 22) / 100;
  return {
    tone, aiFrameless, userRadius: clamp(Math.round(patch.msgRadius ?? 16), 6, 26), background, accent: pal.primary, accent2: pal.secondary,
    bubbleAi: withAlpha(ai, aiFrameless ? 0 : (patch.msgAiOpacity ?? 64) / 100),
    bubbleUser: patch.msgUserMode === 'gradient' ? `linear-gradient(135deg,${withAlpha(u1, uOp)},${withAlpha(u2, uOp)})` : patch.msgUserMode === 'native' ? withAlpha('#8b93a7', 0.18) : withAlpha(u1, uOp),
    ink: tone === 'dark' ? '#eef2ff' : '#202638', muted: tone === 'dark' ? 'rgba(238,242,255,.62)' : 'rgba(32,38,56,.58)',
  };
}

export function themeFontFamily(patch: ThemePatch): string {
  const family = patch.fontPreset === 'custom' ? patch.customFont : FONT_PRESETS.find((f) => f.id === patch.fontPreset)?.family;
  return formatFontFamily(family || '', 'sans-serif') || 'sans-serif';
}

const BASE = themePatch(DEFAULTS);
/** 始终返回全量 patch：已有槽位也先铺 fallback 底再覆盖，避免 partial 槽位产生半成品主题。 */
export function resolveCustomThemePatch(theme: CustomTheme, tone: ThemeTone): ThemePatch {
  const fallback = getBuiltInTheme(theme.fallbackThemeId || 'default')?.[tone] ?? BASE;
  const slot = tone === 'dark' ? theme.dark : theme.light;
  return slot ? { ...fallback, ...slot } : fallback;
}
const FRAMELESS: ThemePatch = {
  bgMode: 'color', bgScope: 'global', msgPreset: 'minimal', msgAiMode: 'transparent', msgAiOpacity: 0,
  msgUserMode: 'color', msgUserOpacity: 100, msgBlur: 0, msgSaturate: 100, msgBorder: 'none', msgShadow: 'none',
};
const SANS: ThemePatch = { fontPreset: 'noto-sans', fontSize: 15, lineHeight: 1.72, phycatTheme: 'sky' };
const EDITOR: ThemePatch = { ...SANS, monoPreset: 'jetbrains', msgAiMode: 'color', msgUserMode: 'color' };
const FROST: ThemePatch = { msgPreset: 'frosted', msgSaturate: 130, msgBorder: 'subtle' };
const CRYSTAL: ThemePatch = { msgPreset: 'crystal', msgShadow: 'float' };
const solid = (bgColor: string): ThemePatch => ({ bgMode: 'color', bgScope: 'global', bgColor });
const gradient = (bgPreset: string, bgOverlay: number, bgBlur = 0): ThemePatch => ({ bgMode: 'preset', bgPreset, bgOverlay, bgBlur });
const colors = (msgAiColor: string, msgAiColor2: string, msgUserColor: string, msgUserColor2: string) =>
  ({ msgAiColor, msgAiColor2, msgUserColor, msgUserColor2 });
const glass = (msgAiOpacity: number, msgUserOpacity: number, msgBlur: number, msgSaturate: number) =>
  ({ msgAiOpacity, msgUserOpacity, msgBlur, msgSaturate });
const dual = (id: string, label: string, description: string, shared: ThemePatch, light: ThemePatch = {}, dark: ThemePatch = {}): ThemeBundle => ({
  id, label, description, light: { ...BASE, ...shared, ...light }, dark: { ...BASE, ...shared, ...dark },
});

export const BUILT_IN_THEMES: readonly ThemeBundle[] = [
  dual('default', '原版增强', '原生背景与字体，气泡随明暗切换', {}),
  dual('claude', 'Claude', '暖纸与炭色 · 无框宋体',
    { ...FRAMELESS, msgRadius: 14, phycatTheme: 'terracotta', fontPreset: 'noto-serif', fontSize: 15.5, lineHeight: 1.78, letterSpacing: 0.005 },
    { bgColor: '#faf9f5', ...colors('#fffdf9', '#f4f0e8', '#ece7dc', '#e4ded0'), msgUserOpacity: 96 },
    { bgColor: '#262624', ...colors('#2d2c29', '#353430', '#30302e', '#3a3936'), msgBorder: 'subtle' }),
  dual('gemini', 'Gemini', '蓝白与深炭 · 圆角胶囊', { ...FRAMELESS, ...SANS, msgRadius: 22 },
    { bgColor: '#faf9f9', ...colors('#ffffff', '#f4f6fa', '#f2f0f0', '#e9eef6') },
    { bgColor: '#131314', ...colors('#1e1f20', '#252729', '#282a2c', '#303336') }),
  dual('codex', 'Codex / ChatGPT', '黑白灰 · 等宽代码',
    { ...FRAMELESS, msgBorder: 'subtle', phycatTheme: 'mono', fontPreset: 'pingfang', monoPreset: 'jetbrains', fontSize: 14.5, lineHeight: 1.68 },
    { bgColor: '#ffffff', ...colors('#ffffff', '#f9f9f9', '#f1f1f1', '#eaeaea'), msgRadius: 14 },
    { bgColor: '#212121', ...colors('#2a2a2a', '#303030', '#2f2f2f', '#383838') }),
  dual('aurora-glass', '极光液态玻璃', '晨雾与星云 · 玻璃气泡',
    { ...CRYSTAL, msgAiMode: 'color', msgUserMode: 'gradient', msgRadius: 20, phycatTheme: 'sky', fontPreset: 'pingfang', fontSize: 15, lineHeight: 1.75, letterSpacing: 0.005 },
    { ...gradient('aurora-mist', 32, 10), ...colors('#ffffff', '#eaf3ff', '#5b8cff', '#b47cff'), ...glass(54, 30, 24, 165) },
    { ...gradient('midnight-nebula', 42, 10), ...colors('#1b1d30', '#242742', '#60a5fa', '#c084fc'), ...glass(58, 32, 24, 155) }),
  dual('warm-paper', '书卷暖纸', '纸墨色 · 霞鹜文楷',
    { msgPreset: 'paper', msgAiMode: 'color', msgUserMode: 'color', msgUserColor: '#c98a4b', msgUserColor2: '#b9783f', msgBlur: 8, msgSaturate: 108, msgRadius: 14, msgBorder: 'subtle', phycatTheme: 'amber', fontPreset: 'lxgw-wenkai', fontSize: 16, lineHeight: 1.85, letterSpacing: 0.01 },
    { ...gradient('warm-paper', 48), msgAiColor: '#fffaf0', msgAiColor2: '#f7ecd8', msgAiOpacity: 82 },
    { ...solid('#1c1916'), msgAiColor: '#26221d', msgAiColor2: '#2e2923', msgAiOpacity: 88, msgUserOpacity: 24 }),
  dual('catppuccin', 'Catppuccin', '浅紫 Latte · 深紫 Mocha', { ...EDITOR, ...FROST, phycatTheme: 'prune' },
    { ...solid('#eff1f5'), ...colors('#ffffff', '#e6e9ef', '#7287fd', '#8839ef'), msgAiOpacity: 82, msgUserOpacity: 18 },
    { ...gradient('midnight-nebula', 56, 6), ...colors('#313244', '#45475a', '#cba6f7', '#b4befe'), msgAiOpacity: 78, msgUserOpacity: 26, msgBlur: 18 }),
  dual('tokyo-night', 'Tokyo Night', '灰蓝与蓝紫 · 代码与长文', EDITOR,
    { ...solid('#e1e2e7'), ...FROST, ...colors('#f5f6f9', '#ebedf2', '#2e7de9', '#7847bd'), msgAiOpacity: 86, msgUserOpacity: 18 },
    { ...gradient('deep-ocean', 54, 8), ...CRYSTAL, ...colors('#24283b', '#1f2335', '#7aa2f7', '#bb9af7'), ...glass(78, 26, 20, 140) }),
  dual('forest-minimal', '森语极简', '青瓷与墨绿',
    { msgPreset: 'paper', msgAiMode: 'color', msgUserMode: 'color', msgBlur: 12, msgSaturate: 120, msgRadius: 12, msgShadow: 'none', phycatTheme: 'forest' },
    { ...gradient('celadon-breeze', 50), ...colors('#ffffff', '#f3faf7', '#10b981', '#14b8a6'), msgAiOpacity: 68, msgUserOpacity: 18, msgBorder: 'none' },
    { ...gradient('forest-ink', 48), ...colors('#132620', '#19322a', '#34d399', '#2dd4bf'), msgAiOpacity: 72, msgBorder: 'subtle' }),
];

const uid = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export const sanitizeThemePatch = (raw: unknown): ThemePatch | null => { const r = sanitizeConfigPatch(raw, THEME_KEYS); return r.matched ? r.patch : null; };

function loadList<T>(key: string, limit: number, read: (rec: Record<string, unknown>) => T | null): T[] {
  const raw = readJson(key), list: T[] = [];
  if (Array.isArray(raw)) for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const value = read(item as Record<string, unknown>);
    if (value) list.push(value);
    if (list.length >= limit) break;
  }
  return list;
}
const timestamp = (v?: unknown) => typeof v === 'string' ? v : new Date().toISOString();
const THEME_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const BUILT_IN_IDS = new Set(BUILT_IN_THEMES.map((t) => t.id));
function migratedThemeId(raw: unknown, seen: Set<string>, seq: { n: number }): string {
  if (typeof raw === 'string' && THEME_ID_RE.test(raw) && !BUILT_IN_IDS.has(raw) && !seen.has(raw)) return raw;
  if (typeof raw === 'string' && THEME_ID_RE.test(raw) && !BUILT_IN_IDS.has(raw)) {
    for (let n = 2; ; n++) {
      const suffix = `-${n}`, id = `${raw.slice(0, 64 - suffix.length)}${suffix}`;
      if (!seen.has(id) && !BUILT_IN_IDS.has(id)) return id;
    }
  }
  for (;;) {
    const id = `custom-migrated-${++seq.n}`;
    if (!seen.has(id) && !BUILT_IN_IDS.has(id)) return id;
  }
}
export function loadCustomThemes(): CustomTheme[] {
  const seen = new Set<string>(), seq = { n: 0 };
  return loadList(CUSTOM_KEY, MAX_CUSTOM, (rec) => {
    const label = typeof rec.label === 'string' ? rec.label.trim().slice(0, 24) : '';
    if (!label) return null;
    const dualMode = 'light' in rec || 'dark' in rec;
    const light = dualMode ? sanitizeThemePatch(rec.light) : null;
    const dark = dualMode ? sanitizeThemePatch(rec.dark) : null;
    let slots: Pick<CustomTheme, 'light' | 'dark'>;
    if (dualMode) {
      if (!light && !dark) return null;
      slots = { ...(light ? { light } : {}), ...(dark ? { dark } : {}) };
    } else {
      const patch = sanitizeThemePatch(rec.patch);
      if (!patch) return null;
      const tone = themeTone(patch, rec.tone === 'dark' ? 'dark' : 'light');
      slots = tone === 'dark' ? { dark: patch } : { light: patch };
    }
    const id = migratedThemeId(rec.id, seen, seq);
    seen.add(id);
    const fallback = typeof rec.fallbackThemeId === 'string' && getBuiltInTheme(rec.fallbackThemeId) ? rec.fallbackThemeId : 'default';
    return { id, label, createdAt: timestamp(rec.createdAt), ...slots, fallbackThemeId: fallback };
  });
}
export function getThemeBundleOrCustom(id: string, custom?: readonly CustomTheme[]): ThemeEntry | undefined {
  return getBuiltInTheme(id) ?? (custom ?? loadCustomThemes()).find((t) => t.id === id);
}
export const saveCustomThemes = (list: CustomTheme[]): void => writeJson(CUSTOM_KEY, list.slice(0, MAX_CUSTOM));
export function addCustomTheme(label: string, cfg: MuseConfig, tone?: ThemeTone): CustomTheme {
  const patch = themePatch(cfg), slot = tone ?? themeTone(patch), list = loadCustomThemes();
  // 当前绑定的是自定义主题时，继承它已解析出的内置回退，避免新主题无谓退回「原版增强」。
  const current = getThemeBundleOrCustom(cfg.activeThemeId, list);
  const fallbackThemeId = current && isCustomTheme(current)
    ? current.fallbackThemeId || 'default'
    : current?.id ?? 'default';
  const theme: CustomTheme = {
    id: uid('custom'), label: label.trim().slice(0, 24), createdAt: timestamp(), fallbackThemeId,
    ...(slot === 'dark' ? { dark: patch } : { light: patch }),
  };
  saveCustomThemes([theme, ...list.filter((i) => i.id !== theme.id)]);
  return theme;
}
export function updateCustomThemeSlot(id: string, cfg: MuseConfig, tone: ThemeTone): CustomTheme | undefined {
  const list = loadCustomThemes(), idx = list.findIndex((t) => t.id === id);
  if (idx < 0) return undefined;
  const patch = themePatch(cfg), theme: CustomTheme = { ...list[idx], ...(tone === 'dark' ? { dark: patch } : { light: patch }) };
  list[idx] = theme;
  saveCustomThemes(list);
  return theme;
}
export const removeCustomTheme = (id: string): void => saveCustomThemes(loadCustomThemes().filter((i) => i.id !== id));

export function loadThemeBackups(): ThemeBackup[] {
  return loadList(BACKUP_KEY, MAX_BACKUPS, (rec) => {
    const patch = sanitizeThemePatch(rec.patch);
    if (!patch) return null;
    const extra = sanitizeConfigPatch(rec, ['codeTheme', 'customCss']).patch;
    return {
      id: typeof rec.id === 'string' && rec.id || uid('backup'), at: timestamp(rec.at), patch,
      label: typeof rec.label === 'string' && rec.label.slice(0, 32) || '切换前外观',
      activeThemeId: typeof rec.activeThemeId === 'string' ? rec.activeThemeId.slice(0, 64) : undefined,
      ...extra, ...(extra.customCss === undefined ? {} : { customCssEnabled: rec.customCssEnabled === true, customCssLive: rec.customCssLive === true }),
    };
  });
}
export const saveThemeBackups = (list: ThemeBackup[]): void => writeJson(BACKUP_KEY, list.slice(0, MAX_BACKUPS));
export function pushThemeBackup(cfg: MuseConfig, label = '切换前外观', opts: ThemeBackupOptions = {}): ThemeBackup {
  const patch = themePatch(cfg), list = loadThemeBackups();
  const includeCss = !!opts.includeCss;
  const css = includeCss ? String(cfg.customCss || '').slice(0, MAX_CUSTOM_CSS) : undefined;
  const sameCss = !includeCss || (list[0]?.customCss === css
    && list[0]?.customCssEnabled === !!cfg.customCssEnabled
    && list[0]?.customCssLive === !!cfg.customCssLive);
  if (list[0] && sameThemePatch(list[0].patch, patch) && (list[0].codeTheme ?? DEFAULTS.codeTheme) === cfg.codeTheme && sameCss) return list[0];
  const b: ThemeBackup = {
    id: uid('backup'), at: timestamp(), label: label.trim().slice(0, 32) || '切换前外观',
    activeThemeId: cfg.activeThemeId || undefined, codeTheme: cfg.codeTheme, patch,
    ...(includeCss ? { customCss: css ?? '', customCssEnabled: !!cfg.customCssEnabled, customCssLive: !!cfg.customCssLive } : {}),
  };
  saveThemeBackups([b, ...list]);
  return b;
}
export function popThemeBackup(): ThemeBackup | undefined {
  const [b, ...rest] = loadThemeBackups();
  if (b) saveThemeBackups(rest);
  return b;
}

/**
 * currentTone 是本次明暗变化前的有效明暗；传入时只按切换前那一侧判定绑定。
 * 初始启动等无法确定旧明暗的场景可省略，退回双槽判定。
 */
export function syncActiveThemeForTone(cfg: MuseConfig, pageDark: boolean, custom?: readonly CustomTheme[], currentTone?: ThemeTone): boolean {
  if (!cfg.activeThemeId) return false;
  const theme = getThemeBundleOrCustom(cfg.activeThemeId, custom);
  if (!theme || !themeIsBound(cfg, theme, currentTone)) {
    cfg.activeThemeId = ''; return false;
  }
  const targetTone = resolveEffectiveTone(cfg.themeMode, pageDark);
  if (isCustomTheme(theme)) return applyCustomThemeTone(cfg, theme, targetTone);
  if (theme.id === 'default') return false;
  if (themePaletteMatches(cfg, resolveThemePatch(theme, targetTone))) return false;
  applyBuiltInTheme(cfg, theme, targetTone, true);
  return true;
}

export function findActiveTheme(cfg: MuseConfig, custom?: readonly CustomTheme[], tone: ThemeTone = 'light'): string | null {
  if (cfg.activeThemeId) {
    const b = getThemeBundleOrCustom(cfg.activeThemeId, custom);
    if (b && themeIsBound(cfg, b, tone)) return b.id;
  }
  for (const t of BUILT_IN_THEMES) {
    if (matchesTheme(cfg, t[tone])) return t.id;
  }
  for (const t of custom ?? loadCustomThemes()) {
    // resolveCustomThemePatch 已补成 fallback 全量 patch，partial 槽位不会再当通配。
    if (matchesTheme(cfg, resolveCustomThemePatch(t, tone))) return t.id;
  }
  return null;
}

/** 清除已删除/已解绑主题的 activeThemeId，返回是否发生清理；用于落盘与设置面板同步前。 */
export function clearStaleActiveTheme(cfg: MuseConfig, tone: ThemeTone): boolean {
  if (!cfg.activeThemeId) return false;
  const theme = getThemeBundleOrCustom(cfg.activeThemeId);
  if (theme && themeIsBound(cfg, theme, tone)) return false;
  cfg.activeThemeId = '';
  return true;
}

export const activeThemeLabel = (cfg: MuseConfig, custom?: readonly CustomTheme[], tone: ThemeTone = 'light'): string => {
  const id = findActiveTheme(cfg, custom, tone);
  return getBuiltInTheme(id ?? '')?.label ?? (custom ?? loadCustomThemes()).find((t) => t.id === id)?.label ?? '自定义搭配';
};
