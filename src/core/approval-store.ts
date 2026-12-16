// Ported from homieyangg/muse-auto-approve (MIT License, Copyright (c) 2026 homieyangg)
// 自动审批的本机数据层（设计稿 §5.1）：shared.js 的规则 / 记录纯函数 + 两个 localStorage 键的
// 读写与多标签页同步。上游存 chrome.storage.sync / .local；本项目统一 localStorage（既定产品决策），
// 数据结构沿用上游，信封 {v:1,…}。轮询 / 点击 / DOM 都不在这里——存储归 core，只读只写。

import {
  LOG_LIMIT, sanitizeApprovalRules, sanitizeApprovalState,
  bareHost, hostMatches, newId,
} from '../config/approval-rules';
import type { ActionRule, ApprovalLogEntry, ApprovalRules, ApprovalState, ChatRule, SiteRule } from '../config/approval-rules';
import { notifySave, readJsonCached, writeJson } from './storage';

export const APPROVAL_RULES_KEY = 'muse-enhance:approval-rules:v1';
export const APPROVAL_STATE_KEY = 'muse-enhance:approval-state:v1';

type Envelope = { v: number } & Record<string, unknown>;
// 信封 {v:1,rules}；裸对象也能读（防手改 / 旧实验数据），损坏载荷由清洗器隔离成空表。
const inner = (raw: unknown, field: 'rules' | 'state'): unknown => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const e = raw as Envelope;
  return typeof e.v === 'number' && e[field] && typeof e[field] === 'object' ? e[field] : raw;
};

export const loadApprovalRules = (): ApprovalRules => readJsonCached(APPROVAL_RULES_KEY, (raw) => sanitizeApprovalRules(inner(raw, 'rules')));
export const loadApprovalState = (): ApprovalState => readJsonCached(APPROVAL_STATE_KEY, (raw) => sanitizeApprovalState(inner(raw, 'state')));

export function saveApprovalRules(rules: ApprovalRules): boolean {
  return notifySave('审批规则', writeJson(APPROVAL_RULES_KEY, { v: 1, rules: sanitizeApprovalRules(rules) }));
}
export function saveApprovalState(state: ApprovalState): boolean {
  return notifySave('审批记录', writeJson(APPROVAL_STATE_KEY, { v: 1, state: sanitizeApprovalState(state) }));
}

// 多标签页热同步：storage 事件不在写入方触发，天然不回环；apply 不得把读到的值再写回。
// 返回退订函数（插件 dispose 用），也可传 AbortSignal。
export function watchApprovalSync(apply: (which: 'rules' | 'state' | 'all') => void, signal?: AbortSignal): () => void {
  const listener = (e: StorageEvent) => {
    if (e.storageArea && e.storageArea !== localStorage) return;
    if (e.key === null) return apply('all');
    if (e.key === APPROVAL_RULES_KEY) return apply('rules');
    if (e.key === APPROVAL_STATE_KEY) return apply('state');
  };
  window.addEventListener('storage', listener, signal ? { signal } : undefined);
  return () => window.removeEventListener('storage', listener);
}

// ---- 以下为 shared.js 纯函数的逐行移植（行为与上游一致，只加类型） ----

// 符合任一條就信任：信任的聊天室；信任的網站或動作（不限聊天室，或來源是它限定的聊天室）。動作有權限種類就比權限種類，否則比標題
export function isTrusted(settings: ApprovalRules, card: { host?: string; chat?: string; action?: string; policy?: string; site?: string }): boolean {
  if (card.chat && settings.chats.some((c) => c.on && c.name === card.chat)) return true;
  const scoped = (rule: { on: boolean; chats: string[] }) => rule.on && (!rule.chats.length || rule.chats.includes(card.chat || ''));
  if (card.host) return settings.sites.some((s) => scoped(s) && hostMatches(s, card.host!));
  // An action rule with a site only covers uploads to that site (and its subdomains when sub is on); rules without one cover every site
  const sameSite = (a: ActionRule) => !a.site || hostMatches({ host: a.site, sub: !!a.sub }, card.site || '');
  // A rule with no title (saved from an activity row) matches by permission type only
  const sameAction = (a: ActionRule) => sameSite(a) && ((!!a.title && a.title === card.action) || (!!a.policy && a.policy === card.policy));
  return !!card.action && settings.actions.some((a) => scoped(a) && sameAction(a));
}

// 加網站規則；同一個網站已經有規則時合併，不重複新增
export function addSiteRule(sites: SiteRule[], host: string, { sub = false, chat = '' }: { sub?: boolean; chat?: string } = {}): SiteRule[] {
  const next = sites.map((s) => ({ ...s, chats: [...s.chats] }));
  const found = next.find((s) => bareHost(s.host) === bareHost(host));
  if (!found) return [...next, { id: newId(), host, sub, chats: chat ? [chat] : [], on: true }];
  found.on = true;
  found.sub = found.sub || sub;
  if (!chat) found.chats = [];
  else if (found.chats.length && !found.chats.includes(chat)) found.chats.push(chat);
  return next;
}

