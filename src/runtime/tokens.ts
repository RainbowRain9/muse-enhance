import { DEFAULTS } from '../config/defaults';
import { getBgPreset, FONT_PRESETS, MONO_PRESETS } from '../config/presets';
import { resolvePhycatPalette } from '../config/phycat-palettes';
import { clamp, formatFontFamily, hexToRgb, mixRgb, normalizeHex, parseRgb, rgbaStr, rgbLuminance, srgbRelativeLuminance, wcagContrast, type RgbTuple } from '../core/utils';
import type { MsgBorderStyle, MsgShadowStyle, MuseConfig } from '../types/config';

export interface BgContext { bgRgb: RgbTuple; accentRgb: RgbTuple; bgDark: boolean; pageDark: boolean }
export interface MessageStyleTokens {
  bgDark: boolean; aiOn: boolean; userOn: boolean; aiTransparent: boolean; aiSurfaceDark: boolean; syncComposer: boolean;
  radiusPx: number; backdropVal: string; touchBackdrop: string;
  aiBg: string; aiBackdrop: string; aiBackdropTouch: string; aiBorder: string; aiShadow: string; aiPad: string; aiFg: string;
  userBg: string; userBackdrop: string; userBackdropTouch: string; userBorder: string; userShadow: string; userFg: string;
  composerBg: string; composerBorder: string; composerShadow: string; headerBg: string; sideBg: string;
  compFg: string; sideFg: string; headerFg: string; sideBorder: string;
}

export const resolveBodyFont = (cfg: MuseConfig): string =>
  cfg.fontPreset === 'custom' ? formatFontFamily(cfg.customFont, 'sans-serif') : (FONT_PRESETS.find((p) => p.id === cfg.fontPreset)?.family || '');
export const resolveMonoFont = (cfg: MuseConfig): string =>
  cfg.monoPreset === 'custom' ? formatFontFamily(cfg.customMono, 'monospace') : (MONO_PRESETS.find((p) => p.id === cfg.monoPreset)?.family || '');
export const getActiveOverlay = (cfg: MuseConfig): number => clamp(Number(cfg.bgMode === 'image' ? cfg.bgOverlay : cfg.bgToneOverlay) || 0, 0, 90);

export function resolveScrimColor(cfg: MuseConfig, pageDark: boolean): string {
  const pct = getActiveOverlay(cfg);
  if (pct <= 0) return 'transparent';
  const dark = cfg.bgOverlayTone === 'dark' ? true : cfg.bgOverlayTone === 'light' ? false
    : cfg.bgMode === 'preset' ? getBgPreset(cfg.bgPreset).tone === 'dark'
    : cfg.bgMode === 'color' ? rgbLuminance(hexToRgb(cfg.bgColor)) < 0.42 : pageDark;
  return dark ? `rgba(11,14,21,${(pct / 100).toFixed(2)})` : `rgba(255,255,255,${(pct / 100).toFixed(2)})`;
}

export const TOUCH_BLUR_CAP = 10;
export const TOUCH_SATURATE_CAP = 1.2;
export function capBackdropForTouch(value: string): string {
  if (!value || value === 'none') return 'none';
  return value
    .replace(/blur\((\d+(?:\.\d+)?)px\)/g, (_, px: string) => `blur(${Math.min(Number(px), TOUCH_BLUR_CAP)}px)`)
    .replace(/saturate\((\d+(?:\.\d+)?)\)/g, (_, n: string) => `saturate(${Math.min(Number(n), TOUCH_SATURATE_CAP).toFixed(2)})`);
}

export function resolveBgPaintCss(cfg: MuseConfig, ambientRgb: RgbTuple | null, pageDark: boolean): string {
  if (cfg.bgMode === 'preset') return getBgPreset(cfg.bgPreset).css;
  if (cfg.bgMode === 'color') return normalizeHex(cfg.bgColor);
  if (cfg.bgMode === 'image' && ambientRgb) return rgbaStr(ambientRgb, 1);
  return pageDark ? '#12141c' : '#f8fafc';
}

const IMAGE_URL_RE = /^(https?:\/\/|data:image\/|blob:)/i;
const imageCss = (src: string, pos: string, fit: 'cover' | 'contain' | 'tile') =>
  `url("${src.replace(/["\\]/g, '\\$&')}") ${pos} / ${fit === 'tile' ? 'auto' : fit} ${fit === 'tile' ? 'repeat' : 'no-repeat'}`;

