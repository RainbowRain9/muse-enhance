// Ported from homieyangg/muse-auto-approve (MIT License, Copyright (c) 2026 homieyangg)
// 自动审批插件（设计稿 §5.1 / §7）：扫描流程与调度。上游是 2 秒轮询 + 300ms 防抖，这里按规范
// 改专属 MutationObserver 廉价预筛 + 单帧 rAF（§5.3），冷却常量全部照抄上游。AA3 范围：
// 识别 → 决策 → 点击、handledElsewhere、等重绘、recordChats、linkActionPolicy、不可读提示、
// 活动记录写入、待决清单同步（log 行落盘 + 计数事件，扩展 badge）。浮层在 panel.ts（本批），
// 后台审批在 AA5。

import { cleanText } from '../../config/approval-rules';
import type { WaitingItem } from '../../config/approval-rules';
import {
  clearMemoryOnce, hasMemoryOnce, loadApprovalRules, loadApprovalState, logEvidence, markConflicts, markInputChanged,
  matchOnceGrant, mergeCards, patchApprovalRules, patchApprovalState, ruleInput, sameInput, shareEvidence,
} from '../../core/approval-store';
import { LOG_LIMIT } from '../../config/approval-rules';
import type { ApprovalRules, ApprovalState } from '../../config/approval-rules';
import type { FeatureContext, FeaturePlugin, MuseConfig } from '../../types/config';
import { cardKey, isPurchase, type ApprovalCardInfo } from './labels';
import { canAutoApprove, clickTarget, type ApprovalPolicy, type ButtonStrategy } from './decide';
import {
  approvalCards, cardOf, hasDeny, isClickable, PRIMARY_SELECTOR, SUB_APPROVAL_SELECTOR, CHAT_CARD_SELECTOR, prefilterHit,
  type CardButtons,
} from './card';
import { approve, hiddenPending, openBackgroundApproval, panelPreviews, reviewPreviews, type ScanCtx } from './click';
import { initApprovalPanel } from './panel';
import { pendingDataAvailable, pendingIds, readCard } from './data';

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
let handledAt = new WeakMap<HTMLElement, number>();
const handledKeys = new Map<string, { at: number; surface: string }>();
const handledIds = new Map<string, number>();
const seenIds = new Set<string>();
const linkedTitles = new Set<string>();
let settleUntil = new WeakMap<HTMLElement, number>();
const approving = new Map<string, number>();
const heldRows = new Set<string>();
// Log only: keys this tab had waiting or held when tracking was off, settled at the next tracking scan
const untracked = new Set<string>();
let unreadableSince = new Map<Element, number>();
let lastUnreadable = { count: 0, at: 0 };
let lastChats = '';
let lastReported = '';
// AA5 后台审批状态（content.js 同名变量）
const reviewState = { lastReviewAt: 0, lastClickedBanner: '', blockedBanner: { text: '', at: 0 } };

// 生命周期（astra P0-3）：每次 init 新建，关闭审批/dispose/重初始化 abort 旧的，异步等待随之撤销
let lifecycle: AbortController | null = null;
const rotateLifecycle = () => { lifecycle?.abort(); lifecycle = new AbortController(); };

const ctx: ScanCtx = {
  policy: () => {
    const cfg = pluginCtx?.getConfig();
    // 上下文不存在时默认拒绝（astra P0-3），不再回退 trusted
    return cfg ? policyOf(cfg) : { sites: [], chats: [], actions: [], mode: 'off', includeActions: false };
  },
  preferAlways: () => pluginCtx?.getConfig()?.approvalAlways ?? true,
  allowOnce: () => loadApprovalState().allowOnce,
  signal: () => lifecycle?.signal,
  onceGrant: (key, approvalId) => matchOnceGrant(key, approvalId),
  openBackground: () => pluginCtx?.getConfig()?.approvalBackground ?? true,
  reviewState,
  waitingState, approving, heldRows, usedOnce, handledAt, handledKeys, handledIds, settleUntil,
};

let pluginCtx: FeatureContext | null = null;
let panelCleanup: (() => void) | null = null;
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

const onceTokenFor = (key: string, approvalId?: string): string | null => { const t = matchOnceGrant(key, approvalId); return t && !usedOnce.has(t) ? t : null; };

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

