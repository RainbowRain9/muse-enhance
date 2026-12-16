// Ported from homieyangg/muse-auto-approve (MIT License, Copyright (c) 2026 homieyangg)
// trust.js 的移植（AA7）：活动记录行上的「信任」与撤销。纯函数部分逐行对应；UI 胶水
// （controls）由设置模块的行渲染承担，本文件只提供判定与计划。

import { addChatRule, addSiteRule, addActionRule, isTrusted, ruleChange } from '../../core/approval-store';
import { bareHost, cardKey, UPLOAD_POLICY } from '../../config/approval-rules';
import type { ApprovalLogEntry, ApprovalRules, SiteRule, ActionRule, ChatRule, WaitingItem } from '../../config/approval-rules';
import { isPurchase } from './labels';

type Rule = SiteRule | ActionRule | ChatRule;
/** 行的可信输入（content.js 冻结在 waiting 行上的 waitingInput）。 */
export type TrustInput = WaitingItem;
export interface TrustChange { key: string; list: 'sites' | 'actions' | 'chats'; id: string; prev: Rule | null; after: Rule }
export interface TrustPlan { patch: Partial<ApprovalRules>; change: TrustChange | null }

const INPUT_FIELDS = ['key', 'host', 'chat', 'action', 'policy', 'site'] as const;

// The Waiting-list input content.js froze on a card's waiting row, or null: never listed in Waiting,
// written before it was kept, read differently since (inputChanged), or not the row's own card
export function rowInput(entry: Partial<ApprovalLogEntry>): TrustInput | null {
  const input = entry.waitingInput;
  if (!input || typeof input !== 'object' || entry.inputChanged) return null;
  if (!INPUT_FIELDS.every((f) => typeof input[f] === 'string')) return null;
  if (input.key !== entry.key || input.key !== cardKey(input)) return null;
  return input as unknown as TrustInput;
}

// The Waiting-list scope behind "Any chat" ('any') and "Only <chat>" ('only'); '' when the row has no such choice
export function scopeOf(input: TrustInput, pick: string): 'site' | 'siteChat' | 'action' | 'actionChat' | '' {
  if (pick !== 'any' && pick !== 'only') return '';
  if (pick === 'only' && !input.chat) return '';
  if (input.host) return pick === 'only' ? 'siteChat' : 'site';
  return pick === 'only' ? 'actionChat' : 'action';
}

export function picks(entry: Partial<ApprovalLogEntry>): ('any' | 'only')[] {
  return rowInput(entry)?.chat ? ['any', 'only'] : ['any'];
}

const listOf = (input: TrustInput): 'sites' | 'actions' => (input.host ? 'sites' : 'actions');
const duplicateIds = (rules: Rule[]): boolean => new Set(rules.map((r) => r.id)).size !== rules.length;

// Only rows muse's data read as no purchase (rows logged before data, and reads without data, have no
// purchase: false), whose reads never disagreed. An action or upload row also needs its approval id and
// its permission type, the same on the row and the input, an action title for the rule to match the card
// by, and an upload its site, so no site-less upload rule is ever saved
export function eligible(entry: Partial<ApprovalLogEntry>): boolean {
  const input = rowInput(entry);
  if (!input || entry.mixed || entry.purchase !== false || isPurchase(entry as never) || isPurchase(input as never)) return false;
  if (input.host) return true;
  if (!input.action || !input.policy || input.policy !== entry.policy || !entry.approvalId) return false;
  return input.policy !== UPLOAD_POLICY || (!!input.site && input.site === entry.site);
}

// Whether the card would be clicked without asking today: the guard's mode rule (Allow everything
// covers websites and uploads, and actions only with includeActions on) or a trust rule
export function covered(settings: ApprovalRules & { mode?: string; includeActions?: boolean }, entry: Partial<ApprovalLogEntry>): boolean {
  const input = rowInput(entry)!;
  return ((settings as { mode?: string }).mode === 'all' && !!(input.host || input.site || (settings as { includeActions?: boolean }).includeActions)) || isTrusted(settings, input);
}

// The patch for one scope: the Waiting list's site rule, or the permission-type rule (title '', policy,
// upload site, chats [] or [chat])
function rulePatch(settings: ApprovalRules, input: TrustInput, scope: string): Partial<ApprovalRules> {
  if (input.host) return ruleChange(settings, input, scope) as Partial<ApprovalRules>;
  const chat = scope === 'actionChat' ? input.chat : '';
  return { actions: addActionRule(settings.actions, '', { chat, policy: input.policy, site: input.site }) };
}

const canon = (rule: Rule): string => JSON.stringify(Object.keys(rule).sort().map((k) => [k, (rule as unknown as Record<string, unknown>)[k]]));

// The settings patch for a scope and the record of the one rule it changed (prev null when it added the
// rule). change is null only if the patch changed no rule
export function planFor(settings: ApprovalRules, input: TrustInput, scope: string, key: string): TrustPlan | null {
  const patch = rulePatch(settings, input, scope);
  const list = listOf(input);
  const before = settings[list];
  const after = patch[list] as Rule[];
  if (duplicateIds(after)) return null;
  const i = after.findIndex((rule, j) => !before[j] || canon(before[j] as Rule) !== canon(rule));
  const change: TrustChange | null = i < 0 ? null : { key, list, id: (after[i] as Rule).id, prev: (before[i] as Rule) || null, after: after[i] as Rule };
  return { patch, change };
}