export interface BgView {
  active: boolean; src: string; paint: string; previewCss: string; mediaBackground: string;
  imgDisplay: 'none' | 'block'; objectFit: 'cover' | 'contain'; objectPosition: string;
}

export function resolveBgView(cfg: MuseConfig, pageDark: boolean, sampled: RgbTuple | null, localUrl = ''): BgView {
  const active = cfg.bgMode !== 'off';
  const raw = String(cfg.bgImageUrl || '').trim();
  const src = active && cfg.bgMode === 'image' ? ((cfg.bgHasLocal && localUrl) || (IMAGE_URL_RE.test(raw) ? raw : '')) : '';
  const pos = `center ${cfg.bgPos}`;
  const paint = resolveBgPaintCss(cfg, sampled, pageDark);
  const image = src ? imageCss(src, pos, cfg.bgFit) : '';
  const previewCss = cfg.bgMode === 'preset' || cfg.bgMode === 'color' ? paint : image;
  const mediaBackground = cfg.bgMode !== 'image' ? paint
    : src ? (cfg.bgFit === 'tile' ? image : '') : (sampled ? paint : '');
  return {
    active, src, paint, previewCss, mediaBackground,
    imgDisplay: cfg.bgMode === 'image' && !!src && cfg.bgFit !== 'tile' ? 'block' : 'none',
    objectFit: cfg.bgFit === 'contain' ? 'contain' : 'cover', objectPosition: pos,
  };
}

export function getEffectiveBgContext(cfg: MuseConfig, pageDark: boolean, sampled: RgbTuple | null): BgContext {
  const phy = resolvePhycatPalette(cfg, pageDark);
  let bgRgb: RgbTuple = pageDark ? [18, 20, 28] : [248, 250, 252];
  let accentRgb: RgbTuple = hexToRgb(phy.primary, '#4d6bfe');
  if (cfg.bgMode === 'preset') {
    const p = getBgPreset(cfg.bgPreset);
    bgRgb = p.baseRgb; accentRgb = hexToRgb(p.accent, '#4d6bfe');
  } else if (cfg.bgMode === 'color') {
    bgRgb = hexToRgb(cfg.bgColor, '#f6f3ec');
    accentRgb = mixRgb(bgRgb, rgbLuminance(bgRgb) < 0.45 ? [180, 210, 255] : [60, 90, 160], 0.45);
  } else if (cfg.bgMode === 'image') {
    bgRgb = sampled ?? (pageDark ? [24, 28, 40] : [228, 234, 244]);
    if (sampled) accentRgb = sampled;
  }
  const pct = cfg.bgMode === 'off' ? 0 : getActiveOverlay(cfg);
  if (pct > 0) {
    const dark = cfg.bgOverlayTone === 'dark' || (cfg.bgOverlayTone !== 'light' && rgbLuminance(bgRgb) < 0.45);
    bgRgb = mixRgb(bgRgb, dark ? [11, 14, 21] : [255, 255, 255], pct / 100);
  }
  return { bgRgb, accentRgb, bgDark: rgbLuminance(bgRgb) < 0.45, pageDark };
}

export function computeReadableFg(fillRgb: RgbTuple, fillAlpha: number, bgRgb: RgbTuple, pageDark: boolean): string {
  const L = srgbRelativeLuminance(mixRgb(bgRgb, fillRgb, clamp(fillAlpha, 0, 1)));
  if (!pageDark) return L >= 0.2425 ? '' : (L < 0.1823 ? '#ffffff' : '#030508');
  return L <= 0.15 ? '' : (L >= 0.1823 ? '#030508' : '#ffffff');
}

/** Accent CSS variables: ink and ring for plain surfaces, plus the selected-state tint and the ink read on top of it. */
export type AccentTokens = { 'mcb-accent': string; 'v2-active-ring': string; 'v2-active-bg': string; 'v2-active-fg': string };
/** Hardest surfaces an accent must survive: a little darker than the light tab track and lighter than the raised dark card, so an off-white or off-black native host still reads. */
export const ACCENT_SURFACE: Record<'light' | 'dark', RgbTuple> = { light: [238, 239, 241], dark: [54, 56, 63] };

