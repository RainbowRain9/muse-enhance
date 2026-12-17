// 导出统一样式解析器（v0.24 多风格，调研设计 §五）：排版模板 × 配色来源 × 明暗 ×
// 字体 × 密度解耦组合，解析为一份冻结的语义 Token 快照，PNG Canvas 与 PDF 打印共用。
// 只复用现有 Phycat 配色/自定义库/主题字段与对比度工具，不另起导出主题系统，
// 不开放任意 CSS/模板脚本；纯函数不读存储，自定义配色由调用方在任务创建时传入，
// 整个导出任务用同一份快照，中途切换聊天主题不影响已生成分片（I17/I18）。
import { isPhycatColor, resolveCustomPhycatPalette } from '../../config/phycat-palettes';
import { CALLOUT_META, getBgPreset, getPhycatTheme, PHYCAT_THEMES } from '../../config/presets';
import { clamp, mixRgb, parseRgb, rgbaStr, srgbRelativeLuminance, wcagContrast, type RgbTuple } from '../../core/utils';
import { computeReadableFg, fitContrast } from '../../runtime/tokens';
import type {
  CustomPhycatPalette, ExportDensity, ExportFontPref, ExportLayoutId, ExportPaletteSource,
  ExportTonePref, MuseConfig, PhycatFullPalette,
} from '../../types/config';

export type ExportTone = 'light' | 'dark';
export interface ExportTemplateDef {
  id: ExportLayoutId; label: string;
  /** 格式能力矩阵（调研设计 §6.7）：PNG 六模板、PDF 阅读/Phycat/极简，Markdown 独立文本模板。 */
  png: boolean; pdf: boolean;
  /** 本批是否已落地排版；未落地模板解析时回退阅读长图，后续批次翻转此标记并补布局分支。 */
  implemented: boolean;
  defaultTone?: ExportTone;
  padRatio: number; bodyPx: number;
}
/** 模板注册表：新增模板在此登记能力与默认指标，layout.ts 按 id 分支装饰，不写独立渲染器。 */
export const EXPORT_TEMPLATES: Record<ExportLayoutId, ExportTemplateDef> = {
  reader: { id: 'reader', label: '阅读长图', png: true, pdf: true, implemented: true, padRatio: 0.06, bodyPx: 30 },
  phycat: { id: 'phycat', label: 'Phycat 笔记', png: true, pdf: true, implemented: true, padRatio: 0.06, bodyPx: 30 },
  bubble: { id: 'bubble', label: '聊天气泡', png: true, pdf: false, implemented: false, padRatio: 0.05, bodyPx: 30 },
  document: { id: 'document', label: '极简文档', png: true, pdf: true, implemented: false, padRatio: 0.07, bodyPx: 29 },
  poster: { id: 'poster', label: '分享海报', png: true, pdf: false, implemented: false, padRatio: 0.09, bodyPx: 31 },
  terminal: { id: 'terminal', label: '开发者终端', png: true, pdf: false, implemented: false, defaultTone: 'dark', padRatio: 0.05, bodyPx: 29 },
};
export const EXPORT_LAYOUT_IDS = Object.keys(EXPORT_TEMPLATES) as ExportLayoutId[];

export const FONT_SANS = '-apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
export const FONT_SERIF = '"Source Han Serif SC","Noto Serif SC","Songti SC","SimSun",serif';
export const FONT_MONO = 'ui-monospace,"SF Mono",Consolas,"Noto Sans Mono CJK SC",monospace';

/** 语义颜色 Token：bg/fg/muted/accent/secondary/bold/italic/userBg/codeBg/codeFg/border/
 * calloutBg/tableBg/tableBorder/primary/gradStart/gradMid/gradEnd/h1..h6/h2Color/hl/hl-<color>，
 * 以及每种 Callout 的 callout:<kind>（边条）/calloutBg:<kind>/calloutTitle:<kind>。
 * 值恒为可直接用于 Canvas fillStyle 与打印 CSS 变量的安全颜色串（已合成透明度并校正对比度）。 */