// With a title, merges into a rule with the same site and the same title or policy, as on 1.5.0. Without one (a
// permission-type rule from an activity row) it never grows past that permission type in the chats picked or already
// covered: it merges only into another rule without a title for the same policy and site and no subdomains (a titled
// rule also matches by title), and a rule that was off comes back with the picked chat only
export function addActionRule(actions: ActionRule[], title: string, { chat = '', policy = '', site = '' }: { chat?: string; policy?: string; site?: string } = {}): ActionRule[] {
  const next = actions.map((a) => ({ ...a, chats: [...a.chats] }));
  const sameTarget = (a: ActionRule) => (title ? a.title === title || (!!policy && a.policy === policy) : !a.title && !a.sub && !!policy && a.policy === policy);
  const found = next.find((a) => (a.site || '') === site && sameTarget(a));
  if (!found) return [...next, { id: newId(), title, ...(policy && { policy }), ...(site && { site }), chats: chat ? [chat] : [], on: true }];
  const wasOff = !found.on;
  found.on = true;
  if (policy) found.policy = policy;
  if (!title && wasOff) found.chats = chat ? [chat] : [];
  else if (!chat) found.chats = [];
  else if (found.chats.length && !found.chats.includes(chat)) found.chats.push(chat);
  return next;
}

export function addChatRule(chats: ChatRule[], name: string): ChatRule[] {
  if (chats.some((c) => c.name === name)) return chats.map((c) => (c.name === name ? { ...c, on: true } : c));
  return [...chats, { id: newId(), name, on: true }];
}

// The settings patch that trusting a card for this scope saves, shared by the Waiting list and Trust on activity rows.
// item is a waiting card: host, chat, action, policy and site as content.js read them. null for scopes that save no
// site or action rule
export function ruleChange(settings: ApprovalRules, item: { host?: string; chat?: string; action?: string; policy?: string; site?: string }, scope: string): Partial<ApprovalRules> | null {
  if (scope === 'site' || scope === 'siteChat') {
    return { sites: addSiteRule(settings.sites, item.host || '', { chat: scope === 'siteChat' ? item.chat || '' : '' }) };
  }
  if (scope === 'action' || scope === 'actionChat') {
    return { actions: addActionRule(settings.actions, item.action || '', { chat: scope === 'actionChat' ? item.chat || '' : '', policy: item.policy, site: item.site }) };
  }
  return null;
}

// What log rows of one approval id must agree on. waitingInput is compared as a whole when both rows have one
const CONFLICT_FIELDS = ['key', 'host', 'action', 'policy', 'site'] as const;
const bought = (e: ApprovalLogEntry) => e.purchase === true;
function rowsDisagree(a: ApprovalLogEntry, b: ApprovalLogEntry): boolean {
  if (CONFLICT_FIELDS.some((f) => (a[f] || '') !== (b[f] || '')) || bought(a) !== bought(b)) return true;
  return !!a.waitingInput && !!b.waitingInput && JSON.stringify(a.waitingInput) !== JSON.stringify(b.waitingInput);
}

// Conflicts are kept per approval id, for good, across keys and tabs: when log rows of one approval id disagree on the
// card, or one of them is marked changed (or names that id in conflictsWith, a row another approval's read reused), every
// row of that id is marked inputChanged; a purchase on one of them makes all of them purchases. Applied to the whole log
// by every writer of log rows. Returns the same array when nothing changes
export function markConflicts(log: ApprovalLogEntry[]): ApprovalLogEntry[] {
  const byId = new Map<string, ApprovalLogEntry[]>();
  for (const e of log) if (e.approvalId) byId.set(e.approvalId, [...(byId.get(e.approvalId) || []), e]);
  const changed = new Set<string>(log.flatMap((e) => e.conflictsWith || []));
  const purchases = new Set<string>();
  for (const [id, rows] of byId) {
    if (rows.some((e) => e.inputChanged || rowsDisagree(e, rows[0]))) changed.add(id);
    if (rows.some(bought)) purchases.add(id);
  }
  let touched = false;
  const out = log.map((e) => {
    const mark = !!e.approvalId && changed.has(e.approvalId) && !e.inputChanged;
    const buy = !!e.approvalId && purchases.has(e.approvalId) && !bought(e);
    if (!mark && !buy) return e;
    touched = true;
    return { ...e, ...(mark && { inputChanged: true }), ...(buy && { purchase: true }) };
  });
  return touched ? out : log;
}

interface PendingLike { key: string; ts: number }
export type { PendingLike };

// 各分頁回報的等你決定合併成一份，同一張卡只留最早的時間
export function mergePending<T extends PendingLike>(byTab: Record<string, T[]> | null | undefined, dismissed: string[] = []): T[] {
  const map = new Map<string, T>();
  for (const items of Object.values(byTab ?? {})) {
    for (const item of items) {
      const prev = map.get(item.key);
      if (!prev || item.ts < prev.ts) map.set(item.key, item);
    }
  }
  return [...map.values()].filter((i) => !dismissed.includes(i.key)).sort((a, b) => b.ts - a.ts);
}

/** 活动记录截断到 LOG_LIMIT（上游内容脚本自行 slice，这里集中一处）。 */
export const clampLog = (log: ApprovalLogEntry[]): ApprovalLogEntry[] => log.slice(0, LOG_LIMIT);
