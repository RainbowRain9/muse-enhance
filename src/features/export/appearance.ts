// 导出统一样式解析器（v0.24 多风格，调研设计 §五）：排版模板 × 配色来源 × 明暗 ×
// 字体 × 密度解耦组合，解析为一份冻结的语义 Token 快照，PNG Canvas 与 PDF 打印共用。
// 只复用现有 Phycat 配色/自定义库/主题字段与对比度工具，不另起导出主题系统，
// 不开放任意 CSS/模板脚本；纯函数不读存储，自定义配色由调用方在任务创建时传入，
// 整个导出任务用同一份快照，中途切换聊天主题不影响已生成分片（I17/I18）。
import { isPhycatColor, resolveCustomPhycatPalette } from '../../config/phycat-palettes';
import { CALLOUT_META, FONT_PRESETS, getBgPreset, getPhycatTheme, PHYCAT_THEMES } from '../../config/presets';
import { clamp, mixRgb, parseRgb, rgbaStr, srgbRelativeLuminance, wcagContrast, type RgbTuple } from '../../core/utils';
import { computeReadableFg, fitContrast, readableSurface, resolveBodyFont, resolveMonoFont } from '../../runtime/tokens';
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
  bubble: { id: 'bubble', label: '聊天气泡', png: true, pdf: false, implemented: true, padRatio: 0.05, bodyPx: 30 },
  document: { id: 'document', label: '极简文档', png: true, pdf: true, implemented: true, padRatio: 0.07, bodyPx: 29 },
  poster: { id: 'poster', label: '分享海报', png: true, pdf: false, implemented: true, padRatio: 0.09, bodyPx: 31 },
  terminal: { id: 'terminal', label: '开发者终端', png: true, pdf: false, implemented: true, defaultTone: 'dark', padRatio: 0.05, bodyPx: 29 },
};
export const EXPORT_LAYOUT_IDS = Object.keys(EXPORT_TEMPLATES) as ExportLayoutId[];

export const FONT_SANS = '-apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
export const FONT_SERIF = '"Source Han Serif SC","Noto Serif SC","Songti SC","SimSun",serif';
export const FONT_MONO = 'ui-monospace,"SF Mono",Consolas,"Noto Sans Mono CJK SC",monospace';
/** 导出字体选项（UI 共用）：只取现有字体体系的族名栈，不加载任意外部字体 URL；
 * 具名 WebFont 仅当页面已加载/系统已装时生效，否则按栈回退（Canvas 实测度量）。 */
export const EXPORT_FONT_OPTIONS: [ExportFontPref, string][] = [
  ['auto', '自动（随风格）'], ['chat', '跟随聊天字体'], ['sans', '系统无衬线'], ['serif', '衬线'],
  ['noto-serif', '思源宋体'], ['noto-sans', '思源黑体'], ['wenkai', '霞鹜文楷'],
  ['harmony', 'HarmonyOS Sans'], ['misans', 'MiSans'], ['sarasa', '更纱黑体'], ['mono', '等宽'],
];
const PRESET_FONT: Record<string, string> = {
  'noto-serif': 'noto-serif', 'noto-sans': 'noto-sans', wenkai: 'lxgw-wenkai',
  harmony: 'harmony', misans: 'misans', sarasa: 'sarasa',
};
/** 字号/行高/宽度钳制吸附（与唯一清洗器同口径，解析器对直传 opts 再守一遍 I18）。 */
export const clampExportFontSize = (n: number): number => (!Number.isFinite(n) || n <= 0 ? 0 : clamp(Math.round(n * 2) / 2, 13, 20));
export const clampExportLineHeight = (n: number): number => (!Number.isFinite(n) || n <= 0 ? 0 : clamp(Math.round(n * 20) / 20, 1.4, 2));
export const clampPngWidth = (n: number): number => (!Number.isFinite(n) ? 1080 : clamp(Math.round(n / 20) * 20, 480, 1920));

/** 语义颜色 Token：bg/fg/muted/accent/secondary/bold/italic/userBg/codeBg/codeFg/border/
 * calloutBg/tableBg/tableBorder/primary/gradStart/gradMid/gradEnd/h1..h6/h2Color/hl/hl-<color>，
 * 以及每种 Callout 的 callout:<kind>（边条）/calloutBg:<kind>/calloutTitle:<kind>。
 * 值恒为可直接用于 Canvas fillStyle 与打印 CSS 变量的安全颜色串（已合成透明度并校正对比度）。 */
