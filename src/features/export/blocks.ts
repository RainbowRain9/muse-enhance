// DOM 语义 → 块模型（EXPORT_DESIGN §7）：只读遍历，不改宿主 DOM、不撤销 Phycat 增强。
// 分层注记：features→runtime 既有例外（md-preview 已 import runtime/phycat），本模块只复用其
// 高亮文法（findHighlightSpans/HL_EMOJI）做逆向还原，runtime 不反向依赖 export，不新增环。
import { OWN } from '../../core/dom';
import { resolveCalloutType } from '../../core/utils';
import { HL_EMOJI, findHighlightSpans } from '../../runtime/phycat';
import type { ExportBlock, ExportInline, ExportWarningCode, ImagePolicy } from '../../types/export';
import { languageLabel, readSource } from '../code-block/source';
import { EXPORT_LIMITS, imageUrl, safeUrl } from './policy';

export interface BlockContext {
  img: ImagePolicy; skipSurrogate: boolean; warn: (code: ExportWarningCode) => void;
  bytes: number; limit: number; stopped: boolean;
}
export const newBlockContext = (img: ImagePolicy, skipSurrogate: boolean, warn: BlockContext['warn'], limit = EXPORT_LIMITS.messageBytes): BlockContext =>
  ({ img, skipSurrogate, warn, bytes: 0, limit, stopped: false });

const byteLen = (s: string): number => s.length + (s.match(/[^\p{ASCII}]/gu)?.length ?? 0) * 2;
/** 计入正文字节预算；超限截断并置 stopped（collect 据此发 LIMIT_REACHED，不静默丢弃）。 */
function charge(ctx: BlockContext, s: string): string {
  if (ctx.stopped) return '';
  const n = byteLen(s);
  if (ctx.bytes + n <= ctx.limit) { ctx.bytes += n; return s; }
  const room = Math.max(0, ctx.limit - ctx.bytes);
  ctx.bytes = ctx.limit; ctx.stopped = true;
  return s.slice(0, room);
}

const BLOCK_TAGS = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'UL', 'OL', 'PRE', 'BLOCKQUOTE', 'TABLE', 'HR', 'FIGURE', 'DETAILS', 'DL', 'FORM', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6']);
const SKIP_SEL = `${OWN},[data-mcb-actions],.mcb-code-bar,[data-mcb-code-toolbar],.mcb-callout-title,[data-mcb-mark-delim],[data-mcb-callout-src]`;
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'OPTION', 'ANNOTATION']);
const FILE_RE = /\S+\.(md|markdown|txt|json|pdf|docx?|xlsx?|csv|png|jpe?g|gif|webp|svg|zip|mp3|mp4)$/i;
const HL_OPEN_RE = new RegExp(`(?<!=)==(${Object.values(HL_EMOJI).join('|')})?$`, 'u');
const HL_BY_EMOJI = Object.fromEntries(Object.entries(HL_EMOJI).map(([k, v]) => [v, k])) as Record<string, string>;
const CALLOUT_HEAD_RE = /^\s*\[!([a-zA-Z0-9_-]+)\]([+-])?(?:[ \t]+([^\n]*))?/;

const isSkipped = (el: Element, ctx: BlockContext): boolean =>
  SKIP_TAGS.has(el.tagName) || el.matches(SKIP_SEL)
  || (el.hasAttribute('data-mcb-gen') && !el.matches('mark.mcb-phycat-mark'))
  || (ctx.skipSurrogate && el.hasAttribute('data-message-accessibility-surrogate'))
  || el.getAttribute('contenteditable') === 'true';
const collapse = (s: string): string => s.replace(/\s+/g, ' ');
export const inlinePlain = (nodes: ExportInline[]): string => nodes.map((n) =>
  n.kind === 'text' || n.kind === 'inlineCode' ? n.text : n.kind === 'break' ? '\n'
  : n.kind === 'inlineMath' ? n.tex : n.kind === 'image' ? n.alt : inlinePlain(n.children)).join('');

