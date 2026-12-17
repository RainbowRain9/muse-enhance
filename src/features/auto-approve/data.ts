// Ported from homieyangg/muse-auto-approve (MIT License, Copyright (c) 2026 homieyangg)
// 审批数据读取（设计稿 §5.2，bridge.js 的移植）。三种数据级别：
// A 直接读取——当前环境能在 DOM 节点看到 __reactFiber$，直接算（本模块的纯函数）；
// B 桥接——MAIN world 小桥（扩展 ext/bridge.ts；油猴版待 R3）把同一套结果写成 data-mcb-aa-*，
//   这里读属性，点击前经 mcb:aa-mark 同步应答复核（token 回填）；
// C 无数据——按上游的无数据路径（文案规则），本模块一律返回「无」。
// 本模块只读不点（全文件禁止触发按钮点击；AA3 起 check-ext 按文件名断言）。上游的 setTimeout/Interval
// 调度不在移植范围——桥的调度归 MAIN world 入口（observer + rAF），油猴 A 级每次现算。

// 与上游的对应：data-maa-* → data-mcb-aa-*（本仓库命名空间），maa-mark → mcb:aa-mark。
export const MARK_EVENT = 'mcb:aa-mark';
export const MARK_REQUEST_ATTR = 'data-mcb-aa-mark-request';
export const MARKED_ATTR = 'data-mcb-aa-marked';
/** MAIN world 桥装好后写上的级别标记（B 级探测依据）。 */
export const BRIDGE_ATTR = 'data-mcb-aa-bridge';
/** 全部待审审批 ID（空格分隔）挂在 documentElement 上。 */
export const PENDING_ATTR = 'data-mcb-aa-pending';
const CARD_SELECTOR = '[data-testid="hatch-inline-approval-card"]';
// Only chat-surface cards are read from approval data; the approvals panel and its "more allow options" menu keep main's
// text rules
const CHAT_CARD_SELECTOR = `${CARD_SELECTOR}[data-hatch-approval-surface="chat"]`;
const BACKGROUND_SELECTOR = '[data-hatch-background-approval-surface="true"]';
const ITEM_SELECTOR = `${CARD_SELECTOR}, [aria-expanded]`;
const MENU_SELECTOR = '[aria-haspopup="menu"]';
const OPTION_ATTRS = { kind: 'data-mcb-aa-option-kind', labelKind: 'data-mcb-aa-label-kind', scope: 'data-mcb-aa-scope' } as const;
const STATE_ATTR = 'data-mcb-aa-state';
const DATA_PATH_ATTR = 'data-mcb-aa-data-path';
const MAX_UP = 12;
const MAX_FIBERS = 50000;
const KEY_UP = 24;
// Matched against key names, not a fixed list, so checkout kinds muse adds later are still caught
const PURCHASE_KEY_RE = /checkout|purchase|payment/i;
// The decision key seen on the chat layout's button components a few fibers above each <button>:
// `<approvalId>-cta-<index>-<kind>`. Searched upward, never at a fixed depth
const DECISION_KEY_RE = /^(.+)-cta-(\d+)-([a-z_]+)$/;
const DECISION_KEY_HINT = /-cta-/;

export interface ReactFiber {
  key?: string | null;
  return?: ReactFiber | null;
  sibling?: ReactFiber | null;
  child?: ReactFiber | null;
  alternate?: ReactFiber | null;
  stateNode?: { current?: ReactFiber | null } | null;
  memoizedProps?: unknown;
}
/** muse 审批记录（只声明读到的字段，其余透传；键名见设计稿 §3）。 */
export interface ApprovalRecord {
  approvalId?: unknown;
  policySubject?: unknown;
  host?: unknown;
  payloadPreview?: unknown;
  decidedAtMs?: unknown;
  decisionOptions?: unknown;
  serverPresentation?: unknown;
  [key: string]: unknown;
}
export interface CardMarks { approvalId: string; policy: string; site: string; host: string; purchase: boolean; found: boolean }
export interface OptionMark { kind: string; labelKind: string; scope: string }
export interface OptionRead { state: string; missing: boolean; marks: (OptionMark | null)[] | null }

