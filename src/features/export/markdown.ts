// 快照 → Obsidian Markdown（EXPORT_DESIGN §8）：UTF-8、LF、末尾单换行；普通文本按文本转义。
import { HL_EMOJI, type HighlightColor } from '../../runtime/phycat';
import type { ExportMdStyle } from '../../types/config';
import type { ConversationSnapshot, ExportBlock, ExportInline, ExportMessage } from '../../types/export';

/** style 为文本组织方式（调研设计 §七）：standard 标准归档 / note 笔记 / compact 紧凑对话；
 * 与视觉模板独立，缺省 standard 且输出与旧版逐字一致。frontmatter 仍为独立开关。 */
export interface MarkdownOptions { frontmatter: boolean; timestamps: boolean; style?: ExportMdStyle }
export const ROLE_LABEL = { user: '用户', assistant: '助手', tool: '工具', unknown: '未知角色' } as const;

const escapeText = (s: string, inTable = false): string => s
  .replace(/\\/g, '\\\\').replace(/([`*[\]<>~$])/g, '\\$1').replace(/==/g, '\\=\\=')
  .replace(/(?<![A-Za-z0-9])_|_(?![A-Za-z0-9])/g, '\\_')
  .replace(/\|/g, inTable ? '\\|' : '|');
const escapeLineStart = (s: string): string =>
  s.replace(/^(\s*)([#>\-+])/, '$1\\$2').replace(/^(\s*\d+)([.)])(\s)/, '$1\\$2$3').replace(/^(\s*)(={3,}|-{3,})(\s*)$/, '$1\\$2$3');
const longestRun = (s: string, ch: string): number => Math.max(0, ...(s.match(new RegExp(`\\${ch}+`, 'g')) ?? []).map((r) => r.length));

function inline(nodes: ExportInline[], inTable = false): string {
  return nodes.map((n): string => {
    switch (n.kind) {
      case 'text': return escapeText(n.text, inTable);
      case 'strong': return n.children.length ? `**${inline(n.children, inTable)}**` : '';
      case 'emphasis': return n.children.length ? `*${inline(n.children, inTable)}*` : '';
      case 'strike': return n.children.length ? `~~${inline(n.children, inTable)}~~` : '';
      case 'inlineCode': {
        const text = n.text.replace(/\s*\n\s*/g, ' ');
        const fence = '`'.repeat(longestRun(text, '`') + 1);
        const pad = text.startsWith('`') || text.endsWith('`') || (text.startsWith(' ') && text.endsWith(' ') && text.trim()) ? ' ' : '';
        return `${fence}${pad}${inTable ? text.replace(/\|/g, '\\|') : text}${pad}${fence}`;
      }
      case 'link': return `[${inline(n.children, inTable)}](${n.url.replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/\|/g, '%7C')})`;
      case 'highlight': {
        const emoji = n.color && n.color in HL_EMOJI ? HL_EMOJI[n.color as HighlightColor] : '';
        return `==${emoji}${inline(n.children, inTable).replace(/ {2}\n/g, ' ')}==`;
      }
      case 'inlineMath': return `$${n.tex.replace(/\s*\n\s*/g, ' ').trim()}$`;
      case 'image': return imageMd(n.alt, n.url);
      case 'break': return inTable ? ' ' : '  \n';
      default: return '';
    }
  }).join('');
}
const imageMd = (alt: string, url: string | null): string => url
  ? `![${escapeText(alt)}](${url.replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29')})`
  : alt ? `[图片：${escapeText(alt)}，未嵌入]` : '[图片，未嵌入]';
const prefixLines = (s: string, prefix: string): string => s.split('\n').map((l) => l ? prefix + l : prefix.trimEnd()).join('\n');

export function renderBlock(block: ExportBlock): string {
  switch (block.kind) {
    case 'paragraph': return escapeLineStart(inline(block.children));
    case 'heading': return `${'#'.repeat(Math.min(6, Math.max(1, block.level)))} ${inline(block.children).replace(/ {2}\n/g, ' ')}`;
    case 'code': {
      const fence = '`'.repeat(Math.max(3, longestRun(block.text, '`') + 1));
      const body = block.text && !block.text.endsWith('\n') ? `${block.text}\n` : block.text;
      return `${fence}${block.language ?? ''}\n${body}${fence}`;
    }
    case 'quote': return prefixLines(block.blocks.map(renderBlock).join('\n\n'), '> ');
    case 'callout': {
      const head = `> [!${block.type}]${block.fold ?? ''}${block.title ? ` ${block.title.replace(/\s+/g, ' ')}` : ''}`;
      const body = block.blocks.map(renderBlock).join('\n\n');
      return body ? `${head}\n${prefixLines(body, '> ')}` : head;
    }
    case 'list': return block.items.map((item, i) => {
      const marker = block.ordered ? `${block.start + i}. ` : '- ';
      const indent = ' '.repeat(marker.length);
      const parts = item.map(renderBlock);
      if (!parts.length) return marker.trimEnd();
      return parts.map((part, j) => j === 0
        ? marker + part.split('\n').join(`\n${indent}`)
        : prefixLines(part, indent)).join(item[1]?.kind === 'list' ? '\n' : '\n\n');
    }).join('\n');
    case 'table': {
      const cols = Math.max(block.header.length, ...block.rows.map((r) => r.length), 1);
      const row = (cells: ExportInline[][]): string =>
        `| ${Array.from({ length: cols }, (_, i) => inline(cells[i] ?? [], true)).join(' | ')} |`;
      const sep = `| ${Array.from({ length: cols }, (_, i) =>
        block.align[i] === 'center' ? ':---:' : block.align[i] === 'right' ? '---:' : block.align[i] === 'left' ? ':---' : '---').join(' | ')} |`;
      return [row(block.header), sep, ...block.rows.map(row)].join('\n');
    }
    case 'math': return `$$\n${block.tex.trim()}\n$$`;
    case 'image': return imageMd(block.alt, block.url);
    case 'file': return `[附件：${escapeText(block.name)}${block.size ? `，${escapeText(block.size)}` : ''}]`;
    case 'tool': return block.label.startsWith('审批') ? `[${escapeText(block.label)}]`
      : `[工具调用：${escapeText(block.label)}${block.status ? `，${escapeText(block.status)}` : ''}]`;
    case 'divider': return '---';
    case 'text': return block.text.split('\n').map((l) => escapeLineStart(escapeText(l))).join('\n');
    case 'unsupported': return `[不支持的内容：${escapeText(block.label)}]`;
  }
}

// biome-ignore lint/suspicious/noControlCharactersInRegex: 控制字符正是要清除的对象（防 YAML 注入）
const yamlString = (s: string): string => JSON.stringify(s.replace(/[\u0000-\u001f\u007f]/g, ' '));
/** 范围说明（Markdown 与 PNG 共用同一口径，I16）。 */
export const exportScopeNote = (snap: ConversationSnapshot): string => {
  const n = snap.messages.length;
  if (snap.coverage === 'verified') return `已导出全部 ${n} 条消息。`;
  if (snap.coverage === 'partial') return `已导出 ${n} 条消息，存在未采集内容，未全部采集。`;
  return snap.scope === 'selected' ? `已导出选中的 ${n} 条消息，无法确认是否包含全部历史。`
    : `已导出当前加载的 ${n} 条消息，无法确认是否包含全部历史。`;
};

/** 单条复制：仅正文，无 frontmatter/角色标题/签名（§8.4）。 */
export function renderMessageMarkdown(message: ExportMessage): string {
  const body = message.blocks.map(renderBlock).join('\n\n');
  return body ? `${body.replace(/\r\n?/g, '\n')}\n` : '';
}

export function renderMarkdown(snap: ConversationSnapshot, opts: MarkdownOptions): string {
  const title = snap.title?.trim() || 'Muse 对话';
  const parts: string[] = [];
  if (opts.frontmatter) parts.push([
    '---', `title: ${yamlString(title)}`, `created: ${yamlString(snap.exportedAt)}`,
    'source: "Muse"', 'exporter: "Muse Enhance"', 'schema: 1',
    `scope: ${yamlString(snap.scope)}`, `coverage: ${yamlString(snap.coverage)}`,
    `message_count: ${snap.messages.length}`, 'tags:', '  - muse', '  - conversation', '---',
  ].join('\n'));
  const style = opts.style ?? 'standard';
  parts.push(`# ${escapeText(title.replace(/\s+/g, ' '))}`);
  parts.push(style === 'compact' ? `> ${exportScopeNote(snap)}` : `> [!info] 导出范围\n> ${exportScopeNote(snap)}`);
  snap.messages.forEach((msg, i) => {
    const num = String(msg.order + 1).padStart(2, '0');
    const when = opts.timestamps && msg.timestamp ? ` · ${msg.timestamp}` : '';
    if (style === 'compact' && i) parts.push('---');
    // 笔记模式角色用粗体标签（提问/回答），不与回答内部标题争夺大纲层级；
    // 紧凑模式粗体角色 + 分隔线。代码围栏/Callout/高亮语义三结构一致。
    const label = style === 'note' && msg.role === 'user' ? '提问' : style === 'note' && msg.role === 'assistant' ? '回答' : ROLE_LABEL[msg.role];
    parts.push(style === 'standard' ? `## ${label} · ${num}${when}` : `**${label} · ${num}${when}**`);
    parts.push(msg.blocks.length ? msg.blocks.map(renderBlock).join('\n\n') : '（无内容）');
  });
  return `${parts.join('\n\n').replace(/\r\n?/g, '\n')}\n`;
}