/** Pulls a color toward black (light surface) or white (dark surface) just enough to reach `min` contrast on every surface; hue is kept. */
export function fitContrast(rgb: RgbTuple, surface: RgbTuple, min: number, tint?: RgbTuple): RgbTuple {
  // Candidates are judged with integer channels, exactly as emitted, so rounding can never dip below `min`.
  const q = (c: RgbTuple): RgbTuple => [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])];
  const readable = (c: RgbTuple) => { const v = q(c); return wcagContrast(v, surface) >= min && (!tint || wcagContrast(v, tint) >= min); };
  if (readable(rgb)) return rgb;
  const pole: RgbTuple = srgbRelativeLuminance(surface) > 0.18 ? [0, 0, 0] : [255, 255, 255];
  let lo = 0, hi = 1;
  for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (readable(mixRgb(rgb, pole, mid))) hi = mid; else lo = mid; }
  return q(mixRgb(rgb, pole, hi));
}

/** Theme accent of the current tone: the Phycat primary while Phycat is on, else the background preset or user-bubble main color. */
export function resolveAccentTokens(cfg: MuseConfig, pageDark: boolean): AccentTokens {
  const surface = ACCENT_SURFACE[pageDark ? 'dark' : 'light'], a = pageDark ? 0.22 : 0.13;
  const rgb = parseRgb(cfg.phycat ? resolvePhycatPalette(cfg, pageDark).primary : cfg.bgMode === 'preset' ? getBgPreset(cfg.bgPreset).accent : cfg.msgUserColor) ?? [77, 107, 254];
  const ring = fitContrast(rgb, surface, 3), ink = fitContrast(rgb, surface, 4.5);
  return { 'mcb-accent': rgbaStr(ink, 1), 'v2-active-ring': rgbaStr(ring, 1), 'v2-active-bg': rgbaStr(ring, a), 'v2-active-fg': rgbaStr(fitContrast(ink, surface, 4.5, mixRgb(surface, ring, a)), 1) };
}

function deco(borderStyle: MsgBorderStyle, shadowStyle: MsgShadowStyle, dark: boolean) {
  const border = borderStyle === 'subtle' ? (dark ? 'rgba(255,255,255,.12)' : 'rgba(15,23,42,.10)')
    : borderStyle === 'luminous' ? (dark ? 'rgba(255,255,255,.18)' : 'rgba(255,255,255,.62)') : 'transparent';
  const s: string[] = [];
  if (shadowStyle === 'soft') s.push(dark ? '0 8px 26px rgba(0,0,0,.28)' : '0 6px 22px rgba(15,23,42,.08)');
  else if (shadowStyle === 'float') s.push(dark ? '0 14px 38px rgba(0,0,0,.42),0 2px 8px rgba(0,0,0,.22)' : '0 14px 36px rgba(15,23,42,.13),0 2px 8px rgba(15,23,42,.06)');
  if (borderStyle === 'luminous') s.push(dark ? 'inset 0 1px 0 rgba(255,255,255,.18),inset 0 0 0 .5px rgba(255,255,255,.06)' : 'inset 0 1px 0 rgba(255,255,255,.72),inset 0 0 0 .5px rgba(15,23,42,.05)');
  return { border, shadow: s.length ? s.join(', ') : 'none' };
}

