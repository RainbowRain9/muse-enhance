// Ported from homieyangg/muse-auto-approve (MIT License, Copyright (c) 2026 homieyangg)
// 点击模块。这是全仓库唯一对审批卡调用 click() 的文件（check-ext / canary 按「审批相关源码」断言）：
// approve（登记 + 点击前复核 + 活动记录）、clickAllow（菜单内「始终允许」）、openAlwaysItem、
// stillAllowed、releaseRefused。调度与状态归 index.ts，经 ScanCtx 注入；存储写入经 approval-store。

import { carriedInput, evidenceOf, logEvidence, markConflicts, markInputChanged, mergeCards, patchApprovalState, shareEvidence } from '../../core/approval-store';
import { LOG_LIMIT } from '../../config/approval-rules';
import type { ApprovalLogEntry, ApprovalState, WaitingItem } from '../../config/approval-rules';
import { canAutoApprove, clickTarget, samePick } from './decide';
import type { ApprovalPolicy } from './decide';
import { ALWAYS_RE, cardKey, type ApprovalCardInfo } from './labels';
import { approvalDataLevel, readCard } from './data';
import { cardOf, cardState, findAllowButtons, isClickable, labelOf, takesTextRulesMarked, type CardButtons } from './card';

export const MENU_WAIT_MS = 1000;
export const SETTLE_MS = 1000;

/** 扫描流注入给点击模块的共享状态与判定输入（index.ts 持有，单一来源）。 */
export interface ScanCtx {
  policy: () => ApprovalPolicy;
  preferAlways: () => boolean;
  allowOnce: () => string[];
  waitingState: Map<string, WaitingItem>;
  approving: Map<string, number>;
  heldRows: Set<string>;
  usedOnce: Set<string>;
  handledAt: WeakMap<HTMLElement, number>;
  handledKeys: Map<string, { at: number; surface: string }>;
  handledIds: Map<string, number>;
  settleUntil: WeakMap<HTMLElement, number>;
  /** 只读不点的诊断钩子（AA3 真机/perf 用），调用即代表即将点击。 */
  onApprove?: (key: string) => void;
}

