import { BG_PRESETS, FONT_PRESETS, MONO_PRESETS, PHYCAT_THEMES } from '../config/presets';
import { clamp, formatFontFamily, hexToRgb, mixRgb, normalizeHex, rgbaStr, rgbLuminance, srgbRelativeLuminance, type RgbTuple } from '../core/utils';
import type { MsgBorderStyle, MsgShadowStyle, MuseConfig } from '../types/config';

export interface BgContext { bgRgb: RgbTuple; accentRgb: RgbTuple; bgDark: boolean; pageDark: boolean }
export interface MessageStyleTokens {
  aiOn: boolean; userOn: boolean; aiTransparent: boolean; aiSurfaceDark: boolean; syncComposer: boolean;
  radiusPx: number; backdropVal: string;
  aiBg: string; aiBackdrop: string; aiBorder: string; aiShadow: string; aiPad: string; aiFg: string;
  userBg: string; userBackdrop: string; userBorder: string; userShadow: string; userFg: string;
  composerBg: string; composerBorder: string; composerShadow: string; headerBg: string; sideBg: string;
  compFg: string; sideFg: string; headerFg: string; sideBorder: string;
}

export const resolveBodyFont = (cfg: MuseConfig): string =>
  cfg.fontPreset === 'custom' ? formatFontFamily(cfg.customFont, 'sans-serif') : (FONT_PRESETS.find((p) => p.id === cfg.fontPreset)?.family || '');
export const resolveMonoFont = (cfg: MuseConfig): string =>
  cfg.monoPreset === 'custom' ? formatFontFamily(cfg.customMono, 'monospace') : (MONO_PRESETS.find((p) => p.id === cfg.monoPreset)?.family || '');
export const getActiveOverlay = (cfg: MuseConfig): number => clamp(Number(cfg.bgMode === 'image' ? cfg.bgOverlay : cfg.bgToneOverlay) || 0, 0, 90);
export function setActiveOverlay(cfg: MuseConfig, value: number | string): void {
  const pct = clamp(Number(value) || 0, 0, 90);
  if (cfg.bgMode === 'image') cfg.bgOverlay = pct; else cfg.bgToneOverlay = pct;
}

export function resolveScrimColor(cfg: MuseConfig, pageDark: boolean): string {
  const pct = getActiveOverlay(cfg);
  if (pct <= 0) return 'transparent';
  const dark = cfg.bgOverlayTone === 'dark' ? true : cfg.bgOverlayTone === 'light' ? false
    : cfg.bgMode === 'preset' ? (BG_PRESETS.find((x) => x.id === cfg.bgPreset) || BG_PRESETS[0]).tone === 'dark'
    : cfg.bgMode === 'color' ? rgbLuminance(hexToRgb(cfg.bgColor)) < 0.42 : pageDark;
  return dark ? `rgba(11,14,21,${(pct / 100).toFixed(2)})` : `rgba(255,255,255,${(pct / 100).toFixed(2)})`;
}

export function resolveBgPaintCss(cfg: MuseConfig, ambientRgb: RgbTuple | null, pageDark: boolean): string {
  if (cfg.bgMode === 'preset') return (BG_PRESETS.find((x) => x.id === cfg.bgPreset) || BG_PRESETS[0]).css;
  if (cfg.bgMode === 'color') return normalizeHex(cfg.bgColor);
  if (cfg.bgMode === 'image' && ambientRgb) return rgbaStr(ambientRgb, 1);
  return pageDark ? '#12141c' : '#f8fafc';
}