const isApproval = (v: unknown): v is ApprovalRecord => !!v && typeof v === 'object' && typeof (v as ApprovalRecord).approvalId === 'string';

// 批次卡每一項和預覽列是單筆，整張卡是陣列
function approvalsInProps(fiber: ReactFiber | null | undefined): ApprovalRecord[] | null {
  const props = fiber?.memoizedProps as unknown;
  if (!props || typeof props !== 'object') return null;
  for (const v of Object.values(props as Record<string, unknown>)) {
    if (isApproval(v)) return [v];
    if (Array.isArray(v) && v.length && v.every(isApproval)) return v;
  }
  return null;
}

const newWalk = () => ({ memo: new Map<ReactFiber, ReactFiber | null>(), steps: 0 });
export { newWalk };
export type FiberWalk = ReturnType<typeof newWalk>;

// The DOM node may point at the fiber from the previous render. A fiber is current when it is the current root, or
// when it (or its alternate) sits among the children of its parent's current version, as React's
// findCurrentFiberUsingSlowPath does. Returns null when that can't be established (broken tree or step cap reached)
export function currentOf(fiber: ReactFiber | null | undefined, walk: FiberWalk): ReactFiber | null {
  if (!fiber) return null;
  const memoed = walk.memo.get(fiber);
  if (memoed !== undefined || walk.memo.has(fiber)) return memoed!;
  let found: ReactFiber | null = null;
  if (!fiber.return) {
    const root = (fiber.stateNode as { current?: ReactFiber } | null)?.current;
    if (root && (root === fiber || root === fiber.alternate)) found = root;
  } else {
    const parent = currentOf(fiber.return, walk);
    for (let c = parent?.child; c; c = c.sibling) {
      if (++walk.steps > MAX_FIBERS) break;
      if (c === fiber || c === fiber.alternate) {
        found = c;
        break;
      }
    }
  }
  walk.memo.set(fiber, found);
  return found;
}

// 往上找第一個 props 帶審批資料的元件，只讀確認是 current 的 fiber；null 表示 current 树立不起来
export function approvalsOfFiber(start: ReactFiber | null | undefined, walk: FiberWalk = newWalk()): ApprovalRecord[] | null {
  let f = currentOf(start, walk);
  if (!f) return null;
  for (let i = 0; i < MAX_UP; i++) {
    const approvals = approvalsInProps(f);
    if (approvals) return approvals;
    if (!f.return) return [];
    f = currentOf(f.return, walk);
    if (!f) return null;
  }
  return [];
}

// Every data-mcb-aa-* value for a node comes from this one walk; null means unknown
export const marksFor = (el: Element | null | undefined, walk: FiberWalk = newWalk()): CardMarks | null => marksOf(approvalsOfFiber(el ? fiberOf(el) : null, walk));

export function marksOf(approvals: ApprovalRecord[] | null): CardMarks | null {
  if (!approvals) return null;
  const one = approvals.length === 1 ? approvals[0] : null;
  return {
    approvalId: (one?.approvalId as string) || '',
    policy: (one?.policySubject as string) || '',
    site: one ? destinationOf(one) : '',
    host: typeof one?.host === 'string' ? one.host : '',
    purchase: approvals.some(isPurchaseApproval),
    found: approvals.length > 0,
  };
}

// Upload approvals carry the target in payloadPreview, e.g. "Destination: https://tmpfiles.org"
export function destinationOf(approval: ApprovalRecord): string {
  const m = String(approval.payloadPreview ?? '').match(/^Destination:\s*(\S+)/m);
  if (!m) return '';
  try {
    return new URL(m[1]).hostname;
  } catch {
    return '';
  }
}

const hasValue = (v: unknown): boolean => v !== null && v !== undefined && v !== false && v !== '' && !(Array.isArray(v) && !v.length);

