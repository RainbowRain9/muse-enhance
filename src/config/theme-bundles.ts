import { clamp, colorLuminance, formatFontFamily, hexToRgb, normalizeHex } from '../core/utils';
import type { CodeThemeId, MsgBorderStyle, MsgShadowStyle, MuseConfig, ThemeMode } from '../types/config';
import { DEFAULTS, MAX_CUSTOM_CSS, sanitizeConfigPatch } from './defaults';
import { BG_PRESETS, FONT_PRESETS, PHYCAT_THEMES } from './presets';

export const THEME_KEYS = [
  'bubbles', 'polish', 'bgMode', 'bgPreset', 'bgColor', 'bgImageUrl', 'bgHasLocal', 'bgLocalMeta', 'bgScope',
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
  id: MaterialId; label: string; desc: string;
  aiFrameless: boolean; aiOpacity: number; blur: number; saturate: number;
  border: MsgBorderStyle; shadow: MsgShadowStyle;
}
export const SURFACE_MATERIALS: readonly SurfaceMaterial[] = [
  { id: 'minimal', label: '无框排版', desc: 'AI 去底融于背景，保留提问胶囊', aiFrameless: true, aiOpacity: 0, blur: 0, saturate: 100, border: 'subtle', shadow: 'none' },
  { id: 'paper', label: '温润实卡', desc: '高可读柔光卡片，保留当前配色', aiFrameless: false, aiOpacity: 88, blur: 8, saturate: 112, border: 'subtle', shadow: 'soft' },
  { id: 'frosted', label: '冰透磨砂', desc: '均衡半透毛玻璃，保留当前配色', aiFrameless: false, aiOpacity: 64, blur: 16, saturate: 140, border: 'subtle', shadow: 'soft' },
  { id: 'crystal', label: '液态晶透', desc: '强模糊镜面高光，保留当前配色', aiFrameless: false, aiOpacity: 42, blur: 24, saturate: 168, border: 'luminous', shadow: 'float' },
];

export interface ThemeBundle { id: string; label: string; description: string; light: ThemePatch; dark: ThemePatch }
export interface CustomTheme { id: string; label: string; createdAt: string; tone: ThemeTone; patch: ThemePatch }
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
const PALETTE_KEYS: readonly ThemeKey[] = ['bgMode', 'bgPreset', 'bgColor', 'bgImageUrl', 'bgHasLocal', 'phycatTheme', 'fontPreset', 'monoPreset', 'msgAiColor', 'msgUserMode', 'msgUserColor'];

export const resolveEffectiveTone = (mode: ThemeMode, pageDark: boolean): ThemeTone => mode === 'light' ? 'light' : mode === 'dark' ? 'dark' : (pageDark ? 'dark' : 'light');
export const resolveThemePatch = (theme: ThemeBundle, tone: ThemeTone): ThemePatch => (tone === 'dark' ? theme.dark : theme.light);
export const getBuiltInTheme = (id: string): ThemeBundle | undefined => BUILT_IN_THEMES.find((t) => t.id === id);

