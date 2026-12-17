import { DEFAULTS } from '../config/defaults';
import { getBgPreset, FONT_PRESETS, MONO_PRESETS } from '../config/presets';
import { resolvePhycatPalette } from '../config/phycat-palettes';
import { clamp, formatFontFamily, hexToRgb, mixRgb, normalizeHex, parseRgb, rgbaStr, rgbLuminance, srgbRelativeLuminance, wcagContrast, type RgbTuple } from '../core/utils';
import type { MsgBorderStyle, MsgShadowStyle, MuseConfig } from '../types/config';

export interface SampledBg { mean: RgbTuple; lo: RgbTuple; hi: RgbTuple }
export type BgSample = RgbTuple | SampledBg | null;
export interface BgContext { bgRgb: RgbTuple; bgBounds: RgbTuple[]; accentRgb: RgbTuple; bgDark: boolean; pageDark: boolean }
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

const IMAGE_URL_RE = /^(https:\/\/|data:image\/|blob:)/i;
const imageCss = (src: string, pos: string, fit: 'cover' | 'contain' | 'tile') =>
  `url("${src.replace(/["\\]/g, '\\$&')}") ${pos} / ${fit === 'tile' ? 'auto' : fit} ${fit === 'tile' ? 'repeat' : 'no-repeat'}`;

export interface BgView {
  active: boolean; src: string; paint: string; previewCss: string; mediaBackground: string;
  imgDisplay: 'none' | 'block'; objectFit: 'cover' | 'contain'; objectPosition: string;
}

export function resolveBgView(cfg: MuseConfig, pageDark: boolean, sampled: RgbTuple | null, localUrl = ''): BgView {
  const active = cfg.bgMode !== 'off';
  const raw = __MCB_STORE_SUBSET__ ? '' : String(cfg.bgImageUrl || '').trim(); // store subset: preset/local only, URL retained not loaded
  const src = active && cfg.bgMode === 'image' ? ((cfg.bgHasLocal && localUrl) || (IMAGE_URL_RE.test(raw) ? raw : '')) : '';
  const pos = `center ${cfg.bgPos}`;
  const paint = resolveBgPaintCss(cfg, sampled, pageDark);
  const image = src ? imageCss(src, pos, cfg.bgFit) : '';
  const previewCss = cfg.bgMode === 'preset' || cfg.bgMode === 'color' ? paint : image;
  const mediaBackground = cfg.bgMode !== 'image' ? paint
    : src ? (cfg.bgFit === 'tile' ? image : '') : (sampled ? paint : '');
  return {
    active, src, paint, previewCss, mediaBackground,
    imgDisplay: cfg.bgMode === 'image' && src && cfg.bgFit !== 'tile' ? 'block' : 'none',
    objectFit: cfg.bgFit === 'contain' ? 'contain' : 'cover', objectPosition: pos,
  };
}

export function getEffectiveBgContext(cfg: MuseConfig, pageDark: boolean, sampled: BgSample): BgContext {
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
    const mean = sampled ? ('mean' in sampled ? sampled.mean : sampled) : null;
    bgRgb = mean ?? (pageDark ? [24, 28, 40] : [228, 234, 244]);
    if (mean) accentRgb = mean;
  }
  // Image text sits on local extremes, not the mean: judge fg against the luminance-quantile bounds.
  let bgBounds: RgbTuple[] = cfg.bgMode === 'image' && sampled && 'mean' in sampled ? [sampled.lo, sampled.hi] : [bgRgb];
  const pct = cfg.bgMode === 'off' ? 0 : getActiveOverlay(cfg);
  if (pct > 0) {
    const dark = cfg.bgOverlayTone === 'dark' || (cfg.bgOverlayTone !== 'light' && rgbLuminance(bgRgb) < 0.45);
    const pole: RgbTuple = dark ? [11, 14, 21] : [255, 255, 255];
    bgRgb = mixRgb(bgRgb, pole, pct / 100);
    bgBounds = bgBounds.map((b) => mixRgb(b, pole, pct / 100));
  }
  return { bgRgb, bgBounds, accentRgb, bgDark: rgbLuminance(bgRgb) < 0.45, pageDark };
}

