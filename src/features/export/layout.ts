// PNG 长图排版计划（EXPORT_DESIGN §10.2/§10.3/§10.5，R10 阅读型双主题）：
// 快照块模型 → 绘制指令行 → 安全分片。纯函数：文本测量由调用方注入（Canvas measureText），
// 不读 DOM、不截图宿主页面；正文只进绘制指令，不落盘。超分片上限抛 PngLimitError，绝不静默截断。
import type { ConversationSnapshot, ExportBlock, ExportInline } from '../../types/export';
import { clampPngWidth, FONT_MONO, FONT_SANS, resolveExportStyle, type ExportTone, type ResolvedExportStyle } from './appearance';
import { exportScopeNote, ROLE_LABEL } from './markdown';
import { familyOf, plainRuns, wrapRuns, type Measure, type PngRun, type RawRun, type RunStyle } from './text';

export { graphemes, wrapRuns, type Measure, type PngRun } from './text';

export type PngTheme = ExportTone;
/** hl: undefined=未高亮，null=默认高亮，字符串=彩色高亮（与 blocks 模型一致）。 */
export type PngOp =
  | { k: 'rect'; x: number; y: number; w: number; h: number; tone: string; stroke?: boolean; r?: number; grad?: string[];
      /** 消息级装饰带合并结果：capTop/capBottom 为真才圆角，跨片续段直角衔接。 */
      group?: string; capTop?: boolean; capBottom?: boolean; strokeTone?: string; shadow?: boolean; hi?: boolean }
  | { k: 'text'; x: number; y: number; size: number; tone: string; runs: PngRun[] }
  | { k: 'line'; x: number; y: number; w: number; tone: string; lw?: number; grad?: string[] }
  | { k: 'image'; x: number; y: number; w: number; h: number; ord: number; alt: string };
export interface PngShard { height: number; ops: PngOp[] }
export interface PngPlan { width: number; theme: PngTheme; style: ResolvedExportStyle; shards: PngShard[]; imageOrdinals: number;
  /** 海报外层渐变底（每片绘制），缺省用 style.colors.bg 实色。 */
  backdrop?: { tone: string; grad: string[] } }
export interface PngLayoutOptions {
  width: number; theme: PngTheme; timestamps: boolean; measure: Measure;
  /** 统一样式快照（appearance.ts）；缺省按 theme 解析阅读长图，输出与 v0.23 等价。 */
  style?: ResolvedExportStyle;
  /** 块级图片序号 → 已验证可读图片的宽高比（w/h）；缺失即占位。 */
  imageAspects?: ReadonlyMap<number, number>;
  /** 保守模式（移动端）：更低的单片像素/高度/分片上限（§10.5）。 */
  conservative?: boolean;
  maxShardHeight?: number; maxShards?: number;
}
export class PngLimitError extends Error {}
export const PNG_WIDTHS = [720, 1080, 1440] as const;
export const FONT = FONT_SANS;
export const MONO = FONT_MONO;
export const fontOf = (size: number, r: { bold?: boolean; italic?: boolean; mono?: boolean }, family?: string): string =>
  `${r.italic ? 'italic ' : ''}${r.bold ? '700' : '400'} ${size}px ${family ?? (r.mono ? MONO : FONT)}`;
/** §10.5：单片最大高度 = min(高度上限, floor(像素上限/宽度))。 */
export const shardHeightCap = (width: number, conservative = false): number =>
  Math.min(conservative ? 4096 : 8192, Math.floor((conservative ? 4_000_000 : 8_000_000) / width));

const CALLOUT_LABEL: Record<string, string> = {
  note: '备注', abstract: '摘要', info: '信息', todo: '待办', tip: '提示', success: '成功',
  question: '问题', warning: '注意', important: '重要', caution: '警惕', failure: '失败', danger: '危险', bug: '缺陷', example: '示例', quote: '引用',
};
interface Band { group: string; x: number; w: number; tone: string; grad?: string[]; r: number; strokeTone?: string; shadow?: boolean; hi?: boolean }
interface Row { h: number; ops: PngOp[]; bands: Band[] }
interface Ctx {
  s: number; body: number; measure: Measure; rows: Row[];
  aspects: ReadonlyMap<number, number>; ord: number; maxRowH: number; style: ResolvedExportStyle;
  /** 当前消息正文墨色（气泡表面墨色），缺省 fg；Callout/引用内重置为 fg。 */
  ink: string; seq: number;
}
interface Env { x: number; w: number; decors: { x: number; w: number; tone?: string; bar?: string; band?: Omit<Band, 'x' | 'w'> }[] }
const widthOf = (ctx: Ctx, text: string, size: number, st: RunStyle): number =>
  ctx.measure(text, size, !!st.bold, !!st.italic, !!st.mono, familyOf(ctx, st.mono));