export function applyMaterialOverlay(cfg: MuseConfig, materialId: MaterialId): void {
  const mat = SURFACE_MATERIALS.find((m) => m.id === materialId);
  if (!mat) return;
  cfg.msgPreset = mat.id;
  if (mat.aiFrameless) { cfg.msgAiMode = 'transparent'; cfg.msgAiOpacity = 0; }
  else { if (cfg.msgAiMode === 'transparent') cfg.msgAiMode = cfg.bgMode === 'off' ? 'auto' : 'color'; cfg.msgAiOpacity = mat.aiOpacity; }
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
export function applyBuiltInTheme(cfg: MuseConfig, theme: ThemeBundle, tone: ThemeTone, preserveMaterial = false): void {
  const other = resolveThemePatch(theme, tone === 'dark' ? 'light' : 'dark');
  const prevMat = preserveMaterial && MATERIAL_IDS.has(cfg.msgPreset) && !MATERIAL_KEYS.every((k) => !(k in other) || cfg[k] === other[k]) ? (cfg.msgPreset as MaterialId) : null;
  applyThemePatch(cfg, resolveThemePatch(theme, tone));
  cfg.activeThemeId = theme.id;
  if (prevMat) applyMaterialOverlay(cfg, prevMat);
}
export const matchesTheme = (cfg: MuseConfig, patch: ThemePatch): boolean => THEME_KEYS.every((k) => !(k in patch) || cfg[k] === patch[k]);
export const themePaletteMatches = (cfg: MuseConfig, patch: ThemePatch): boolean => PALETTE_KEYS.every((k) => !(k in patch) || cfg[k] === patch[k]);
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
  const phy = PHYCAT_THEMES.find((t) => t.id === patch.phycatTheme) ?? PHYCAT_THEMES[0];
  const pal = tone === 'dark' ? phy.dark : phy.light;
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
const FRAMELESS: ThemePatch = {
  bgMode: 'color', bgScope: 'global', bgToneOverlay: 0, bgBlur: 0, bgGlass: true,
  msgPreset: 'minimal', msgAiMode: 'transparent', msgAiOpacity: 0, msgUserMode: 'color',
  msgUserOpacity: 100, msgBlur: 0, msgSaturate: 100, msgBorder: 'none', msgShadow: 'none', msgSyncComposer: true,
};
const dual = (id: string, label: string, description: string, shared: ThemePatch, light: ThemePatch = {}, dark: ThemePatch = {}): ThemeBundle => ({
  id, label, description, light: { ...BASE, ...shared, ...light }, dark: { ...BASE, ...shared, ...dark },
});

export const BUILT_IN_THEMES: readonly ThemeBundle[] = [
  dual('default', '原版增强', '不覆盖背景与字体，随站点原生明暗自动适配气泡与毛玻璃增强。', {}),
  dual('claude', 'Claude', '日间奶油暖纸 / 夜间暖炭暗黑，陶土橙强调、无框正文与思源宋体。',
    { ...FRAMELESS, msgRadius: 14, phycatTheme: 'terracotta', fontPreset: 'noto-serif', fontSize: 15.5, lineHeight: 1.78, letterSpacing: 0.005 },
    { bgColor: '#faf9f5', msgAiColor: '#fffdf9', msgAiColor2: '#f4f0e8', msgUserColor: '#ece7dc', msgUserColor2: '#e4ded0', msgUserOpacity: 96 },
    { bgColor: '#262624', msgAiColor: '#2d2c29', msgAiColor2: '#353430', msgUserColor: '#30302e', msgUserColor2: '#3a3936', msgBorder: 'subtle' }),
  dual('gemini', 'Gemini', '日间柔白 / 夜间深炭画布，大圆角浅灰胶囊、Google 蓝强调与无框排版。',
    { ...FRAMELESS, msgRadius: 22, phycatTheme: 'sky', fontPreset: 'noto-sans', fontSize: 15, lineHeight: 1.72 },
    { bgColor: '#faf9f9', msgAiColor: '#ffffff', msgAiColor2: '#f4f6fa', msgUserColor: '#f2f0f0', msgUserColor2: '#e9eef6' },
    { bgColor: '#131314', msgAiColor: '#1e1f20', msgAiColor2: '#252729', msgUserColor: '#282a2c', msgUserColor2: '#303336' }),
  dual('codex', 'Codex / ChatGPT', '日间纯白极简 / 夜间中性炭灰，单色墨灰强调与等宽代码排版。',
    { ...FRAMELESS, msgBorder: 'subtle', phycatTheme: 'mono', fontPreset: 'pingfang', monoPreset: 'jetbrains', fontSize: 14.5, lineHeight: 1.68 },
    { bgColor: '#ffffff', msgAiColor: '#ffffff', msgAiColor2: '#f9f9f9', msgUserColor: '#f1f1f1', msgUserColor2: '#eaeaea', msgRadius: 14 },
    { bgColor: '#212121', msgAiColor: '#2a2a2a', msgAiColor2: '#303030', msgUserColor: '#2f2f2f', msgUserColor2: '#383838', msgRadius: 16 }),
  dual('aurora-glass', '极光液态玻璃', '极光晨雾 / 极夜星云双模渐变，搭配高模糊通透液态玻璃气泡。',
    { bgMode: 'preset', bgBlur: 10, bgGlass: true, msgPreset: 'crystal', msgAiMode: 'color', msgUserMode: 'gradient', msgBlur: 24, msgRadius: 20, msgBorder: 'luminous', msgShadow: 'float', phycatTheme: 'sky', fontPreset: 'pingfang', fontSize: 15, lineHeight: 1.75, letterSpacing: 0.005 },
    { bgPreset: 'aurora-mist', bgOverlay: 32, msgAiColor: '#ffffff', msgAiColor2: '#eaf3ff', msgAiOpacity: 54, msgUserColor: '#5b8cff', msgUserColor2: '#b47cff', msgUserOpacity: 30, msgSaturate: 165 },
    { bgPreset: 'midnight-nebula', bgOverlay: 42, msgAiColor: '#1b1d30', msgAiColor2: '#242742', msgAiOpacity: 58, msgUserColor: '#60a5fa', msgUserColor2: '#c084fc', msgUserOpacity: 32, msgSaturate: 155 }),
  dual('warm-paper', '书卷暖纸', '日间暖纸护眼 / 夜间暖墨夜读，配霞鹜文楷长文阅读排版。',
    { bgBlur: 0, bgGlass: true, msgPreset: 'paper', msgAiMode: 'color', msgUserMode: 'color', msgUserColor: '#c98a4b', msgUserColor2: '#b9783f', msgBlur: 8, msgSaturate: 108, msgRadius: 14, msgBorder: 'subtle', msgShadow: 'soft', phycatTheme: 'amber', fontPreset: 'lxgw-wenkai', fontSize: 16, lineHeight: 1.85, letterSpacing: 0.01 },
    { bgMode: 'preset', bgPreset: 'warm-paper', bgOverlay: 48, msgAiColor: '#fffaf0', msgAiColor2: '#f7ecd8', msgAiOpacity: 82, msgUserOpacity: 22 },
    { bgMode: 'color', bgColor: '#1c1916', bgScope: 'global', bgToneOverlay: 0, msgAiColor: '#26221d', msgAiColor2: '#2e2923', msgAiOpacity: 88, msgUserOpacity: 24 }),
  dual('catppuccin', 'Catppuccin', '日间 Latte 薰衣草浅色 / 夜间 Mocha 柔和深紫，自动随明暗切换。',
    { bgGlass: true, msgPreset: 'frosted', msgAiMode: 'color', msgUserMode: 'color', msgSaturate: 130, msgRadius: 16, msgBorder: 'subtle', msgShadow: 'soft', phycatTheme: 'prune', fontPreset: 'noto-sans', monoPreset: 'jetbrains', fontSize: 15, lineHeight: 1.72 },
    { bgMode: 'color', bgColor: '#eff1f5', bgScope: 'global', bgToneOverlay: 0, bgBlur: 0, msgAiColor: '#ffffff', msgAiColor2: '#e6e9ef', msgAiOpacity: 82, msgUserColor: '#7287fd', msgUserColor2: '#8839ef', msgUserOpacity: 18, msgBlur: 16 },
    { bgMode: 'preset', bgPreset: 'midnight-nebula', bgOverlay: 56, bgBlur: 6, msgAiColor: '#313244', msgAiColor2: '#45475a', msgAiOpacity: 78, msgUserColor: '#cba6f7', msgUserColor2: '#b4befe', msgUserOpacity: 26, msgBlur: 18 }),
  dual('tokyo-night', 'Tokyo Night', '日间冷灰蓝 Day / 夜间深海蓝紫 Night，代码与长文都清晰耐看。',
    { bgGlass: true, msgAiMode: 'color', msgUserMode: 'color', msgRadius: 16, phycatTheme: 'sky', fontPreset: 'noto-sans', monoPreset: 'jetbrains', fontSize: 15, lineHeight: 1.72 },
    { bgMode: 'color', bgColor: '#e1e2e7', bgScope: 'global', bgToneOverlay: 0, bgBlur: 0, msgPreset: 'frosted', msgAiColor: '#f5f6f9', msgAiColor2: '#ebedf2', msgAiOpacity: 86, msgUserColor: '#2e7de9', msgUserColor2: '#7847bd', msgUserOpacity: 18, msgBlur: 16, msgSaturate: 130, msgBorder: 'subtle', msgShadow: 'soft' },
    { bgMode: 'preset', bgPreset: 'deep-ocean', bgOverlay: 54, bgBlur: 8, msgPreset: 'crystal', msgAiColor: '#24283b', msgAiColor2: '#1f2335', msgAiOpacity: 78, msgUserColor: '#7aa2f7', msgUserColor2: '#bb9af7', msgUserOpacity: 26, msgBlur: 20, msgSaturate: 140, msgBorder: 'luminous', msgShadow: 'float' }),
  dual('forest-minimal', '森语极简', '日间青瓷薄雾 / 夜间森林墨绿，克制安静的自然绿调。',
    { bgMode: 'preset', bgBlur: 0, bgGlass: true, msgPreset: 'paper', msgAiMode: 'color', msgUserMode: 'color', msgBlur: 12, msgSaturate: 120, msgRadius: 12, msgShadow: 'none', phycatTheme: 'forest' },
    { bgPreset: 'celadon-breeze', bgOverlay: 50, msgAiColor: '#ffffff', msgAiColor2: '#f3faf7', msgAiOpacity: 68, msgUserColor: '#10b981', msgUserColor2: '#14b8a6', msgUserOpacity: 18, msgBorder: 'none' },
    { bgPreset: 'forest-ink', bgOverlay: 48, msgAiColor: '#132620', msgAiColor2: '#19322a', msgAiOpacity: 72, msgUserColor: '#34d399', msgUserColor2: '#2dd4bf', msgUserOpacity: 22, msgBorder: 'subtle' }),
];

const uid = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const readJson = (k: string): unknown => { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch { return null; } };
const writeJson = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export const sanitizeThemePatch = (raw: unknown): ThemePatch | null => { const r = sanitizeConfigPatch(raw, THEME_KEYS); return r.matched ? r.patch : null; };

export function loadCustomThemes(): CustomTheme[] {
  const parsed = readJson(CUSTOM_KEY);
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>(), list: CustomTheme[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>, patch = sanitizeThemePatch(rec.patch);
    const label = typeof rec.label === 'string' ? rec.label.trim().slice(0, 24) : '';
    if (!patch || !label) continue;
    const id = typeof rec.id === 'string' && rec.id && !seen.has(rec.id) ? rec.id : uid('custom');
    seen.add(id);
    list.push({ id, label, createdAt: typeof rec.createdAt === 'string' ? rec.createdAt : new Date().toISOString(), tone: themeTone(patch), patch });
    if (list.length >= MAX_CUSTOM) break;
  }
  return list;
}
export const saveCustomThemes = (list: CustomTheme[]): void => writeJson(CUSTOM_KEY, list.slice(0, MAX_CUSTOM));
export function addCustomTheme(label: string, cfg: MuseConfig): CustomTheme {
  const patch = themePatch(cfg), theme: CustomTheme = { id: uid('custom'), label: label.trim().slice(0, 24), createdAt: new Date().toISOString(), tone: themeTone(patch), patch };
  saveCustomThemes([theme, ...loadCustomThemes().filter((i) => i.id !== theme.id)]);
  return theme;
}
export const removeCustomTheme = (id: string): void => saveCustomThemes(loadCustomThemes().filter((i) => i.id !== id));

export function loadThemeBackups(): ThemeBackup[] {
  const parsed = readJson(BACKUP_KEY);
  if (!Array.isArray(parsed)) return [];
  const list: ThemeBackup[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>, patch = sanitizeThemePatch(rec.patch);
    if (!patch) continue;
    const extra = sanitizeConfigPatch(rec, ['codeTheme', 'customCss']).patch;
    const hasCss = typeof rec.customCss === 'string';
    list.push({
      id: typeof rec.id === 'string' && rec.id ? rec.id : uid('backup'),
      at: typeof rec.at === 'string' ? rec.at : new Date().toISOString(),
      label: typeof rec.label === 'string' && rec.label ? rec.label.slice(0, 32) : '切换前外观',
      activeThemeId: typeof rec.activeThemeId === 'string' ? rec.activeThemeId.slice(0, 64) : undefined,
      ...(extra.codeTheme ? { codeTheme: extra.codeTheme } : {}), patch,
      ...(hasCss ? { customCss: extra.customCss ?? '', customCssEnabled: rec.customCssEnabled === true, customCssLive: rec.customCssLive === true } : {}),
    });
    if (list.length >= MAX_BACKUPS) break;
  }
  return list;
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
    id: uid('backup'), at: new Date().toISOString(), label: label.trim().slice(0, 32) || '切换前外观',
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

export function syncActiveThemeForTone(cfg: MuseConfig, pageDark: boolean): boolean {
  if (!cfg.activeThemeId) return false;
  const theme = getBuiltInTheme(cfg.activeThemeId);
  if (!theme || (theme.id === 'default' ? !themePaletteMatches(cfg, theme.light) : (!themePaletteMatches(cfg, theme.light) && !themePaletteMatches(cfg, theme.dark)))) {
    cfg.activeThemeId = ''; return false;
  }
  if (theme.id === 'default') return false;
  const targetTone = resolveEffectiveTone(cfg.themeMode, pageDark);
  if (themePaletteMatches(cfg, resolveThemePatch(theme, targetTone))) return false;
  applyBuiltInTheme(cfg, theme, targetTone, true);
  return true;
}

export function findActiveTheme(cfg: MuseConfig, custom: readonly CustomTheme[] = loadCustomThemes(), tone: ThemeTone = 'light'): string | null {
  if (cfg.activeThemeId) {
    const b = getBuiltInTheme(cfg.activeThemeId);
    if (b && (themePaletteMatches(cfg, b.light) || themePaletteMatches(cfg, b.dark))) return b.id;
  }
  for (const t of BUILT_IN_THEMES) {
    if (matchesTheme(cfg, resolveThemePatch(t, tone)) || matchesTheme(cfg, resolveThemePatch(t, tone === 'dark' ? 'light' : 'dark'))) return t.id;
  }
  return custom.find((t) => matchesTheme(cfg, t.patch))?.id ?? null;
}

export const activeThemeLabel = (cfg: MuseConfig, custom: readonly CustomTheme[] = loadCustomThemes(), tone: ThemeTone = 'light'): string => {
  const id = findActiveTheme(cfg, custom, tone);
  return BUILT_IN_THEMES.find((t) => t.id === id)?.label ?? custom.find((t) => t.id === id)?.label ?? '自定义搭配';
};