export type ExportColors = Record<string, string>;
export interface ResolvedExportStyle {
  layout: ExportLayoutId; requestedLayout: ExportLayoutId;
  palette: ExportPaletteSource; paletteLabel: string;
  tone: ExportTone; font: ExportFontPref; density: ExportDensity;
  colors: ExportColors;
  fonts: { body: string; mono: string };
  metrics: { line: number; blockGap: number; msgGap: number; padRatio: number; bodyPx: number };
  decor: { heading: 'reader' | 'phycat'; highlight: 'block' | 'marker'; h1Align: 'left' | 'center'; h2Style: 'capsule' | 'twin' };
  /** 请求的模板未落地或配色失效时为 true（已回退），供界面轻提示。 */
  fellBack: boolean;
}
export interface ExportStyleOptions {
  /** 当前页面有效明暗（tone=auto 时跟随）。 */
  dark?: boolean;
  /** 自定义 Phycat 配色库快照（调用方 loadCustomPhycatPalettes() 传入，解析器不读存储）。 */
  customPalettes?: readonly CustomPhycatPalette[];
  /** 本次导出覆盖（选择器未保存的选择），缺省取 cfg 中的持久化偏好。 */
  layout?: ExportLayoutId; palette?: ExportPaletteSource; paletteId?: string;
  tone?: ExportTonePref; font?: ExportFontPref; density?: ExportDensity;
}

// 阅读长图固定色板（v0.23 原值，默认输出等价的锚点；勿改数值）。
const READER_BASE: Record<ExportTone, Record<string, string>> = {
  light: { bg: '#f7f5f0', fg: '#1f2328', muted: '#565f6e', accent: '#2f4fd0', userBg: '#e7ebfb', codeBg: '#ece9e1', codeFg: '#24292f', border: '#c6c0b2', calloutBg: '#edf1f7' },
  dark: { bg: '#1c1e24', fg: '#e8eaed', muted: '#aeb6c2', accent: '#9db9ff', userBg: '#2b3350', codeBg: '#131519', codeFg: '#e6e8eb', border: '#454c5a', calloutBg: '#232833' },
};
const READER_CALLOUT: Record<string, string> = {
  note: '#4d7dd1', abstract: '#2a9d8f', info: '#3a86c8', todo: '#4d7dd1', tip: '#2a9d8f',
  important: '#d64545', success: '#2e9e5b', question: '#b8860b', warning: '#d97b06', caution: '#c2410c',
  failure: '#d64545', danger: '#d64545', bug: '#d64545', example: '#7c5cd6', quote: '#8a8f98',
};
const READER_HL: Record<string, string> = {
  red: '#f6c9c9', orange: '#f8dcbc', yellow: '#f7ecc0', green: '#cdeccb', blue: '#c9def8', purple: '#e2d4f8',
};
/** Phycat 彩色高亮基色（与 runtime/style.css [data-mcb-hl] 同源）。 */
const HL_BASE: Record<string, string> = {
  red: '#ef4444', orange: '#f97316', yellow: '#eab308', green: '#22c55e', blue: '#3b82f6', purple: '#a855f7',
};
export const CALLOUT_KINDS = Object.keys(CALLOUT_META);

/** 解析合法颜色（hex/rgb/hsl，含透明度）为 [rgb, alpha]；非法返回 null。 */
function parseColorA(raw: string | undefined): [RgbTuple, number] | null {
  if (!raw || !isPhycatColor(raw)) return null;
  const s = raw.trim();
  let alpha = 1;
  if (s.startsWith('#')) {
    if (s.length === 5) alpha = parseInt(s[4] + s[4], 16) / 255;
    else if (s.length === 9) alpha = parseInt(s.slice(7, 9), 16) / 255;
  } else {
    const m = /\/\s*([\d.]+)(%?)\s*\)$/.exec(s) ?? /,\s*([\d.]+)(%?)\s*\)$/.exec(s);
    if (m) alpha = parseFloat(m[1]) / (m[2] ? 100 : 1);
  }
  const rgb = parseRgb(alpha <= 0.01 ? s.replace(/[\d.]+%?\s*\)$/, '1)') : s);
  return rgb ? [rgb, clamp(alpha, 0, 1)] : null;
}
/** 透明色与实际底色预合成，输出不透明安全颜色。 */
const q = (c: RgbTuple): RgbTuple => [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])];
const solid = (raw: string | undefined, over: RgbTuple, fallback: RgbTuple): RgbTuple => {
  const parsed = parseColorA(raw);
  return q(parsed ? mixRgb(over, parsed[0], parsed[1]) : fallback);
};
const css = (rgb: RgbTuple): string => rgbaStr(rgb, 1);
/** 前景色校正到与底色对比度 ≥ min（保色相，复用 fitContrast）；非法色用 fallback。 */
const fit = (raw: string | undefined, surface: RgbTuple, fallback: RgbTuple, min = 4.5): RgbTuple => {
  const c = solid(raw, surface, fallback);
  return wcagContrast(c, surface) >= min ? c : q(fitContrast(c, surface, min));
};

