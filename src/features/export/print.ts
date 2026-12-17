// PDF 打印（EXPORT_DESIGN §11，R11）：独立打印 iframe + 浏览器另存 PDF，不内置生成引擎。
// 打印文档只用 createElement/textContent 从统一快照构建（§15.5）：正文永不进 HTML 字符串，
// 链接/图片再过 policy 白名单（绝对 http/https、图片仅 https 且已每次确认），无远程样式/字体。
import type { ConversationSnapshot, ExportBlock, ExportInline } from '../../types/export';
import { EXPORT_TEMPLATES, FONT_MONO, FONT_SANS, FONT_SERIF, type ResolvedExportStyle } from './appearance';
import { FONT_PRESETS } from '../../config/presets';
import type { ExportPdfPaper } from '../../types/config';
import { ROLE_LABEL, exportScopeNote } from './markdown';
import { imageUrl, safeUrl } from './policy';

export type PrintTheme = 'light' | 'dark';
/** style 为统一样式快照（v0.24）：仅阅读/Phycat/极简三模板进打印，其余回退阅读
 * （调用方用 resolvePdfStyle 保留配色并提示）；缺省按 theme 的旧版打印。 */
export interface PrintOptions { theme: PrintTheme; timestamps: boolean; title: string; docTitle: string; style?: ResolvedExportStyle;
  /** 纸张与页边距 mm（8–28 钳制）；缺省 A4 / 14mm，与旧版一致。 */
  paper?: ExportPdfPaper; margin?: number }
/** 打印硬上限：与采集总量同量级，超限明确中止不静默截断（§16.5）。 */
export const PRINT_LIMITS = { chars: 8 * 1024 * 1024, nodes: 250000, depth: 64 } as const;
export class PrintError extends Error {}

const HL_COLORS = new Set(['red', 'orange', 'yellow', 'green', 'blue', 'purple']);
const CALLOUT_TYPES = new Set(['note', 'abstract', 'info', 'todo', 'tip', 'success', 'question', 'warning', 'important', 'caution', 'failure', 'danger', 'bug', 'example', 'quote']);
const CALLOUT_LABEL: Record<string, string> = {
  note: '备注', abstract: '摘要', info: '信息', todo: '待办', tip: '提示', success: '成功', question: '问题',
  warning: '注意', important: '重要', caution: '警惕', failure: '失败', danger: '危险', bug: '缺陷', example: '示例', quote: '引用',
};

