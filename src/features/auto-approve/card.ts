// Ported from homieyangg/muse-auto-approve (MIT License, Copyright (c) 2026 homieyangg)
// 卡片发现（content.js 的两步：官方标记优先、文本回退兜底）与按钮候选装配。只读不点：
// 全文件没有点击；innerText 按规范换成 textContent（§4.2，行为面只少回流）。

import { CONTEXT_RE, DENY_RE, parseCard, type ApprovalCardInfo } from './labels';
import { pickAllowButtons, takesTextRules, type ButtonCandidate, type PickedButtons } from './decide';
import { freshCardData, readCard, type CardRead, type OptionMark } from './data';

export const MAX_DEPTH = 6;
export const MAX_CONTEXT_TEXT = 1500;
export const BUTTON_SELECTOR = 'button, [role="button"]';
// 連接器動作卡的允許鈕寫的是動作本身（例如傳送），文字認不出來，改認 muse 標的主要動作
export const PRIMARY_SELECTOR = '[data-hatch-approval-primary-action="true"]';
export const SUB_APPROVAL_SELECTOR = '[role="button"][aria-expanded]';
export const MENU_SELECTOR = '[aria-haspopup="menu"]';
export const PREVIEW_SELECTOR = 'button[aria-expanded="false"]';
export const BACKGROUND_SURFACE_SELECTOR = '[data-testid="hatch-inline-approval-card"][data-hatch-background-approval-surface="true"]';
export const CARD_SELECTOR = '[data-testid="hatch-inline-approval-card"]:not([data-hatch-background-approval-surface="true"])';
export const CHAT_CARD_SELECTOR = `${CARD_SELECTOR}[data-hatch-approval-surface="chat"]`;
/** 观察器预筛（§5.3）：卡片、横幅、审批容器；拒绝按钮候选另按按钮文本判。 */
export const PREFILTER_SELECTOR = `${CARD_SELECTOR}, [data-hatch-background-approval-surface="true"], [data-hatch-composer-approval-stack], [data-hatch-approval-card-deck]`;

