// 快照 → JSON Schema v1（EXPORT_DESIGN §9）：显式字段映射，不序列化 DOM/宿主 ID/配置。
import type { ConversationSnapshot, ExportBlock, ExportInline, ExportWarning } from '../../types/export';

const mapWarning = (w: ExportWarning): Record<string, unknown> =>
  w.count === undefined ? { code: w.code } : { code: w.code, count: w.count };
function mapInline(n: ExportInline): Record<string, unknown> {
  switch (n.kind) {
    case 'text': case 'inlineCode': return { kind: n.kind, text: n.text };
    case 'strong': case 'emphasis': case 'strike': return { kind: n.kind, children: n.children.map(mapInline) };
    case 'link': return { kind: 'link', url: n.url, children: n.children.map(mapInline) };
    case 'highlight': return { kind: 'highlight', color: n.color, children: n.children.map(mapInline) };
    case 'inlineMath': return { kind: 'inlineMath', tex: n.tex };
    case 'image': return { kind: 'image', alt: n.alt, url: n.url };
    case 'break': return { kind: 'break' };
  }
}
function mapBlock(b: ExportBlock): Record<string, unknown> {
  switch (b.kind) {
    case 'paragraph': return { kind: 'paragraph', children: b.children.map(mapInline) };
    case 'heading': return { kind: 'heading', level: b.level, children: b.children.map(mapInline) };
    case 'code': return { kind: 'code', language: b.language, text: b.text };
    case 'quote': return { kind: 'quote', blocks: b.blocks.map(mapBlock) };
    case 'callout': return { kind: 'callout', type: b.type, title: b.title, fold: b.fold, blocks: b.blocks.map(mapBlock) };
    case 'list': return { kind: 'list', ordered: b.ordered, start: b.start, items: b.items.map((item) => item.map(mapBlock)) };
    case 'table': return { kind: 'table', header: b.header.map((c) => c.map(mapInline)), rows: b.rows.map((r) => r.map((c) => c.map(mapInline))), align: [...b.align] };
    case 'math': return { kind: 'math', tex: b.tex };
    case 'image': return { kind: 'image', alt: b.alt, url: b.url };
    case 'file': return { kind: 'file', name: b.name, size: b.size };
    case 'tool': return { kind: 'tool', label: b.label, status: b.status };
    case 'divider': return { kind: 'divider' };
    case 'text': return { kind: 'text', text: b.text };
    case 'unsupported': return { kind: 'unsupported', label: b.label };
  }
}
export function toJsonObject(snap: ConversationSnapshot): Record<string, unknown> {
  return {
    format: 'muse-enhance.conversation', schemaVersion: 1, exportedAt: snap.exportedAt,
    title: snap.title, scope: snap.scope, coverage: snap.coverage,
    messageCount: snap.messages.length, discoveredCount: snap.discoveredCount,
    messages: snap.messages.map((m, i) => ({
      id: `m${String(i + 1).padStart(4, '0')}`, order: i, role: m.role, timestamp: m.timestamp,
      source: m.source, streaming: m.streaming, blocks: m.blocks.map(mapBlock), warnings: m.warnings.map(mapWarning),
    })),
    warnings: snap.warnings.map(mapWarning),
  };
}
export const renderJson = (snap: ConversationSnapshot): string => `${JSON.stringify(toJsonObject(snap), null, 2)}\n`;