function addRow(ctx: Ctx, env: Env, h: number, ops: PngOp[]): void {
  const decor: PngOp[] = [], bands: Band[] = [];
  for (const d of env.decors) {
    if (d.band) bands.push({ ...d.band, x: d.x, w: d.w });
    else if (d.tone) decor.push({ k: 'rect', x: d.x, y: 0, w: d.w, h, tone: d.tone });
    if (d.bar) decor.push({ k: 'rect', x: d.x, y: 0, w: Math.max(3, 5 * ctx.s), h, tone: d.bar });
  }
  ctx.rows.push({ h, ops: [...decor, ...ops], bands });
}
const gap = (ctx: Ctx, env: Env, h: number): void => { if (h > 0) addRow(ctx, env, h, []); };

/** 一段富文本 → 逐行行（marker 为列表标记，悬挂缩进）。 */
function textRows(ctx: Ctx, env: Env, runs: RawRun[], size: number, tone: string, marker = ''): void {
  const lineH = size * ctx.style.metrics.line;
  const markerW = marker ? widthOf(ctx, marker, size, {}) + 10 * ctx.s : 0;
  const lines = wrapRuns(ctx, runs, size, Math.max(size, env.w - markerW));
  const phy = ctx.style.decor.heading === 'phycat';
  const ink = ctx.ink !== 'fg' && (tone === 'fg' || tone === 'muted') ? ctx.ink : tone;
  lines.forEach((runs2, i) => {
    const ops: PngOp[] = [];
    if (marker && i === 0) ops.push({ k: 'text', x: env.x, y: size * 1.25, size, tone: ctx.ink !== 'fg' ? ctx.ink : phy ? 'accent' : 'muted', runs: [{ text: marker, w: markerW }] });
    // Phycat 强调体系：正文粗体/斜体着色（标题与链接不覆盖，链接在绘制期取 accent）；
    // 气泡表面墨色优先，链接/强调一并跟随以保证表面对比度。
    if (ctx.ink !== 'fg' && tone === 'fg') for (const r of runs2) r.tone = r.mono ? 'codeFg' : r.hl !== undefined ? 'fg' : ctx.ink;
    else if (phy && tone === 'fg') for (const r of runs2) if (!r.link && !r.mono) r.tone = r.italic ? 'italic' : r.bold ? 'bold' : r.tone;
    if (runs2.length) ops.push({ k: 'text', x: env.x + markerW, y: size * 1.25, size, tone: ink, runs: runs2 });
    addRow(ctx, env, lineH, ops);
  });
}
const plainText = (ctx: Ctx, env: Env, text: string, size: number, tone: string, st: RunStyle = {}): void =>
  textRows(ctx, env, [{ ...st, text }], size, tone);

function codeRows(ctx: Ctx, env: Env, text: string, lang: string | null): void {
  const size = ctx.body * 0.88, lineH = size * 1.55 * (ctx.style.metrics.line / 1.6), padX = 18 * ctx.s;
  const term = ctx.style.layout === 'terminal';
  const inner: Env = { x: env.x + padX, w: env.w - padX * 2, decors: [...env.decors,
    term ? { x: env.x, w: env.w, band: { group: `code${ctx.seq++}`, tone: 'codeBg', r: 12 * ctx.s, strokeTone: 'border' } }
      : { x: env.x, w: env.w, tone: 'codeBg' }] };
  gap(ctx, inner, 10 * ctx.s);
  if (lang) plainText(ctx, inner, lang, size * 0.85, 'muted', { mono: true });
  const src = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  for (const raw of (src ? src.split('\n') : [''])) {
    const indent = raw.match(/^[ \t]*/)?.[0].replace(/\t/g, '  ') ?? '';
    const hang = Math.min(indent.length, 8);
    const lines = wrapRuns(ctx, [{ mono: true, text: raw.replace(/\t/g, '  ') || ' ' }], size, Math.max(size, inner.w - hang * widthOf(ctx, ' ', size, { mono: true })));
    lines.forEach((runs, i) => {
      const x = inner.x + (i ? hang * widthOf(ctx, ' ', size, { mono: true }) : 0);
      addRow(ctx, inner, lineH, [{ k: 'text', x, y: size * 1.22, size, tone: 'codeFg', runs }]);
    });
  }
  gap(ctx, inner, 10 * ctx.s);
}