// Radix 選單要 pointerdown 才會打開，選項渲染在卡片外，從 aria-controls 找；找不到一律允許就關掉選單。
// 上游用 100ms 輪询等選單，這裡按規範改 observer 等節點出現，上限仍是 1 秒。
export function openAlwaysItem(menu: Element): Promise<HTMLElement | null> {
  return new Promise((resolve) => {
    if (menu.getAttribute('aria-expanded') !== 'true') {
      menu.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse' }));
    }
    const listId = menu.getAttribute('aria-controls');
    let done = false;
    const finish = (item: HTMLElement | null) => {
      if (done) return;
      done = true;
      obs.disconnect();
      clearTimeout(cap);
      if (!item && menu.getAttribute('aria-expanded') === 'true') {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      }
      resolve(item);
    };
    const look = () => {
      const list = listId ? document.getElementById(listId) : null;
      if (!list) return;
      const item = [...list.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((i) => ALWAYS_RE.test(labelOf(i)));
      if (item) finish(item);
    };
    const obs = new MutationObserver(look);
    obs.observe(document.documentElement, { childList: true, subtree: true });
    const cap = setTimeout(() => finish(null), MENU_WAIT_MS);
    look();
  });
}

// 右側面板和批次卡把一律允許收進「更多允許選項」選單，要的話打開選單去按；選單裡沒有才按允許一次
// allowed() is asked right before clicking, and again after the menu wait, since muse may have swapped the card meanwhile.
// Returns null when nothing was clicked
export async function clickAllow(node: HTMLElement, buttons: CardButtons, preferAlways: boolean, allowed: (target?: HTMLElement | null) => boolean): Promise<'always' | 'once' | null> {
  const { always, once, menu, data } = buttons;
  if (!allowed()) return null;
  // Menu items are not read from approval data, so a card read from data never opens the menu
  const item = preferAlways && !always && once && menu && !data && isClickable(menu) ? await openAlwaysItem(menu) : null;
  const target = (item || clickTarget(buttons, preferAlways)) as HTMLElement | null;
  // item 非空即 menu 非空（同一条件产生），TS 推不断，这里收窄一次
  const inPlace = item
    ? node.contains(menu!) && !!document.getElementById(menu!.getAttribute('aria-controls') || '')?.contains(item)
    : !!target && target.isConnected && node.contains(target);
  if (!inPlace || !allowed(target)) {
    if (item) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return null;
  }
  target!.click();
  return item || target === always ? 'always' : 'once';
}

// Re-reads the card on fresh data; a different key means the node now holds another approval.
// With a target, the buttons are picked again from the attributes that same fresh mark wrote, and the target must still be the pick
export function stillAllowed(ctx: ScanCtx, node: HTMLElement, buttons: CardButtons, key: string, onceOnly: boolean, target: HTMLElement | null | undefined, reads: (ApprovalCardInfo | WaitingItem)[]): boolean {
  if (!node.isConnected) return false;
  const policy = ctx.policy();
  const card = cardOf(node, buttons);
  reads.push(card);
  if (cardKey(card) !== key || !canAutoApprove(policy, card, onceOnly)) return false;
  if (!target) return true;
  // 数据路径守卫（上游 freshlyMarked + ID 匹配的级别感知版）：A 级现算即新；B 级要求 cardOf 刚发起的
  // 同步重标有 token 应答；两侧都要求审批 ID 未变（变了就是另一笔审批，回下一轮）
  // 数据路径守卫（上游 freshlyMarked + ID 匹配的级别感知版）：A 级现算即新；B 级要求 cardOf 刚发起的
  // 同步重标有 token 应答；两侧都要求审批 ID 未变（变了就是另一笔审批，回下一轮）。无数据卡不设守卫。
  const read = readCard(node);
  if (buttons.textRules || buttons.data) {
    if (!read.marks || (read.marks.approvalId || '') !== (buttons.approvalId || '')) return false;
    if (approvalDataLevel() !== 'A' && !read.fresh) return false;
  }
  // A card sent to the text rules must be sent there again by the fresh read, for the same approval
  if (buttons.textRules) return takesTextRulesMarked(node);
  // Without data the check stays main's, except that data turning up since the scan sends the card back to the next scan
  if (!buttons.data) return !cardState(node);
  return samePick(buttons, findAllowButtons(node), target);
}

// The click was refused on fresh data: forget it was handled so the next scan lists the card as waiting. What the refusing
// read saw (a purchase, say) goes onto the card's rows, which this scan may already have marked handled. held: the scan
// left the card's waiting rows 'pending' for the click; they become 'handled' now, as they would have without the click
export function releaseRefused(ctx: ScanCtx, node: HTMLElement, buttons: CardButtons, key: string, onceOnly: boolean, evidence: ReturnType<typeof mergeCards>, held: boolean, reads: (ApprovalCardInfo | WaitingItem)[], onRescan: () => void): void {
  void patchApprovalState((data: ApprovalState) => {
    const log = held
      ? markInputChanged(data.log, key, reads).map((e) => (e.key === key && e.result === 'pending' ? { ...e, result: 'handled' as const } : e))
      : data.log;
    return { log: markConflicts(shareEvidence(log, { key, ...evidence }).log) };
  });
  ctx.handledAt.delete(node);
  ctx.handledKeys.delete(key);
  if (buttons.approvalId) ctx.handledIds.delete(buttons.approvalId);
  ctx.settleUntil.delete(buttons.body);
  if (onceOnly) ctx.usedOnce.delete(key);
  console.info('[Muse 美化][approval] click refused on fresh data', key);
  onRescan();
}

// 登记后点掉一张信任的卡，写活动记录（content.js approve）。每轮读到的卡都进证据。
export async function approve(ctx: ScanCtx, node: HTMLElement, buttons: CardButtons, card: ApprovalCardInfo, key: string, onceOnly: boolean): Promise<void> {
  // Read before this scan drops the key, which happens before the click resolves
  const waited = ctx.waitingState.get(key);
  if (onceOnly) ctx.usedOnce.add(key);
  const now = Date.now();
  ctx.handledAt.set(node, now);
  ctx.handledKeys.set(key, { at: now, surface: buttons.surface });
  if (buttons.approvalId) ctx.handledIds.set(buttons.approvalId, now);
  ctx.settleUntil.set(buttons.body, now + SETTLE_MS);
  ctx.approving.set(key, (ctx.approving.get(key) || 0) + 1);
  ctx.onApprove?.(key);
  // Every read of this card goes into the log entry: the scan's, the pre-click re-reads, and what was read while it waited
  const reads: (ApprovalCardInfo | WaitingItem)[] = [card];
  const kind = await clickAllow(node, buttons, ctx.preferAlways() && !onceOnly, (target) => stillAllowed(ctx, node, buttons, key, onceOnly, target, reads));
  const allReads = [...reads, ...(waited ? [waited] : [])];
  // 上游 reduce(mergeCards) 以第一条读取为初始值；这里显式用 evidenceOf 归一，行为等价
  const evidence = allReads.slice(1).reduce(mergeCards, evidenceOf(allReads[0]));
  if ((ctx.approving.get(key) || 0) > 1) ctx.approving.set(key, ctx.approving.get(key)! - 1);
  else ctx.approving.delete(key);
  const held = ctx.heldRows.delete(key);
  if (!kind) return releaseRefused(ctx, node, buttons, key, onceOnly, evidence, held, allReads, () => {});
  ctx.waitingState.delete(key);
  console.info('[Muse 美化][approval] approved', card.host || card.action, card.chat);
  void patchApprovalState((data: ApprovalState) => {
    const shared = shareEvidence(data.log, { key, ...evidence });
    // The card's waiting rows, and every row of its approval id: read under another key (a preview without its policy,
    // say), that row's input is not this card's, so the allowed row offers nothing
    const replaced = shared.log.filter((e) => (e.key === key && e.result === 'pending') || sameApprovalId(e, card));
    // A waiting row of the key written for another approval id is not this card's input either
    const carried = carriedInput(replaced, allReads);
    if (replaced.some((e) => e.key !== key || (e.approvalId || '') !== (card.approvalId || '')) && carried.waitingInput) carried.inputChanged = true;
    const conflictsWith = [...new Set(replaced.flatMap((e) => e.conflictsWith || []))];
    const entry: ApprovalLogEntry = {
      ts: Date.now(), key, host: card.host, chat: card.chat, title: card.title, action: card.action,
      ...logEvidence(shared.evidence), site: card.site, result: 'allowed', kind, ...carried,
      ...(conflictsWith.length && { conflictsWith }),
    };
    const log = shared.log.filter((e) => !replaced.includes(e));
    const patch: Partial<ApprovalState> = { log: markConflicts([entry, ...log]).slice(0, LOG_LIMIT), approvals: data.approvals + 1 };
    if (onceOnly) patch.allowOnce = data.allowOnce.filter((k) => k !== key);
    return patch;
  });
}

function sameApprovalId(e: ApprovalLogEntry, card: ApprovalCardInfo): boolean {
  return !!e.approvalId && !!card.approvalId && e.approvalId === card.approvalId;
}