// Whether the row's permission type (its own or its Waiting-list input's) was ever seen on a purchase
// card. Covers what per-row history can lose: rows of one approval written by several tabs, under other
// keys, or evicted from the log
export function boughtType(entry: Partial<ApprovalLogEntry>, purchased: Iterable<string>): boolean {
  const list = purchased instanceof Set ? purchased : new Set(Array.isArray(purchased) ? [...purchased] : []);
  return [entry.policy, rowInput(entry)?.policy].some((p) => !!p && list.has(p));
}

// A list with duplicate ids (an imported file, say) can't tie Undo to one rule, so it gets no button.
// Nor does a row whose "Any chat" would change no rule, or whose permission type was seen on a purchase card
export function trustable(settings: ApprovalRules, entry: Partial<ApprovalLogEntry>, purchased: Iterable<string> = []): boolean {
  if (!eligible(entry) || covered(settings, entry) || boughtType(entry, purchased)) return false;
  const input = rowInput(entry)!;
  if (duplicateIds(settings[listOf(input)] || [])) return false;
  return !!planFor(settings, input, scopeOf(input, 'any'), entry.key!)?.change;
}

// Newest first; only the newest entry of each card gets the button
export function offers(settings: ApprovalRules, log: ApprovalLogEntry[], purchased: Iterable<string> = []): Set<ApprovalLogEntry> {
  const bought = new Set(Array.isArray(purchased) ? [...purchased] : [...(purchased as Set<string>)]);
  const seen = new Set<string>();
  const out = new Set<ApprovalLogEntry>();
  for (const entry of log) {
    if (seen.has(entry.key)) continue;
    seen.add(entry.key);
    if (trustable(settings, entry, bought)) out.add(entry);
  }
  return out;
}

// The plan for a pick, or null when the row offers nothing for it
export function trustPlan(settings: ApprovalRules, entry: Partial<ApprovalLogEntry>, pick: 'any' | 'only', purchased: Iterable<string> = []): TrustPlan | null {
  if (!trustable(settings, entry, purchased)) return null;
  const input = rowInput(entry)!;
  const scope = scopeOf(input, pick);
  return scope ? planFor(settings, input, scope, entry.key!) : null;
}

// The inverse of one trust click, only while that rule is still exactly as the click left it; null otherwise
export function undoPatch(settings: ApprovalRules, change: TrustChange): Partial<ApprovalRules> | null {
  const rules = settings[change.list];
  const hits = rules.filter((r) => r.id === change.id);
  if (hits.length !== 1 || canon(hits[0]) !== canon(change.after)) return null;
  if (!change.prev) return { [change.list]: rules.filter((r) => r.id !== change.id) } as Partial<ApprovalRules>;
  return { [change.list]: rules.map((r) => (r.id === change.id ? change.prev : r)) } as Partial<ApprovalRules>;
}

// a.example and www.a.example are one site to the matcher, so the label drops the www. A host that still
// starts with www after that (www.www.a.example) matches only itself and is shown as is
export function shownHost(host: string): string {
  const b = bareHost(host || '');
  return b.startsWith('www.') ? host : b;
}

// Action and upload rows keep main's label（中文单语，上游 cardLabel 语义）
export function rowLabel(entry: Partial<ApprovalLogEntry>): string {
  if (entry.site) return `上传到 ${shownHost(entry.site)}`;
  return entry.host ? shownHost(entry.host) : entry.action || entry.title || '';
}

// Per shown entry: 'trusted' (undo on the first shown row of the card, while the rule is untouched since
// the click), 'offer' (open when its scope buttons show) or ''. Purchase rows sharing the card key never
// show Trusted
export function rowStates(
  settings: ApprovalRules & { mode?: string; includeActions?: boolean },
  log: ApprovalLogEntry[],
  shown: ApprovalLogEntry[],
  { last = null, openKey = '', purchased = [] }: { last?: TrustChange | null; openKey?: string; purchased?: Iterable<string> } = {},
): Map<ApprovalLogEntry, { state: 'trusted' | 'offer' | ''; undo?: boolean; open?: boolean }> {
  const offered = offers(settings, log, purchased);
  const undoable = !!last && !!undoPatch(settings, last);
  const out = new Map<ApprovalLogEntry, { state: 'trusted' | 'offer' | ''; undo?: boolean; open?: boolean }>();
  let undoShown = false;
  for (const entry of shown) {
    if (last && entry.key === last.key && eligible(entry) && covered(settings, entry)) {
      out.set(entry, { state: 'trusted', undo: undoable && !undoShown });
      undoShown = true;
    } else if (offered.has(entry)) out.set(entry, { state: 'offer', open: entry.key === openKey });
    else out.set(entry, { state: '' });
  }
  return out;
}

// 「此会话的全部」等待项（浮层 chat 作用域）与信任无关，addChatRule 由调用方直接用；此处集中导出保持单一来源。
export { addChatRule, addSiteRule, addActionRule };