// Decided from muse's structured approval data so it works whatever language the card title is in
export function isPurchaseApproval(approval: unknown): boolean {
  if (!approval || typeof approval !== 'object') return false;
  const a = approval as ApprovalRecord;
  if (Object.keys(a).some((k) => PURCHASE_KEY_RE.test(k) && hasValue(a[k]))) return true;
  const p = a.serverPresentation as { payloadType?: unknown; paymentProvider?: unknown; purchasePreapproval?: unknown } | undefined;
  if (!p || typeof p !== 'object') return false;
  return PURCHASE_KEY_RE.test(String(p.payloadType ?? '')) || p.paymentProvider != null || p.purchasePreapproval != null;
}

// 两处 decisionOptions（设计稿 §3 ⏳ 字段核对项）：server 是选项标注的唯一来源（上游如此），
// top 只作读取暴露供核对，不参与判定、不新增上游没有的否决。
export function decisionOptionsOf(approval: ApprovalRecord | null | undefined): { server: unknown[] | null; top: unknown[] | null } {
  const server = (approval?.serverPresentation as { decisionOptions?: unknown } | undefined)?.decisionOptions;
  return { server: Array.isArray(server) ? server : null, top: Array.isArray(approval?.decisionOptions) ? (approval!.decisionOptions as unknown[]) : null };
}
const hasData = (approval: ApprovalRecord | null | undefined): boolean => decisionOptionsOf(approval).server !== null;

// undefined: the fiber is not current; null: no cta key below the approval component within KEY_UP fibers
export function decisionKeyOf(start: ReactFiber | null | undefined, walk: FiberWalk): string | null | undefined {
  let f = currentOf(start, walk);
  if (!f) return undefined;
  for (let i = 0; i < KEY_UP; i++) {
    if (typeof f.key === 'string' && DECISION_KEY_HINT.test(f.key)) return f.key;
    if (approvalsInProps(f) || !f.return) return null;
    f = currentOf(f.return, walk);
    if (!f) return undefined;
  }
  return null;
}

// A value that is not a string (an object scope, say) is unknown, never "no scope": it must not pass the whitelist as empty
const optionText = (v: unknown): string => (v == null || v === '' ? '' : typeof v === 'string' ? v : '?');
const markOf = (option: { kind?: unknown; label?: { kind?: unknown; scope?: unknown } }): OptionMark => ({ kind: optionText(option.kind), labelKind: optionText(option.label?.kind), scope: optionText(option.label?.scope) });

// The mark of decisionOptions[i] in one approval's data for a parsed cta key, or null when the kind does not match
function keyMark(approval: ApprovalRecord | null, m: RegExpMatchArray): OptionMark | null {
  const option = decisionOptionsOf(approval).server?.[Number(m[2])] as { kind?: unknown; label?: unknown } | undefined;
  return option && typeof option.kind === 'string' && option.kind === m[3] ? markOf(option as { kind: string; label?: { kind?: unknown; scope?: unknown } }) : null;
}

const sameMarks = (marks: (OptionMark | null)[]): boolean => marks.every((mark) => JSON.stringify(mark) === JSON.stringify(marks[0]));

export interface OptionSourceButton { fiber: ReactFiber | null | undefined }

// Reads one approval's buttons in a single pass into { state, missing, marks }. Sources are the card's approval, every
// button's nearest approval and the pending list's entry for the same id; only the ones with data count, and every button
// is checked against all of them, so a veto from any source ([] or a different option) applies to the whole card.
// '': no source has data, or every button reads without a cta key (not the chat layout): main's text rules. 'clean':
// card-side data exists, at least one button is keyed, and every keyed button carries this approval's key and maps to the
// same option in every source. 'anomalous': anything else; nothing later in the pass resets it. Every keyed button the
// sources agree on is marked; keyless buttons never are. content clicks only a confirmed once on an anomalous card
export function optionMarks(approval: ApprovalRecord | null, buttons: OptionSourceButton[], walk: FiberWalk = newWalk(), pendingById: (id: string) => ApprovalRecord | null = () => null): OptionRead {
  const id = approval?.approvalId as string | undefined;
  const none: OptionRead = { state: '', missing: true, marks: buttons.map(() => null) };
  const reads = buttons.map(({ fiber }) => {
    const key = decisionKeyOf(fiber, walk);
    return { key, own: key === undefined ? null : approvalsOfFiber(fiber, walk) };
  });
  if (reads.every((r) => r.key === null)) return none;
  const cached = pendingById(id as string);
  const cardSide = [...new Set([approval, ...reads.flatMap((r) => r.own || [])])].filter((a) => a?.approvalId === id && hasData(a));
  const sources = [...cardSide, ...(cached && hasData(cached) ? [cached] : [])];
  if (!sources.length) return none;
  let anomalous = !cardSide.length, keyed = 0;
  const marks = reads.map(({ key, own }) => {
    const m = typeof key === 'string' ? key.match(DECISION_KEY_RE) : null;
    if (!own || own.some((a) => a.approvalId !== id) || (m && m[1] !== id)) {
      anomalous = true;
      return null;
    }
    if (key === null) return null;
    const found = m && own.length === 1 ? sources.map((a) => keyMark(a, m)) : [null];
    if (!found[0] || !sameMarks(found)) {
      anomalous = true;
      return null;
    }
    keyed++;
    return found[0];
  });
  if (!keyed) anomalous = true;
  return { state: anomalous ? 'anomalous' : 'clean', missing: anomalous, marks };
}