// ---------- 行内 ----------
interface InlineState { out: ExportInline[]; buf: ExportInline[] | null; color: string | null; openRaw: string }
const emit = (st: InlineState, node: ExportInline): void => { (st.buf ?? st.out).push(node); };
function pushText(ctx: BlockContext, st: InlineState, raw: string, parseHl: boolean, nextIsElement: boolean): void {
  let text = charge(ctx, collapse(raw));
  if (!text) return;
  if (st.buf) { // 高亮开启中：等关闭定界符（跨行内元素情形 ==**x**==）
    const close = text.match(/^==(?!=)/);
    if (close) { st.out.push({ kind: 'highlight', color: st.color, children: trimInline(st.buf) }); st.buf = null; text = text.slice(2); if (!text) return; }
    else { emit(st, { kind: 'text', text }); return; }
  }
  if (!parseHl || !text.includes('==')) { emit(st, { kind: 'text', text }); return; }
  let last = 0;
  for (const sp of findHighlightSpans(text)) {
    if (sp.start > last) emit(st, { kind: 'text', text: text.slice(last, sp.start) });
    emit(st, { kind: 'highlight', color: sp.color ?? null, children: [{ kind: 'text', text: sp.color ? sp.content.slice(2) : sp.content }] });
    last = sp.end;
  }
  text = text.slice(last);
  const open = nextIsElement ? text.match(HL_OPEN_RE) : null;
  if (open) {
    const before = text.slice(0, text.length - open![0].length);
    if (before) emit(st, { kind: 'text', text: before });
    st.buf = []; st.color = open![1] ? HL_BY_EMOJI[open![1]] : null; st.openRaw = open![0];
  } else if (text) emit(st, { kind: 'text', text });
}
function trimInline(nodes: ExportInline[]): ExportInline[] {
  const out: ExportInline[] = [];
  for (const n of nodes) {
    const prev = out[out.length - 1];
    if (n.kind === 'text' && prev?.kind === 'text') prev.text += n.text;
    else if (n.kind !== 'text' || n.text) out.push(n.kind === 'text' ? { ...n } : n);
  }
  while (out.length && (out[0].kind === 'break' || (out[0].kind === 'text' && !out[0].text.trim()))) out.shift();
  for (let last = out[out.length - 1]; last && (last.kind === 'break' || (last.kind === 'text' && !last.text.trim())); last = out[out.length - 1]) out.pop();
  const first = out[0], last = out[out.length - 1];
  if (first?.kind === 'text') first.text = first.text.replace(/^\s+/, '');
  if (last?.kind === 'text') last.text = last.text.replace(/\s+$/, '');
  return out.filter((n) => n.kind !== 'text' || n.text);
}

const texOf = (el: Element): string | null => {
  const ann = el.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim();
  return ann || el.getAttribute('data-tex')?.trim() || el.querySelector('script[type="math/tex"]')?.textContent?.trim() || null;
};
const isMath = (el: Element): boolean => el.matches('.katex,.katex-display,.MathJax,mjx-container,math,[data-math]');
const mathFallbackText = (el: Element): string =>
  collapse(el.getAttribute('aria-label') || el.querySelector('.katex-html')?.textContent || el.textContent || '').trim().slice(0, 200);

