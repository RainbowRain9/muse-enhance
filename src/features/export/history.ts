// 历史补采（EXPORT_DESIGN §6.6/R12，v0.23 批次 3）：条件交付——仅用户在导出窗口显式授权后
// 才滚动；容器/稳定 ID/可滚动性任一无法可靠判定即安全降级手动方案（零滚动零采集）。
// 有界（步数/无新增窗口/时长/条数）、可取消、用户滚动即停、结束恢复位置；逐窗快照由
// 调用方 capture 落内存（防虚拟列表卸载），不点击宿主控件、不触发发送。停止条件不等于
// 完整性证明：覆盖度永不宣称完整，超限/取消/身份断裂必 partial。
import { isReversedScroll, scrollLimit } from '../../core/dom';
import type { Coverage, ExportWarning, MessageRef } from '../../types/export';
import type { DiscoverResult } from './discover';

export const HISTORY_LIMITS = { steps: 80, idleSteps: 3, durationMs: 30_000, messages: 2000, waitMs: 450 } as const;
export type HistoryOutcome = 'exhausted' | 'limit' | 'cancelled' | 'unsupported' | 'identity-lost' | 'interrupted';
export interface HistoryProgress { steps: number; total: number; added: number }
export interface HistoryResult {
  outcome: HistoryOutcome; refs: MessageRef[]; added: number; steps: number;
  coverage: Coverage; warnings: ExportWarning[]; reason: string | null; restored: boolean;
}
export interface HistoryOptions {
  authorized: boolean; container: HTMLElement; refs: MessageRef[]; coverage?: Coverage;
  signal?: AbortSignal; discover: () => DiscoverResult | null;
  /** 逐窗快照（返回 false = 正文总量超限，停止补采）；未授权/降级时绝不调用。 */
  capture?: (ref: MessageRef) => boolean;
  wait?: (signal: AbortSignal) => Promise<void>; now?: () => number;
  limits?: Partial<Record<keyof typeof HISTORY_LIMITS, number>>; onProgress?: (p: HistoryProgress) => void;
  /** 路由/容器身份仍有效（false 时立即停止且不向新页面恢复滚动）。 */
  valid?: () => boolean;
}

/** 可靠判定门禁：返回降级原因，null = 可以尝试。任一不满足都不滚动、不采集。 */
export function assessHistory(container: HTMLElement | null, refs: MessageRef[]): string | null {
  if (!container || container.id !== 'hatch-chat-scroll') return '无法可靠判定聊天滚动容器';
  if (!refs.length) return '当前没有已加载消息可作补采锚点';
  if (refs.some((r) => !r.key.startsWith('id-') || r.key.includes('#'))) return '消息缺少可跨窗口衔接的稳定标识';
  if (new Set(refs.map((r) => r.key)).size !== refs.length) return '消息标识不唯一，无法可靠去重';
  if (container.clientHeight < 200 || scrollLimit(container) <= 40) return '当前对话没有可滚动的历史区域';
  try {
    const overflowY = getComputedStyle(container).overflowY;
    if (overflowY === 'hidden' || overflowY === 'visible' || overflowY === 'clip') return '聊天区域不是可滚动容器';
  } catch { return '无法判定聊天区域滚动方式'; }
  return null;
}

/**
 * 按稳定 key 合并新窗口：必须与已有集合有重叠（身份衔接证据），否则返回 null。
 * 新消息按其在发现序列中相对已知消息的位置插入，已有顺序不变、无重复。
 */
export function mergeHistoryRefs(existing: MessageRef[], discovered: MessageRef[]): MessageRef[] | null {
  const known = new Map(existing.map((r) => [r.key, r]));
  if (!discovered.some((r) => known.has(r.key))) return null;
  const fresh = new Map(discovered.map((r) => [r.key, r]));
  const out = existing.map((r) => fresh.get(r.key) ?? r); // 同 key 用新窗口的活节点刷新
  const inOut = new Set(out.map((r) => r.key));
  discovered.forEach((ref, i) => {
    if (inOut.has(ref.key)) return;
    const nextKnown = discovered.slice(i + 1).find((r) => inOut.has(r.key));
    if (nextKnown) out.splice(out.findIndex((r) => r.key === nextKnown.key), 0, ref);
    else out.push(ref);
    inOut.add(ref.key);
  });
  out.forEach((r, i) => { r.order = i; });
  return out;
}

const defaultWait = (container: HTMLElement) => (signal: AbortSignal): Promise<void> => new Promise((resolve) => {
  let done = false;
  const finish = (): void => { if (!done) { done = true; observer.disconnect(); clearTimeout(timer); resolve(); } };
  const observer = new MutationObserver(finish); // 宿主加载新窗口即醒，不用固定长延迟（§6.6）
  observer.observe(container, { childList: true, subtree: true });
  const timer = setTimeout(finish, HISTORY_LIMITS.waitMs);
  signal.addEventListener('abort', finish, { once: true });
});