function tableRows(ctx: Ctx, env: Env, block: Extract<ExportBlock, { kind: 'table' }>): void {
  const size = ctx.body * 0.92, lineH = size * 1.55 * (ctx.style.metrics.line / 1.6);
  const cols = Math.max(block.header.length, ...block.rows.map((r) => r.length), 1);
  const cellRuns = (cells: ExportInline[][]): RawRun[][] =>
    Array.from({ length: cols }, (_, i) => plainRuns(cells[i] ?? []));
  const all = [cellRuns(block.header), ...block.rows.map(cellRuns)];
  const natural = Array.from({ length: cols }, (_, i) =>
    Math.max(size * 2, ...all.map((r) => r[i].reduce((n, run) => n + widthOf(ctx, run.text, size, run), 0))));
  if (env.w / cols < size * 3.4) { // 过宽降级键值行，不丢单元格（§10.3）
    const heads = all[0].map((r) => r.map((x) => x.text).join('').trim());
    for (const row of all.slice(1)) {
      row.forEach((cell, i) => {
        if (!cell.some((r) => r.text.trim())) return;
        textRows(ctx, env, [{ bold: true, text: `${heads[i] || `列 ${i + 1}`}：` }, ...cell], size, 'fg');
      });
      gap(ctx, env, 8 * ctx.s);
    }
    if (!block.rows.length) textRows(ctx, env, all[0].flatMap((c, i) => [...(i ? [{ text: ' · ' }] : []), ...c]), size, 'fg');
    return;
  }
  const total = natural.reduce((a, b) => a + b, 0);
  const widths = natural.map((n) => Math.max(size * 2.6, (n / total) * env.w));
  const scale = env.w / widths.reduce((a, b) => a + b, 0);
  const colW = widths.map((w) => w * scale);
  const padX = 12 * ctx.s;
  const maxLines = Math.max(1, Math.floor(ctx.maxRowH / lineH));
  all.forEach((row, ri) => {
    const wrapped = row.map((cell, i) => wrapRuns(ctx, ri === 0 ? cell.map((r) => ({ ...r, bold: true })) : cell, size, Math.max(size, colW[i] - padX * 2)));
    const chunks = Math.max(1, Math.ceil(Math.max(...wrapped.map((c) => c.length)) / maxLines));
    for (let c = 0; c < chunks; c++) {
      const part = wrapped.map((cell) => cell.slice(c * maxLines, (c + 1) * maxLines));
      const h = Math.max(1, ...part.map((cell) => cell.length)) * lineH + 8 * ctx.s;
      const ops: PngOp[] = [];
      let x = env.x;
      part.forEach((cell, i) => {
        if (ri === 0) ops.push({ k: 'rect', x, y: 0, w: colW[i], h, tone: 'tableBg' });
        if (ri === 0 && ctx.style.decor.heading === 'phycat') for (const runs of cell) for (const r of runs) r.tone = 'bold';
        ops.push({ k: 'rect', x, y: 0, w: colW[i], h, tone: 'tableBorder', stroke: true });
        cell.forEach((runs, li) => {
          if (runs.length) ops.push({ k: 'text', x: x + padX, y: 4 * ctx.s + size * 1.22 + li * lineH, size, tone: ri === 0 ? 'fg' : ctx.ink, runs });
        });
        x += colW[i];
      });
      addRow(ctx, env, h, ops);
    }
  });
}

