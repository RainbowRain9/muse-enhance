// PNG 长图排版计划（EXPORT_DESIGN §10.2/§10.3/§10.5，R10 阅读型双主题）：
// 快照块模型 → 绘制指令行 → 安全分片。纯函数：文本测量由调用方注入（Canvas measureText），
// 不读 DOM、不截图宿主页面；正文只进绘制指令，不落盘。超分片上限抛 PngLimitError，绝不静默截断。
import type { ConversationSnapshot, ExportBlock, ExportInline } from '../../types/export';
import { FONT_MONO, FONT_SANS, resolveExportStyle, type ExportTone, type ResolvedExportStyle } from './appearance';
import { exportScopeNote, ROLE_LABEL } from './markdown';

export type PngTheme = ExportTone;
/** hl: undefined=未高亮，null=默认高亮，字符串=彩色高亮（与 blocks 模型一致）。 */
export interface PngRun { text: string; w: number; bold?: boolean; italic?: boolean; mono?: boolean; strike?: boolean; link?: boolean; hl?: string | null; tone?: string }
export type PngOp =
  | { k: 'rect'; x: number; y: number; w: number; h: number; tone: string; stroke?: boolean; r?: number; grad?: string[] }
  | { k: 'text'; x: number; y: number; size: number; tone: string; runs: PngRun[] }
  | { k: 'line'; x: number; y: number; w: number; tone: string; lw?: number; grad?: string[] }
  | { k: 'image'; x: number; y: number; w: number; h: number; ord: number; alt: string };
export interface PngShard { height: number; ops: PngOp[] }
export interface PngPlan { width: number; theme: PngTheme; style: ResolvedExportStyle; shards: PngShard[]; imageOrdinals: number }
export type Measure = (text: string, size: number, bold: boolean, italic: boolean, mono: boolean, family?: string) => number;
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
interface Style { bold?: boolean; italic?: boolean; mono?: boolean; strike?: boolean; link?: boolean; hl?: string | null }
interface RawRun extends Style { text: string }

function flatten(nodes: ExportInline[], st: Style, out: RawRun[]): void {
  for (const n of nodes) {
    switch (n.kind) {
      case 'text': out.push({ ...st, text: n.text }); break;
      case 'strong': flatten(n.children, { ...st, bold: true }, out); break;
      case 'emphasis': flatten(n.children, { ...st, italic: true }, out); break;
      case 'strike': flatten(n.children, { ...st, strike: true }, out); break;
      case 'highlight': flatten(n.children, { ...st, hl: n.color }, out); break;
      case 'inlineCode': out.push({ ...st, mono: true, text: n.text.replace(/\s*\n\s*/g, ' ') }); break;
      case 'inlineMath': out.push({ ...st, mono: true, text: `$${n.tex.trim()}$` }); break;
      case 'image': out.push({ ...st, text: n.alt ? `[图片：${n.alt}，未嵌入]` : '[图片，未嵌入]' }); break;
      case 'break': out.push({ ...st, text: '\n' }); break;
      case 'link': {
        const before = out.length;
        flatten(n.children, { ...st, link: true }, out);
        const label = out.slice(before).map((r) => r.text).join('').trim();
        if (label !== n.url) out.push({ ...st, link: true, text: `（${n.url}）` });
        break;
      }
    }
  }
}
const plainRuns = (nodes: ExportInline[]): RawRun[] => { const out: RawRun[] = []; flatten(nodes, {}, out); return out; };

// 字素切分（不拆代理对/组合字符/emoji 序列，§10.3）；无 Segmenter 时退化为码点。
const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
export const graphemes = (s: string): string[] =>
  segmenter ? [...segmenter.segment(s)].map((x) => x.segment) : [...s];