export async function backfillHistory(opts: HistoryOptions): Promise<HistoryResult> {
  const limits = { ...HISTORY_LIMITS, ...opts.limits };
  const base = (outcome: HistoryOutcome, reason: string | null): HistoryResult => ({
    outcome, refs: opts.refs, added: 0, steps: 0, coverage: opts.coverage ?? 'unverified',
    warnings: [{ code: 'HISTORY_UNVERIFIED' }], reason, restored: true,
  });
  if (!opts.authorized) return base('unsupported', '未获得自动滚动授权'); // 未授权零滚动零采集
  const unsupported = assessHistory(opts.container, opts.refs);
  if (unsupported) return base('unsupported', unsupported);
  const { container } = opts;
  const now = opts.now ?? Date.now;
  const started = now();
  const reversed = isReversedScroll(container);
  const savedTop = container.scrollTop, savedHeight = container.scrollHeight;
  const anchor = opts.refs.find((r) => r.element.isConnected)?.element ?? null;
  const anchorTop = anchor?.getBoundingClientRect().top ?? 0;
  const ctrl = new AbortController();
  let interrupted = false;
  const onUserScroll = (): void => { interrupted = true; ctrl.abort(); }; // 不与用户争夺滚动
  container.addEventListener('wheel', onUserScroll, { passive: true });
  container.addEventListener('touchmove', onUserScroll, { passive: true });
  const onOuterAbort = (): void => ctrl.abort();
  opts.signal?.addEventListener('abort', onOuterAbort, { once: true });
  if (opts.signal?.aborted) ctrl.abort();
  const wait = opts.wait ?? defaultWait(container);
  const valid = (): boolean => !opts.valid || opts.valid();
  let refs = opts.refs, added = 0, steps = 0, idle = 0;
  let outcome: HistoryOutcome = 'exhausted', reason: string | null = null;
  const captureAll = (list: MessageRef[]): boolean => !opts.capture || list.every((r) => opts.capture!(r));
  try {
    if (!captureAll(refs)) { outcome = 'limit'; reason = '正文总量达到上限'; }
    while (outcome === 'exhausted') {
      if (ctrl.signal.aborted) { outcome = interrupted ? 'interrupted' : 'cancelled'; break; }
      if (!valid() || !container.isConnected) { outcome = 'identity-lost'; reason = '会话已切换'; break; }
      if (steps >= limits.steps) { outcome = 'limit'; reason = `自动滚动达到 ${limits.steps} 步上限`; break; }
      if (now() - started > limits.durationMs) { outcome = 'limit'; reason = `补采达到 ${Math.round(limits.durationMs / 1000)} 秒时长上限`; break; }
      if (refs.length >= limits.messages) { outcome = 'limit'; reason = `消息达到 ${limits.messages} 条上限`; break; }
      const edge = reversed ? -scrollLimit(container) : 0;
      const before = container.scrollTop;
      const target = Math.max(edge, before - Math.max(240, Math.round(container.clientHeight * 0.8)));
      container.scrollTop = target; // 只滚动，不点击宿主控件、不触发发送
      steps++;
      if (target < before - 1 && container.scrollTop >= before - 1) { // 程序滚动不生效：结构不可靠，降级
        outcome = 'unsupported'; reason = '聊天区域无法由脚本可靠滚动'; break;
      }
      await wait(ctrl.signal);
      if (ctrl.signal.aborted) { outcome = interrupted ? 'interrupted' : 'cancelled'; break; }
      if (!valid() || !container.isConnected) { outcome = 'identity-lost'; reason = '会话已切换'; break; }
      const found = opts.discover();
      if (!found || found.container !== container) { outcome = 'identity-lost'; reason = '聊天容器身份发生变化'; break; }
      const merged = mergeHistoryRefs(refs, found.refs);
      if (!merged) { outcome = 'identity-lost'; reason = '新窗口与已采集消息无稳定标识重叠'; break; }
      const known = new Set(refs.map((r) => r.key));
      const fresh = merged.filter((r) => !known.has(r.key));
      refs = merged;
      if (fresh.length) {
        added += fresh.length; idle = 0;
        if (!captureAll(fresh)) { outcome = 'limit'; reason = '正文总量达到上限'; }
      } else if (target <= edge + 2) idle++; // 未到历史边缘的无新增不计数：宿主常只在近顶加载
      else idle = 0;
      opts.onProgress?.({ steps, total: refs.length, added });
      if (outcome !== 'exhausted') break;
      if (refs.length >= limits.messages) { outcome = 'limit'; reason = `消息达到 ${limits.messages} 条上限`; break; }
      if (idle >= limits.idleSteps) break; // 连续无新增只说明此次无法继续，不证明完整
    }
  } finally {
    container.removeEventListener('wheel', onUserScroll);
    container.removeEventListener('touchmove', onUserScroll);
    opts.signal?.removeEventListener('abort', onOuterAbort);
  }
  // 恢复位置：路由已变/容器卸载则绝不滚动新页面。先按高度差近似，再用锚点残差校正。
  let restored = false;
  if (valid() && container.isConnected) {
    container.scrollTop = savedTop + (reversed ? 0 : Math.max(0, container.scrollHeight - savedHeight));
    if (anchor?.isConnected) container.scrollTop += anchor.getBoundingClientRect().top - anchorTop;
    restored = true;
  }
  const partial = outcome !== 'exhausted' && outcome !== 'unsupported';
  return {
    outcome, refs, added, steps, reason, restored,
    coverage: partial ? 'partial' : (opts.coverage ?? 'unverified'),
    warnings: partial
      ? [{ code: 'HISTORY_PARTIAL' }, ...(outcome === 'limit' ? [{ code: 'LIMIT_REACHED' as const }] : [])]
      : [{ code: 'HISTORY_UNVERIFIED' }],
  };
}