export function resolveMessageStyleTokens(cfg: MuseConfig, pageDark: boolean, sampled: RgbTuple | null): MessageStyleTokens {
  const ctx = getEffectiveBgContext(cfg, pageDark, sampled);
  const isAuto = cfg.msgPreset === 'auto', bgGlass = cfg.bgMode !== 'off' && !!cfg.bgGlass, isTinted = cfg.msgPreset === 'tinted';
  const blurPx = clamp(Number(cfg.msgBlur) || 0, 0, 32), satPct = clamp(Number(cfg.msgSaturate) || 100, 100, 200), radiusPx = clamp(Number(cfg.msgRadius) || 16, 6, 26);
  const backdropVal = blurPx > 0 ? `blur(${blurPx}px) saturate(${(satPct / 100).toFixed(2)})` : 'none';
  const touchBackdrop = capBackdropForTouch(backdropVal);
  const aiOn = cfg.msgAiMode !== 'auto' || !isAuto || bgGlass;
  const userOn = cfg.msgUserMode !== 'native' && (cfg.msgUserMode !== 'auto' || !isAuto || bgGlass);

  const aiAlpha = clamp(Number(cfg.msgAiOpacity) || 0, 0, 100) / 100, aiTransparent = cfg.msgAiMode === 'transparent';
  const fill = (role: 'msgAi' | 'msgUser', alpha: number, base: RgbTuple) => {
    const mode = cfg[`${role}Mode`], first = `${role}Color` as const, second = `${role}Color2` as const;
    const rgb = mode === 'color' || mode === 'gradient' ? hexToRgb(cfg[first], DEFAULTS[first]) : base;
    if (mode !== 'gradient') return { rgb, css: mode === 'transparent' ? 'transparent' : rgbaStr(rgb, alpha) };
    const end = hexToRgb(cfg[second], DEFAULTS[second]);
    return { rgb: mixRgb(rgb, end, 0.5), css: `linear-gradient(135deg,${rgbaStr(rgb, alpha)},${rgbaStr(end, alpha)})` };
  };
  const base: RgbTuple = pageDark ? [18, 22, 32] : [255, 255, 255];
  const { rgb: aiFill, css: aiBg } = fill('msgAi', aiAlpha,
    isTinted ? mixRgb(base, ctx.bgRgb, pageDark ? 0.42 : 0.36) : base);
  const aiEff = aiTransparent ? 0 : aiAlpha, aiSurfaceDark = rgbLuminance(mixRgb(ctx.bgRgb, aiFill, aiEff)) < 0.45;
  const aiD = aiTransparent ? { border: 'transparent', shadow: 'none' } : deco(cfg.msgBorder, cfg.msgShadow, aiSurfaceDark);

  const userAlpha = clamp(Number(cfg.msgUserOpacity) || 20, 10, 100) / 100;
  const { rgb: userFill, css: userBg } = fill('msgUser', userAlpha,
    isTinted ? ctx.accentRgb : mixRgb(ctx.accentRgb, pageDark ? [40, 52, 82] : [255, 255, 255], 0.25));
  const userD = deco(cfg.msgBorder, cfg.msgShadow === 'none' ? 'none' : 'soft', rgbLuminance(mixRgb(ctx.bgRgb, userFill, userAlpha)) < 0.45);

  const compAlpha = clamp(aiTransparent ? 0.78 : Math.max(aiAlpha + 0.14, 0.58), 0.45, 0.94);
  const compBase: RgbTuple = aiTransparent ? (ctx.bgDark ? [42, 42, 46] : [255, 255, 255]) : aiFill;
  const compDark = rgbLuminance(mixRgb(ctx.bgRgb, compBase, compAlpha)) < 0.45;
  const compD = deco(cfg.msgBorder === 'none' ? 'subtle' : cfg.msgBorder, cfg.msgShadow === 'none' ? 'soft' : cfg.msgShadow, compDark);
  const headerAlpha = clamp(compAlpha - 0.18, 0.32, 0.78), sideAlpha = clamp(compAlpha - 0.08, 0.42, 0.82);

  return {
    bgDark: ctx.bgDark, aiOn, userOn, aiTransparent, aiSurfaceDark, syncComposer: !!cfg.msgSyncComposer && (aiOn || userOn), radiusPx, backdropVal, touchBackdrop,
    aiBg, aiBackdrop: aiTransparent ? 'none' : backdropVal, aiBackdropTouch: aiTransparent ? 'none' : touchBackdrop, aiBorder: aiD.border, aiShadow: aiD.shadow, aiPad: aiTransparent ? '6px 2px' : '14px 18px',
    aiFg: aiOn ? computeReadableFg(aiFill, aiEff, ctx.bgRgb, pageDark) : '',
    userBg, userBackdrop: backdropVal, userBackdropTouch: touchBackdrop, userBorder: userD.border, userShadow: userD.shadow,
    userFg: userOn ? computeReadableFg(userFill, userAlpha, ctx.bgRgb, pageDark) : '',
    composerBg: rgbaStr(compBase, compAlpha), composerBorder: compD.border, composerShadow: compD.shadow,
    headerBg: rgbaStr(compBase, headerAlpha), sideBg: rgbaStr(compBase, sideAlpha),
    compFg: computeReadableFg(compBase, compAlpha, ctx.bgRgb, pageDark),
    sideFg: computeReadableFg(compBase, sideAlpha, ctx.bgRgb, pageDark),
    headerFg: computeReadableFg(compBase, headerAlpha, ctx.bgRgb, pageDark),
    sideBorder: compDark ? 'rgba(255,255,255,.10)' : 'rgba(15,23,42,.09)',
  };
}