function readerColors(tone: ExportTone): ExportColors {
  const base = READER_BASE[tone], colors: ExportColors = { ...base };
  colors.primary = base.accent; colors.secondary = base.accent;
  colors.bold = base.fg; colors.italic = base.fg;
  colors.gradStart = base.accent; colors.gradMid = base.accent; colors.gradEnd = base.accent;
  colors.tableBg = base.codeBg; colors.tableBorder = base.border;
  for (let i = 1; i <= 6; i++) colors[`h${i}`] = base.fg;
  colors.h2Color = base.bg;
  colors.hl = READER_HL.yellow;
  for (const [k, v] of Object.entries(READER_HL)) colors[`hl-${k}`] = v;
  for (const kind of CALLOUT_KINDS) {
    colors[`callout:${kind}`] = READER_CALLOUT[kind] ?? base.accent;
    colors[`calloutBg:${kind}`] = base.calloutBg;
    colors[`calloutTitle:${kind}`] = READER_CALLOUT[kind] ?? base.accent;
  }
  return colors;
}

/** Phycat 全量配色 → 导出语义 Token（调研设计 §4.2）：标题/Callout/高亮/代码/表格体系。 */
function phycatColors(p: PhycatFullPalette, tone: ExportTone): ExportColors {
  const bg = solid(p['bg-color'], tone === 'dark' ? [28, 30, 36] : [247, 245, 240], tone === 'dark' ? [28, 30, 36] : [247, 245, 240]);
  const fg = fit(p['text-color'], bg, tone === 'dark' ? [232, 234, 237] : [31, 35, 40]);
  const primary = solid(p.primary, bg, fg);
  const codeBg = solid(p['code-block-bg'], bg, mixRgb(bg, fg, 0.06));
  const grad = [p['phycat-h2-gradient-start'], p['phycat-h2-gradient-middle'], p['phycat-h2-gradient-end']]
    .map((c) => solid(c, bg, primary));
  const h2Ink = solid(p['phycat-h2-color'], grad[1], [255, 255, 255]);
  // 胶囊标题是大字号粗体，梯度三色标均须 ≥3:1；色标跨度过大时向墨色反极点收敛，
  // 仍不达标退回双极点可读墨色（调研设计 §9.2）。
  let gradStops = grad;
  if (!grad.every((g) => wcagContrast(h2Ink, g) >= 3)) {
    const pole: RgbTuple = srgbRelativeLuminance(h2Ink) > 0.18 ? [0, 0, 0] : [255, 255, 255];
    for (let i = 1; i <= 9; i++) {
      const cand = grad.map((g) => q(mixRgb(g, pole, i / 10)));
      if (cand.every((g) => wcagContrast(h2Ink, g) >= 3)) { gradStops = cand; break; }
      gradStops = cand;
    }
  }
  const h2Color = gradStops.every((g) => wcagContrast(h2Ink, g) >= 3) ? css(h2Ink) : computeReadableFg(gradStops, 1, [bg]);
  // 用户消息底色：主色低浓度合成，浓度自动收敛到正文仍 ≥4.5:1。
  let userBg = bg;
  for (const a of [0.16, 0.12, 0.08, 0.04, 0]) { userBg = q(mixRgb(bg, primary, a)); if (wcagContrast(fg, userBg) >= 4.5) break; }
  const borderRaw = solid(p['border-color'], bg, mixRgb(bg, primary, 0.35));
  const border = wcagContrast(borderRaw, bg) >= 1.12 ? borderRaw : q(mixRgb(bg, primary, 0.35));
  const colors: ExportColors = {
    bg: css(bg), fg: css(fg),
    muted: css(fit(p['text-color-secondary'], bg, fg)),
    accent: css(fit(p.primary, bg, fg)), primary: css(primary), secondary: css(fit(p.secondary, bg, fg)),
    bold: css(fit(p.bold, bg, fg)), italic: css(fit(p.secondary, bg, fg)),
    userBg: css(userBg), codeBg: css(codeBg),
    codeFg: css(fit(p['code-normal'], codeBg, fg)),
    border: css(border),
    calloutBg: css(q(mixRgb(bg, primary, 0.07))),
    tableBg: css(solid(p['table-bg'], bg, mixRgb(bg, fg, 0.05))),
    tableBorder: css(solid(p['table-border-inner'], bg, border)),
    gradStart: css(gradStops[0]), gradMid: css(gradStops[1]), gradEnd: css(gradStops[2]), h2Color,
  };
  for (let i = 1; i <= 6; i++) colors[`h${i}`] = css(fit(p[`h${i}` as 'h1'], bg, fg, i <= 2 ? 3 : 4.5));
  // 荧光笔高亮：基色 48% 与底色合成（同聊天页），正文对比不足时自动降浓度。
  const marker = (raw: string): string => {
    const base = solid(raw, bg, primary);
    for (const a of [0.48, 0.36, 0.26, 0.16]) {
      const mixed = q(mixRgb(bg, base, a));
      if (wcagContrast(fg, mixed) >= 4.5) return css(mixed);
    }
    return css(q(mixRgb(bg, base, 0.1)));
  };
  colors.hl = marker(p.primary);
  for (const [k, v] of Object.entries(HL_BASE)) colors[`hl-${k}`] = marker(v);
  const tokens = p as Record<string, string>;
  for (const kind of CALLOUT_KINDS) {
    const coBg = solid(tokens[`phycat-callout-${kind}-background`], bg, mixRgb(bg, primary, 0.07));
    colors[`calloutBg:${kind}`] = css(coBg);
    colors[`callout:${kind}`] = css(fit(tokens[`phycat-callout-${kind}-border`], bg, primary, 3));
    colors[`calloutTitle:${kind}`] = css(fit(tokens[`phycat-callout-${kind}-title-color`], coBg, fg));
  }
  return colors;
}