export const labelOf = (el: Element): string => (el.textContent || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();

export function isClickable(el: Element): boolean {
  const he = el as HTMLElement;
  if ((he as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return false;
  return he.getClientRects().length > 0;
}

// 按钮 -> 标注：readCard 的 options 与「非菜单的 <button>」按 DOM 序对齐（data.ts 的对齐口径）。
function optionMapOf(scope: Element): Map<Element, OptionMark | null> {
  const map = new Map<Element, OptionMark | null>();
  const opts = readCard(scope).options;
  if (opts) [...scope.querySelectorAll('button')].filter((b) => !b.matches(MENU_SELECTOR)).forEach((b, i) => { map.set(b, opts[i] ?? null); });
  return map;
}

// Picks by the card state and option marks the data layer read (A 级现算 / B 级属性); without them by button text
export function findAllowButtons(scope: Element): PickedButtons | null {
  const marks = optionMapOf(scope);
  const candidates: ButtonCandidate[] = [...scope.querySelectorAll(BUTTON_SELECTOR)].filter(isClickable).map((b) => {
    const mark = marks.get(b) ?? null;
    return {
      el: b as HTMLElement,
      text: labelOf(b),
      primary: b.matches(PRIMARY_SELECTOR),
      menu: b.matches(MENU_SELECTOR),
      kind: mark?.kind ?? '',
      labelKind: mark?.labelKind ?? '',
      scope: mark?.scope ?? '',
    };
  });
  return pickAllowButtons(candidates, cardState(scope));
}

// 'clean' or 'anomalous' when the data layer read this card's options, '' otherwise and for a card that takes the text rules
export function cardState(scope: Element): string {
  const read = readCard(scope);
  const state = (scope.closest(CARD_SELECTOR) && read.marks?.found && read.state) || '';
  return state && !takesTextRulesMarked(scope) ? state : '';
}

// A single chat card (not a combined-card item) that takesTextRules sends down the panel copy's text rules
export function takesTextRulesMarked(scope: Element): boolean {
  if (!scope.matches(CHAT_CARD_SELECTOR)) return false;
  const read = readCard(scope);
  const marks = optionMapOf(scope);
  const buttons = [...scope.querySelectorAll(BUTTON_SELECTOR)].map((b) => {
    const mark = marks.get(b) ?? null;
    return { kind: mark?.kind ?? '', labelKind: mark?.labelKind ?? '', scope: mark?.scope ?? '' };
  });
  return takesTextRules({ state: read.state || '', policy: read.marks?.policy || '', menu: !!scope.querySelector(MENU_SELECTOR), buttons });
}

// 從按鈕區往上找第一層有按鈕以外文字的容器（卡片本體），只用它判斷是不是外聯審批，不再往外爬
export function approvalBody(node: Element): HTMLElement | null {
  let cur: Element | null = node;
  for (let i = 0; cur && i < MAX_DEPTH; i++, cur = cur.parentElement) {
    let text = labelOf(cur);
    for (const b of cur.querySelectorAll(BUTTON_SELECTOR)) text = text.replace(labelOf(b), '');
    text = text.trim();
    if (!text) continue;
    return text.length <= MAX_CONTEXT_TEXT && CONTEXT_RE.test(text) ? (cur as HTMLElement) : null;
  }
  return null;
}

export function hasDeny(scope: Element): boolean {
  return [...scope.querySelectorAll(BUTTON_SELECTOR)].some((b) => DENY_RE.test(labelOf(b)) && isClickable(b));
}

// 批次卡每項的標題放在 span[title]，文字和 span 之間沒有空白，例如「在GmailSend email」
export function subHeading(item: Element): string {
  const head = item.querySelector('span[title]');
  return head ? [...head.childNodes].map((n) => n.textContent).join(' ') : '';
}

/** scan 装配的按钮组（content.js 的 buttons 值）：always/once 可为 null，body 是解析文本用的卡体。 */
export interface CardButtons extends PickedButtons {
  menu: Element | null;
  body: HTMLElement;
  heading: string;
  surface: string;
  approvalId: string;
  muse: boolean;
  textRules: boolean;
}

// muse 會把審批卡標成 hatch-inline-approval-card，優先用標記認卡片；同時多項批准會併成一張，裡面每項各有按鈕，拆開逐項處理。
// 沒有標記的才走舊判斷：從拒絕鈕往上找最近一層有允許鈕的容器，再看卡片文字像不像存取網站
export function approvalCards(denyFallback = true): Map<HTMLElement, CardButtons> {
  const cards = new Map<HTMLElement, CardButtons>();
  for (const card of document.querySelectorAll(CARD_SELECTOR)) {
    const items = [...card.querySelectorAll(SUB_APPROVAL_SELECTOR)].filter((item) => item.querySelector(PRIMARY_SELECTOR));
    const scopes: [Element, string][] = items.length ? items.map((item) => [item, subHeading(item)]) : [[card, '']];
    for (const [node, heading] of scopes) {
      // 標了審批 ID 就確定是審批，不必再靠拒絕鈕的文字判斷
      const found = (node.hasAttribute('data-mcb-aa-approval-id') || hasDeny(node)) && findAllowButtons(node);
      // A card whose options were read but offer nothing that may be clicked is still listed as waiting
      const state = cardState(node);
      const buttons = found || (state && { always: null, once: null, data: true, state });
      if (!buttons) continue;
      cards.set(node as HTMLElement, {
        ...(buttons as PickedButtons),
        menu: node.querySelector(MENU_SELECTOR),
        body: card as HTMLElement,
        heading,
        surface: card.getAttribute('data-hatch-approval-surface') || '',
        approvalId: readCard(node).marks?.approvalId || '',
        muse: true,
        textRules: takesTextRulesMarked(node),
      });
    }
  }
  if (denyFallback) {
    for (const deny of document.querySelectorAll(BUTTON_SELECTOR)) {
      if (deny.closest(CARD_SELECTOR) || !DENY_RE.test(labelOf(deny)) || !isClickable(deny)) continue;
      let node: Element | null = deny.parentElement;
      for (let i = 0; node && i < MAX_DEPTH; i++, node = node.parentElement) {
        const buttons = findAllowButtons(node);
        if (!buttons) continue;
        const body = !cards.has(node as HTMLElement) && approvalBody(node);
        if (body) cards.set(node as HTMLElement, { ...(buttons as PickedButtons), menu: null, body, heading: '', surface: '', approvalId: '', muse: false, textRules: false });
        break;
      }
    }
  }
  return cards;
}

/** 观察器预筛（§5.3）：命中卡片 / 横幅 / 容器 / 拒绝按钮候选；自生节点直接忽略。denyHint 才值得跑文本回退。 */
export function prefilterHit(nodes: Iterable<Node>): { cards: boolean; denyHint: boolean } {
  let cards = false, denyHint = false;
  for (const n of nodes) {
    if (n.nodeType !== 1) continue;
    const el = n as Element;
    if (el.closest('[data-mcb-gen], #mcb-root, #mcb-bg-layer')) continue;
    if (!cards && (el.matches(`${PREFILTER_SELECTOR}, ${SUB_APPROVAL_SELECTOR}`) || !!el.querySelector(PREFILTER_SELECTOR))) cards = true;
    if (!denyHint) {
      const cands = el.matches(BUTTON_SELECTOR) ? [el] : [...el.querySelectorAll(BUTTON_SELECTOR)].slice(0, 12);
      denyHint = cands.some((b) => DENY_RE.test(labelOf(b)));
    }
    if (cards && denyHint) break;
  }
  return { cards, denyHint };
}

// 由卡节点 + 按钮组装决策输入（content.js cardOf）：购买取新鮮数据答案；无数据为 null（非网站卡不放行）。
// approvalId / policy / site / host 走 readCard（A 级现算、B 级桥属性），与上游「从桥标注属性读」一致。
export function cardOf(node: HTMLElement, buttons: CardButtons): ApprovalCardInfo {
  const answerOf = (r: { marks: { purchase: boolean | null } | null } | null | undefined): boolean | null => r?.marks?.purchase ?? null;
  // 上游 purchaseState：body 同节点只取一份答案；桥未应答的份按 null 进 combinePurchase
  const fresh = buttons.muse ? freshCardData(node) : null;
  const freshBody = buttons.muse ? freshCardData(buttons.body) : null;
  // 上游 purchaseState：body 同节点只取一份答案，body 是别的节点（合并卡）才并两份
  const answers = buttons.muse ? [answerOf(fresh), ...(buttons.body !== node ? [answerOf(freshBody)] : [])] : [];
  const purchase: boolean | null = buttons.muse ? (answers.includes(true) ? true : answers.includes(null) ? null : false) : null;
  // 新鲜答案没拿到时退回最后一次读（上游退回桥留下的旧属性）
  const read: CardRead = fresh ?? (buttons.muse ? readCard(node) : { marks: null, state: '', missing: true, fresh: false, options: null });
  const m = read.marks;
  return {
    ...parseCard(labelOf(buttons.body), buttons.heading, m?.policy || '', m?.site || ''),
    purchase,
    approvalId: m?.approvalId || '',
    approvalPolicy: m?.policy || '',
    approvalHost: m?.host || '',
  };
}

// 面板预览行的卡片（content.js reviewPreviews 的读取段）：标题/来源在预览行文本里。
export function previewCardOf(preview: Element): ApprovalCardInfo {
  const policy = preview.getAttribute('data-mcb-aa-policy') || '';
  return {
    ...parseCard(labelOf(preview), '', policy, preview.getAttribute('data-mcb-aa-site') || ''),
    approvalId: preview.getAttribute('data-mcb-aa-approval-id') || '',
    approvalPolicy: policy,
    approvalHost: preview.getAttribute('data-mcb-aa-host') || '',
  };
}