// 跟上一輪比對：新出現的記成等你決定，消失的代表使用者自己在 muse 處理了；log 行在
// recordWaitingChanges 落盘，计数经 mcb:aa-pending 给 badge 与浮层（上游 sendMessage 的等价物）。
function syncWaiting(waiting: WaitingItem[], now: number, tracking: boolean, trustedKeys: Set<string>): void {
  if (!tracking) for (const k of [...waitingState.keys(), ...heldRows]) untracked.add(k);
  if (!tracking) waiting = [];
  const seen = new Set(waiting.map((w) => w.key));
  const added = waiting.filter((w) => !waitingState.has(w.key));
  const gone = tracking ? [...waitingState.keys()].filter((k) => !seen.has(k)) : [];
  if (!tracking) waitingState.clear();
  for (const w of added) waitingState.set(w.key, { ...w, ts: now });
  for (const k of gone) waitingState.delete(k);
  const refreshed = refreshEvidence(waiting, added);
  // AA5：这里还有 blockedBanner 的清零（面板没有待决时）
  const busy = (k: string) => approving.has(k) || trustedKeys.has(k);
  if (!tracking) heldRows.clear();
  // Back on: a card this tab left waiting or held while off and no longer sees turns 'handled' as a
  // card that went away would, unless the feature is about to click it
  const resumed = tracking ? [...untracked].filter((k) => !seen.has(k)) : [];
  if (tracking) untracked.clear();
  for (const k of [...gone, ...resumed]) if (busy(k)) heldRows.add(k);
  const released = [...heldRows].filter((k) => !busy(k));
  for (const k of released) heldRows.delete(k);
  const handled = [...new Set([...gone.filter((k) => !busy(k)), ...released, ...resumed.filter((k) => !busy(k))])];
  if (added.length || handled.length || refreshed.length) void recordWaitingChanges(added, handled, refreshed);
  const report = [...waitingState.values()].map((i) => i.key).join('\n');
  if (report === lastReported) return;
  lastReported = report;
  const items = [...waitingState.values()];
  const cfg = pluginCtx?.getConfig();
  document.dispatchEvent(new CustomEvent('mcb:aa-pending', {
    detail: { count: items.length, items, mode: cfg?.approvalMode ?? 'trusted', includeActions: cfg?.approvalActions ?? false },
  }));
}

// A card still waiting may be read with data this scan that an earlier scan could not read (bridge not
// loaded yet, or several approvals at once); its waiting item takes the merged evidence, mixed unless
// both reads hold one approval id. Returns the items that changed
function refreshEvidence(waiting: WaitingItem[], added: WaitingItem[]): WaitingItem[] {
  const refreshed: WaitingItem[] = [];
  for (const w of waiting) {
    const prev = waitingState.get(w.key);
    if (!prev || added.includes(w)) continue;
    const evidence = mergeCards(prev, w);
    const inputChanged = !!prev.inputChanged || !!w.inputChanged || !sameInput(ruleInput(prev), ruleInput(w));
    if (JSON.stringify(evidence) === JSON.stringify({ approvalId: prev.approvalId || '', approvalPolicy: prev.approvalPolicy || '', approvalHost: prev.approvalHost || '', purchase: prev.purchase ?? null, mixed: !!prev.mixed }) && inputChanged === !!prev.inputChanged) continue;
    waitingState.set(w.key, { ...prev, ...evidence, ...(inputChanged && { inputChanged: true }) });
    refreshed.push(waitingState.get(w.key)!);
  }
  return refreshed;
}

// 待决 log 行落盘：消失的 pending 行改 handled，刷新的行并证据，新出现的写 pending 行（上游同式）。
async function recordWaitingChanges(added: WaitingItem[], gone: string[], refreshed: WaitingItem[]): Promise<void> {
  await patchApprovalState((data: ApprovalState) => {
    // The log is shared by every muse tab, so a row is filled only by reads of the approval that wrote it
    let log = data.log.map((e) => (gone.includes(e.key) && e.result === 'pending' ? { ...e, result: 'handled' as const } : e));
    for (const w of refreshed) log = markInputChangedRows(shareEvidence(log, w).log, w);
    const fresh: ApprovalState['log'] = [];
    for (const w of added) {
      const shared = shareEvidence(log, w);
      log = shared.log;
      // Another tab already lists this key; the Waiting list shows the earliest card of a key, so its
      // row stays the one row, marked if this tab reads the card differently or reads another approval
      if (log.some((e) => e.key === w.key && e.result === 'pending')) {
        log = reuseWaitingRow(markInputChangedRows(log, w), w);
        continue;
      }
      fresh.push({ ts: Date.now(), key: w.key, host: w.host, chat: w.chat, title: w.title, action: w.action, ...logEvidence(shared.evidence), site: w.site, result: 'pending', waitingInput: ruleInput(w), ...(w.inputChanged && { inputChanged: true }) });
    }
    return { log: markConflicts([...fresh, ...log]).slice(0, LOG_LIMIT), dismissed: data.dismissed.filter((k) => waitingState.has(k)) };
  });
}