const FG_POLES = [['#ffffff', [255, 255, 255], [0, 0, 0]], ['#030508', [3, 5, 8], [255, 255, 255]]] as const;
const asList = (v: RgbTuple | RgbTuple[]): RgbTuple[] => (Array.isArray(v[0]) ? v as RgbTuple[] : [v as RgbTuple]);
/** Explicit verified ink (never '' trusting the host): the pole whose worst contrast over every
 * fill end (gradient) and background bound (image quantiles) is highest. */
// A gradient's worst contrast can sit strictly inside the segment (relative luminance is
// convex along sRGB interpolation), so judging only the ends can pass AA at both ends while
// the middle fails (counterexample #f00000 -> #009600: ends 4.57/5.21, middle 2.73).
// Judge ends plus quarter points; emitted fills stay the two ends.
const judgedFills = (fills: RgbTuple[]): RgbTuple[] => fills.length === 2
  ? [fills[0], mixRgb(fills[0], fills[1], 0.25), mixRgb(fills[0], fills[1], 0.5), mixRgb(fills[0], fills[1], 0.75), fills[1]]
  : fills;
export function computeReadableFg(fill: RgbTuple | RgbTuple[], fillAlpha: number, bg: RgbTuple | RgbTuple[], _pageDark?: boolean): string {
  let best = FG_POLES[0][0] as string, bestCr = -1;
  for (const [name, ink] of FG_POLES) {
    let cr = Infinity;
    for (const f of judgedFills(asList(fill))) for (const b of asList(bg)) cr = Math.min(cr, wcagContrast(mixRgb(b, f, clamp(fillAlpha, 0, 1)), ink));
    if (cr > bestCr) { bestCr = cr; best = name; }
  }
  return best;
}
/** Like computeReadableFg, but when no ink reaches 4.5:1 on every end/bound (e.g. black→white
 * gradient, or a translucent fill over a high-contrast photo) the fill is pulled toward the ink's
 * opposite pole and its alpha raised just enough (smallest step) to guarantee AA everywhere. */
export function readableSurface(fills: RgbTuple[], alpha: number, bgs: RgbTuple[]): { fills: RgbTuple[]; alpha: number; fg: string } {
  const worst = (fs: RgbTuple[], a: number, ink: RgbTuple) => Math.min(...judgedFills(fs).flatMap((f) => bgs.map((b) => wcagContrast(mixRgb(b, f, a), ink))));
  let pick: { fills: RgbTuple[]; alpha: number; fg: string; s: number } | null = null;
  for (const [name, ink, pole] of FG_POLES) {
    for (let i = 0; i <= 50; i++) {
      const s = i / 50, a = Math.ceil((alpha + (1 - alpha) * s) * 100) / 100, fs = fills.map((f) => mixRgb(f, pole, s).map(Math.round) as unknown as RgbTuple); // judged as emitted (rounded), so AA cannot dip on rounding
      if (worst(fs, a, ink) >= 4.5) { if (!pick || s < pick.s) pick = { fills: fs, alpha: a, fg: name, s }; break; }
    }
  }
  return pick ?? { fills, alpha: 1, fg: computeReadableFg(fills, 1, bgs) };
}

/** Accent CSS variables: ink and ring for plain surfaces, plus the selected-state tint and the ink read on top of it. */
export type AccentTokens = { 'mcb-accent': string; 'v2-ring': string; 'v2-active-ring': string; 'v2-active-bg': string; 'v2-active-fg': string };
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
  return { 'mcb-accent': rgbaStr(ink, 1), 'v2-ring': rgbaStr(ring, 1), 'v2-active-ring': rgbaStr(ring, 1), 'v2-active-bg': rgbaStr(ring, a), 'v2-active-fg': rgbaStr(fitContrast(ink, surface, 4.5, mixRgb(surface, ring, a)), 1) };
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

