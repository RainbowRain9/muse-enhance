// 消息发现（EXPORT_DESIGN §6）：只认聊天容器内的消息根，禁止回退 document 全扫。
import { OWN } from '../../core/dom';
import type { Coverage, ExportWarning, MessageRef, MessageRole } from '../../types/export';
import { EXPORT_LIMITS } from './policy';

export interface DiscoverResult { refs: MessageRef[]; coverage: Coverage; warnings: ExportWarning[]; truncated: boolean; container: HTMLElement }

export const MESSAGE_SELECTOR = '[data-message-item],[data-message-role],[data-message-author-role]';
// 阶段 A 预览跳过的自生/操作/无障碍重复节点（正文语义排除在 blocks.ts）。
const PREVIEW_SKIP = `${OWN},[data-mcb-actions],.mcb-code-bar,[data-mcb-code-toolbar],button,script,style,[data-mcb-export-check],[data-message-accessibility-surrogate],.mcb-callout-title,[data-mcb-mark-delim]`;
// WeakMap 局部号：同一 DOM 节点跨次发现身份稳定，不依赖内容哈希（同内容两条不去重，§6.3）。
const localIds = new WeakMap<Element, number>();
let localSeq = 0;
const localKey = (el: Element): string => {
  let n = localIds.get(el);
  if (n === undefined) { n = ++localSeq; localIds.set(el, n); }
  return `local-${n}`;
};

function roleOf(el: HTMLElement): MessageRole {
  const raw = (el.getAttribute('data-message-role') || el.getAttribute('data-message-author-role') || '').trim().toLowerCase();
  if (raw === 'user' || raw === 'human') return 'user';
  if (raw === 'assistant' || raw === 'ai' || raw === 'model') return 'assistant';
  if (raw === 'tool' || raw === 'function') return 'tool';
  // 自身无角色时看唯一嵌套角色节点（最外层消息根常只带 data-message-item）。
  const inner = el.querySelector('[data-message-role],[data-message-author-role]');
  if (inner && inner !== el) {
    const r = (inner.getAttribute('data-message-role') || inner.getAttribute('data-message-author-role') || '').trim().toLowerCase();
    if (r === 'user' || r === 'human') return 'user';
    if (r === 'assistant' || r === 'ai' || r === 'model') return 'assistant';
    if (r === 'tool' || r === 'function') return 'tool';
  }
  return 'unknown'; // 不按奇偶/对齐/颜色推断（§6.2）
}

/** 预览 ≤120 字：逐文本节点累积到上限即停，不先读整条全文（§5.1）。 */
function previewOf(el: HTMLElement): string {
  let out = '';
  const walker = el.ownerDocument.createTreeWalker(el, 4); // SHOW_TEXT
  for (let n = walker.nextNode(); n && out.length < 240; n = walker.nextNode()) {
    if (n.parentElement?.closest(PREVIEW_SKIP)) continue;
    out += `${n.nodeValue ?? ''} `;
  }
  const flat = out.replace(/\s+/g, ' ').trim();
  return [...flat].slice(0, 120).join('');
}

function timestampOf(el: HTMLElement): string | null {
  const t = el.querySelector('time[datetime]')?.getAttribute('datetime')?.trim();
  if (!t) return null;
  const d = new Date(t);
  return Number.isFinite(d.getTime()) ? d.toISOString() : null; // 仅可验证的 time[datetime]（§5.2）
}

function streamingOf(el: HTMLElement): boolean | null {
  const marked = el.matches('[aria-busy="true"],[data-streaming="true"],[data-generating="true"]')
    || !!el.querySelector('[aria-busy="true"],[data-streaming="true"],[data-generating="true"]');
  return marked ? true : null; // 无明确标记 = 未知，不等价于生成完毕
}

/**
 * 在 root（缺省当前文档）内定位 #hatch-chat-scroll，其次 [role=log]；找不到返回 null，
 * 绝不回退到 document 搜正文（§6.1）。root 本身是容器时直接用它。
 */
export function discoverMessages(root: ParentNode = document): DiscoverResult | null {
  const asEl = root instanceof Element ? root : null;
  const container = (asEl?.matches('#hatch-chat-scroll,[role="log"]') ? asEl as HTMLElement : null)
    ?? root.querySelector<HTMLElement>('#hatch-chat-scroll')
    ?? root.querySelector<HTMLElement>('[role="log"]');
  if (!container) return null;
  const cands = [...container.querySelectorAll<HTMLElement>(MESSAGE_SELECTOR)].filter((el) => !el.closest(OWN));
  // 最外层去嵌套：祖先也是候选的消息根只留最外层，嵌套角色节点不重复成条。
  const candSet = new Set(cands);
  const roots = cands.filter((el) => {
    for (let p = el.parentElement; p && p !== container; p = p.parentElement) if (candSet.has(p)) return false;
    return true;
  });
  const warnings: ExportWarning[] = [{ code: 'HISTORY_UNVERIFIED' }];
  const truncated = roots.length > EXPORT_LIMITS.messages;
  if (truncated) warnings.push({ code: 'LIMIT_REACHED', count: roots.length - EXPORT_LIMITS.messages });
  const seenIds = new Map<string, number>();
  let unknown = 0, streaming = 0, conflicts = 0;
  const refs = roots.slice(0, EXPORT_LIMITS.messages).map((element, order): MessageRef => {
    const hostId = element.getAttribute('data-message-id')?.trim() || '';
    let key: string;
    if (hostId) {
      const n = (seenIds.get(hostId) ?? 0) + 1;
      seenIds.set(hostId, n);
      if (n > 1) conflicts++; // ID 冲突不静默去重：保留两条，内部键加后缀并警告（§6.3）
      key = n > 1 ? `id-${hostId}#${n}` : `id-${hostId}`;
    } else key = localKey(element);
    const role = roleOf(element);
    if (role === 'unknown') unknown++;
    const streamingFlag = streamingOf(element);
    if (streamingFlag) streaming++;
    return { key, order, role, element, preview: previewOf(element), timestamp: timestampOf(element), streaming: streamingFlag };
  });
  if (unknown) warnings.push({ code: 'ROLE_UNKNOWN', count: unknown });
  if (streaming) warnings.push({ code: 'MESSAGE_STREAMING', count: streaming });
  if (conflicts) warnings.push({ code: 'ID_CONFLICT', count: conflicts });
  // 当前 DOM 无法证明历史完整（§6.6）：覆盖度恒 unverified，超限截断则 partial。
  return { refs, coverage: truncated ? 'partial' : 'unverified', warnings, truncated, container };
}

/** 单条复制的 ref：只读这一条消息根的身份字段，不索引整段对话。 */
export function messageRefFor(element: HTMLElement): MessageRef {
  const hostId = element.getAttribute('data-message-id')?.trim() || '';
  return {
    key: hostId ? `id-${hostId}` : localKey(element), order: 0, role: roleOf(element), element,
    preview: '', timestamp: timestampOf(element), streaming: streamingOf(element),
  };
}