/** Phycat 标题体系（调研设计 §4.2）：H1 渐变短下划线、H2 胶囊/双竖线、H3–H6 圆点分级。 */
function headingRows(ctx: Ctx, env: Env, block: Extract<ExportBlock, { kind: 'heading' }>): void {
  const body = ctx.body, level = Math.min(6, Math.max(1, block.level));
  const size = body * [1.7, 1.45, 1.25, 1.12, 1.05, 1][level - 1], lineH = size * ctx.style.metrics.line;
  const runs = plainRuns(block.children).map((r) => ({ ...r, bold: true }));
  const { h1Align, h2Style } = ctx.style.decor;
  gap(ctx, env, body * 0.35);
  if (level === 1) {
    for (const line of wrapRuns(ctx, runs, size, env.w)) {
      const w = line.reduce((n, r) => n + r.w, 0);
      addRow(ctx, env, lineH, line.length ? [{ k: 'text', x: h1Align === 'center' ? env.x + (env.w - w) / 2 : env.x, y: size * 1.25, size, tone: 'h1', runs: line }] : []);
    }
    const uw = env.w * 0.18;
    addRow(ctx, env, body * 0.34, [{ k: 'line', x: h1Align === 'center' ? env.x + (env.w - uw) / 2 : env.x, y: body * 0.14, w: uw, tone: 'primary', lw: Math.max(3, 4 * ctx.s), grad: ['primary', 'secondary'] }]);
    return;
  }
  if (level === 2 && h2Style === 'capsule') {
    for (const line of wrapRuns(ctx, runs, size, Math.max(size, env.w - 28 * ctx.s))) {
      const w = line.reduce((n, r) => n + r.w, 0) + 28 * ctx.s;
      addRow(ctx, env, lineH, [
        { k: 'rect', x: env.x, y: lineH * 0.07, w, h: lineH * 0.86, tone: 'gradMid', r: 14 * ctx.s, grad: ['gradStart', 'gradMid', 'gradEnd'] },
        ...(line.length ? [{ k: 'text', x: env.x + 14 * ctx.s, y: size * 1.25, size, tone: 'h2Color', runs: line } as PngOp] : []),
      ]);
    }
    return;
  }
  if (level === 2) { // twin 双竖线
    for (const line of wrapRuns(ctx, runs, size, Math.max(size, env.w - 20 * ctx.s))) {
      addRow(ctx, env, lineH, [
        { k: 'rect', x: env.x, y: lineH * 0.05, w: 5 * ctx.s, h: lineH * 0.9, tone: 'primary' },
        { k: 'rect', x: env.x + 9 * ctx.s, y: lineH * 0.2, w: 3 * ctx.s, h: lineH * 0.6, tone: 'secondary' },
        ...(line.length ? [{ k: 'text', x: env.x + 20 * ctx.s, y: size * 1.25, size, tone: 'h2', runs: line } as PngOp] : []),
      ]);
    }
    return;
  }
  const dot = size * [0.48, 0.4, 0.34, 0.28][level - 3], indent = dot + size * 0.5;
  wrapRuns(ctx, runs, size, Math.max(size, env.w - indent)).forEach((line, i) => {
    addRow(ctx, env, lineH, [
      ...(i === 0 ? [{ k: 'rect', x: env.x, y: size * 0.85 - dot / 2, w: dot, h: dot, tone: 'primary', r: dot / 2 } as PngOp] : []),
      ...(line.length ? [{ k: 'text', x: env.x + indent, y: size * 1.25, size, tone: `h${level}`, runs: line } as PngOp] : []),
    ]);
  });
}

