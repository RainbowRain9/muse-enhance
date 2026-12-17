// Ported from homieyangg/muse-auto-approve (MIT License, Copyright (c) 2026 homieyangg)
// guard.js 与按钮规则的逐行移植（设计稿 §7.3–§7.4）：canAutoApprove / combinePurchase /
// optionRole / pickAllowButtons / takesTextRules / clickTarget / samePick。全部纯函数，可属性测试。

import { isTrusted } from '../../core/approval-store';
import type { ApprovalRules } from '../../config/approval-rules';
import type { ApprovalMode } from '../../types/config';
import { ALWAYS_RE, isPurchase, ONCE_RE, type ApprovalCardInfo } from './labels';

export interface ButtonCandidate {
  el: HTMLElement;
  text: string;
  primary?: boolean;
  menu?: boolean;
  kind?: string;
  labelKind?: string;
  scope?: string;
}
export interface PickedButtons { always: HTMLElement | null; once: HTMLElement | null; data: boolean; state: string }
/** 决策输入：MuseConfig 四个标量里的 mode / includeActions + 三张可信清单。 */
export interface ApprovalPolicy extends ApprovalRules { mode: ApprovalMode; includeActions: boolean }

// Button options read by data.ts from muse's decisionOptions. Always-allow is a whitelist: anything muse adds later,
// or anything wider than one site, is never picked as always
const ALWAYS_SCOPES = ['destination', 'destination_domain'];
const BROAD_LABEL_KINDS = ['allow_all_web_access_for_this_task'];
const BROAD_SCOPES = ['connector_all_actions'];

export interface OptionKinded { kind?: string; labelKind?: string; scope?: string }

// Returns 'always', 'once', 'deny', or '' for an option nobody may auto-pick
export function optionRole({ kind, labelKind, scope }: OptionKinded = {}): 'always' | 'once' | 'deny' | '' {
  if (kind === 'deny' || kind === 'deny_always') return 'deny';
  if (BROAD_LABEL_KINDS.includes(labelKind as string) || BROAD_SCOPES.includes(scope as string)) return '';
  if (kind === 'allow_always') {
    if (labelKind === 'allow_always' && !scope) return 'always';
    if (labelKind === 'allow_always_scoped' && ALWAYS_SCOPES.includes(scope as string)) return 'always';
    return '';
  }
  if (kind === 'allow_once' && (!scope || ALWAYS_SCOPES.includes(scope as string))) return 'once';
  return '';
}

// candidates: clickable buttons in DOM order as ButtonCandidate. state is data.ts's read of a chat card: 'clean' picks by
// the whitelist; 'anomalous' (options read, but a button belongs to another approval, a key does not map, the sources
// disagree or a fiber can't be confirmed) picks only a confirmed once button; '' means no data and text rules.
// Returns null when nothing can be clicked
export function pickAllowButtons(candidates: ButtonCandidate[], state = ''): PickedButtons | null {
  let always: HTMLElement | null = null, once: HTMLElement | null = null;
  for (const c of candidates) {
    if (state) {
      if (c.menu || !c.kind) continue;
      const role = optionRole(c);
      if (!always && role === 'always' && state === 'clean') always = c.el;
      else if (!once && role === 'once') once = c.el;
    } else if (!always && ALWAYS_RE.test(c.text)) always = c.el;
    else if (!once && (ONCE_RE.test(c.text) || c.primary)) once = c.el;
  }
  return always || once ? { always, once, data: !!state, state } : null;
}

// The chat copy of muse's task-wide web-access card ("always ask" network default) takes the text rules its panel copy
// takes, as 1.4.0 did on both. Only when data.ts read it 'clean' as one tool.web_fetch approval, it has no menu, and every
// button is marked: exactly one allow_once of all web access for the task, no scope, and the rest deny. buttons are the
// card's buttons as OptionKinded, kind '' when unmarked
export function takesTextRules({ state, policy, menu, buttons }: { state: string; policy?: string; menu?: boolean | null; buttons: OptionKinded[] }): boolean {
  if (state !== 'clean' || policy !== 'tool.web_fetch' || menu || !buttons.length) return false;
  const grants = buttons.filter((b) => b.kind === 'allow_once' && b.labelKind === 'allow_all_web_access_for_this_task' && !b.scope);
  return grants.length === 1 && buttons.every((b) => grants.includes(b) || optionRole(b) === 'deny');
}

/** 按钮选择策略：prefer* 是偏好（可回退另一档），requireOnce 是授权上限（astra P0-2），只许已确认的 once。 */
export type ButtonStrategy = 'preferAlways' | 'preferOnce' | 'requireOnce';

// The button to click for the setting. requireOnce（用户「仅此一次」）永不回退 always：无 once 返回 null。
// preferOnce 保留上游语义：读过数据后不回退文案 always，无数据时可回退。
export function clickTarget(buttons: PickedButtons | null, strategy: ButtonStrategy | boolean): HTMLElement | null {
  if (!buttons) return null;
  const mode: ButtonStrategy = strategy === true ? 'preferAlways' : strategy === false ? 'preferOnce' : strategy;
  if (mode === 'requireOnce') return buttons.once;
  if (mode === 'preferAlways') return buttons.always || buttons.once;
  return buttons.once || (buttons.data ? null : buttons.always);
}

// Right before a click, the pick made on fresh attributes must match the earlier one: same card state and the target
// still in the same role
export function samePick(before: PickedButtons, after: PickedButtons | null, target: HTMLElement | null): boolean {
  if (!after || after.state !== before.state) return false;
  const role = (b: PickedButtons) => (target === b.always ? 'always' : target === b.once ? 'once' : '');
  return !!role(before) && role(before) === role(after);
}

// Decides whether the feature may click a card's allow button without the user (guard.js)。
// "Allow everything" approves website cards, including browser uploads to a site; posts and other actions are public and
// can't be undone, so they need the separate switch. Checkouts and purchases are only approved when the user picks
// "仅此一次". card.purchase is null when data.ts gave no fresh answer for the card: an action card may then be a checkout
// whose wording the text rule misses, so only website cards keep the usual rules
export function canAutoApprove(settings: ApprovalPolicy, card: ApprovalCardInfo, onceOnly: boolean): boolean {
  if (settings.mode === 'off') return false;
  if (onceOnly) return true;
  if (isPurchase(card)) return false;
  if (card.purchase == null && !card.host && !card.site) return false;
  return (settings.mode === 'all' && !!(card.host || card.site || settings.includeActions)) || isTrusted(settings, card);
}

// Combines the fresh answers for a combined-card item and its parent card (true, false, or null for no answer)
export function combinePurchase(answers: (boolean | null)[]): boolean | null {
  if (answers.includes(true)) return true;
  return answers.includes(null) ? null : false;
}