export function getEffectiveBgContext(cfg: MuseConfig, pageDark: boolean, sampled: RgbTuple | null): BgContext {
  const phy = PHYCAT_THEMES.find((t) => t.id === cfg.phycatTheme) || PHYCAT_THEMES[0];
  let bgRgb: RgbTuple = pageDark ? [18, 20, 28] : [248, 250, 252];
  let accentRgb: RgbTuple = hexToRgb((pageDark ? phy.dark : phy.light).primary, '#4d6bfe');
  if (cfg.bgMode === 'preset') {
    const p = BG_PRESETS.find((x) => x.id === cfg.bgPreset) || BG_PRESETS[0];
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

/** WCAG AA >= 4.5:1 proven foreground selector (crossover L* = 0.1823 with #fff/#030508 guarantees min CR >= 4.520). */
export function computeReadableFg(fillRgb: RgbTuple, fillAlpha: number, bgRgb: RgbTuple, pageDark: boolean): string {
  const L = srgbRelativeLuminance(mixRgb(bgRgb, fillRgb, clamp(fillAlpha, 0, 1)));
  if (!pageDark) return L >= 0.2425 ? '' : (L < 0.1823 ? '#ffffff' : '#030508');
  return L <= 0.15 ? '' : (L >= 0.1823 ? '#030508' : '#ffffff');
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
  const aiOn = !isAuto || bgGlass, userOn = !isAuto ? cfg.msgUserMode !== 'native' : bgGlass;

  const aiAlpha = clamp(Number(cfg.msgAiOpacity) || 0, 0, 100) / 100, aiTransparent = cfg.msgAiMode === 'transparent';
  let aiBg = 'transparent', aiFill: RgbTuple = pageDark ? [20, 24, 34] : [255, 255, 255];
  if (!aiTransparent) {
    if (cfg.msgAiMode === 'color') { aiFill = hexToRgb(cfg.msgAiColor, '#ffffff'); aiBg = rgbaStr(aiFill, aiAlpha); }
    else if (cfg.msgAiMode === 'gradient') {
      const c1 = hexToRgb(cfg.msgAiColor, '#ffffff'), c2 = hexToRgb(cfg.msgAiColor2, '#eef2ff');
      aiFill = mixRgb(c1, c2, 0.5); aiBg = `linear-gradient(135deg,${rgbaStr(c1, aiAlpha)},${rgbaStr(c2, aiAlpha)})`;
    } else {
      const base: RgbTuple = pageDark ? [18, 22, 32] : [255, 255, 255];
      aiFill = isTinted ? mixRgb(base, ctx.bgRgb, pageDark ? 0.42 : 0.36) : base; aiBg = rgbaStr(aiFill, aiAlpha);
    }
  }
  const aiEff = aiTransparent ? 0 : aiAlpha, aiSurfaceDark = rgbLuminance(mixRgb(ctx.bgRgb, aiFill, aiEff)) < 0.45;
  const aiD = aiTransparent ? { border: 'transparent', shadow: 'none' } : deco(cfg.msgBorder, cfg.msgShadow, aiSurfaceDark);

  const userAlpha = clamp(Number(cfg.msgUserOpacity) || 20, 10, 100) / 100;
  let userBg = 'transparent', userFill: RgbTuple = ctx.accentRgb;
  if (cfg.msgUserMode === 'color') { userFill = hexToRgb(cfg.msgUserColor, '#4d6bfe'); userBg = rgbaStr(userFill, userAlpha); }
  else if (cfg.msgUserMode === 'gradient') {
    const c1 = hexToRgb(cfg.msgUserColor, '#4d6bfe'), c2 = hexToRgb(cfg.msgUserColor2, '#8b5cf6');
    userFill = mixRgb(c1, c2, 0.5); userBg = `linear-gradient(135deg,${rgbaStr(c1, userAlpha)},${rgbaStr(c2, userAlpha)})`;
  } else {
    userFill = isTinted ? ctx.accentRgb : mixRgb(ctx.accentRgb, pageDark ? [40, 52, 82] : [255, 255, 255], 0.25); userBg = rgbaStr(userFill, userAlpha);
  }
  const userD = deco(cfg.msgBorder, cfg.msgShadow === 'none' ? 'none' : 'soft', rgbLuminance(mixRgb(ctx.bgRgb, userFill, userAlpha)) < 0.45);

  const compAlpha = clamp(aiTransparent ? 0.78 : Math.max(aiAlpha + 0.14, 0.58), 0.45, 0.94);
  const compBase: RgbTuple = aiTransparent ? (ctx.bgDark ? [42, 42, 46] : [255, 255, 255]) : aiFill;
  const compDark = rgbLuminance(mixRgb(ctx.bgRgb, compBase, compAlpha)) < 0.45;
  const compD = deco(cfg.msgBorder === 'none' ? 'subtle' : cfg.msgBorder, cfg.msgShadow === 'none' ? 'soft' : cfg.msgShadow, compDark);
  const headerAlpha = clamp(compAlpha - 0.18, 0.32, 0.78), sideAlpha = clamp(compAlpha - 0.08, 0.42, 0.82);

  return {
    aiOn, userOn, aiTransparent, aiSurfaceDark, syncComposer: !!cfg.msgSyncComposer && (aiOn || userOn), radiusPx, backdropVal,
    aiBg, aiBackdrop: aiTransparent ? 'none' : backdropVal, aiBorder: aiD.border, aiShadow: aiD.shadow, aiPad: aiTransparent ? '6px 2px' : '14px 18px',
    aiFg: aiOn ? computeReadableFg(aiFill, aiEff, ctx.bgRgb, pageDark) : '',
    userBg, userBackdrop: backdropVal, userBorder: userD.border, userShadow: userD.shadow,
    userFg: userOn ? computeReadableFg(userFill, userAlpha, ctx.bgRgb, pageDark) : '',
    composerBg: rgbaStr(compBase, compAlpha), composerBorder: compD.border, composerShadow: compD.shadow,
    headerBg: rgbaStr(compBase, headerAlpha), sideBg: rgbaStr(compBase, sideAlpha),
    compFg: computeReadableFg(compBase, compAlpha, ctx.bgRgb, pageDark),
    sideFg: computeReadableFg(compBase, sideAlpha, ctx.bgRgb, pageDark),
    headerFg: computeReadableFg(compBase, headerAlpha, ctx.bgRgb, pageDark),
    sideBorder: compDark ? 'rgba(255,255,255,.10)' : 'rgba(15,23,42,.09)',
  };
}