function blockRows(ctx: Ctx, env: Env, block: ExportBlock): void {
  const body = ctx.body;
  switch (block.kind) {
    case 'paragraph': textRows(ctx, env, plainRuns(block.children), body, 'fg'); break;
    case 'heading': {
      if (ctx.style.decor.heading === 'phycat') { headingRows(ctx, env, block); break; }
      const size = body * [1.7, 1.45, 1.25, 1.12, 1.05, 1][Math.min(6, Math.max(1, block.level)) - 1];
      gap(ctx, env, body * 0.35);
      const term = ctx.style.layout === 'terminal';
      textRows(ctx, env, plainRuns(block.children).map((r) => ({ ...r, bold: true })), size, term ? 'accent' : 'fg');
      if (ctx.style.layout === 'document' && block.level <= 2)
        addRow(ctx, env, body * 0.3, [{ k: 'line', x: env.x, y: body * 0.12, w: env.w, tone: 'border' }]);
      break;
    }
    case 'code': codeRows(ctx, env, block.text, block.language); break;
    case 'quote': {
      const phy = ctx.style.decor.heading === 'phycat';
      const inner: Env = { x: env.x + 26 * ctx.s, w: env.w - 26 * ctx.s, decors: [...env.decors, { x: env.x, w: env.w, bar: 'border', ...(phy ? { tone: 'calloutBg' } : {}) }] };
      const saved = ctx.ink; ctx.ink = 'fg';
      block.blocks.forEach((b, i) => { if (i) gap(ctx, inner, body * 0.5); blockRows(ctx, inner, b); });
      ctx.ink = saved;
      break;
    }
    case 'callout': {
      const type = block.type.toLowerCase(), phy = ctx.style.decor.heading === 'phycat';
      const doc = ctx.style.layout === 'document'; // 极简文档：Callout 只留边条与标签，无大面积底色
      const inner: Env = { x: env.x + 30 * ctx.s, w: env.w - 30 * ctx.s, decors: [...env.decors,
        { x: env.x, w: env.w, ...(doc ? {} : { tone: phy ? `calloutBg:${type}` : 'calloutBg' }), bar: `callout:${type}` }] };
      gap(ctx, inner, 12 * ctx.s);
      const label = CALLOUT_LABEL[type] ?? block.type;
      plainText(ctx, inner, block.title ? `${label} · ${block.title}` : label, body * 0.95, phy ? `calloutTitle:${type}` : `callout:${type}`, { bold: true });
      const saved = ctx.ink; ctx.ink = 'fg';
      block.blocks.forEach((b) => { gap(ctx, inner, body * 0.4); blockRows(ctx, inner, b); });
      ctx.ink = saved;
      gap(ctx, inner, 12 * ctx.s);
      break;
    }
    case 'list':
      block.items.forEach((item, i) => {
        const marker = block.ordered ? `${block.start + i}.` : '•';
        if (!item.length) { textRows(ctx, env, [], body, 'fg', marker); return; }
        item.forEach((b, j) => {
          if (j === 0 && (b.kind === 'paragraph' || b.kind === 'text'))
            textRows(ctx, env, b.kind === 'paragraph' ? plainRuns(b.children) : [{ text: b.text }], body, 'fg', marker);
          else {
            const inner: Env = { x: env.x + 34 * ctx.s, w: env.w - 34 * ctx.s, decors: env.decors };
            if (j === 0) textRows(ctx, env, [], body, 'fg', marker);
            blockRows(ctx, inner, b);
          }
        });
        if (i < block.items.length - 1) gap(ctx, env, body * 0.25);
      });
      break;
    case 'table': tableRows(ctx, env, block); break;
    case 'math': {
      const inner: Env = { x: env.x + 18 * ctx.s, w: env.w - 36 * ctx.s, decors: [...env.decors, { x: env.x, w: env.w, tone: 'codeBg' }] };
      gap(ctx, inner, 10 * ctx.s);
      for (const line of block.tex.trim().split('\n')) plainText(ctx, inner, line || ' ', body * 0.92, 'codeFg', { mono: true });
      gap(ctx, inner, 10 * ctx.s);
      break;
    }
    case 'image': {
      const ord = ctx.ord++;
      const aspect = ctx.aspects.get(ord);
      if (aspect && aspect > 0) {
        let w = Math.min(env.w, 920 * ctx.s), h = w / aspect;
        const cap = Math.min(920 * ctx.s, ctx.maxRowH * 0.92);
        if (h > cap) { h = cap; w = h * aspect; }
        addRow(ctx, env, h, [{ k: 'image', x: env.x + (env.w - w) / 2, y: 0, w, h, ord, alt: block.alt }]);
        if (block.alt) plainText(ctx, env, block.alt, body * 0.82, 'muted');
      } else {
        const h = 104 * ctx.s;
        addRow(ctx, env, h, [{ k: 'rect', x: env.x, y: 0, w: env.w, h, tone: 'border', stroke: true }]);
        plainText(ctx, env, block.alt ? `图片：${block.alt}（未嵌入）` : '图片（未嵌入）', body * 0.9, 'muted');
        if (block.url) plainText(ctx, env, block.url, body * 0.8, 'muted');
      }
      break;
    }
    case 'file': plainText(ctx, env, `附件：${block.name}${block.size ? `（${block.size}）` : ''}`, body * 0.92, 'muted'); break;
    case 'tool': plainText(ctx, env, block.label.startsWith('审批') ? block.label : `工具调用：${block.label}${block.status ? `（${block.status}）` : ''}`, body * 0.92, 'muted'); break;
    case 'unsupported': plainText(ctx, env, `不支持的内容：${block.label}`, body * 0.92, 'muted'); break;
    case 'divider': {
      const phy = ctx.style.decor.heading === 'phycat';
      addRow(ctx, env, body, [{ k: 'line', x: env.x, y: body / 2, w: env.w, tone: phy ? 'primary' : 'border', ...(phy ? { grad: ['bg', 'primary', 'bg'] } : {}) }]);
      break;
    }
    case 'text':
      for (const line of block.text.split('\n')) plainText(ctx, env, line || ' ', body, 'fg');
      break;
  }
}