export function resolveMessageStyleTokens(cfg: MuseConfig, pageDark: boolean, sampled: BgSample): MessageStyleTokens {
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
    const ends = mode === 'gradient' ? [rgb, hexToRgb(cfg[second], DEFAULTS[second])] : [rgb];
    if (mode === 'transparent') return { rgb, css: 'transparent', fg: computeReadableFg(ends, 0, ctx.bgBounds) };
    const r = readableSurface(ends, alpha, ctx.bgBounds);
    const css = r.fills.length > 1 ? `linear-gradient(135deg,${r.fills.map((f) => rgbaStr(f, r.alpha)).join(',')})` : rgbaStr(r.fills[0], r.alpha);
    return { rgb: mixRgb(r.fills[0], r.fills.at(-1)!, 0.5), css, fg: r.fg };
  };
  const base: RgbTuple = pageDark ? [18, 22, 32] : [255, 255, 255];
  const { rgb: aiFill, css: aiBg, fg: aiFg } = fill('msgAi', aiAlpha,
    isTinted ? mixRgb(base, ctx.bgRgb, pageDark ? 0.42 : 0.36) : base);
  const aiEff = aiTransparent ? 0 : aiAlpha, aiSurfaceDark = rgbLuminance(mixRgb(ctx.bgRgb, aiFill, aiEff)) < 0.45;
  const aiD = aiTransparent ? { border: 'transparent', shadow: 'none' } : deco(cfg.msgBorder, cfg.msgShadow, aiSurfaceDark);

  const userAlpha = clamp(Number(cfg.msgUserOpacity) || 20, 10, 100) / 100;
  const { rgb: userFill, css: userBg, fg: userFg } = fill('msgUser', userAlpha,
    isTinted ? ctx.accentRgb : mixRgb(ctx.accentRgb, pageDark ? [40, 52, 82] : [255, 255, 255], 0.25));
  const userD = deco(cfg.msgBorder, cfg.msgShadow === 'none' ? 'none' : 'soft', rgbLuminance(mixRgb(ctx.bgRgb, userFill, userAlpha)) < 0.45);

  const compAlpha = clamp(aiTransparent ? 0.78 : Math.max(aiAlpha + 0.14, 0.58), 0.45, 0.94);
  const compBase: RgbTuple = aiTransparent ? (ctx.bgDark ? [42, 42, 46] : [255, 255, 255]) : aiFill;
  const compDark = rgbLuminance(mixRgb(ctx.bgRgb, compBase, compAlpha)) < 0.45;
  const compD = deco(cfg.msgBorder === 'none' ? 'subtle' : cfg.msgBorder, cfg.msgShadow === 'none' ? 'soft' : cfg.msgShadow, compDark);
  const headerAlpha = clamp(compAlpha - 0.18, 0.32, 0.78), sideAlpha = clamp(compAlpha - 0.08, 0.42, 0.82);

  const comp = readableSurface([compBase], compAlpha, ctx.bgBounds), head = readableSurface([compBase], headerAlpha, ctx.bgBounds), side = readableSurface([compBase], sideAlpha, ctx.bgBounds);
  return {
    bgDark: ctx.bgDark, aiOn, userOn, aiTransparent, aiSurfaceDark, syncComposer: !!cfg.msgSyncComposer && (aiOn || userOn), radiusPx, backdropVal, touchBackdrop,
    aiBg, aiBackdrop: aiTransparent ? 'none' : backdropVal, aiBackdropTouch: aiTransparent ? 'none' : touchBackdrop, aiBorder: aiD.border, aiShadow: aiD.shadow, aiPad: aiTransparent ? '6px 2px' : '14px 18px',
    aiFg: aiOn ? aiFg : '',
    userBg, userBackdrop: backdropVal, userBackdropTouch: touchBackdrop, userBorder: userD.border, userShadow: userD.shadow,
    userFg: userOn ? userFg : '',
    composerBg: rgbaStr(comp.fills[0], comp.alpha), composerBorder: compD.border, composerShadow: compD.shadow,
    headerBg: rgbaStr(head.fills[0], head.alpha), sideBg: rgbaStr(side.fills[0], side.alpha),
    compFg: comp.fg, sideFg: side.fg, headerFg: head.fg,
    sideBorder: compDark ? 'rgba(255,255,255,.10)' : 'rgba(15,23,42,.09)',
  };
}