function inlineFromNodes(ctx: BlockContext, nodes: Iterable<ChildNode>, depth: number, parseHl = true): ExportInline[] {
  const st: InlineState = { out: [], buf: null, color: null, openRaw: '' };
  const list = [...nodes];
  list.forEach((node, i) => {
    if (ctx.stopped || depth > EXPORT_LIMITS.depth) return;
    if (node.nodeType === 3) { pushText(ctx, st, node.nodeValue ?? '', parseHl, list[i + 1]?.nodeType === 1); return; }
    if (node.nodeType !== 1) return;
    const el = node as HTMLElement;
    if (isSkipped(el, ctx) || el.tagName === 'SVG') return;
    const kids = (): ExportInline[] => inlineFromNodes(ctx, el.childNodes, depth + 1, parseHl);
    const wrap = (kind: 'strong' | 'emphasis' | 'strike'): ExportInline => ({ kind, children: kids() });
    let node2: ExportInline | null = null;
    if (el.tagName === 'BR') node2 = { kind: 'break' };
    else if (el.tagName === 'STRONG' || el.tagName === 'B') node2 = wrap('strong');
    else if (el.tagName === 'EM' || el.tagName === 'I') node2 = wrap('emphasis');
    else if (el.tagName === 'DEL' || el.tagName === 'S' || el.tagName === 'STRIKE') node2 = wrap('strike');
    else if (el.tagName === 'CODE') node2 = { kind: 'inlineCode', text: charge(ctx, el.textContent ?? '') };
    else if (el.tagName === 'A') {
      const url = safeUrl(el.getAttribute('href'));
      const children = inlineFromNodes(ctx, el.childNodes, depth + 1, false);
      if (url) node2 = { kind: 'link', url, children: children.length ? children : [{ kind: 'text', text: url }] };
      else children.forEach((c) => { emit(st, c); });
    } else if (el.tagName === 'MARK') node2 = { kind: 'highlight', color: el.dataset.mcbHl ?? null, children: kids() };
    else if (el.tagName === 'IMG') node2 = imageInline(ctx, el);
    else if (isMath(el)) {
      const tex = texOf(el);
      if (tex) node2 = { kind: 'inlineMath', tex: charge(ctx, tex) };
      else { ctx.warn('MATH_FALLBACK'); node2 = { kind: 'text', text: charge(ctx, mathFallbackText(el)) }; }
    } else inlineFromNodes(ctx, el.childNodes, depth + 1, parseHl).forEach((c) => { emit(st, c); }); // span/透明行内
    if (!node2) return;
    if (el.dataset.mcbMarkInline === '1' && node2.kind !== 'highlight')
      node2 = { kind: 'highlight', color: el.dataset.mcbHl ?? null, children: [node2] };
    emit(st, node2);
  });
  if (st.buf) { // 未闭合的 == 还原为字面文本，不吞字
    st.out.push({ kind: 'text', text: st.openRaw }, ...st.buf);
  }
  return trimInline(st.out);
}
function imageInline(ctx: BlockContext, el: Element): ExportInline {
  const url = imageUrl(el.getAttribute('src'), ctx.img);
  if (!url) ctx.warn('IMAGE_OMITTED');
  return { kind: 'image', alt: collapse(el.getAttribute('alt') ?? '').trim(), url };
}

