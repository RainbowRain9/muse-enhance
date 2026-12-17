// 一次导出任务状态机（EXPORT_DESIGN §4.5）：单任务、AbortController+代号、绑定路由与聊天根；
// 路由变化/关闭即取消并释放快照与选择。collect 按消息分片让出主线程，总量超限明确报 limit，
// 绝不静默截断（用户改选小范围后可重试）。
import type { ConversationSnapshot, Coverage, ExportMessage, ExportScope, ExportWarning, ImagePolicy, MessageRef } from '../../types/export';
import { collectMessage } from './collect';
import { discoverMessages } from './discover';
import { backfillHistory, type HistoryProgress, type HistoryResult } from './history';
import { byteLength } from './output';
import { EXPORT_LIMITS } from './policy';

export type ExportSessionState = 'idle' | 'indexing' | 'selecting' | 'backfilling' | 'collecting' | 'ready' | 'closed' | 'cancelled' | 'stale';
export interface CollectRequest { scope: ExportScope; title: string | null; imagePolicy: ImagePolicy }

const yieldMain = (): Promise<void> => new Promise((resolve) => { setTimeout(resolve, 0); });

export class ExportSession {
  state: ExportSessionState = 'idle';
  generation = 0;
  href = '';
  container: HTMLElement | null = null;
  refs: MessageRef[] = [];
  coverage: Coverage = 'unverified';
  warnings: ExportWarning[] = [];
  truncated = false;
  found = false;
  selected = new Set<string>();
  snapshot: ConversationSnapshot | null = null;
  /** 超限说明（条数/总量）；非空时对应范围不可导出，不静默截断。 */
  limit: string | null = null;
  /** 补采逐窗快照（防虚拟列表卸载后无从采集）；只活在本次任务内存，关闭即清。 */
  private cached = new Map<string, ExportMessage>();
  private cachedPolicy: ImagePolicy | null = null;
  private abort = new AbortController();
  get signal(): AbortSignal { return this.abort.signal; }
  get streamingCount(): number { return this.refs.filter((r) => r.streaming).length; }

