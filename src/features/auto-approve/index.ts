// Ported from homieyangg/muse-auto-approve (MIT License, Copyright (c) 2026 homieyangg)
// 自动审批插件（设计稿 §5.1 / §7）：扫描流程与调度。上游是 2 秒轮询 + 300ms 防抖，这里按规范
// 改专属 MutationObserver 廉价预筛 + 单帧 rAF（§5.3），冷却常量全部照抄上游。AA3 范围：
// 识别 → 决策 → 点击、handledElsewhere、等重绘、recordChats、linkActionPolicy、不可读提示、
// 活动记录写入、待决计数事件（扩展 badge）。AA4 接待决清单落盘与浮层，AA5 接后台审批。

import { cleanText } from '../../config/approval-rules';
import type { WaitingItem } from '../../config/approval-rules';
import { loadApprovalRules, loadApprovalState, patchApprovalRules, patchApprovalState } from '../../core/approval-store';
import type { ApprovalRules } from '../../config/approval-rules';
import type { FeatureContext, FeaturePlugin, MuseConfig } from '../../types/config';
import { cardKey, isPurchase, type ApprovalCardInfo } from './labels';
import { canAutoApprove, clickTarget, type ApprovalPolicy } from './decide';
import {
  approvalCards, cardOf, hasDeny, isClickable, PRIMARY_SELECTOR, SUB_APPROVAL_SELECTOR, CHAT_CARD_SELECTOR, prefilterHit,
  type CardButtons,
} from './card';
import { approve, type ScanCtx } from './click';
import { readCard } from './data';

const RETRY_AFTER_MS = 5000;
const SEEN_LIMIT = 2000;
const UNREADABLE_DEBOUNCE_MS = 3000;
const UNREADABLE_REFRESH_MS = 60000;
const LANG_CODE_RE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/;
// 只有副聊天室的列有右鍵選單，主要聊天室和 WhatsApp 這類頻道沒有
const CHAT_ROW_SELECTOR = '[data-testid="hatch-thread-row"][data-slot="context-menu-trigger"]';

// 本插件持有的内存状态（content.js 同名集合；dispose 全清）。
const waitingState = new Map<string, WaitingItem>();
const usedOnce = new Set<string>();
const handledAt = new WeakMap<HTMLElement, number>();
const handledKeys = new Map<string, { at: number; surface: string }>();
const handledIds = new Map<string, number>();
const seenIds = new Set<string>();
const linkedTitles = new Set<string>();
const settleUntil = new WeakMap<HTMLElement, number>();
const approving = new Map<string, number>();
const heldRows = new Set<string>();
let unreadableSince = new Map<Element, number>();
let lastUnreadable = { count: 0, at: 0 };
let lastChats = '';
let lastReportedCount = -1;

const ctx: ScanCtx = {
  policy: () => {
    const cfg = pluginCtx?.getConfig();
    return cfg ? policyOf(cfg) : { ...loadApprovalRules(), mode: 'trusted', includeActions: false };
  },
  preferAlways: () => pluginCtx?.getConfig()?.approvalAlways ?? true,
  allowOnce: () => loadApprovalState().allowOnce,
  waitingState, approving, heldRows, usedOnce, handledAt, handledKeys, handledIds, settleUntil,
};

let pluginCtx: FeatureContext | null = null;
let observer: MutationObserver | null = null;
let scheduled = false;
let dirty = { cards: false, denyHint: false, full: false };
let alive = false;

/** 决策输入：MuseConfig 四标量 + 本机三张表。 */
function policyOf(cfg: MuseConfig): ApprovalPolicy {
  return { ...loadApprovalRules(), mode: cfg.approvalMode, includeActions: cfg.approvalActions };
}

function rememberSeen(ids: string[]): void {
  for (const id of ids) if (id) seenIds.add(id);
  if (seenIds.size <= SEEN_LIMIT) return;
  for (const id of seenIds) {
    seenIds.delete(id);
    if (seenIds.size <= SEEN_LIMIT / 2) break;
  }
}

// 同一筆審批剛按過就先跳過等 muse 收掉：面板開著時聊天室和面板各一份，批次卡縮回單張卡時也會換新節點。
function handledElsewhere(buttons: CardButtons, key: string, now: number): boolean {
  if (buttons.approvalId) return now - (handledIds.get(buttons.approvalId) || 0) < RETRY_AFTER_MS;
  const last = handledKeys.get(key);
  return !!last && last.surface !== buttons.surface && now - last.at < RETRY_AFTER_MS;
}

const onceAllowed = (key: string, allowOnce: string[]): boolean => allowOnce.includes(key) && !usedOnce.has(key);