// ---- 差量标注（MAIN world 桥的写面）：只在值变化时写，稳态重标注 0 次属性变更 ----

function setAttr(el: Element, name: string, value: string | false | null | undefined): void {
  // 差量写：值不变不 set；属性本就不在也不 remove（稳态重标注 0 次属性变更）
  if (!value) {
    if (el.hasAttribute(name)) el.removeAttribute(name);
  } else if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}

function writeOption(button: Element, mark: OptionMark | null): void {
  for (const [field, name] of Object.entries(OPTION_ATTRS) as [keyof OptionMark, string][]) setAttr(button, name, mark?.[field]);
}

// 油猴沙箱（Chrome isolated world）看不到页面对象上的 __reactFiber$ 扩展属性，但 canReadFibers 探测到的页面
// 实际有 fiber（否则 A 级退化为 C 级：动作卡 purchase 恒为 null，信任按钮永远不生效）。经 unsafeWindow 按
// XPath 找回同一 DOM 节点的页面世界包装；成功后按沙箱节点缓存（节点身份不变，移动/重绘后仍指向同一页面节点）。
const fiberKeyOf = (el: Element): string | undefined => Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
const xpathOf = (el: Element): string => {
  const parts: string[] = [];
  for (let cur: Element | null = el; cur; cur = cur.parentElement) {
    let i = 1;
    for (let sib = cur.previousElementSibling; sib; sib = sib.previousElementSibling) if (sib.tagName === cur.tagName) i++;
    parts.push(`${cur.tagName.toLowerCase()}[${i}]`);
  }
  return `/${parts.join('/')}`;
};
const pageEls = new WeakMap<Element, Element>();
const pageWindow = (): Window | null => {
  try {
    const uw = (globalThis as { unsafeWindow?: Window }).unsafeWindow;
    return uw && uw !== window && uw.document ? uw : null;
  } catch {
    return null;
  }
};
function pageElement(el: Element): Element | null {
  const cached = pageEls.get(el);
  if (cached) return cached;
  try {
    const uw = pageWindow();
    if (!uw || !el.isConnected) return null;
    const node = uw.document.evaluate(xpathOf(el), uw.document, null, 1, null).singleNodeValue;
    if (node?.nodeType === 1) {
      pageEls.set(el, node as Element);
      return node as Element;
    }
  } catch { /* fall through to null */ }
  return null;
}
export const fiberOf = (el: Element): ReactFiber | null => {
  const key = fiberKeyOf(el);
  if (key) return (el as unknown as Record<string, ReactFiber>)[key];
  const page = pageElement(el);
  const pageKey = page ? fiberKeyOf(page) : undefined;
  return pageKey ? (page as unknown as Record<string, ReactFiber>)[pageKey] : null;
};

function onChatCard(el: Element): boolean {
  return !!el.closest(CHAT_CARD_SELECTOR) && !el.closest(BACKGROUND_SELECTOR);
}