/** 气泡自然宽估算：短文本按内容收缩，长代码/表格/图片占满上限（调研设计 §6.3）。 */
function naturalWidth(ctx: Ctx, blocks: ExportBlock[]): number {
  let w = 0;
  const runsW = (nodes: ExportInline[], size: number): number =>
    plainRuns(nodes).reduce((n, r) => n + widthOf(ctx, r.text, size, r), 0);
  for (const b of blocks) {
    switch (b.kind) {
      case 'paragraph': w = Math.max(w, runsW(b.children, ctx.body)); break;
      case 'heading': w = Math.max(w, runsW(b.children, ctx.body * 1.45)); break;
      case 'text': for (const l of b.text.split('\n')) w = Math.max(w, widthOf(ctx, l, ctx.body, {})); break;
      case 'code': for (const l of b.text.split('\n')) w = Math.max(w, widthOf(ctx, l.replace(/\t/g, '  '), ctx.body * 0.88, { mono: true }) + 36 * ctx.s); break;
      case 'list': for (const item of b.items) w = Math.max(w, naturalWidth(ctx, item) + 34 * ctx.s); break;
      case 'quote': case 'callout': w = Math.max(w, naturalWidth(ctx, b.blocks) + 30 * ctx.s); break;
      case 'table': case 'image': return Infinity;
      case 'math': for (const l of b.tex.split('\n')) w = Math.max(w, widthOf(ctx, l, ctx.body * 0.92, { mono: true }) + 36 * ctx.s); break;
      case 'file': w = Math.max(w, widthOf(ctx, `附件：${b.name}`, ctx.body * 0.92, {})); break;
      case 'tool': w = Math.max(w, widthOf(ctx, `工具调用：${b.label}`, ctx.body * 0.92, {})); break;
      case 'unsupported': w = Math.max(w, widthOf(ctx, `不支持的内容：${b.label}`, ctx.body * 0.92, {})); break;
      case 'divider': break;
    }
  }
  return w;
}

/** 快照 → 分片计划。行原子打包，跨片优先落在行边界；超分片数明确抛错（改小范围/更窄宽度）。
 * 六模板共用块排版，差异只在页眉、消息容器与装饰带（调研设计 §六）；装饰带在分片后
 * 按消息合并，跨片续段直角、真首尾圆角，不逐行胶囊化。 */
