// 对话导出统一模型（EXPORT_DESIGN §5）：快照不持有 DOM，MessageRef 是唯一例外（仅内存索引）。
export type MessageRole = 'user' | 'assistant' | 'tool' | 'unknown';
export type ExportScope = 'loaded' | 'selected' | 'single';
export type Coverage = 'verified' | 'unverified' | 'partial';
export type ContentSource = 'markdown' | 'dom' | 'text';
export type ImagePolicy = 'placeholder' | 'link';
export type ExportWarningCode =
  | 'HISTORY_UNVERIFIED' | 'HISTORY_PARTIAL' | 'MESSAGE_CHANGED' | 'MESSAGE_STREAMING'
  | 'ROLE_UNKNOWN' | 'TEXT_FALLBACK' | 'MATH_FALLBACK' | 'TABLE_FALLBACK'
  | 'IMAGE_OMITTED' | 'FILE_METADATA_ONLY' | 'TOOL_SUMMARY_ONLY' | 'UNSUPPORTED_BLOCK'
  | 'LIMIT_REACHED' | 'ORDER_UNVERIFIED' | 'ID_CONFLICT';
export interface ExportWarning { code: ExportWarningCode; messageId?: string; count?: number }
/** 轻量索引（阶段 A）：element 只活在本次任务内存，绝不进快照/文件。 */
export interface MessageRef {
  key: string; order: number; role: MessageRole; element: HTMLElement;
  preview: string; timestamp: string | null; streaming: boolean | null;
}
export type ExportInline =
  | { kind: 'text'; text: string }
  | { kind: 'strong' | 'emphasis' | 'strike'; children: ExportInline[] }
  | { kind: 'inlineCode'; text: string }
  | { kind: 'link'; url: string; children: ExportInline[] }
  | { kind: 'highlight'; color: string | null; children: ExportInline[] }
  | { kind: 'inlineMath'; tex: string }
  | { kind: 'image'; alt: string; url: string | null }
  | { kind: 'break' };
export type ExportBlock =
  | { kind: 'paragraph'; children: ExportInline[] }
  | { kind: 'heading'; level: number; children: ExportInline[] }
  | { kind: 'code'; language: string | null; text: string }
  | { kind: 'quote'; blocks: ExportBlock[] }
  | { kind: 'callout'; type: string; title: string; fold: '+' | '-' | null; blocks: ExportBlock[] }
  | { kind: 'list'; ordered: boolean; start: number; items: ExportBlock[][] }
  | { kind: 'table'; header: ExportInline[][]; rows: ExportInline[][][]; align: ('left' | 'center' | 'right' | null)[] }
  | { kind: 'math'; tex: string }
  | { kind: 'image'; alt: string; url: string | null }
  | { kind: 'file'; name: string; size: string | null }
  | { kind: 'tool'; label: string; status: string | null }
  | { kind: 'divider' }
  | { kind: 'text'; text: string }
  | { kind: 'unsupported'; label: string };
export interface ExportMessage {
  id: string; order: number; role: MessageRole; timestamp: string | null;
  source: ContentSource; streaming: boolean | null; blocks: ExportBlock[]; warnings: ExportWarning[];
}
export interface ConversationSnapshot {
  schemaVersion: 1; title: string | null; exportedAt: string; scope: ExportScope;
  coverage: Coverage; discoveredCount: number; messages: ExportMessage[]; warnings: ExportWarning[];
}