// 舊版信任的動作只記標題；看到同標題的卡就把權限種類補進規則。無標題卡不碰規則。
function linkActionPolicy(card: ApprovalCardInfo, rules: ApprovalRules): void {
  if (!card.policy || !card.action || linkedTitles.has(card.action)) return;
  if (!rules.actions.some((a) => a.title === card.action && !a.policy)) return;
  linkedTitles.add(card.action);
  void patchApprovalRules((data) => ({ actions: data.actions.map((a) => (a.title === card.action && !a.policy ? { ...a, policy: card.policy! } : a)) }));
}

// 側邊欄打開時記下副聊天室名稱給信任清單挑；收起來時整串不在 DOM，保留上次記的
function recordChats(): void {
  const names = [...document.querySelectorAll(CHAT_ROW_SELECTOR)].map((row) => cleanText(row.querySelector('[title]')?.getAttribute('title'))).filter(Boolean);
  const json = JSON.stringify([...new Set(names)]);
  if (!names.length || json === lastChats) return;
  lastChats = json;
  void patchApprovalState((data) => (JSON.stringify(data.museChats) === json ? null : { museChats: JSON.parse(json) as string[] }));
}

// 每次读卡经过（cardOf 内调用点见 card.ts）：见到购买就把权限类型记进本机，Trust 永不再提供这些类型
function notePurchase(card: ApprovalCardInfo): void {
  if (card.purchase !== true && !isPurchase(card)) return;
  const policies = [card.policy, card.approvalPolicy].filter((p): p is string => typeof p === 'string' && !!p);
  if (!policies.length && !card.approvalId) return;
  if (!policies.length) return;
  void patchApprovalState((data) => {
    const set = new Set(data.purchasePolicies);
    let changed = false;
    for (const p of policies) if (!set.has(p)) { set.add(p); changed = true; }
    return changed ? { purchasePolicies: [...set] } : null;
  });
}

// Chat-surface cards whose approval data could not be read cleanly; panel cards use text rules by design
function unreadableChatNodes(): Element[] {
  const nodes: Element[] = [];
  for (const card of document.querySelectorAll(CHAT_CARD_SELECTOR)) {
    const items = [...card.querySelectorAll(SUB_APPROVAL_SELECTOR)].filter((item) => item.querySelector(PRIMARY_SELECTOR));
    const scopes = items.length ? items : [card];
    for (const scope of scopes) {
      // An expander alone is not a pending decision
      if (![...scope.querySelectorAll(PRIMARY_SELECTOR)].some(isClickable) && !hasDeny(scope)) continue;
      const read = readCard(scope);
      if (read.missing || !read.marks?.found) nodes.push(scope);
    }
  }
  return nodes;
}

// Counts a chat card only after it stays unreadable across scans for UNREADABLE_DEBOUNCE_MS, and clears once clean or gone
function syncUnreadable(now: number, tracking: boolean): void {
  const current = new Set(tracking ? unreadableChatNodes() : []);
  for (const node of [...unreadableSince.keys()]) if (!current.has(node)) unreadableSince.delete(node);
  for (const node of current) if (!unreadableSince.has(node)) unreadableSince.set(node, now);
  let count = 0;
  for (const since of unreadableSince.values()) if (now - since >= UNREADABLE_DEBOUNCE_MS) count++;
  if (count > 0) {
    if (count === lastUnreadable.count && now - lastUnreadable.at < UNREADABLE_REFRESH_MS) return;
    lastUnreadable = { count, at: now };
    const raw = (document.documentElement.getAttribute('lang') || '').trim();
    // The value ends up in the status line, so keep only language codes
    const lang = LANG_CODE_RE.test(raw) ? raw : '';
    void patchApprovalState(() => ({ unreadable: { count, lastSeen: now, lang } }));
  } else if (lastUnreadable.count > 0) {
    lastUnreadable = { count: 0, at: now };
    void patchApprovalState(() => ({ unreadable: { count: 0, lastSeen: 0, lang: '' } }));
  }
}

// AA3 最小同步：只维护计数与 approve 的 waited 读取；待决落盘（log 行）与浮层在 AA4。
function syncWaitingMin(waiting: Map<string, WaitingItem>): void {
  for (const [key, item] of waiting) waitingState.set(key, item);
  for (const key of [...waitingState.keys()]) if (!waiting.has(key)) waitingState.delete(key);
  if (waitingState.size !== lastReportedCount) {
    lastReportedCount = waitingState.size;
    document.dispatchEvent(new CustomEvent('mcb:aa-pending', { detail: { count: waitingState.size } }));
  }
}