// 与 markOptions 同一判定（读算分离的读面）：其他表面无 state；多项合并卡把按钮留给子项。
export function readOptions(el: Element, approvals: ApprovalRecord[] | null, walk: FiberWalk, pendingById: (id: string) => ApprovalRecord | null): OptionRead {
  const buttons = [...el.querySelectorAll('button')].filter((b) => !b.matches(MENU_SELECTOR));
  let result: OptionRead;
  if (!onChatCard(el)) result = { state: '', missing: false, marks: buttons.map(() => null) };
  else if (approvals && approvals.length > 1) result = { state: '', missing: approvals.some((a) => !hasData(a)), marks: null };
  else if (approvals && approvals.length === 1) result = optionMarks(approvals[0], buttons.map((b) => ({ fiber: fiberOf(b) })), walk, pendingById);
  else {
    // [] 是没有审批数据的卡；null 是 current 树立不起来，除非节点根本没有 React fiber
    result = { state: '', missing: !!approvals || !fiberOf(el), marks: buttons.map(() => null) };
  }
  return result;
}

// Marks the decision buttons of a chat-surface card or combined-card item from the same walk as the item itself.
export function markOptions(el: Element, approvals: ApprovalRecord[] | null, walk: FiberWalk, pendingById: (id: string) => ApprovalRecord | null): void {
  const buttons = [...el.querySelectorAll('button')].filter((b) => !b.matches(MENU_SELECTOR));
  const result = readOptions(el, approvals, walk, pendingById);
  if (result.marks) buttons.forEach((b, i) => { writeOption(b, result.marks![i]); });
  setAttr(el, STATE_ATTR, result.state);
  setAttr(el, DATA_PATH_ATTR, result.missing ? 'missing' : '');
}

// Unknown removes every attribute. Returns whether the node got a verified answer from approval data
export function markItem(el: Element, walk: FiberWalk = newWalk(), pendingById: (id: string) => ApprovalRecord | null = () => null): boolean {
  let approvals: ApprovalRecord[] | null = null, marks: CardMarks | null = null;
  try {
    approvals = approvalsOfFiber(fiberOf(el), walk);
    marks = marksOf(approvals);
  } catch (err) {
    approvals = null;
    console.warn('[Muse 美化][approval] bridge read failed', err);
  }
  setAttr(el, 'data-mcb-aa-approval-id', marks?.approvalId);
  setAttr(el, 'data-mcb-aa-policy', marks?.policy);
  setAttr(el, 'data-mcb-aa-site', marks?.site);
  setAttr(el, 'data-mcb-aa-host', marks?.host);
  setAttr(el, 'data-mcb-aa-purchase', marks?.purchase ? '1' : '');
  try {
    markOptions(el, approvals, walk, pendingById);
  } catch (err) {
    console.warn('[Muse 美化][approval] bridge option read failed', err);
    // A failed read may have hidden data, so a chat card must not fall back to main's text rules
    for (const b of el.querySelectorAll('button')) writeOption(b, null);
    const chat = onChatCard(el);
    setAttr(el, STATE_ATTR, chat ? 'anomalous' : '');
    setAttr(el, DATA_PATH_ATTR, chat ? 'missing' : '');
  }
  return !!marks?.found;
}

export function markItems(root: Document = document): void {
  const walk = newWalk();
  const pendingById = pendingLookup();
  for (const el of root.querySelectorAll(ITEM_SELECTOR)) {
    if (!el.matches(CARD_SELECTOR) && !el.closest(`section, ${CARD_SELECTOR}`)) continue;
    markItem(el, walk, pendingById);
  }
}

// muse 用 react-query，從最上層的 Provider 拿到 QueryClient，物件不會換，找到一次就好
export function findQueryClient(): { getQueryCache: () => { getAll: () => { state?: { data?: unknown } }[] } } | null {
  const start = fiberOf(document.querySelector('[data-testid]') || document.body);
  if (!start) return null;
  let root = start;
  while (root.return) root = root.return;
  const stack = [root];
  for (let n = 0; stack.length && n < MAX_FIBERS; n++) {
    const f = stack.pop()!;
    const value = (f.memoizedProps as { value?: unknown } | undefined)?.value as { getQueryCache?: unknown } | undefined;
    if (value && typeof value.getQueryCache === 'function') return value as { getQueryCache: () => { getAll: () => { state?: { data?: unknown } }[] } };
    if (f.sibling) stack.push(f.sibling);
    if (f.child) stack.push(f.child);
  }
  return null;
}