export function planPng(snap: ConversationSnapshot, opts: PngLayoutOptions): PngPlan {
  const style = opts.style ?? resolveExportStyle({}, { tone: opts.theme }), layout = style.layout;
  const width = clampPngWidth(opts.width), s = width / 1080, body = style.metrics.bodyPx * s, pad = Math.round(width * style.metrics.padRatio);
  const cap = opts.maxShardHeight ?? shardHeightCap(width, opts.conservative), maxShards = opts.maxShards ?? (opts.conservative ? 10 : 20);
  const topPad = 56 * s, footerH = 64 * s, usable = cap - topPad - footerH;
  if (usable < body * 4) throw new PngLimitError('图片尺寸上限过小，无法排版，请改用更窄宽度。');
  const ctx: Ctx = { s, body, measure: opts.measure, rows: [], aspects: opts.imageAspects ?? new Map(), ord: 0, maxRowH: usable, style, ink: 'fg', seq: 0 };
  const title = snap.title?.trim() || 'Muse 对话';
  // 海报：外层渐变 + 内层阅读卡；终端：窗口卡。两者消息区都挂装饰带。
  const cardBand: Band = layout === 'poster'
    ? { group: 'card', x: 48 * s, w: width - 96 * s, tone: 'cardBg', r: 28 * s, shadow: true }
    : { group: 'window', x: 36 * s, w: width - 72 * s, tone: 'cardBg', r: 20 * s, strokeTone: 'border', shadow: true };
  const env: Env = layout === 'terminal' ? { x: 68 * s, w: width - 136 * s, decors: [{ x: cardBand.x, w: cardBand.w, band: cardBand }] }
    : { x: pad, w: width - pad * 2, decors: [] };
  const cardEnv: Env = { x: pad + 14 * s, w: width - pad * 2 - 28 * s, decors: [{ x: cardBand.x, w: cardBand.w, band: cardBand }] };
  if (layout === 'terminal') {
    gap(ctx, env, 20 * s);
    const dots: PngOp[] = ['accent', 'secondary', 'muted'].map((tone, i) => ({ k: 'rect', x: env.x + i * 28 * s, y: body * 0.32, w: 15 * s, h: 15 * s, tone, r: 8 * s }));
    addRow(ctx, env, body * 1.1, [...dots, { k: 'text', x: env.x + 96 * s, y: body * 0.82, size: body * 0.92, tone: 'fg', runs: [{ text: title, w: 0, bold: true, mono: true }] }]);
    plainText(ctx, env, `# ${exportScopeNote(snap)}`, body * 0.8, 'muted', { mono: true });
    gap(ctx, env, body * 0.3);
    addRow(ctx, env, body * 0.5, [{ k: 'line', x: env.x, y: body * 0.25, w: env.w, tone: 'border' }]);
  } else if (layout === 'poster') {
    plainText(ctx, env, title, body * 2.05, 'posterTitle', { bold: true });
    gap(ctx, env, body * 0.35);
    plainText(ctx, env, exportScopeNote(snap), body * 0.85, 'posterTitle');
    gap(ctx, env, body * 0.75); gap(ctx, cardEnv, 30 * s);
  } else {
    plainText(ctx, env, title, body * 1.55, 'fg', { bold: true });
    gap(ctx, env, body * 0.3);
    plainText(ctx, env, exportScopeNote(snap), body * 0.85, 'muted');
    gap(ctx, env, body * 0.4);
    addRow(ctx, env, body * 0.6, [{ k: 'line', x: env.x, y: body * 0.3, w: env.w, tone: 'border' }]);
  }
  const msgEnv = layout === 'poster' ? cardEnv : env;
  const renderBlocks = (menv: Env, blocks: ExportBlock[]): void => {
    if (!blocks.length) plainText(ctx, menv, '（无内容）', body, 'muted');
    blocks.forEach((b, j) => { if (j) gap(ctx, menv, body * style.metrics.blockGap); blockRows(ctx, menv, b); });
  };
  snap.messages.forEach((msg, i) => {
    if (i) gap(ctx, msgEnv, body * style.metrics.msgGap);
    const user = msg.role === 'user', num = String(msg.order + 1).padStart(2, '0');
    const when = opts.timestamps && msg.timestamp ? ` · ${msg.timestamp}` : '';
    if (layout === 'bubble') {
      const label = `${ROLE_LABEL[msg.role]} · ${num}${when}`, labelSize = body * 0.82, labelW = widthOf(ctx, label, labelSize, { bold: true });
      addRow(ctx, env, labelSize * 1.5, [{ k: 'text', x: user ? env.x + env.w - labelW : env.x, y: labelSize * 1.2, size: labelSize, tone: user ? 'accent' : 'muted', runs: [{ text: label, w: labelW, bold: true }] }]);
      gap(ctx, env, body * 0.18);
      const frameless = !user && style.bubble.aiFrameless, maxW = env.w * (user ? 0.78 : 0.92), padX = 24 * s;
      const bubbleW = frameless ? maxW : Math.min(maxW, Math.max(Math.min(maxW, 230 * s), naturalWidth(ctx, msg.blocks) + padX * 2));
      const bx = user ? env.x + env.w - bubbleW : env.x, tone = user ? 'bubbleUser' : 'bubbleAi', tone2 = user ? 'bubbleUser2' : 'bubbleAi2';
      const band: Band = { group: `msg${i}`, x: bx, w: bubbleW, tone, r: Math.min(44 * s, style.bubble.radius * 1.7 * s),
        ...(style.colors[tone] !== style.colors[tone2] ? { grad: [tone, tone2] } : {}), ...(style.bubble.border ? { strokeTone: 'bubbleBorder' } : {}),
        ...(style.bubble.shadow ? { shadow: true } : {}), ...(style.bubble.highlight ? { hi: true } : {}) };
      const menv: Env = frameless ? { x: env.x, w: maxW, decors: [] } : { x: bx + padX, w: bubbleW - padX * 2, decors: [{ x: bx, w: bubbleW, band }] };
      ctx.ink = frameless ? 'fg' : user ? 'bubbleUserFg' : 'bubbleAiFg';
      if (!frameless) gap(ctx, menv, 18 * s);
      renderBlocks(menv, msg.blocks);
      if (!frameless) gap(ctx, menv, 18 * s);
      ctx.ink = 'fg'; return;
    }
    if (layout === 'document') {
      plainText(ctx, env, `${num}  ${ROLE_LABEL[msg.role]}${when}`, body * 0.95, 'fg', { bold: true });
      addRow(ctx, env, body * 0.45, [{ k: 'line', x: env.x, y: body * 0.22, w: env.w, tone: 'border' }]);
      renderBlocks(env, msg.blocks); return;
    }
    if (layout === 'terminal') {
      const prompt = user ? `> user:${num}` : msg.role === 'assistant' ? `< assistant:${num}` : `* ${msg.role}:${num}`;
      plainText(ctx, env, `${prompt}${when}`, body * 0.92, user ? 'accent' : 'secondary', { bold: true, mono: true });
      gap(ctx, env, body * 0.22);
      renderBlocks({ x: env.x + 30 * s, w: env.w - 30 * s, decors: env.decors }, msg.blocks); return;
    }
    const menv: Env = user ? { x: msgEnv.x + 22 * s, w: msgEnv.w - 44 * s, decors: [...msgEnv.decors, { x: msgEnv.x, w: msgEnv.w, tone: 'userBg' }] } : msgEnv;
    if (user) gap(ctx, menv, 16 * s);
    plainText(ctx, menv, `${ROLE_LABEL[msg.role]} · ${num}${when}`, body * 0.88, user ? 'accent' : 'muted', { bold: true });
    gap(ctx, menv, body * 0.35); renderBlocks(menv, msg.blocks);
    if (user) gap(ctx, menv, 16 * s);
  });
  if (layout === 'poster') gap(ctx, cardEnv, 30 * s);
  if (layout === 'terminal') gap(ctx, env, 24 * s);
  // 分片打包：每行原子；装饰带按组在片内合并，跨片续段 capTop/capBottom 为假（直角衔接）。
  const shards: PngShard[] = [];
  let ops: PngOp[] = [], bandOps: PngOp[] = [], y = topPad;
  const open = new Map<string, { band: Band; y: number; h: number; capTop: boolean }>();
  const bandOp = (group: string, seg: { band: Band; y: number; h: number; capTop: boolean }, capBottom: boolean): PngOp => ({ k: 'rect',
    x: seg.band.x, y: seg.y, w: seg.band.w, h: seg.h, tone: seg.band.tone, r: seg.band.r, group, capTop: seg.capTop, capBottom,
    ...(seg.band.grad ? { grad: seg.band.grad } : {}), ...(seg.band.strokeTone ? { strokeTone: seg.band.strokeTone } : {}),
    ...(seg.band.shadow ? { shadow: true } : {}), ...(seg.band.hi ? { hi: true } : {}) });
  const closeShard = (next?: Row): void => {
    for (const [group, seg] of open) bandOps.push(bandOp(group, seg, !next?.bands.some((b) => b.group === group)));
    open.clear();
    bandOps.sort((a, b) => (a.k === 'rect' && b.k === 'rect' ? a.y - b.y || b.w - a.w : 0));
    shards.push({ height: Math.ceil(y + footerH), ops: [...bandOps, ...ops] });
    ops = []; bandOps = []; y = topPad;
  };
  ctx.rows.forEach((row, ri) => {
    if (row.h > usable) throw new PngLimitError('单块内容过高，无法安全分片，请改选较小范围或导出 Markdown。');
    if (y - topPad + row.h > usable && (ops.length || bandOps.length || open.size)) closeShard(row);
    for (const band of row.bands) {
      const seg = open.get(band.group);
      if (seg && seg.band.x === band.x && seg.band.w === band.w && Math.abs(seg.y + seg.h - y) < 0.01) seg.h += row.h;
      else {
        if (seg) { open.delete(band.group); bandOps.push(bandOp(band.group, seg, true)); }
        open.set(band.group, { band, y, h: row.h, capTop: !ctx.rows[ri - 1]?.bands.some((b) => b.group === band.group) });
      }
    }
    for (const op of row.ops) ops.push({ ...op, y: op.y + y });
    y += row.h;
  });
  closeShard();
  if (shards.length > maxShards)
    throw new PngLimitError(`长图需要 ${shards.length} 张，超过单次 ${maxShards} 张上限，未生成图片，请改选较小范围或改用更窄宽度。`);
  shards.forEach((shard, i) => {
    const label = shards.length > 1 ? `Muse 对话导出 · 第 ${i + 1} / ${shards.length} 张` : 'Muse 对话导出';
    shard.ops.push({ k: 'text', x: pad, y: shard.height - 26 * s, size: body * 0.72, tone: layout === 'poster' ? 'posterTitle' : 'muted', runs: [{ text: label, w: 0 }] });
  });
  return { width, theme: style.tone, style, shards, imageOrdinals: ctx.ord,
    ...(layout === 'poster' ? { backdrop: { tone: 'posterOuter', grad: ['posterOuter', 'posterOuter2'] } } : {}) };
}
