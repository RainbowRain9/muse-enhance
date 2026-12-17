// 消息级采集（EXPORT_DESIGN §5.1 阶段 B）：只解析传入的选中 refs，产出不持有 DOM 的快照。
import type { ConversationSnapshot, Coverage, ExportMessage, ExportScope, ExportWarning, ExportWarningCode, ImagePolicy, MessageRef } from '../../types/export';
import { blocksFromChildren, newBlockContext } from './blocks';
import { EXPORT_LIMITS } from './policy';

export interface CollectOptions {
  scope: ExportScope; coverage: Coverage; discoveredCount: number;
  title?: string | null; imagePolicy?: ImagePolicy; exportedAt?: string;
  /** 总量硬限（缺省 8 MiB）；session 层可传更小值做分批/取消控制。 */
  totalLimit?: number;
}

/** 正文存在时无障碍替代文本是重复，须排除；只有替代文本时才用它兜底（§7.3）。 */
function hasBodyBeyondSurrogate(el: HTMLElement): boolean {
  const sur = el.querySelector('[data-message-accessibility-surrogate]');
  if (!sur) return true;
  if (el.querySelector('img,pre,table,blockquote,ul,ol,video,[data-mcb-file-card]')) return true;
  const walker = el.ownerDocument.createTreeWalker(el, 4);
  for (let n = walker.nextNode(); n; n = walker.nextNode())
    if (!sur.contains(n) && (n.nodeValue ?? '').trim() && !n.parentElement?.closest('[data-mcb-actions],.mcb-code-bar,button')) return true;
  return false;
}

export function collectMessage(ref: MessageRef, order: number, imagePolicy: ImagePolicy, budget: { remaining: number }): ExportMessage {
  const counts = new Map<ExportWarningCode, number>();
  const warn = (code: ExportWarningCode): void => { counts.set(code, (counts.get(code) ?? 0) + 1); };
  const limit = Math.min(EXPORT_LIMITS.messageBytes, Math.max(0, budget.remaining));
  const ctx = newBlockContext(imagePolicy, hasBodyBeyondSurrogate(ref.element), warn, limit);
  let blocks = blocksFromChildren(ctx, ref.element, 0);
  let source: ExportMessage['source'] = 'dom';
  if (!blocks.length) { // 结构无法识别时纯文本降级，不静默丢消息（§7.1 C/D）
    const text = (ref.element.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 4096);
    if (text) { blocks = [{ kind: 'text', text }]; source = 'text'; warn('TEXT_FALLBACK'); }
  }
  if (ctx.stopped) warn('LIMIT_REACHED');
  if (ref.role === 'unknown') warn('ROLE_UNKNOWN');
  if (ref.streaming) warn('MESSAGE_STREAMING');
  budget.remaining = Math.max(0, budget.remaining - ctx.bytes);
  const warnings: ExportWarning[] = [...counts].map(([code, count]) => count > 1 ? { code, count } : { code });
  return {
    id: `m${String(order + 1).padStart(4, '0')}`, order, role: ref.role,
    timestamp: ref.timestamp, source, streaming: ref.streaming, blocks, warnings,
  };
}

/** 选中 refs → 快照。未选消息不解析、不进入输出（选择守恒 P6）；总量超限截断并警告。 */
export function collectSnapshot(refs: MessageRef[], opts: CollectOptions, discoverWarnings: ExportWarning[] = []): ConversationSnapshot {
  const budget = { remaining: opts.totalLimit ?? EXPORT_LIMITS.totalBytes };
  const messages: ExportMessage[] = [];
  let truncated = false;
  for (const ref of refs) {
    if (budget.remaining <= 0 && messages.length) { truncated = true; break; }
    messages.push(collectMessage(ref, messages.length, opts.imagePolicy ?? 'placeholder', budget));
  }
  const warnings = [...discoverWarnings];
  if (truncated && !warnings.some((w) => w.code === 'LIMIT_REACHED'))
    warnings.push({ code: 'LIMIT_REACHED', count: refs.length - messages.length });
  return {
    schemaVersion: 1, title: opts.title ?? null,
    exportedAt: opts.exportedAt ?? new Date().toISOString(),
    scope: opts.scope, coverage: truncated ? 'partial' : opts.coverage,
    discoveredCount: opts.discoveredCount, messages, warnings,
  };
}