  /** 轻量索引（阶段 A）：绑定当前路由与聊天根；找不到对话 found=false。 */
  index(): boolean {
    this.state = 'indexing';
    this.href = location.href;
    const result = discoverMessages();
    this.found = !!result && result.refs.length > 0;
    this.container = result?.container ?? null;
    this.refs = result?.refs ?? [];
    this.coverage = result?.coverage ?? 'unverified';
    this.warnings = result?.warnings ?? [];
    this.truncated = result?.truncated ?? false;
    this.limit = this.truncated ? `已加载消息超过 ${EXPORT_LIMITS.messages} 条上限，请勾选较小范围导出。` : null;
    this.snapshot = null;
    this.cached.clear(); this.cachedPolicy = null;
    this.state = 'selecting';
    return this.found;
  }
  /** 重新采集：保留仍存在的勾选（按稳定 key），其余选择丢弃并由界面计数呈现。 */
  reindex(): boolean {
    const keep = new Set(this.selected);
    const ok = this.index();
    const keys = new Set(this.refs.map((r) => r.key));
    this.selected = new Set([...keep].filter((k) => keys.has(k)));
    return ok;
  }
  /** 路由或聊天根身份变化即 stale 并释放；返回是否仍有效。 */
  checkRoute(): boolean {
    if (this.state === 'closed' || this.state === 'cancelled' || this.state === 'stale' || this.state === 'idle') return false;
    if (location.href !== this.href || (this.container && !this.container.isConnected)) { this.finish('stale'); return false; }
    return true;
  }
  /**
   * 历史补采（§6.6/R12）：authorized 必须来自窗口显式勾选确认；未授权/判定不可靠时
   * history 层零滚动零采集并返回 unsupported（手动降级），本层不改现有 refs/覆盖度。
   */
  async backfill(authorized: boolean, imagePolicy: ImagePolicy, signal: AbortSignal,
    onProgress?: (p: HistoryProgress) => void): Promise<HistoryResult | null> {
    if (!this.checkRoute() || !this.container || !this.refs.length) return null;
    const href = this.href, container = this.container;
    const budget = { remaining: EXPORT_LIMITS.totalBytes };
    for (const m of this.cached.values()) budget.remaining -= byteLength(JSON.stringify(m.blocks));
    this.state = 'backfilling';
    const result = await backfillHistory({
      authorized, container, refs: this.refs, coverage: this.coverage, signal,
      discover: () => discoverMessages(), valid: () => location.href === href && container.isConnected,
      onProgress,
      capture: (ref) => {
        if (this.cached.has(ref.key)) return true;
        const message = collectMessage(ref, 0, imagePolicy, budget);
        if (message.warnings.some((w) => w.code === 'LIMIT_REACHED')) return false;
        this.cached.set(ref.key, message); this.cachedPolicy = imagePolicy;
        return true;
      },
    });
    if (location.href !== href) { this.finish('stale'); return result; }
    if (result.outcome !== 'unsupported') {
      this.refs = result.refs;
      this.coverage = result.coverage;
      const kept = this.warnings.filter((w) => !w.code.startsWith('HISTORY_') && w.code !== 'LIMIT_REACHED');
      this.warnings = [...result.warnings, ...kept];
      this.truncated = this.refs.length > EXPORT_LIMITS.messages;
      const keys = new Set(this.refs.map((r) => r.key));
      this.selected = new Set([...this.selected].filter((k) => keys.has(k)));
      this.snapshot = null;
    }
    if (this.state === 'backfilling') this.state = 'selecting';
    return result;
  }
  /** 分片采集选中 refs；取消/stale/超限返回 null 且不产出可下载快照。 */
  async collect(refs: MessageRef[], req: CollectRequest): Promise<ConversationSnapshot | null> {
    if (!this.checkRoute() || !refs.length) return null;
    if (refs.length > EXPORT_LIMITS.messages) { this.limit = `所选 ${refs.length} 条超过 ${EXPORT_LIMITS.messages} 条上限，请改选较小范围。`; return null; }
    const gen = ++this.generation;
    this.state = 'collecting';
    this.limit = null;
    this.snapshot = null;
    const budget = { remaining: EXPORT_LIMITS.totalBytes };
    const messages = [];
    for (let i = 0; i < refs.length; i++) {
      if (i > 0 && i % 20 === 0) await yieldMain(); // 分片让出主线程，单条内同步读一致快照
      if (gen !== this.generation || this.signal.aborted || location.href !== this.href) {
        if (this.state === 'collecting') this.finish(location.href !== this.href ? 'stale' : 'cancelled');
        return null;
      }
      const hit = this.cached.get(refs[i].key);
      let message: ExportMessage;
      if (hit && (this.cachedPolicy === req.imagePolicy || !refs[i].element.isConnected)) {
        if (this.cachedPolicy !== req.imagePolicy) { // 已卸载且图片策略已变：无法按新策略重采，不假装
          this.state = 'selecting';
          this.limit = '补采消息已从页面卸载且图片链接选项已改变，请按原选项导出或重新补采。';
          return null;
        }
        budget.remaining -= byteLength(JSON.stringify(hit.blocks));
        if (budget.remaining < 0) {
          this.state = 'selecting';
          this.limit = `内容总量超过 ${EXPORT_LIMITS.totalBytes / 1024 / 1024} MiB 上限，未生成文件，请改选较小范围。`;
          return null;
        }
        message = { ...hit, id: `m${String(messages.length + 1).padStart(4, '0')}`, order: messages.length, warnings: [...hit.warnings] };
      } else message = collectMessage(refs[i], messages.length, req.imagePolicy, budget);
      if (message.warnings.some((w) => w.code === 'LIMIT_REACHED')) {
        this.state = 'selecting';
        this.limit = `内容总量超过 ${EXPORT_LIMITS.totalBytes / 1024 / 1024} MiB 上限，未生成文件，请改选较小范围。`;
        return null;
      }
      messages.push(message);
    }
    if (gen !== this.generation || this.signal.aborted) return null;
    this.snapshot = {
      schemaVersion: 1, title: req.title, exportedAt: new Date().toISOString(), scope: req.scope,
      coverage: this.coverage, discoveredCount: this.refs.length, messages, warnings: [...this.warnings],
    };
    this.state = 'ready';
    return this.snapshot;
  }
  /** 选项/选择变化后作废已采集快照，回到 selecting（重新确认才下载）。 */
  invalidate(): void { if (this.state === 'ready') { this.snapshot = null; this.state = 'selecting'; } }
  cancel(): void { this.finish('cancelled'); }
  close(): void { this.finish('closed'); }
  private finish(state: 'closed' | 'cancelled' | 'stale'): void {
    this.generation++;
    this.abort.abort();
    this.state = state;
    this.snapshot = null;
    this.selected.clear();
    this.cached.clear(); this.cachedPolicy = null;
    this.refs = [];
    this.container = null;
  }
}