const WORD = /^[A-Za-z0-9_]+$/;
/** 原子：空白串 / 英文词（可含内部 .'-）/ 单字素。换行优先在原子边界，超宽原子再逐字素强制断。 */
function atoms(text: string): string[] {
  const gs = graphemes(text), out: string[] = [];
  for (let i = 0; i < gs.length;) {
    const g = gs[i];
    if (/\s/.test(g) && g !== '\n') { let j = i; while (j < gs.length && /\s/.test(gs[j]) && gs[j] !== '\n') j++; out.push(gs.slice(i, j).join('')); i = j; }
    else if (WORD.test(g)) {
      let j = i;
      while (j < gs.length && (WORD.test(gs[j]) || (/^[.'-]$/.test(gs[j]) && j + 1 < gs.length && WORD.test(gs[j + 1])))) j++;
      out.push(gs.slice(i, j).join('')); i = j;
    } else { out.push(g); i++; }
  }
  return out;
}

interface Ctx {
  s: number; body: number; measure: Measure; rows: { h: number; ops: PngOp[] }[];
  aspects: ReadonlyMap<number, number>; ord: number; maxRowH: number; style: ResolvedExportStyle;
}
interface Env { x: number; w: number; decors: { x: number; w: number; tone?: string; bar?: string }[] }
const familyOf = (ctx: { style?: ResolvedExportStyle }, mono?: boolean): string | undefined =>
  ctx.style ? (mono ? ctx.style.fonts.mono : ctx.style.fonts.body) : undefined;
const widthOf = (ctx: Ctx, text: string, size: number, st: Style): number =>
  ctx.measure(text, size, !!st.bold, !!st.italic, !!st.mono, familyOf(ctx, st.mono));

/** 富文本换行：返回逐行 runs（带实测宽）。不丢非空白字符；行宽 ≤ avail（单字素超宽除外）。 */
export function wrapRuns(ctx: { measure: Measure; style?: ResolvedExportStyle }, runs: RawRun[], size: number, avail: number): PngRun[][] {
  const lines: PngRun[][] = [];
  let line: PngRun[] = [], used = 0;
  const flush = (): void => {
    while (line.length && !line[line.length - 1].text.trim()) line.pop();
    lines.push(line); line = []; used = 0;
  };
  const push = (text: string, st: Style, w: number): void => {
    const last = line[line.length - 1];
    if (last && last.bold === st.bold && last.italic === st.italic && last.mono === st.mono
      && last.strike === st.strike && last.link === st.link && last.hl === st.hl) { last.text += text; last.w += w; }
    else line.push({ text, w, bold: st.bold, italic: st.italic, mono: st.mono, strike: st.strike, link: st.link, hl: st.hl });
    used += w;
  };
  for (const run of runs) {
    for (const atom of atoms(run.text)) {
      if (atom === '\n') { flush(); continue; }
      const space = !atom.trim();
      if (space && !line.length) continue; // 行首空白不占位
      const w = ctx.measure(atom, size, !!run.bold, !!run.italic, !!run.mono, familyOf(ctx, run.mono));
      if (used + w <= avail) { push(atom, run, w); continue; }
      if (space) { flush(); continue; }
      if (line.length) flush();
      if (w <= avail) { push(atom, run, w); continue; }
      for (const g of graphemes(atom)) { // 极长无空格串/URL 强制逐字素断
        const gw = ctx.measure(g, size, !!run.bold, !!run.italic, !!run.mono, familyOf(ctx, run.mono));
        if (used + gw > avail && line.length) flush();
        push(g, run, gw);
      }
    }
  }
  if (line.length || !lines.length) flush();
  return lines;
}

function addRow(ctx: Ctx, env: Env, h: number, ops: PngOp[]): void {
  const decor: PngOp[] = [];
  for (const d of env.decors) {
    if (d.tone) decor.push({ k: 'rect', x: d.x, y: 0, w: d.w, h, tone: d.tone });
    if (d.bar) decor.push({ k: 'rect', x: d.x, y: 0, w: Math.max(3, 5 * ctx.s), h, tone: d.bar });
  }
  ctx.rows.push({ h, ops: [...decor, ...ops] });
}
const gap = (ctx: Ctx, env: Env, h: number): void => { if (h > 0) addRow(ctx, env, h, []); };

/** 一段富文本 → 逐行行（marker 为列表标记，悬挂缩进）。 */
function textRows(ctx: Ctx, env: Env, runs: RawRun[], size: number, tone: string, marker = ''): void {
  const lineH = size * ctx.style.metrics.line;
  const markerW = marker ? widthOf(ctx, marker, size, {}) + 10 * ctx.s : 0;
  const lines = wrapRuns(ctx, runs, size, Math.max(size, env.w - markerW));
  const phy = ctx.style.decor.heading === 'phycat';
  lines.forEach((runs2, i) => {
    const ops: PngOp[] = [];
    if (marker && i === 0) ops.push({ k: 'text', x: env.x, y: size * 1.25, size, tone: phy ? 'accent' : 'muted', runs: [{ text: marker, w: markerW }] });
    // Phycat 强调体系：正文粗体/斜体着色（标题与链接不覆盖，链接在绘制期取 accent）。
    if (phy && tone === 'fg') for (const r of runs2) if (!r.link && !r.mono) r.tone = r.italic ? 'italic' : r.bold ? 'bold' : r.tone;
    if (runs2.length) ops.push({ k: 'text', x: env.x + markerW, y: size * 1.25, size, tone, runs: runs2 });
    addRow(ctx, env, lineH, ops);
  });
}
const plainText = (ctx: Ctx, env: Env, text: string, size: number, tone: string, st: Style = {}): void =>
  textRows(ctx, env, [{ ...st, text }], size, tone);

function codeRows(ctx: Ctx, env: Env, text: string, lang: string | null): void {
  const size = ctx.body * 0.88, lineH = size * 1.55 * (ctx.style.metrics.line / 1.6), padX = 18 * ctx.s;
  const inner: Env = { x: env.x + padX, w: env.w - padX * 2, decors: [...env.decors, { x: env.x, w: env.w, tone: 'codeBg' }] };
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
          if (runs.length) ops.push({ k: 'text', x: x + padX, y: 4 * ctx.s + size * 1.22 + li * lineH, size, tone: 'fg', runs });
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
      textRows(ctx, env, plainRuns(block.children).map((r) => ({ ...r, bold: true })), size, 'fg');
      break;
    }
    case 'code': codeRows(ctx, env, block.text, block.language); break;
    case 'quote': {
      const phy = ctx.style.decor.heading === 'phycat';
      const inner: Env = { x: env.x + 26 * ctx.s, w: env.w - 26 * ctx.s, decors: [...env.decors, { x: env.x, w: env.w, bar: 'border', ...(phy ? { tone: 'calloutBg' } : {}) }] };
      block.blocks.forEach((b, i) => { if (i) gap(ctx, inner, body * 0.5); blockRows(ctx, inner, b); });
      break;
    }
    case 'callout': {
      const type = block.type.toLowerCase(), phy = ctx.style.decor.heading === 'phycat';
      const inner: Env = { x: env.x + 30 * ctx.s, w: env.w - 30 * ctx.s, decors: [...env.decors, { x: env.x, w: env.w, tone: phy ? `calloutBg:${type}` : 'calloutBg', bar: `callout:${type}` }] };
      gap(ctx, inner, 12 * ctx.s);
      const label = CALLOUT_LABEL[type] ?? block.type;
      plainText(ctx, inner, block.title ? `${label} · ${block.title}` : label, body * 0.95, phy ? `calloutTitle:${type}` : `callout:${type}`, { bold: true });
      block.blocks.forEach((b) => { gap(ctx, inner, body * 0.4); blockRows(ctx, inner, b); });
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

/** 快照 → 分片计划。行原子打包，跨片优先落在行边界；超分片数明确抛错（改小范围/更窄宽度）。 */
export function planPng(snap: ConversationSnapshot, opts: PngLayoutOptions): PngPlan {
  const style = opts.style ?? resolveExportStyle({}, { tone: opts.theme });
  const width = opts.width, s = width / 1080, body = style.metrics.bodyPx * s, pad = Math.round(width * style.metrics.padRatio);
  const cap = opts.maxShardHeight ?? shardHeightCap(width, opts.conservative);
  const maxShards = opts.maxShards ?? (opts.conservative ? 10 : 20);
  const topPad = 56 * s, footerH = 64 * s, usable = cap - topPad - footerH;
  if (usable < body * 4) throw new PngLimitError('图片尺寸上限过小，无法排版，请改用更窄宽度。');
  const ctx: Ctx = { s, body, measure: opts.measure, rows: [], aspects: opts.imageAspects ?? new Map(), ord: 0, maxRowH: usable, style };
  const env: Env = { x: pad, w: width - pad * 2, decors: [] };
  plainText(ctx, env, snap.title?.trim() || 'Muse 对话', body * 1.55, 'fg', { bold: true });
  gap(ctx, env, body * 0.3);
  plainText(ctx, env, exportScopeNote(snap), body * 0.85, 'muted');
  gap(ctx, env, body * 0.4);
  addRow(ctx, env, body * 0.6, [{ k: 'line', x: env.x, y: body * 0.3, w: env.w, tone: 'border' }]);
  snap.messages.forEach((msg, i) => {
    if (i) gap(ctx, env, body * style.metrics.msgGap);
    const user = msg.role === 'user';
    const menv: Env = user
      ? { x: env.x + 22 * s, w: env.w - 44 * s, decors: [{ x: env.x, w: env.w, tone: 'userBg' }] } : env;
    if (user) gap(ctx, menv, 16 * s);
    const num = String(msg.order + 1).padStart(2, '0');
    const when = opts.timestamps && msg.timestamp ? ` · ${msg.timestamp}` : '';
    plainText(ctx, menv, `${ROLE_LABEL[msg.role]} · ${num}${when}`, body * 0.88, user ? 'accent' : 'muted', { bold: true });
    gap(ctx, menv, body * 0.35);
    if (!msg.blocks.length) plainText(ctx, menv, '（无内容）', body, 'muted');
    msg.blocks.forEach((b, j) => { if (j) gap(ctx, menv, body * style.metrics.blockGap); blockRows(ctx, menv, b); });
    if (user) gap(ctx, menv, 16 * s);
  });
  // 分片打包：每行原子，行高恒 ≤ usable（图片/表格已在排版期钳制）。
  const shards: PngShard[] = [];
  let ops: PngOp[] = [], y = topPad;
  const closeShard = (): void => { shards.push({ height: Math.ceil(y + footerH), ops }); ops = []; y = topPad; };
  for (const row of ctx.rows) {
    if (row.h > usable) throw new PngLimitError('单块内容过高，无法安全分片，请改选较小范围或导出 Markdown。');
    if (y - topPad + row.h > usable && ops.length) closeShard();
    for (const op of row.ops) ops.push({ ...op, y: op.y + y });
    y += row.h;
  }
  closeShard();
  if (shards.length > maxShards)
    throw new PngLimitError(`长图需要 ${shards.length} 张，超过单次 ${maxShards} 张上限，未生成图片，请改选较小范围或改用更窄宽度。`);
  shards.forEach((shard, i) => {
    const label = shards.length > 1 ? `Muse 对话导出 · 第 ${i + 1} / ${shards.length} 张` : 'Muse 对话导出';
    shard.ops.push({ k: 'text', x: pad, y: shard.height - 26 * s, size: body * 0.72, tone: 'muted', runs: [{ text: label, w: 0 }] });
  });
  return { width, theme: style.tone, style, shards, imageOrdinals: ctx.ord };
}