// 与 core 的 markInputChanged 相同的行标记，这里以 [w] 为 reads 的便捷封装
const markInputChangedRows = (log: ApprovalState['log'], w: WaitingItem) => markInputChanged(log, w.key, [w]);

// A key's waiting row read for another approval id is never reused silently: it is marked changed,
// takes a purchase the read saw, and names the read's approval id so that approval's own rows are marked too
function reuseWaitingRow(log: ApprovalState['log'], w: WaitingItem): ApprovalState['log'] {
  const id = w.approvalId || '';
  return log.map((e) => {
    if (e.key !== w.key || e.result !== 'pending' || (e.approvalId || '') === id) return e;
    const conflictsWith = id ? [...new Set([...(e.conflictsWith || []), id])] : e.conflictsWith;
    return { ...e, inputChanged: true, ...(w.purchase === true && { purchase: true }), ...(conflictsWith && { conflictsWith }) };
  });
}

// A spent token leaves usedOnce once its grant is gone, so a later「仅此一次」works again
function forgetUsedOnce(): void {
  const ids = new Set(loadApprovalState().allowOnce.map((g) => `id:${g.approvalId}`));
  for (const token of usedOnce) if (!ids.has(token) && !hasMemoryOnce(token)) usedOnce.delete(token);
}

// 掃描頁面上的審批卡：信任的按掉（AA4 起不信任的列進等你決定）。dirty.cards 由预筛给出。
const HANDLED_LIMIT = 2000;
/** 冷却回收（astra P1-4）：过期条目扫描时顺手清，容量有界，不新增轮询。 */
export function pruneHandled(now: number, ids: Map<string, number> = handledIds, keys: Map<string, { at: number; surface: string }> = handledKeys): void {
  for (const [id, at] of ids) if (now - at >= RETRY_AFTER_MS) ids.delete(id);
  for (const [key, v] of keys) if (now - v.at >= RETRY_AFTER_MS) keys.delete(key);
  for (const map of [ids, keys]) if (map.size > HANDLED_LIMIT) for (const k of map.keys()) { map.delete(k); if (map.size <= HANDLED_LIMIT / 2) break; }
}