// 全部待審（包含別的聊天室、排程）在審批查詢的 data.pending，用來判斷有沒有畫面上看不到的審批
export function findPending(): ApprovalRecord[] | null {
  queryClient = queryClient || findQueryClient();
  const query = queryClient?.getQueryCache().getAll().find((q) => {
    const d = q.state?.data as { pending?: unknown; recent?: unknown } | undefined;
    return Array.isArray(d?.pending) && Array.isArray(d?.recent);
  });
  const d = query?.state?.data as { pending?: ApprovalRecord[] } | undefined;
  return d ? d.pending ?? null : null;
}
let queryClient: ReturnType<typeof findQueryClient> = null;

const pendingLookup = (): ((id: string) => ApprovalRecord | null) => {
  const pending = findPending() || [];
  return (id) => pending.find((a) => isApproval(a) && a.approvalId === id && !a.decidedAtMs) || null;
};

export function markPending(): void {
  const pending = findPending();
  const ids = pending ? pending.filter((a) => isApproval(a) && !a.decidedAtMs).map((a) => a.approvalId as string).join(' ') : '';
  if (pending) document.documentElement.setAttribute(PENDING_ATTR, ids);
  else document.documentElement.removeAttribute(PENDING_ATTR);
}

// content 在点击前请求一次现标。监听器在 dispatchEvent 内同步跑完，答案在 dispatch 返回时就在属性上；
// 回填它的 token 证明这一次真的为此节点读了审批数据。
export function onMarkRequest(e: Event): void {
  const el = e.target;
  if (!(el instanceof Element)) return;
  el.removeAttribute(MARKED_ATTR);
  try {
    if (markItem(el)) el.setAttribute(MARKED_ATTR, el.getAttribute(MARK_REQUEST_ATTR) || '');
  } catch (err) {
    console.warn('[Muse 美化][approval] bridge mark failed', err);
  }
}

// ---- 能力探测（A → B → C，首次探测后缓存；AA6 的状态行显示它） ----

export type ApprovalDataLevel = 'A' | 'B' | 'C';
let cachedLevel: ApprovalDataLevel | null = null;
let forcedLevel: ApprovalDataLevel | null = null;
export const resetApprovalDataLevel = (): void => {
  cachedLevel = null;
  forcedLevel = null;
};
/** 测试与状态行覆盖用：强制按某一级别读取（不改变探测缓存）。 */
export const forceApprovalDataLevel = (level: ApprovalDataLevel | null): void => {
  forcedLevel = level;
};

/** A 级探测：页面上 React 管理的节点能否在当前执行环境看到 fiber 键。 */
export function canReadFibers(doc: Document = document): boolean {
  const nodes = doc.querySelectorAll('[data-testid], main div, body div');
  let checked = 0, pageProbes = 0;
  for (const n of nodes) {
    if (fiberKeyOf(n)) return true;
    // 沙箱不可见时最多映射前 4 个节点，避免 hydration 前每帧 60 次 XPath 探测
    if (pageProbes < 4 && pageWindow()) {
      const page = pageElement(n);
      if (page && fiberKeyOf(page)) return true;
      pageProbes++;
    }
    if (++checked >= 60) break;
  }
  return false;
}

export function approvalDataLevel(): ApprovalDataLevel {
  if (forcedLevel) return forcedLevel;
  if (cachedLevel === 'A' || cachedLevel === 'B') return cachedLevel;
  const level = canReadFibers() ? 'A' : document.documentElement.hasAttribute(BRIDGE_ATTR) ? 'B' : 'C';
  // C 不缓存：插件在 document-start 首次扫描时页面还没 hydration（无 fiber），若把早期 C 钉死，
  // 动作卡的 purchase 永远 null，信任按钮就再也不会触发点击；A / B 之后固定缓存。
  if (level !== 'C') cachedLevel = level;
  return level;
}