export type ExportColors = Record<string, string>;
export interface ResolvedExportStyle {
  layout: ExportLayoutId; requestedLayout: ExportLayoutId;
  palette: ExportPaletteSource; paletteLabel: string;
  tone: ExportTone; font: ExportFontPref; density: ExportDensity;
  /** 自定义字号/行高（0 = 自动）；metrics.bodyPx/line 已反映，PDF 据此换算 pt。 */
  fontSize: number; lineHeight: number;
  colors: ExportColors;
  fonts: { body: string; mono: string };
  metrics: { line: number; blockGap: number; msgGap: number; padRatio: number; bodyPx: number };
  decor: { heading: 'reader' | 'phycat'; highlight: 'block' | 'marker'; h1Align: 'left' | 'center'; h2Style: 'capsule' | 'twin' };
  /** 气泡材质投影（调研设计 §5.4）：cfg msg* 字段映射，半透明预合成、不读壁纸/任意 CSS。 */
  bubble: { material: string; radius: number; aiFrameless: boolean; border: boolean; shadow: boolean; highlight: boolean };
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
  fontSize?: number; lineHeight?: number;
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


/** 极简文档默认色板：黑白正文、细线层级，关打印背景仍可读（调研设计 §6.4）。 */
function documentColors(tone: ExportTone): ExportColors {
  const c = readerColors(tone), dark = tone === 'dark';
  Object.assign(c, dark
    ? { bg: '#111111', fg: '#f2f2f2', muted: '#b5b5b5', accent: '#9db9ff', userBg: '#111111', codeBg: '#1d1d1d', codeFg: '#f2f2f2', border: '#5a5a5a', calloutBg: '#111111' }
    : { bg: '#ffffff', fg: '#141414', muted: '#555555', accent: '#1a4fb0', userBg: '#ffffff', codeBg: '#f4f4f4', codeFg: '#141414', border: '#bdbdbd', calloutBg: '#ffffff' });
  c.primary = c.accent; c.secondary = c.accent; c.bold = c.fg; c.italic = c.fg;
  c.gradStart = c.accent; c.gradMid = c.accent; c.gradEnd = c.accent;
  c.tableBg = c.codeBg; c.tableBorder = c.border;
  for (let i = 1; i <= 6; i++) c[`h${i}`] = c.fg;
  for (const kind of CALLOUT_KINDS) { c[`calloutBg:${kind}`] = c.bg; c[`calloutTitle:${kind}`] = c[`callout:${kind}`] = css(fit(c[`callout:${kind}`], parseRgb(c.bg)!, parseRgb(c.fg)!)); }
  return c;
}
/** 开发者终端默认色板：深色优先、浅色可选，提示符/代码语义色（调研设计 §6.6）。 */
function terminalColors(tone: ExportTone): ExportColors {
  const c = readerColors(tone), dark = tone === 'dark';
  Object.assign(c, dark
    ? { bg: '#0b0f14', fg: '#d7e0ea', muted: '#93a1b3', accent: '#7ee787', userBg: '#0b0f14', codeBg: '#131a22', codeFg: '#d7e0ea', border: '#2e3a47', calloutBg: '#131a22' }
    : { bg: '#f6f8fa', fg: '#1f2328', muted: '#57606a', accent: '#116329', userBg: '#f6f8fa', codeBg: '#eaeef2', codeFg: '#1f2328', border: '#b6bfc9', calloutBg: '#eef2f5' });
  c.primary = c.accent; c.secondary = dark ? '#79c0ff' : '#0969da'; c.bold = c.fg; c.italic = c.secondary;
  c.gradStart = c.accent; c.gradMid = c.secondary; c.gradEnd = c.accent;
  c.tableBg = c.codeBg; c.tableBorder = c.border;
  for (let i = 1; i <= 6; i++) c[`h${i}`] = i <= 2 ? c.accent : c.fg;
  for (const kind of CALLOUT_KINDS) { c[`calloutBg:${kind}`] = c.calloutBg; c[`calloutTitle:${kind}`] = c[`callout:${kind}`] = css(fit(c[`callout:${kind}`], parseRgb(c.calloutBg)!, parseRgb(c.fg)!)); }
  return c;
}
/** 各模板「模板推荐」配色：气泡跟随当前主题、Phycat 跟随当前配色，其余模板自有色板。 */
function defaultColors(layout: ExportLayoutId, cfg: Partial<MuseConfig>, tone: ExportTone, custom: readonly CustomPhycatPalette[]): { colors: ExportColors; label: string } {
  switch (layout) {
    case 'phycat': return { colors: phycatColors(currentPhycatPalette(cfg, tone, custom), tone), label: '跟随当前 Phycat' };
    case 'bubble': return { colors: currentColors(cfg, tone, custom), label: '跟随当前主题' };
    case 'document': return { colors: documentColors(tone), label: '模板推荐' };
    case 'terminal': return { colors: terminalColors(tone), label: '模板推荐' };
    default: return { colors: readerColors(tone), label: '模板推荐' };
  }
}
const saturate = (c: RgbTuple, pct: number): RgbTuple => {
  const g = (c[0] + c[1] + c[2]) / 3, f = clamp(pct, 100, 200) / 100;
  return q(c.map((v) => clamp(g + (v - g) * f, 0, 255)) as unknown as RgbTuple);
};
/** 派生卡片/海报外底/气泡表面 Token：透明材质与画布底预合成，表面墨色经 readableSurface
 * 保证渐变全程 ≥4.5:1；不截图、不读壁纸、不模拟 backdrop-filter（调研设计 §5.4/§9.2）。 */
function deriveSurfaces(colors: ExportColors, cfg: Partial<MuseConfig>, tone: ExportTone, layout: ExportLayoutId): ResolvedExportStyle['bubble'] {
  const bg = parseRgb(colors.bg)!, fg = parseRgb(colors.fg)!;
  const surface = (fills: RgbTuple[], alpha: number): { stops: string[]; ink: string } => {
    const r = readableSurface(fills, clamp(alpha, 0, 1), [bg]);
    return { stops: r.fills.map((f) => css(q(mixRgb(bg, f, r.alpha)))), ink: r.fg };
  };
  const card = layout === 'poster' ? bg : q(mixRgb(bg, [255, 255, 255], tone === 'dark' ? 0.07 : 0.55));
  colors.cardBg = css(['fg', 'muted', 'accent', 'secondary'].every((k) => wcagContrast(parseRgb(colors[k]) ?? fg, card) >= 4.5) ? card : bg);
  const primary = parseRgb(colors.primary) ?? fg, secondary = parseRgb(colors.secondary) ?? primary;
  const outer2 = colors.gradEnd !== colors.primary ? parseRgb(colors.gradEnd) ?? secondary
    : q(mixRgb(primary, tone === 'dark' ? [24, 20, 64] : [124, 92, 214], 0.55));
  const outer = surface([primary, outer2], 1);
  colors.posterOuter = outer.stops[0]; colors.posterOuter2 = outer.stops[1]; colors.posterTitle = outer.ink;
  const preset = cfg.msgPreset ?? 'auto', sat = cfg.msgSaturate ?? 100;
  const fillOf = (mode: string | undefined, c1: string | undefined, c2: string | undefined, auto: RgbTuple): RgbTuple[] => {
    const stops = mode === 'gradient' ? [solid(c1, bg, auto), solid(c2, bg, auto)]
      : mode === 'color' ? [solid(c1, bg, auto)] : [auto];
    return preset === 'frosted' || preset === 'crystal' ? stops.map((c) => saturate(c, sat)) : stops;
  };
  const aiFrameless = preset === 'minimal' || cfg.msgAiMode === 'transparent';
  const opAi = clamp((cfg.msgAiOpacity ?? 64) / 100, 0, 1), opUser = clamp((cfg.msgUserOpacity ?? 22) / 100, 0.1, 1);
  const alphaAi = aiFrameless ? 0 : preset === 'paper' ? Math.max(opAi, 0.9) : preset === 'crystal' ? Math.min(opAi, 0.55) : Math.max(opAi, 0.14);
  const alphaUser = cfg.msgUserMode === 'native' ? 1 : preset === 'paper' ? Math.max(opUser, 0.5) : preset === 'crystal' ? Math.min(opUser, 0.6) : opUser;
  const aiAuto = preset === 'tinted' ? q(mixRgb(bg, primary, 0.2)) : q(mixRgb(bg, tone === 'dark' ? [52, 58, 72] : [255, 255, 255], 0.65));
  const ai = surface(fillOf(cfg.msgAiMode, cfg.msgAiColor, cfg.msgAiColor2, aiAuto), alphaAi);
  const user = surface(cfg.msgUserMode === 'native' ? [parseRgb(colors.userBg) ?? bg]
    : fillOf(cfg.msgUserMode, cfg.msgUserColor, cfg.msgUserColor2, primary), alphaUser);
  colors.bubbleAi = ai.stops[0]; colors.bubbleAi2 = ai.stops[1] ?? ai.stops[0]; colors.bubbleAiFg = ai.ink;
  colors.bubbleUser = user.stops[0]; colors.bubbleUser2 = user.stops[1] ?? user.stops[0]; colors.bubbleUserFg = user.ink;
  colors.bubbleBorder = css(q(mixRgb(bg, fg, cfg.msgBorder === 'luminous' ? 0.3 : 0.18)));
  if (layout !== 'reader' && layout !== 'phycat') // 新模板高亮底与正文对比不足时向底色收敛
    for (const key of Object.keys(colors).filter((k) => k === 'hl' || k.startsWith('hl-'))) {
      let c = parseRgb(colors[key])!;
      for (let i = 0; i < 8 && wcagContrast(fg, c) < 4.5; i++) c = q(mixRgb(c, bg, 0.35));
      colors[key] = css(c);
    }
  return Object.freeze({
    material: preset, radius: clamp(cfg.msgRadius ?? 16, 6, 26), aiFrameless,
    border: cfg.msgBorder !== 'none', shadow: cfg.msgShadow !== 'none' && preset !== 'minimal',
    highlight: preset === 'crystal',
  });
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
  const fallback = (): ExportColors => { const dflt = defaultColors(layout, cfg, tone, custom); paletteLabel = dflt.label; return dflt.colors; };
  if (palette === 'phycat') {
    const theme = PHYCAT_THEMES.find((t) => t.id === paletteId);
    if (!theme) fellBack = true;
    colors = theme ? phycatColors(theme[tone], tone) : fallback();
    if (theme) paletteLabel = theme.label;
  } else if (palette === 'custom') {
    const rec = custom.find((p) => p.id === paletteId);
    if (!rec) fellBack = true;
    colors = rec ? phycatColors(resolveCustomPhycatPalette(rec, tone), tone) : fallback();
    if (rec) paletteLabel = rec.label;
  } else if (palette === 'current') {
    paletteLabel = '跟随当前主题';
    colors = currentColors(cfg, tone, custom);
  } else colors = fallback();
  const bubble = deriveSurfaces(colors, cfg, tone, layout);
  // 气泡/海报叠加 Phycat 标题与荧光笔语义（配色来自 Phycat 时，调研设计 §6.3/§6.5）。
  const phyDecor = layout === 'phycat' || ((layout === 'bubble' || layout === 'poster')
    && (palette === 'phycat' || palette === 'custom' || !!cfg.phycat));
  const d = DENSITY[density] ?? DENSITY.normal;
  const fontSize = clampExportFontSize(opts.fontSize ?? cfg.exportFontSize ?? 0);
  const lineHeight = clampExportLineHeight(opts.lineHeight ?? cfg.exportLineHeight ?? 0);
  const presetFamily = PRESET_FONT[font] ? FONT_PRESETS.find((p) => p.id === PRESET_FONT[font])?.family : '';
  const bodyFont = font === 'chat' ? resolveBodyFont(cfg as MuseConfig) || FONT_SANS
    : presetFamily || (font === 'serif' || (font === 'auto' && layout === 'document') ? FONT_SERIF
    : font === 'mono' || (font === 'auto' && layout === 'terminal') ? FONT_MONO : FONT_SANS);
  const monoFont = font === 'chat' ? resolveMonoFont(cfg as MuseConfig) || FONT_MONO : FONT_MONO;
  return Object.freeze({
    layout, requestedLayout, palette, paletteLabel, tone, font, density, fontSize, lineHeight,
    colors: Object.freeze(colors),
    fonts: Object.freeze({ body: bodyFont, mono: monoFont }),
    metrics: Object.freeze({
      // 自定义行高覆盖密度行高（间距仍随密度）；字号以 1080 宽为基准（15px = 模板 30px）。
      line: lineHeight || d.line, blockGap: 0.55 * d.gap, msgGap: 1.1 * d.gap,
      padRatio: EXPORT_TEMPLATES[layout].padRatio,
      bodyPx: fontSize ? fontSize * 2 : EXPORT_TEMPLATES[layout].bodyPx,
    }),
    decor: Object.freeze({
      heading: phyDecor ? 'phycat' as const : 'reader' as const,
      highlight: phyDecor ? 'marker' as const : 'block' as const,
      h1Align: cfg.phycatH1Align === 'center' ? 'center' as const : 'left' as const,
      h2Style: cfg.phycatH2Style === 'capsule' ? 'capsule' as const : 'twin' as const,
    }),
    bubble,
    fellBack,
  });
}

/** PDF 能力回退（调研设计 §6.7）：气泡/海报/终端选 PDF 时回退阅读长图并标记，
 * 配色来源与明暗保留；界面据 fellBack/requestedLayout 提示。 */
export function resolvePdfStyle(cfg: Partial<MuseConfig>, opts: ExportStyleOptions = {}): ResolvedExportStyle {
  const style = resolveExportStyle(cfg, opts);
  if (EXPORT_TEMPLATES[style.layout].pdf) return style;
  const reader = resolveExportStyle(cfg, { ...opts, layout: 'reader' });
  return Object.freeze({ ...reader, requestedLayout: style.requestedLayout, fellBack: true });
}