/** 当前聊天主题的安全视觉投影（不读壁纸/任意 CSS/远程字体）：Phycat 开启取当前配色，
 * 否则由背景与气泡色派生阅读色板。 */
function currentColors(cfg: Partial<MuseConfig>, tone: ExportTone, custom: readonly CustomPhycatPalette[]): ExportColors {
  if (cfg.phycat) return phycatColors(currentPhycatPalette(cfg, tone, custom), tone);
  const base = readerColors(tone), bgRgb = parseRgb(base.bg)!;
  const bg = cfg.bgMode === 'color' ? solid(cfg.bgColor, bgRgb, bgRgb)
    : cfg.bgMode === 'preset' ? getBgPreset(cfg.bgPreset ?? '').baseRgb : bgRgb;
  const fg = fit(undefined, bg, parseRgb(base.fg)!);
  const accent = fit(cfg.msgUserColor, bg, parseRgb(base.accent)!);
  let userBg = bg;
  for (const a of [0.16, 0.1, 0.05, 0]) { userBg = q(mixRgb(bg, solid(cfg.msgUserColor, bg, accent), a)); if (wcagContrast(fg, userBg) >= 4.5) break; }
  return {
    ...base, bg: css(bg), fg: css(fg), muted: css(fit(undefined, bg, parseRgb(base.muted)!)),
    accent: css(accent), primary: css(accent), secondary: css(accent), bold: css(fg), italic: css(fg),
    userBg: css(userBg), codeBg: css(mixRgb(bg, fg, 0.06)), codeFg: css(fg),
    border: css(mixRgb(bg, fg, 0.28)), calloutBg: css(mixRgb(bg, accent, 0.08)),
    tableBg: css(mixRgb(bg, fg, 0.06)), tableBorder: css(mixRgb(bg, fg, 0.28)),
    gradStart: css(accent), gradMid: css(accent), gradEnd: css(accent),
  };
}
function currentPhycatPalette(cfg: Partial<MuseConfig>, tone: ExportTone, custom: readonly CustomPhycatPalette[]): PhycatFullPalette {
  const rec = cfg.phycatCustomId ? custom.find((p) => p.id === cfg.phycatCustomId) : undefined;
  return rec ? resolveCustomPhycatPalette(rec, tone) : getPhycatTheme(cfg.phycatTheme)[tone];
}