// ---- 级别感知的读面（AA3 的 card/click 只用这一组） ----

export interface CardRead { marks: CardMarks | null; state: string; missing: boolean; fresh: boolean; options: (OptionMark | null)[] | null }

/** 读一张卡：A 级现算（天然是最新值），B 级读桥写的属性，C 级全无。 */
export function readCard(el: Element): CardRead {
  const level = approvalDataLevel();
  if (level === 'C') return { marks: null, state: '', missing: true, fresh: false, options: null };
  if (level === 'A') {
    const walk = newWalk();
    let approvals: ApprovalRecord[] | null = null;
    try {
      approvals = approvalsOfFiber(fiberOf(el), walk);
    } catch {
      approvals = null;
    }
    const marks = marksOf(approvals);
    const read = readOptions(el, approvals, walk, pendingLookup());
    return { marks, state: read.state, missing: read.missing, fresh: !!marks?.found, options: read.marks };
  }
  const buttons = [...el.querySelectorAll('button')].filter((b) => !b.matches(MENU_SELECTOR));
  const fresh = !!el.getAttribute(MARKED_ATTR) && el.getAttribute(MARKED_ATTR) === el.getAttribute(MARK_REQUEST_ATTR);
  return {
    marks: el.hasAttribute('data-mcb-aa-approval-id') || el.hasAttribute(STATE_ATTR)
      ? {
          approvalId: el.getAttribute('data-mcb-aa-approval-id') || '',
          policy: el.getAttribute('data-mcb-aa-policy') || '',
          site: el.getAttribute('data-mcb-aa-site') || '',
          host: el.getAttribute('data-mcb-aa-host') || '',
          purchase: el.getAttribute('data-mcb-aa-purchase') === '1',
          found: el.hasAttribute('data-mcb-aa-approval-id'),
        }
      : null,
    state: el.getAttribute(STATE_ATTR) || '',
    missing: el.getAttribute(DATA_PATH_ATTR) === 'missing',
    fresh,
    options: buttons.map((b) => (b.hasAttribute(OPTION_ATTRS.kind) ? { kind: b.getAttribute(OPTION_ATTRS.kind) || '', labelKind: b.getAttribute(OPTION_ATTRS.labelKind) || '', scope: b.getAttribute(OPTION_ATTRS.scope) || '' } : null)),
  };
}

/** 点击前复核用：让节点拿到一次「刚读过审批数据」的答案。A 级现算恒新；B 级同步请求桥重标并校验 token。 */
export function freshMark(el: Element): boolean {
  if (approvalDataLevel() !== 'B') return readCard(el).fresh;
  el.setAttribute(MARK_REQUEST_ATTR, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  el.dispatchEvent(new CustomEvent(MARK_EVENT, { bubbles: true }));
  return el.getAttribute(MARKED_ATTR) === el.getAttribute(MARK_REQUEST_ATTR);
}

/** 点击路径的新鲜读取（上游 freshPurchase / cardOf 的属性读取的级别感知版）：A 级现算即新；B 级要求桥应答；C 级或桥未应答为 null。 */
export function freshCardData(el: Element): CardRead | null {
  if (approvalDataLevel() === 'C') return null;
  if (approvalDataLevel() === 'A') return readCard(el);
  return freshMark(el) ? readCard(el) : null;
}

/** 待审列表是否可读（A：查得到查询；B：桥在）。供 AA5 的后台审批判断「拿不到数据」的形态。 */
export const pendingDataAvailable = (): boolean => (approvalDataLevel() === 'A' ? !!findPending() : approvalDataLevel() === 'B');

/** 画面外待审列表（A：react-query；B：桥写的属性；C：无）。 */
export function pendingIds(): string[] {
  if (approvalDataLevel() === 'A') {
    const pending = findPending();
    return pending ? pending.filter((a) => isApproval(a) && !a.decidedAtMs).map((a) => a.approvalId as string) : [];
  }
  const attr = document.documentElement.getAttribute(PENDING_ATTR);
  return attr ? attr.split(' ').filter((s) => s) : [];
}