// ---------- 块级 ----------
function codeBlock(ctx: BlockContext, pre: HTMLElement): ExportBlock {
  const code = pre.querySelector<HTMLElement>(':scope > code') ?? pre.querySelector<HTMLElement>('code');
  let text: string;
  if (code) text = readSource(code);
  else if (pre.querySelector('.mcb-code-bar,button')) { // 无 code 且工具栏混入 pre：逐文本节点排除
    text = '';
    const walker = pre.ownerDocument.createTreeWalker(pre, 5);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.nodeType === 3 && !n.parentElement?.closest('.mcb-code-bar,button,[data-mcb-actions]')) text += n.nodeValue ?? '';
      else if (n.nodeName === 'BR') text += '\n';
    }
  } else text = readSource(pre);
  const label = languageLabel(pre);
  const language = label === '纯文本' ? null : label.toLowerCase().replace(/[^a-z0-9+#._-]/g, '').slice(0, 24) || null;
  return { kind: 'code', language, text: charge(ctx, text.replace(/\r\n?/g, '\n')) };
}

function listBlock(ctx: BlockContext, el: HTMLElement, depth: number): ExportBlock {
  const items = [...el.children].filter((c) => c.tagName === 'LI')
    .map((li) => blocksFromChildren(ctx, li as HTMLElement, depth + 1));
  const start = el.tagName === 'OL' ? Number.parseInt(el.getAttribute('start') ?? '', 10) : 1;
  return { kind: 'list', ordered: el.tagName === 'OL', start: Number.isFinite(start) ? start : 1, items };
}

function tableBlock(ctx: BlockContext, el: HTMLElement, depth: number): ExportBlock {
  const rowsOf = (sel: string): HTMLElement[] => [...el.querySelectorAll<HTMLElement>(sel)]
    .filter((tr) => tr.closest('table') === el);
  const headRows = rowsOf(':scope > thead > tr'), bodyRows = rowsOf(':scope > tbody > tr, :scope > tfoot > tr, :scope > tr');
  const cells = (tr: HTMLElement): HTMLElement[] => [...tr.children].filter((c) => c.tagName === 'TH' || c.tagName === 'TD') as HTMLElement[];
  const all = [...headRows, ...bodyRows];
  const complex = all.some((tr) => cells(tr).some((c) =>
    (c.getAttribute('colspan') && c.getAttribute('colspan') !== '1') || (c.getAttribute('rowspan') && c.getAttribute('rowspan') !== '1')
    || c.querySelector('table,pre,ul,ol,blockquote,h1,h2,h3,h4,h5,h6')));
  if (complex || !all.length) {
    ctx.warn('TABLE_FALLBACK');
    const text = all.map((tr) => cells(tr).map((c) => collapse(c.textContent ?? '').trim()).join(' | ')).join('\n');
    return { kind: 'text', text: charge(ctx, text) };
  }
  let header: ExportInline[][] = [], dataRows = bodyRows;
  if (headRows.length) { header = cells(headRows[0]).map((c) => inlineFromNodes(ctx, c.childNodes, depth + 1)); dataRows = [...headRows.slice(1), ...bodyRows]; }
  else if (bodyRows.length && cells(bodyRows[0]).length && cells(bodyRows[0]).every((c) => c.tagName === 'TH')) {
    header = cells(bodyRows[0]).map((c) => inlineFromNodes(ctx, c.childNodes, depth + 1)); dataRows = bodyRows.slice(1);
  }
  const rows = dataRows.map((tr) => cells(tr).map((c) => inlineFromNodes(ctx, c.childNodes, depth + 1)));
  const cols = Math.max(header.length, ...rows.map((r) => r.length), 0);
  if (!header.length) header = Array.from({ length: cols }, () => []); // 无表头生成空表头，不把首行数据冒充表头
  const alignSrc = headRows[0] ?? bodyRows[0];
  const align = Array.from({ length: cols }, (_, i) => {
    const c = alignSrc ? cells(alignSrc)[i] : undefined;
    const a = (c?.getAttribute('align') || c?.style.textAlign || '').toLowerCase();
    return a === 'left' || a === 'center' || a === 'right' ? a : null;
  });
  return { kind: 'table', header, rows, align };
}

/** 未增强 Callout：从首段行内剥离 [!type]± 标题头（与增强态还原同一语义）。 */
function stripCalloutHead(blocks: ExportBlock[]): ExportBlock | null {
  const first = blocks[0];
  if (first?.kind !== 'paragraph') return null;
  const plain = inlinePlain(first.children);
  const m = plain.match(CALLOUT_HEAD_RE);
  if (!m) return null;
  let rest = m[0].length;
  const children: ExportInline[] = [];
  for (const n of first.children) {
    if (rest <= 0) { children.push(n); continue; }
    const len = inlinePlain([n]).length;
    if (len <= rest) { rest -= len; continue; }
    if (n.kind === 'text') children.push({ kind: 'text', text: n.text.slice(rest) });
    else children.push(n); // 头跨格式化节点时保留整节点（宁可多留，不吞正文）
    rest = 0;
  }
  const body = trimInline(children);
  const restBlocks = body.length ? [{ kind: 'paragraph', children: body } as ExportBlock, ...blocks.slice(1)] : blocks.slice(1);
  const rawType = m[1], title = (m[3] ?? '').trim() || rawType[0].toUpperCase() + rawType.slice(1);
  return { kind: 'callout', type: resolveCalloutType(rawType), title, fold: (m[2] as '+' | '-' | undefined) ?? null, blocks: restBlocks };
}

function quoteBlock(ctx: BlockContext, el: HTMLElement, depth: number): ExportBlock | null {
  const body = blocksFromChildren(ctx, el, depth + 1);
  const enhancedType = el.dataset.mcbCallout;
  if (enhancedType || el.classList.contains('mcb-callout')) {
    const head = (el.dataset.mcbCalloutHead ?? '').match(CALLOUT_HEAD_RE);
    const rawType = head?.[1] ?? enhancedType ?? 'note';
    const title = (head?.[3] ?? '').trim()
      || collapse(el.querySelector('.mcb-callout-title-text')?.textContent ?? '').trim()
      || rawType[0].toUpperCase() + rawType.slice(1);
    return { kind: 'callout', type: resolveCalloutType(enhancedType ?? rawType), title, fold: (head?.[2] as '+' | '-' | undefined) ?? null, blocks: body };
  }
  return stripCalloutHead(body) ?? (body.length ? { kind: 'quote', blocks: body } : null);
}

function fileBlock(ctx: BlockContext, el: HTMLElement): ExportBlock | null {
  const marked = el.hasAttribute('data-mcb-file-card');
  let name = '', ext = '';
  for (const leaf of el.querySelectorAll<HTMLElement>('span,div,p,a')) {
    if (leaf.childElementCount) continue;
    const t = (leaf.textContent ?? '').trim(), m = t.match(FILE_RE);
    if (m && t.length <= 120 && !/\s/.test(t)) { name = t; ext = m[1]; break; }
  }
  if (!name && el.tagName === 'A') { const t = (el.textContent ?? '').trim(), m = t.match(FILE_RE); if (m) { name = t; ext = m[1]; } }
  if (!name) { if (marked) ctx.warn('FILE_METADATA_ONLY'); return marked ? { kind: 'file', name: '附件', size: null } : null; }
  const badge = [...el.querySelectorAll<HTMLElement>('span,div')].some((n) => !n.childElementCount && (n.textContent ?? '').trim().toUpperCase() === ext.toUpperCase());
  const size = (el.textContent ?? '').replace(name, '').match(/\d+(?:\.\d+)?\s*(?:B|KB|MB|GB|KiB|MiB|GiB)\b/i)?.[0] ?? null;
  if (!marked && !badge && !size) return null; // 仅文件名文本不算文件卡，避免误吞正文
  if (!marked && (el.childElementCount > 6 || el.querySelector('pre,table,blockquote,ul,ol'))) return null;
  ctx.warn('FILE_METADATA_ONLY'); // 只取元数据，不复制预览全文（§7.10）
  return { kind: 'file', name, size };
}

function toolBlock(ctx: BlockContext, el: HTMLElement): ExportBlock | null {
  if (el.matches('[data-testid="hatch-inline-approval-card"],[data-hatch-approval-surface]')) {
    ctx.warn('TOOL_SUMMARY_ONLY'); // 审批卡只给通用摘要，不读审批 ID/参数（§15.6）
    return { kind: 'tool', label: '审批请求', status: null };
  }
  const isTool = el.hasAttribute('data-tool-call') || el.hasAttribute('data-tool-name')
    || /(?:^|[-_\s])tool[-_]?(?:call|card|result)(?:[-_\s]|$)/i.test(el.className || '');
  if (!isTool) return null;
  const label = collapse(el.getAttribute('data-tool-name') || el.querySelector('h1,h2,h3,h4,strong')?.textContent || '工具调用').trim().slice(0, 60) || '工具调用';
  const status = el.getAttribute('data-status') || el.getAttribute('data-tool-status')
    || (el.textContent ?? '').match(/已完成|运行中|失败|成功|completed|running|failed|succeeded/i)?.[0] || null;
  ctx.warn('TOOL_SUMMARY_ONLY');
  return { kind: 'tool', label, status };
}

const UNSUPPORTED_LABEL: Record<string, string> = { VIDEO: '视频', AUDIO: '音频', CANVAS: '画布', IFRAME: '嵌入页面', EMBED: '嵌入内容', OBJECT: '嵌入对象', SVG: 'SVG 图形' };

export function blocksFromChildren(ctx: BlockContext, parent: HTMLElement, depth: number): ExportBlock[] {
  if (depth > EXPORT_LIMITS.depth) {
    ctx.warn('TEXT_FALLBACK');
    const text = collapse(parent.textContent ?? '').trim().slice(0, 500);
    return text ? [{ kind: 'text', text: charge(ctx, text) }] : [];
  }
  const out: ExportBlock[] = [];
  let run: ChildNode[] = [];
  const flush = (): void => {
    if (!run.length) return;
    const children = inlineFromNodes(ctx, run, depth + 1);
    run = [];
    if (children.length) out.push(children.length === 1 && children[0].kind === 'image'
      ? { kind: 'image', alt: children[0].alt, url: children[0].url }
      : { kind: 'paragraph', children });
  };
  for (const node of parent.childNodes) {
    if (ctx.stopped) break;
    if (node.nodeType === 3) { if ((node.nodeValue ?? '').trim() || run.length) run.push(node); continue; }
    if (node.nodeType !== 1) continue;
    const el = node as HTMLElement;
    if (isSkipped(el, ctx)) continue;
    const tag = el.tagName;
    if (!BLOCK_TAGS.has(tag) && tag !== 'IMG' && tag !== 'LI' && !UNSUPPORTED_LABEL[tag] && !isMath(el)) {
      // 行内元素先看文件/工具卡（附件 chip 常是 span/a），否则并入行内 run
      const card = fileBlock(ctx, el) ?? toolBlock(ctx, el);
      if (card) { flush(); out.push(card); } else run.push(node);
      continue;
    }
    flush();
    if (tag === 'PRE') out.push(codeBlock(ctx, el));
    else if (/^H[1-6]$/.test(tag)) out.push({ kind: 'heading', level: Number(tag[1]), children: inlineFromNodes(ctx, el.childNodes, depth + 1) });
    else if (tag === 'HR') out.push({ kind: 'divider' });
    else if (tag === 'BLOCKQUOTE') { const q = quoteBlock(ctx, el, depth); if (q) out.push(q); }
    else if (tag === 'UL' || tag === 'OL') out.push(listBlock(ctx, el, depth));
    else if (tag === 'TABLE') out.push(tableBlock(ctx, el, depth));
    else if (tag === 'IMG') { const im = imageInline(ctx, el); if (im.kind === 'image') out.push({ kind: 'image', alt: im.alt, url: im.url }); }
    else if (UNSUPPORTED_LABEL[tag]) {
      ctx.warn('UNSUPPORTED_BLOCK');
      const label = collapse(el.getAttribute('aria-label') || el.getAttribute('title') || '').trim();
      out.push({ kind: 'unsupported', label: label ? `${UNSUPPORTED_LABEL[tag]}：${label.slice(0, 60)}` : UNSUPPORTED_LABEL[tag] });
    } else if (isMath(el)) {
      const tex = texOf(el);
      if (tex) out.push({ kind: 'math', tex: charge(ctx, tex) });
      else { ctx.warn('MATH_FALLBACK'); const t = mathFallbackText(el); if (t) out.push({ kind: 'text', text: charge(ctx, t) }); }
    } else if (tag === 'P' && ![...el.children].some((c) => BLOCK_TAGS.has(c.tagName))) {
      const children = inlineFromNodes(ctx, el.childNodes, depth + 1);
      if (children.length) out.push(children.length === 1 && children[0].kind === 'image'
        ? { kind: 'image', alt: children[0].alt, url: children[0].url }
        : { kind: 'paragraph', children });
    } else {
      const card = fileBlock(ctx, el) ?? toolBlock(ctx, el);
      if (card) out.push(card);
      else out.push(...blocksFromChildren(ctx, el, depth + 1)); // div/section/figure/details/含块的 p：透明容器
    }
  }
  flush();
  return out;
}
