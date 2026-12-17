// 导出富文本测量与换行（EXPORT_DESIGN §10.3）：块内联模型 → 原子切分 → 逐行 runs。
// 纯函数，文本测量由调用方注入（Canvas measureText）；layout.ts 消费本模块做块排版与分片。
import type { ExportInline } from '../../types/export';
import type { ResolvedExportStyle } from './appearance';

/** hl: undefined=未高亮，null=默认高亮，字符串=彩色高亮（与 blocks 模型一致）。 */
export interface PngRun { text: string; w: number; bold?: boolean; italic?: boolean; mono?: boolean; strike?: boolean; link?: boolean; hl?: string | null; tone?: string }
export type Measure = (text: string, size: number, bold: boolean, italic: boolean, mono: boolean, family?: string) => number;
export const familyOf = (ctx: { style?: ResolvedExportStyle }, mono?: boolean): string | undefined =>
  ctx.style ? (mono ? ctx.style.fonts.mono : ctx.style.fonts.body) : undefined;

export interface RunStyle { bold?: boolean; italic?: boolean; mono?: boolean; strike?: boolean; link?: boolean; hl?: string | null }
export interface RawRun extends RunStyle { text: string }

function flatten(nodes: ExportInline[], st: RunStyle, out: RawRun[]): void {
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
export const plainRuns = (nodes: ExportInline[]): RawRun[] => { const out: RawRun[] = []; flatten(nodes, {}, out); return out; };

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

/** 富文本换行：返回逐行 runs（带实测宽）。不丢非空白字符；行宽 ≤ avail（单字素超宽除外）。 */
export function wrapRuns(ctx: { measure: Measure; style?: ResolvedExportStyle }, runs: RawRun[], size: number, avail: number): PngRun[][] {
  const lines: PngRun[][] = [];
  let line: PngRun[] = [], used = 0;
  const flush = (): void => {
    while (line.length && !line[line.length - 1].text.trim()) line.pop();
    lines.push(line); line = []; used = 0;
  };
  const push = (text: string, st: RunStyle, w: number): void => {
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