// 打印样式：静态字面量，无插值、无远程资源；不依赖背景色理解内容（关「打印背景图形」仍可读）。
const PRINT_CSS = `
@page { @bottom-center { content: counter(page) " / " counter(pages); font-size: 9pt; color: #888; } }
:root { --fg: #171717; --muted: #5b6472; --border: #d4d0c4; --code-bg: #f4f2ec; --accent: #2f4fd0; --callout-bg: #eef2f8; }
html.print-dark { --fg: #e8eaed; --muted: #aeb6c2; --border: #454c5a; --code-bg: #131519; --accent: #9db9ff; --callout-bg: #232833; } html.print-dark body { background: #1c1e24; }
body { color: var(--fg); background: #fff; font: 11pt/1.65 -apple-system, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1 { font-size: 20pt; line-height: 1.3; margin: 0 0 6pt; break-after: avoid; }
h2.msg-head { font-size: 12.5pt; margin: 18pt 0 6pt; padding-bottom: 3pt; border-bottom: 1px solid var(--border); break-after: avoid; }
h2.msg-head .when { color: var(--muted); font-size: 9.5pt; font-weight: 400; } h3, h4, h5, h6 { break-after: avoid; margin: 12pt 0 4pt; line-height: 1.4; }
p { margin: 0 0 7pt; orphans: 2; widows: 2; overflow-wrap: anywhere; } .meta, .foot { color: var(--muted); font-size: 9.5pt; }
.foot { margin-top: 20pt; padding-top: 6pt; border-top: 1px solid var(--border); } a { color: var(--accent); text-decoration: underline; overflow-wrap: anywhere; }
code { font-family: ui-monospace, "SF Mono", Consolas, monospace; font-size: 9.5pt; background: var(--code-bg); padding: 0 3px; border-radius: 3px; overflow-wrap: anywhere; }
pre { background: var(--code-bg); border: 1px solid var(--border); border-radius: 6px; padding: 8pt 10pt; white-space: pre-wrap; overflow-wrap: anywhere; break-inside: auto; }
pre code { background: none; padding: 0; } pre[data-lang]::before { content: attr(data-lang); display: block; color: var(--muted); font-size: 8.5pt; margin-bottom: 4pt; }
blockquote { margin: 0 0 7pt; padding: 2pt 0 2pt 12pt; border-left: 3px solid var(--border); color: var(--muted); }
.callout { border-left: 3px solid var(--accent); background: var(--callout-bg); padding: 6pt 10pt; margin: 0 0 7pt; }
.callout-title { font-weight: 700; margin-bottom: 3pt; break-after: avoid; } ul, ol { margin: 0 0 7pt; padding-left: 20pt; }
li { margin-bottom: 2pt; overflow-wrap: anywhere; } table { border-collapse: collapse; width: 100%; margin: 0 0 9pt; font-size: 10pt; }
thead { display: table-header-group; } tr, figure { break-inside: avoid; }
th, td { border: 1px solid var(--border); padding: 4pt 6pt; text-align: left; overflow-wrap: anywhere; vertical-align: top; } th { background: var(--code-bg); }
figure { margin: 0 0 9pt; } figure img { max-width: 100%; }
figcaption, .note { color: var(--muted); font-size: 9.5pt; }
.math { font-family: ui-monospace, Consolas, monospace; font-size: 10pt; background: var(--code-bg); padding: 6pt 10pt; white-space: pre-wrap; overflow-wrap: anywhere; margin: 0 0 7pt; }
.plain { white-space: pre-wrap; } hr { border: 0; border-top: 1px solid var(--border); margin: 12pt 0; }
mark { background: #f7ecc0; color: inherit; padding: 0 2px; } mark.hl-red { background: #f6c9c9; } mark.hl-orange { background: #f8dcbc; } mark.hl-green { background: #cdeccb; }
mark.hl-blue { background: #c9def8; } mark.hl-purple { background: #e2d4f8; } html.print-dark mark { color: #171717; }
`;