// 掃描頁面上的審批卡：信任的按掉（AA4 起不信任的列進等你決定）。dirty.cards 由预筛给出。
function scan(tracking: boolean, denyFallback: boolean): void {
  const cfg = pluginCtx?.getConfig();
  const now = Date.now();
  const rules = loadApprovalRules();
  const allowOnce = loadApprovalState().allowOnce;
  recordChats();
  const cards = tracking && cfg ? [...approvalCards(denyFallback)] : [];
  rememberSeen(cards.map(([, b]) => b.approvalId));
  const waiting = new Map<string, WaitingItem>();
  const busyCards = new Set<HTMLElement>();
  const policy = cfg ? policyOf(cfg) : ctx.policy();
  for (const [node, buttons] of cards) {
    const card = cardOf(node, buttons);
    notePurchase(card);
    const key = cardKey(card);
    linkActionPolicy(card, rules);
    if (handledElsewhere(buttons, key, now)) {
      busyCards.add(buttons.body);
      continue;
    }
    const onceOnly = onceAllowed(key, allowOnce);
    const clickable = !!clickTarget(buttons, (cfg?.approvalAlways ?? true) && !onceOnly);
    if (!clickable || !canAutoApprove(policy, card, onceOnly)) {
      if (!waiting.has(key)) {
        waiting.set(key, {
          ts: now, key, host: card.host, chat: card.chat, title: card.title, action: card.action, policy: card.policy, site: card.site,
          approvalId: card.approvalId, approvalPolicy: card.approvalPolicy, approvalHost: card.approvalHost, purchase: card.purchase ?? null, mixed: !!card.mixed,
        });
      }
      continue;
    }
    // 批次卡有一項還在處理時 muse 不理同卡其他項目的點擊，一張卡一輪只按一項；
    // 按完 muse 會重畫整張卡（剩一項時變回單張卡、換新節點），等它畫完再按下一項，免得同一項又被按一次
    if (busyCards.has(buttons.body) || now < (settleUntil.get(buttons.body) || 0)) continue;
    busyCards.add(buttons.body);
    if (now - (handledAt.get(node) || 0) >= RETRY_AFTER_MS) void approve(ctx, node, buttons, card, key, onceOnly);
  }
  syncWaitingMin(waiting);
  try {
    syncUnreadable(now, tracking);
  } catch (err) {
    console.warn('[Muse 美化][approval] unreadable check failed', err);
  }
}

function scheduleScan(full = false, denyHint = false): void {
  if (!alive) return;
  if (full) dirty = { cards: true, denyHint: true, full: true };
  else {
    dirty.cards ||= true;
    dirty.denyHint ||= denyHint;
  }
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    scanNow();
  });
}

/** rAF 到点后的一次扫描（测试直接调用，绕开帧调度）。 */
export function scanNow(): void {
  if (!alive) return;
  const cfg = pluginCtx?.getConfig();
  const tracking = !!cfg && cfg.approvalMode !== 'off';
  const pass = dirty;
  dirty = { cards: false, denyHint: false, full: false };
  try {
    scan(tracking, pass.full || pass.denyHint);
  } catch (err) {
    console.warn('[Muse 美化][approval] scan failed', err);
  }
}

/** 观察器回调（测试用它驱动批次数）：命中预筛才排一帧；自生节点已在 prefilter 内忽略。 */
export function applyMutationBatch(rs: MutationRecord[]): boolean {
  const nodes: Node[] = [];
  for (const r of rs) {
    if (r.addedNodes.length) nodes.push(...r.addedNodes);
    if (r.removedNodes.length) nodes.push(...r.removedNodes);
  }
  if (!nodes.length) return false;
  const hit = prefilterSafe(nodes);
  if (hit.cards || hit.denyHint) {
    scheduleScan(false, hit.denyHint);
    return true;
  }
  return false;
}

function prefilterSafe(nodes: Node[]): { cards: boolean; denyHint: boolean } {
  try {
    return prefilterHit(nodes);
  } catch {
    return { cards: true, denyHint: false };
  }
}


export const approvalPlugin: FeaturePlugin = {
  id: 'auto-approve',
  name: '自动审批助手',
  init(pctx) {
    pluginCtx = pctx;
    if (alive) return;
    alive = true;
    observer = new MutationObserver(applyMutationBatch);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    scheduleScan(true);
  },
  // 配置 / 规则变化与路由变化都走这里：全量扫描
  onRefresh() {
    scheduleScan(true);
  },
  onAppearance() {
    scheduleScan(true);
  },
  dispose() {
    alive = false;
    observer?.disconnect();
    observer = null;
    pluginCtx = null;
    scheduled = false;
    dirty = { cards: false, denyHint: false, full: false };
    waitingState.clear();
    usedOnce.clear();
    handledKeys.clear();
    handledIds.clear();
    seenIds.clear();
    linkedTitles.clear();
    approving.clear();
    heldRows.clear();
    unreadableSince = new Map();
    lastUnreadable = { count: 0, at: 0 };
    lastChats = '';
    lastReportedCount = -1;
    document.dispatchEvent(new CustomEvent('mcb:aa-pending', { detail: { count: 0 } }));
  },
};