const DENSITY: Record<ExportDensity, { line: number; gap: number }> = {
  compact: { line: 1.45, gap: 0.72 }, normal: { line: 1.6, gap: 1 }, relaxed: { line: 1.78, gap: 1.35 },
};

/** 唯一解析入口：选择 + 当前配置 → 冻结样式快照。非法/已删配色与未落地模板自动回退。 */
export function resolveExportStyle(cfg: Partial<MuseConfig>, opts: ExportStyleOptions = {}): ResolvedExportStyle {
  const requestedLayout = opts.layout ?? cfg.exportLayout ?? 'reader';
  const def = EXPORT_TEMPLATES[requestedLayout] ?? EXPORT_TEMPLATES.reader;
  const layout = def.implemented ? def.id : 'reader';
  const palette = opts.palette ?? cfg.exportPalette ?? 'default';
  const paletteId = opts.paletteId ?? cfg.exportPaletteId ?? '';
  const tonePref = opts.tone ?? cfg.exportTone ?? 'auto';
  const tone: ExportTone = tonePref === 'light' || tonePref === 'dark' ? tonePref
    : def.defaultTone && layout === def.id && palette === 'default' ? def.defaultTone
    : opts.dark ? 'dark' : 'light';
  const font = opts.font ?? cfg.exportFont ?? 'auto';
  const density = opts.density ?? cfg.exportDensity ?? 'normal';
  const custom = opts.customPalettes ?? [];
  let fellBack = layout !== requestedLayout, paletteLabel = '模板推荐', colors: ExportColors;
  if (palette === 'phycat') {
    const theme = PHYCAT_THEMES.find((t) => t.id === paletteId);
    if (!theme) fellBack = true;
    paletteLabel = theme?.label ?? '模板推荐';
    colors = theme ? phycatColors(theme[tone], tone) : layout === 'phycat' ? phycatColors(currentPhycatPalette(cfg, tone, custom), tone) : readerColors(tone);
  } else if (palette === 'custom') {
    const rec = custom.find((p) => p.id === paletteId);
    if (!rec) fellBack = true;
    paletteLabel = rec?.label ?? '模板推荐';
    colors = rec ? phycatColors(resolveCustomPhycatPalette(rec, tone), tone)
      : layout === 'phycat' ? phycatColors(currentPhycatPalette(cfg, tone, custom), tone) : readerColors(tone);
  } else if (palette === 'current') {
    paletteLabel = '跟随当前主题';
    colors = currentColors(cfg, tone, custom);
  } else if (layout === 'phycat') {
    paletteLabel = '跟随当前 Phycat';
    colors = phycatColors(currentPhycatPalette(cfg, tone, custom), tone);
  } else {
    colors = readerColors(tone);
  }
  const d = DENSITY[density] ?? DENSITY.normal;
  const bodyFont = font === 'serif' ? FONT_SERIF : font === 'mono' || (font === 'auto' && layout === 'terminal') ? FONT_MONO : FONT_SANS;
  return Object.freeze({
    layout, requestedLayout, palette, paletteLabel, tone, font, density,
    colors: Object.freeze(colors),
    fonts: Object.freeze({ body: bodyFont, mono: FONT_MONO }),
    metrics: Object.freeze({
      line: d.line, blockGap: 0.55 * d.gap, msgGap: 1.1 * d.gap,
      padRatio: EXPORT_TEMPLATES[layout].padRatio, bodyPx: EXPORT_TEMPLATES[layout].bodyPx,
    }),
    decor: Object.freeze({
      heading: layout === 'phycat' ? 'phycat' as const : 'reader' as const,
      highlight: layout === 'phycat' ? 'marker' as const : 'block' as const,
      h1Align: cfg.phycatH1Align === 'center' ? 'center' as const : 'left' as const,
      h2Style: cfg.phycatH2Style === 'capsule' ? 'capsule' as const : 'twin' as const,
    }),
    fellBack,
  });
}