// 风格层 CSS：只用变量与模板属性选择器，无插值正文；变量值来自解析器并再过颜色白名单。
const PRINT_STYLE_CSS = `
body { background: var(--bg, #fff); font-family: var(--font-body, inherit); font-size: var(--font-size, 11pt); line-height: var(--line-height, 1.65); }
h1 { color: var(--h1, var(--fg)); } section.msg.user { background: var(--user-bg, transparent); padding: 2pt 10pt 4pt; border-radius: 6px; }
code, .math { color: var(--code-fg, var(--fg)); } th { background: var(--table-bg, var(--code-bg)); }
th, td { border-color: var(--table-border, var(--border)); }
mark { background: var(--hl, #f7ecc0); } mark.hl-red { background: var(--hl-red, #f6c9c9); } mark.hl-orange { background: var(--hl-orange, #f8dcbc); }
mark.hl-green { background: var(--hl-green, #cdeccb); } mark.hl-blue { background: var(--hl-blue, #c9def8); } mark.hl-purple { background: var(--hl-purple, #e2d4f8); }
html[data-export-layout="phycat"] h1 { border-bottom: 3px solid var(--primary, var(--accent)); padding-bottom: 4pt; }
html[data-export-layout="phycat"] h2.msg-head { color: var(--accent); border-bottom-color: var(--primary, var(--border)); }
html[data-export-layout="phycat"] h3 { color: var(--h2, var(--fg)); } html[data-export-layout="phycat"] h4 { color: var(--h3, var(--fg)); }
html[data-export-layout="phycat"] h5 { color: var(--h4, var(--fg)); } html[data-export-layout="phycat"] h6 { color: var(--h5, var(--fg)); }
html[data-export-layout="phycat"] strong { color: var(--bold, inherit); } html[data-export-layout="phycat"] em { color: var(--italic, inherit); }
html[data-export-layout="document"] section.msg.user { background: transparent; padding: 0; border-radius: 0; }
html[data-export-layout="document"] .callout { background: transparent; border: 1px solid var(--border); border-left: 3px solid var(--accent); }
html[data-export-layout="document"] blockquote { color: var(--fg); }
`;
const SAFE_COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d.,\s%]+\)|hsla?\([\d.,\s%deg]+\))$/i;
/** style.colors → 打印 CSS 变量：逐值白名单校验，非法值丢弃回退静态样式（I18）。 */
function printVars(style: ResolvedExportStyle): string {
  const c = style.colors, vars: string[] = [];
  const put = (name: string, value: string | undefined): void => { if (value && SAFE_COLOR.test(value.trim())) vars.push(`${name}:${value.trim()}`); };
  put('--bg', c.bg); put('--fg', c.fg); put('--muted', c.muted); put('--border', c.border);
  put('--code-bg', c.codeBg); put('--code-fg', c.codeFg); put('--accent', c.accent);
  put('--callout-bg', c.calloutBg); put('--user-bg', c.userBg); put('--primary', c.primary);
  put('--secondary', c.secondary); put('--bold', c.bold); put('--italic', c.italic);
  put('--table-bg', c.tableBg); put('--table-border', c.tableBorder); put('--hl', c.hl);
  for (let i = 1; i <= 6; i++) put(`--h${i}`, c[`h${i}`]);
  for (const k of ['red', 'orange', 'yellow', 'green', 'blue', 'purple']) put(`--hl-${k}`, c[`hl-${k}`]);
  // 字体只认已知栈（系统/具名预设）或清洗后的自定义族名（无 ;{}<> 等 CSS 注入字符）。
  const known = [FONT_SANS, FONT_SERIF, FONT_MONO, ...FONT_PRESETS.map((p) => p.family).filter(Boolean)];
  const font = known.includes(style.fonts.body) || /^[A-Za-z0-9\s,"'._\-\u0080-\uffff]+$/.test(style.fonts.body) ? style.fonts.body : FONT_SANS;
  vars.push(`--font-body:${font}`);
  if (style.fontSize) vars.push(`--font-size:${(style.fontSize * 0.75).toFixed(2)}pt`);
  if (style.lineHeight) vars.push(`--line-height:${style.lineHeight}`);
  let css = `:root{${vars.join(';')}}`;
  for (const kind of CALLOUT_TYPES) {
    const bg = c[`calloutBg:${kind}`], bar = c[`callout:${kind}`], title = c[`calloutTitle:${kind}`];
    const decl: string[] = [];
    if (bg && SAFE_COLOR.test(bg)) decl.push(`background:${bg}`);
    if (bar && SAFE_COLOR.test(bar)) decl.push(`border-left-color:${bar}`);
    if (decl.length) css += `.callout[data-kind="${kind}"]{${decl.join(';')}}`;
    if (title && SAFE_COLOR.test(title)) css += `.callout[data-kind="${kind}"] .callout-title{color:${title}}`;
  }
  return css;
}

interface Budget { chars: number; nodes: number }
function charge(budget: Budget, text: string): void {
  budget.chars += text.length;
  if (budget.chars > PRINT_LIMITS.chars) throw new PrintError('内容总量超过打印上限，未打开打印窗口，请改选较小范围或导出 Markdown。');
}
function mk(doc: Document, budget: Budget, tag: string, text?: string, cls?: string): HTMLElement {
  if (++budget.nodes > PRINT_LIMITS.nodes) throw new PrintError('内容节点过多，超过打印上限，未打开打印窗口，请改选较小范围或导出 Markdown。');
  const node = doc.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) { charge(budget, text); node.textContent = text; }
  return node;
}
// 快照链接已过采集清洗，这里再验一遍：只认绝对 http/https（相对地址不借页面域名补全）。
const absUrl = (raw: string): string | null => (/^https?:\/\//i.test(raw.trim()) ? safeUrl(raw) : null);
const absImage = (raw: string | null): string | null =>
  (raw && /^https:\/\//i.test(raw.trim()) ? imageUrl(raw, 'link') : null);

function inlineNodes(doc: Document, budget: Budget, nodes: ExportInline[], depth: number): Node[] {
  if (depth > PRINT_LIMITS.depth) return [doc.createTextNode('（内容嵌套过深，已省略）')];
  const out: Node[] = [];
  for (const n of nodes) {
    switch (n.kind) {
      case 'text': charge(budget, n.text); out.push(doc.createTextNode(n.text)); break;
      case 'strong': case 'emphasis': case 'strike': {
        const tag = n.kind === 'strong' ? 'strong' : n.kind === 'emphasis' ? 'em' : 's';
        const node = mk(doc, budget, tag);
        node.append(...inlineNodes(doc, budget, n.children, depth + 1));
        out.push(node);
        break;
      }
      case 'inlineCode': out.push(mk(doc, budget, 'code', n.text)); break;
      case 'link': {
        const url = absUrl(n.url);
        const node = mk(doc, budget, url ? 'a' : 'span');
        if (url) { node.setAttribute('href', url); node.setAttribute('rel', 'noopener noreferrer'); }
        node.append(...inlineNodes(doc, budget, n.children, depth + 1));
        out.push(node);
        break;
      }
      case 'highlight': {
        const node = mk(doc, budget, 'mark', undefined, n.color && HL_COLORS.has(n.color) ? `hl-${n.color}` : undefined);
        node.append(...inlineNodes(doc, budget, n.children, depth + 1));
        out.push(node);
        break;
      }
      case 'inlineMath': out.push(mk(doc, budget, 'code', `$${n.tex}$`)); break;
      case 'image': {
        const url = absImage(n.url);
        if (url) {
          const img = mk(doc, budget, 'img');
          img.setAttribute('src', url);
          img.setAttribute('alt', n.alt.slice(0, 500));
          out.push(img);
        } else out.push(mk(doc, budget, 'span', n.alt ? `[图片：${n.alt}，未嵌入]` : '[图片，未嵌入]', 'note'));
        break;
      }
      case 'break': out.push(mk(doc, budget, 'br')); break;
    }
  }
  return out;
}

function blockNode(doc: Document, budget: Budget, block: ExportBlock, depth: number): HTMLElement {
  if (depth > PRINT_LIMITS.depth) return mk(doc, budget, 'p', '（内容嵌套过深，已省略）', 'note');
  switch (block.kind) {
    case 'paragraph': { const p = mk(doc, budget, 'p'); p.append(...inlineNodes(doc, budget, block.children, depth)); return p; }
    case 'heading': {
      const h = mk(doc, budget, `h${Math.min(6, Math.max(3, block.level + 1))}`);
      h.append(...inlineNodes(doc, budget, block.children, depth));
      return h;
    }
    case 'code': {
      const pre = mk(doc, budget, 'pre');
      if (block.language) pre.dataset.lang = block.language.slice(0, 32);
      pre.append(mk(doc, budget, 'code', block.text));
      return pre;
    }
    case 'quote': { const q = mk(doc, budget, 'blockquote'); q.append(...block.blocks.map((b) => blockNode(doc, budget, b, depth + 1))); return q; }
    case 'callout': {
      const box = mk(doc, budget, 'aside', undefined, 'callout');
      const type = CALLOUT_TYPES.has(block.type) ? block.type : 'note';
      box.dataset.kind = type;
      box.append(mk(doc, budget, 'div', block.title || CALLOUT_LABEL[type] || type, 'callout-title'));
      box.append(...block.blocks.map((b) => blockNode(doc, budget, b, depth + 1)));
      return box;
    }
    case 'list': {
      const list = mk(doc, budget, block.ordered ? 'ol' : 'ul');
      if (block.ordered && block.start !== 1) list.setAttribute('start', String(Math.trunc(block.start)));
      for (const item of block.items) {
        const li = mk(doc, budget, 'li');
        li.append(...item.map((b) => blockNode(doc, budget, b, depth + 1)));
        list.append(li);
      }
      return list;
    }
    case 'table': {
      const table = mk(doc, budget, 'table');
      const cols = Math.max(block.header.length, ...block.rows.map((r) => r.length), 1);
      const row = (cells: ExportInline[][], tag: string): HTMLElement => {
        const tr = mk(doc, budget, 'tr');
        for (let i = 0; i < cols; i++) {
          const cell = mk(doc, budget, tag);
          const align = block.align[i];
          if (align === 'center' || align === 'right' || align === 'left') cell.style.textAlign = align;
          cell.append(...inlineNodes(doc, budget, cells[i] ?? [], depth + 1));
          tr.append(cell);
        }
        return tr;
      };
      const thead = mk(doc, budget, 'thead'); thead.append(row(block.header, 'th'));
      const tbody = mk(doc, budget, 'tbody');
      for (const r of block.rows) tbody.append(row(r, 'td'));
      table.append(thead, tbody);
      return table;
    }
    case 'math': return mk(doc, budget, 'div', `$$\n${block.tex.trim()}\n$$`, 'math');
    case 'image': {
      const fig = mk(doc, budget, 'figure');
      const url = absImage(block.url);
      if (url) {
        const img = mk(doc, budget, 'img');
        img.setAttribute('src', url);
        img.setAttribute('alt', block.alt.slice(0, 500));
        fig.append(img);
        if (block.alt) fig.append(mk(doc, budget, 'figcaption', block.alt));
      } else fig.append(mk(doc, budget, 'figcaption', block.alt ? `[图片：${block.alt}，未嵌入]` : '[图片，未嵌入]'));
      return fig;
    }
    case 'file': return mk(doc, budget, 'p', `[附件：${block.name}${block.size ? `，${block.size}` : ''}]`, 'note');
    case 'tool': return mk(doc, budget, 'p', block.label.startsWith('审批') ? `[${block.label}]` : `[工具调用：${block.label}${block.status ? `，${block.status}` : ''}]`, 'note');
    case 'divider': return mk(doc, budget, 'hr');
    case 'text': return mk(doc, budget, 'p', block.text, 'plain');
    case 'unsupported': return mk(doc, budget, 'p', `[不支持的内容：${block.label}]`, 'note');
  }
}

/** 把快照构建进目标文档（打印 iframe 或测试文档）；超限抛 PrintError 且不产出半成品由调用方清理。 */
export function buildPrintDocument(doc: Document, snap: ConversationSnapshot, opts: PrintOptions): void {
  const budget: Budget = { chars: 0, nodes: 0 };
  doc.documentElement.lang = 'zh-CN';
  const style = opts.style && EXPORT_TEMPLATES[opts.style.layout].pdf ? opts.style : undefined;
  const tone = style?.tone ?? opts.theme;
  doc.documentElement.className = tone === 'dark' ? 'print-dark' : '';
  doc.documentElement.dataset.exportLayout = style?.layout ?? 'reader';
  const meta = mk(doc, budget, 'meta');
  meta.setAttribute('charset', 'utf-8');
  // 纸张/边距只拼枚举与钳制后的数字，不拼用户字符串（I18）。
  const margin = Math.min(28, Math.max(8, Math.round(opts.margin ?? 14) || 14));
  const page = `@page { size: ${opts.paper === 'letter' ? 'Letter' : 'A4'}; margin: ${margin + 2}mm ${margin}mm; }`;
  doc.head.replaceChildren(meta, mk(doc, budget, 'style', page + (style ? PRINT_CSS + PRINT_STYLE_CSS + printVars(style) : PRINT_CSS)));
  doc.title = opts.docTitle.slice(0, 200); // 浏览器打印页眉/另存 PDF 默认文件名
  const body = doc.body;
  body.replaceChildren();
  const title = snap.title?.trim() || opts.title || 'Muse 对话导出';
  body.append(mk(doc, budget, 'h1', title));
  const when = snap.exportedAt.replace('T', ' ').slice(0, 19);
  body.append(mk(doc, budget, 'p', `${exportScopeNote(snap)}导出时间 ${when}。`, 'meta'));
  for (const msg of snap.messages) {
    const section = mk(doc, budget, 'section', undefined, msg.role === 'user' ? 'msg user' : 'msg');
    const head = mk(doc, budget, 'h2', `${ROLE_LABEL[msg.role]} · ${String(msg.order + 1).padStart(2, '0')}`, 'msg-head');
    if (opts.timestamps && msg.timestamp) head.append(mk(doc, budget, 'span', ` · ${msg.timestamp}`, 'when'));
    section.append(head);
    if (msg.blocks.length) section.append(...msg.blocks.map((b) => blockNode(doc, budget, b, 0)));
    else section.append(mk(doc, budget, 'p', '（无内容）', 'note'));
    body.append(section);
  }
  const degraded = [...snap.warnings, ...snap.messages.flatMap((m) => m.warnings)]
    .filter((w) => w.code !== 'HISTORY_UNVERIFIED').reduce((n, w) => n + (w.count ?? 1), 0);
  body.append(mk(doc, budget, 'p',
    `${exportScopeNote(snap)}${degraded ? `含 ${degraded} 处降级（图片占位、附件摘要等）。` : ''}由 Muse Enhance 在本地生成，未上传。`, 'foot'));
}

let active: { frame: HTMLIFrameElement; cleanup: () => void } | null = null;
export const isPrintActive = (): boolean => !!active?.frame.isConnected;
/** 取消/路由切换/dispose：立即移除打印 iframe，零残留。 */
export function cancelActivePrint(): void { active?.cleanup(); }

/**
 * 构建独立打印文档并调用其 print()（§11.2）：iframe 只装静态空 srcdoc（无用户内容），
 * load 后再用安全 DOM 构建正文；用户在浏览器选「另存为 PDF」，脚本无法确认是否已保存，
 * 调用方不得提示已保存。afterprint 或兜底超时后清理 iframe；超限/不支持抛 PrintError 不留残留。
 * printFn 仅供测试注入，生产走 contentWindow.print()。
 */
export async function printSnapshot(
  snap: ConversationSnapshot, opts: PrintOptions, printFn: (win: Window) => void = (win) => win.print(),
): Promise<void> {
  cancelActivePrint();
  const frame = document.createElement('iframe');
  frame.dataset.mcbGen = '1';
  frame.setAttribute('aria-hidden', 'true');
  frame.title = '对话打印文档';
  // 不能 display:none（部分浏览器打印空白）：离屏不可见但有真实尺寸。
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:210mm;height:297mm;border:0;visibility:hidden;pointer-events:none';
  let rejectLoad: (e: Error) => void = () => {};
  const loaded = new Promise<void>((resolve, reject) => {
    rejectLoad = reject;
    frame.onload = () => resolve();
    setTimeout(() => reject(new PrintError('打印文档加载超时，请改用 Markdown 或 PNG 长图。')), 5000);
  });
  let done = false;
  const cleanup = (): void => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    frame.contentWindow?.removeEventListener?.('afterprint', cleanup);
    frame.remove();
    if (active?.frame === frame) active = null;
    rejectLoad(new PrintError('打印已取消。'));
  };
  const timer = setTimeout(cleanup, 180000); // afterprint 不可靠时的兜底清理
  active = { frame, cleanup };
  frame.srcdoc = '<!doctype html><html><head></head><body></body></html>';
  (document.body ?? document.documentElement).appendChild(frame);
  try {
    await loaded;
    const win = frame.contentWindow, doc = frame.contentDocument;
    if (!win || !doc?.body) throw new PrintError('当前环境无法创建打印文档，请改用 Markdown 或 PNG 长图。');
    buildPrintDocument(doc, snap, opts);
    win.addEventListener?.('afterprint', cleanup);
    win.focus();
    printFn(win);
  } catch (e) {
    const wasActive = active?.frame === frame;
    cleanup();
    if (e instanceof PrintError) throw e;
    throw new PrintError(wasActive ? '浏览器拒绝打开打印窗口，请改用 Markdown 或 PNG 长图。' : '打印已取消。');
  }
}