function scan(tracking: boolean, denyFallback: boolean): void {
  const cfg = pluginCtx?.getConfig();
  const now = Date.now();
  pruneHandled(now);
  const rules = loadApprovalRules();
  recordChats();
  const cards = tracking && cfg ? [...approvalCards(denyFallback)] : [];
  rememberSeen(cards.map(([, b]) => b.approvalId));
  forgetUsedOnce();
  const previews = tracking && cfg ? panelPreviews() : [];
  rememberSeen(previews.map((p) => p.getAttribute('data-mcb-aa-approval-id') || ''));
  const waiting = new Map<string, WaitingItem>();
  const busyCards = new Set<HTMLElement>();
  const trustedKeys = new Set<string>();
  let trusted = 0;
  const policy = cfg ? policyOf(cfg) : ctx.policy();
  for (const [node, buttons] of cards) {
    const card = cardOf(node, buttons);
    notePurchase(card);
    const key = cardKey(card);
    linkActionPolicy(card, rules);
    if (handledElsewhere(buttons, key, now)) {
      trusted++;
      trustedKeys.add(key);
      busyCards.add(buttons.body);
      continue;
    }
    const onceToken = onceTokenFor(key, card.approvalId);
    const onceOnly = !!onceToken;
    const strategy: ButtonStrategy = onceOnly ? 'requireOnce' : cfg?.approvalAlways ?? true ? 'preferAlways' : 'preferOnce';
    const clickable = !!clickTarget(buttons, strategy);
    if (!clickable || !canAutoApprove(policy, card, onceOnly)) {
      if (!waiting.has(key)) {
        waiting.set(key, {
          ts: now, key, host: card.host, chat: card.chat, title: card.title, action: card.action, policy: card.policy, site: card.site,
          approvalId: card.approvalId, approvalPolicy: card.approvalPolicy, approvalHost: card.approvalHost, purchase: card.purchase ?? null, mixed: !!card.mixed,
        });
      }
      continue;
    }
    trusted++;
    trustedKeys.add(key);
    // 批次卡有一項還在處理時 muse 不理同卡其他項目的點擊，一張卡一輪只按一項；
    // 按完 muse 會重畫整張卡（剩一項時變回單張卡、換新節點），等它畫完再按下一項，免得同一項又被按一次
    if (busyCards.has(buttons.body) || now < (settleUntil.get(buttons.body) || 0)) continue;
    busyCards.add(buttons.body);
    if (now - (handledAt.get(node) || 0) >= RETRY_AFTER_MS) void approve(ctx, node, buttons, card, key, onceOnly, onceToken);
  }
  trusted += reviewPreviews(ctx, previews, now, waiting, !trusted, trustedKeys);
  const banner = bannerText();
  // 其他聊天室的卡片收起來、只剩「檢閱」提示時保留等你決定，不能當成使用者已經處理
  if (!(tracking && !cards.length && banner && waitingState.size)) syncWaiting([...waiting.values()], now, tracking, trustedKeys);
  try {
    syncUnreadable(now, tracking);
  } catch (err) {
    console.warn('[Muse 美化][approval] unreadable check failed', err);
  }
  if (!tracking || !cfg?.approvalBackground || trusted) return;
  // 沒有能按的卡：有畫面上看不到的審批（別的聊天室、排程）就把右側面板的核可頁打開叫出來；
  // 打開了還是都不信任，同一批審批先不再點
  const hidden = hiddenPending(seenIds, pendingDataAvailable(), pendingIds());
  const signature = hidden?.length ? hidden.join(' ') : banner;
  const panelOpen = previews.length || cards.some(([, b]) => b.surface === 'panel');
  if (!panelOpen) openBackgroundApproval(ctx, now, signature, hidden);
  else reviewState.blockedBanner = { text: reviewState.lastClickedBanner || signature, at: now };
}

// 右側面板的「檢閱」横幅文本（横幅出现时本页卡片全部收起）
function bannerText(): string {
  const el = document.querySelector('[data-testid="hatch-inline-approval-card"][data-hatch-background-approval-surface="true"]');
  return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '';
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

/** 浮层写入规则/仅此一次后请求立即全量扫描（「信任后立即点掉」）。 */
function onScanRequest(): void {
  scheduleScan(true);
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
    rotateLifecycle();
    // 每生命周期新建 WeakMap（astra P1-4）：快速重初始化不继承旧冷却
    handledAt = new WeakMap();
    settleUntil = new WeakMap();
    ctx.handledAt = handledAt;
    ctx.settleUntil = settleUntil;
    observer = new MutationObserver(applyMutationBatch);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('mcb:aa-scan', onScanRequest);
    panelCleanup = initApprovalPanel();
    scheduleScan(true);
  },
  // 配置 / 规则变化与路由变化都走这里：全量扫描
  onRefresh() {
    // 关闭审批即撤销进行中的异步点击（astra P0-3）；重开用新生命周期
    if (pluginCtx?.getConfig()?.approvalMode === 'off') rotateLifecycle();
    scheduleScan(true);
  },
  onAppearance() {
    scheduleScan(true);
  },
  dispose() {
    alive = false;
    lifecycle?.abort();
    lifecycle = null;
    clearMemoryOnce();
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
    untracked.clear();
    unreadableSince = new Map();
    lastUnreadable = { count: 0, at: 0 };
    lastChats = '';
    lastReported = '';
    reviewState.lastReviewAt = 0;
    reviewState.lastClickedBanner = '';
    reviewState.blockedBanner = { text: '', at: 0 };
    document.removeEventListener('mcb:aa-scan', onScanRequest);
    panelCleanup?.();
    panelCleanup = null;
    document.dispatchEvent(new CustomEvent('mcb:aa-pending', { detail: { count: 0, items: [] } }));
  },
};