/** Shared surface-material computation (astra P2-1): Timeline directory and side panel are
 * first-frame declarative material — pure Token math resolved synchronously in tokens.ts at
 * document-start, NOT plugin lifecycle. Only Timeline's directory DOM is a FeaturePlugin;
 * the panel has no lifecycle at all (features/panel/settings.ts is controls only), so no
 * empty panel plugin exists. Bubble material shares the follow source (msg*) but keeps its
 * contrast-solving path in resolveMessageStyleTokens. */
type SurfaceDims = readonly [mode: string, c1: string, c2: string, op: number, blur: number, sat: number, rad: number, border: string, shadow: string];
const bubbleDims = (cfg: MuseConfig): SurfaceDims =>
  [cfg.msgAiMode, cfg.msgAiColor, cfg.msgAiColor2, cfg.msgAiOpacity, cfg.msgBlur, cfg.msgSaturate, cfg.msgRadius, cfg.msgBorder, cfg.msgShadow];
function surfaceMaterialVars(prefix: 'tl' | 'pn', [mode, c1, c2, op, blur, sat, rad, border, shadow]: SurfaceDims): Record<string, string> {
  const mix = (c: string) => `color-mix(in srgb, ${c} ${op}%, #0000)`;
  return {
    [`${prefix}Bg`]: mode === 'transparent' ? '#0000' : mode === 'gradient' ? `linear-gradient(135deg, ${mix(c1)}, ${mix(c2)})` : mix(mode === 'color' ? c1 : `var(--mcb-${prefix}-paper)`),
    [`${prefix}Backdrop`]: `blur(${blur}px) saturate(${sat}%)`, [`${prefix}Radius`]: `${rad}px`,
    [`${prefix}Border`]: border === 'none' ? '#0000' : border === 'luminous' ? `color-mix(in srgb, var(--mcb-${prefix}-tint) 38%, var(--mcb-${prefix}-edge))` : `var(--mcb-${prefix}-edge)`,
    [`${prefix}Shadow`]: shadow === 'none' ? 'none' : `${shadow === 'float' ? '0 20px 52px' : '0 12px 36px'} var(--mcb-${prefix}-shade), inset 0 1px var(--mcb-${prefix}-edge)`,
  };
}

/** Timeline directory material: follow mirrors the bubble (msg*) dimensions live; legacy solid
 * forces full opacity and no blur without rewriting the stored fields. */
export const resolveTimelineVars = (cfg: MuseConfig): Record<string, string> => {
  const solid = !cfg.timelineFollow && cfg.timelineStyle === 'solid';
  return surfaceMaterialVars('tl', cfg.timelineFollow ? bubbleDims(cfg)
    : [cfg.timelineMode, cfg.timelineColor, cfg.timelineColor2, solid ? 100 : cfg.timelineOpacity, solid ? 0 : cfg.timelineBlur, cfg.timelineSaturate, cfg.timelineRadius, cfg.timelineBorder, cfg.timelineShadow]);
};

/** Side panel material (native left chat list & status page): follow mirrors the AI bubble dims live. */
export const resolvePanelVars = (cfg: MuseConfig): Record<string, string> =>
  surfaceMaterialVars('pn', cfg.panelFollow ? bubbleDims(cfg)
    : [cfg.panelMode, cfg.panelColor, cfg.panelColor2, cfg.panelOpacity, cfg.panelBlur, cfg.panelSaturate, cfg.panelRadius, cfg.panelBorder, cfg.panelShadow]);
