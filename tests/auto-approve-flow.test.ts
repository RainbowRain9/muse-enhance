// 自动审批 AA3：扫描 → 决策 → 点击流程（happy-dom + 手造 fiber，AA2 同款 fixture）。
// 覆盖：mode off 零点击、信任放行、mutation 风暴同审批至多一点、复核不过不点、
// 购买 / 无数据非网站卡不放行、文本回退卡、冷却、dispose 零残留、流式批次零扫描调度。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sanitizeApprovalRules, type ApprovalRules } from '../src/config/approval-rules';
import { applyMutationBatch, approvalPlugin, scanNow } from '../src/features/auto-approve';
import { approvalCards, type CardButtons } from '../src/features/auto-approve/card';
import { stillAllowed, type ScanCtx } from '../src/features/auto-approve/click';
import { cardOf } from '../src/features/auto-approve/card';
import { cardKey } from '../src/features/auto-approve/labels';
import type { ReactFiber } from '../src/features/auto-approve/data';
import { resetApprovalDataLevel } from '../src/features/auto-approve/data';
import { APPROVAL_RULES_KEY, saveApprovalRules, loadApprovalRules } from '../src/core/approval-store';
import { ALL_CONFIG_KEYS, sanitizeConfigPatch } from '../src/config/defaults';
import type { MuseConfig } from '../src/types/config';

// Fabricated React trees 的连线助手（上游 purchase.test.js link()）。
function link(parent: ReactFiber, children: ReactFiber[]): void {
  parent.child = children[0] ?? null;
  children.forEach((c, i) => {
    c.return = parent;
    c.sibling = children[i + 1] ?? null;
  });
}

const TASK_WEB = opt('allow_once', 'allow_all_web_access_for_this_task', '允許');
const DENY_OPT = opt('deny', 'deny', '拒絕');
function opt(kind: string, labelKind: string, labelText: string, scope?: string | null | object) {
  return { kind, label: scope === undefined ? { kind: labelKind } : { kind: labelKind, scope }, labelText };
}

const policyOf = (patch: Partial<MuseConfig> = {}): MuseConfig => {
  const base = {
    approvalMode: 'trusted',
    approvalActions: false,
    approvalAlways: true,
    approvalBackground: true,
  } as MuseConfig;
  const merged = { ...base, ...patch };
  return { ...base, ...sanitizeConfigPatch(merged, ALL_CONFIG_KEYS).patch } as MuseConfig;
};

const cfgRef = { current: policyOf() };

/** 一张聊天面单批卡：真实 DOM + cta key fiber（A 级可读）。 */
function grantCard({
  approval,
  keys,
  text = '是否允許Nova存取網路以執行此任務？ 此任務來自測試聊天室。',
  surface = 'chat',
}: {
  approval?: Record<string, unknown>;
  keys?: (string | null)[];
  text?: string;
  surface?: string;
} = {}) {
  const a = approval ?? {
    approvalId: 'appr-1',
    policySubject: 'tool.web_fetch',
    host: 'example.org',
    payloadPreview: '',
    decisionOptions: ['allow_once', 'deny'],
    serverPresentation: { decisionOptions: [TASK_WEB, DENY_OPT] },
  };
  const options = (a.serverPresentation as { decisionOptions?: unknown[] })?.decisionOptions ?? [];
  const card = document.createElement('div');
  card.setAttribute('data-testid', 'hatch-inline-approval-card');
  card.setAttribute('data-hatch-approval-surface', surface);
  if (surface === 'chat') card.setAttribute('data-hatch-single-approval', 'true');
  const p = document.createElement('p');
  p.textContent = text;
  const row = document.createElement('div');
  const buttons = options.map((o, i) => {
    const b = document.createElement('button');
    b.textContent = (o as { labelText: string }).labelText;
    if (i === 0) b.setAttribute('data-hatch-approval-primary-action', 'true');
    row.append(b);
    return b;
  });
  card.append(p, row);
  document.body.append(card);
  // fiber：根 -> comp({approval}) -> host -> row -> button(key) -> span -> leaf
  const container: { current?: ReactFiber } = {};
  const rootF: ReactFiber = { stateNode: container, memoizedProps: {} };
  container.current = rootF;
  const comp: ReactFiber = { memoizedProps: { approval: a } };
  const host: ReactFiber = { memoizedProps: {} };
  const rowF: ReactFiber = { memoizedProps: {} };
  link(rootF, [comp]);
  link(comp, [host]);
  link(host, [rowF]);
  const wrappers = buttons.map((b, i) => {
    const key = keys
      ? keys[i]
      : `${(a as { approvalId: string }).approvalId}-cta-${i}-${options[i] ? (options[i] as { kind: string }).kind : 'deny'}`;
    const button: ReactFiber = key
      ? { key, memoizedProps: { variant: 'primary' } }
      : { memoizedProps: { variant: 'primary' } };
    const span: ReactFiber = { memoizedProps: {} };
    const leaf: ReactFiber = { memoizedProps: { type: 'button' } };
    link(button, [span]);
    link(span, [leaf]);
    (b as unknown as Record<string, unknown>).__reactFiber$test = leaf;
    return button;
  });
  link(rowF, wrappers);
  (card as unknown as Record<string, unknown>).__reactFiber$test = host;
  return { card, row, buttons, approval: a, comp };
}

function beforeHtml() {
  document.body.innerHTML = '';
  document.documentElement.removeAttribute('lang');
  cfgRef.current = policyOf();
}

const pluginCtxOf = () => ({ getConfig: () => ({ ...cfgRef.current }) as MuseConfig, isDark: () => false });

async function flushStore(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe('扫描与点击流程（AA3）', () => {
  beforeEach(beforeHtml);
  afterEach(() => {
    if (approvalPlugin.dispose) approvalPlugin.dispose();
  });

  it('approvalMode off：任意 fixture 零点击（DOM spy）', () => {
    cfgRef.current = policyOf({ approvalMode: 'off' });
    grantCard();
    const spy = vi.spyOn(HTMLElement.prototype, 'click');
    approvalPlugin.init?.(pluginCtxOf());
    applyMutationBatch([
      {
        addedNodes: [...document.body.children],
        removedNodes: [],
        type: 'childList',
        target: document.body,
      } as unknown as MutationRecord,
    ]);
    scanNow();
    scanNow();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('all + 含操作类：信任卡被点一次（允许按钮），拒绝按钮从不被点', async () => {
    cfgRef.current = policyOf({ approvalMode: 'all', approvalActions: true });
    const { buttons } = grantCard();
    const clicked: Element[] = [];
    const orig = HTMLElement.prototype.click;
    HTMLElement.prototype.click = function (this: HTMLElement) {
      clicked.push(this);
      return orig.call(this);
    };
    approvalPlugin.init?.(pluginCtxOf());
    scanNow();
    await flushStore();
    HTMLElement.prototype.click = orig;
    expect(clicked.length).toBe(1);
    expect(clicked[0]).toBe(buttons[0]);
  });

  it('mutation 风暴下同一审批点击次数 ≤ 1（审批 ID 冷却）', async () => {
    cfgRef.current = policyOf({ approvalMode: 'all', approvalActions: true });
    const { card } = grantCard();
    let clicks = 0;
    const orig = HTMLElement.prototype.click;
    HTMLElement.prototype.click = function (this: HTMLElement) {
      clicks++;
      return orig.call(this);
    };
    approvalPlugin.init?.(pluginCtxOf());
    const batch = [
      { addedNodes: [card], removedNodes: [], type: 'childList', target: document.body } as unknown as MutationRecord,
    ];
    for (let i = 0; i < 10; i++) {
      applyMutationBatch(batch);
      scanNow();
    }
    await flushStore();
    HTMLElement.prototype.click = orig;
    expect(clicks).toBeLessThanOrEqual(1);
  });

  it('默认 trusted + 空清单：不点、列为待决（计数事件）', () => {
    let reported = -1;
    document.addEventListener('mcb:aa-pending', ((e: CustomEvent) => {
      reported = e.detail.count;
    }) as EventListener);
    grantCard();
    approvalPlugin.init?.(pluginCtxOf());
    scanNow();
    expect(reported).toBe(1);
    // 卡消失 → 计数归零
    document.body.innerHTML = '';
    scanNow();
    expect(reported).toBe(0);
  });

  it('购买数据标记的卡：任意模式下不点', () => {
    cfgRef.current = policyOf({ approvalMode: 'all', approvalActions: true });
    const purchase = {
      approvalId: 'buy-1',
      policySubject: 'connector.checkout',
      host: '',
      payloadPreview: '',
      browserCheckoutApproval: { checkoutSession: 'x' },
      decisionOptions: ['allow_once', 'deny'],
      serverPresentation: { decisionOptions: [TASK_WEB, DENY_OPT] },
    };
    grantCard({ approval: purchase });
    let clicks = 0;
    const orig = HTMLElement.prototype.click;
    HTMLElement.prototype.click = () => {
      clicks++;
      return true;
    };
    approvalPlugin.init?.(pluginCtxOf());
    scanNow();
    HTMLElement.prototype.click = orig;
    expect(clicks).toBe(0);
  });

  it('没有数据答案的非网站卡：all + 含操作类也不点（C 级路径）', () => {
    cfgRef.current = policyOf({ approvalMode: 'all', approvalActions: true });
    // 无 fiber：C 级，purchase 无答案、非网站卡
    const card = document.createElement('div');
    card.setAttribute('data-testid', 'hatch-inline-approval-card');
    card.setAttribute('data-hatch-approval-surface', 'chat');
    card.innerHTML = '<p>為 Gmail 傳送郵件？</p><div><button>允許</button><button>拒絕</button></div>';
    document.body.append(card);
    let clicks = 0;
    const orig = HTMLElement.prototype.click;
    HTMLElement.prototype.click = () => {
      clicks++;
      return true;
    };
    approvalPlugin.init?.(pluginCtxOf());
    scanNow();
    HTMLElement.prototype.click = orig;
    expect(clicks).toBe(0);
  });

  it('首帧早于 hydration 的 C 级探测不钉死：动作卡命中信任规则后补点（浮层信任按钮生效）', async () => {
    resetApprovalDataLevel();
    approvalPlugin.init?.(pluginCtxOf());
    scanNow(); // empty document: early probe returns C and must not be cached forever
    const prevRules = localStorage.getItem(APPROVAL_RULES_KEY);
    saveApprovalRules({
      ...loadApprovalRules(),
      actions: [{ id: 'rule-action-1', title: '允许Kain在Cloudflare中运行 Cloudflare API 代码', chats: [], on: true }],
    });
    try {
      const approval = {
        approvalId: 'appr-action-1',
        policySubject: '',
        host: '',
        payloadPreview: '',
        decisionOptions: ['allow_once', 'deny'],
        serverPresentation: { decisionOptions: [opt('allow_once', 'allow_once', '允许'), DENY_OPT] },
      };
      const { buttons } = grantCard({ approval, text: '允许Kain在Cloudflare中运行 Cloudflare API 代码？' });
      const clicked: Element[] = [];
      const orig = HTMLElement.prototype.click;
      HTMLElement.prototype.click = function (this: HTMLElement) {
        clicked.push(this);
        return orig.call(this);
      };
      try {
        scanNow();
        await flushStore();
      } finally {
        HTMLElement.prototype.click = orig;
      }
      expect(clicked).toEqual([buttons[0]]);
    } finally {
      if (prevRules == null) localStorage.removeItem(APPROVAL_RULES_KEY);
      else localStorage.setItem(APPROVAL_RULES_KEY, prevRules);
      resetApprovalDataLevel();
    }
  });

  it('无标记的文本回退卡：网站卡被点、非网站卡不点（清单 10）', () => {
    cfgRef.current = policyOf({ approvalMode: 'all', approvalActions: false });
    const siteCard = document.createElement('div');
    siteCard.innerHTML = '<p>Access example.com 前往网站？</p><div><button>Allow</button><button>Deny</button></div>';
    const actionCard = document.createElement('div');
    actionCard.innerHTML = '<p>為 Gmail 傳送郵件？</p><div><button>允許</button><button>拒絕</button></div>';
    document.body.append(siteCard, actionCard);
    const clicked: Element[] = [];
    const orig = HTMLElement.prototype.click;
    HTMLElement.prototype.click = function (this: HTMLElement) {
      clicked.push(this);
      return true;
    };
    approvalPlugin.init?.(pluginCtxOf());
    scanNow();
    HTMLElement.prototype.click = orig;
    // 网站卡的 Allow（once 文案）被点；动作卡在 all 未开含操作时不点
    expect(clicked.length).toBe(1);
    expect(clicked[0].textContent).toBe('Allow');
  });

  it('复核不过（数据里审批 ID 变了）：拒绝点击', () => {
    const { card, buttons, approval, comp } = grantCard();
    const rules: ApprovalRules = sanitizeApprovalRules({ sites: [] });
    const ctx: ScanCtx = {
      policy: () => ({ ...rules, mode: 'all', includeActions: true }),
      preferAlways: () => true,
      allowOnce: () => [],
      waitingState: new Map(),
      approving: new Map(),
      heldRows: new Set(),
      usedOnce: new Set(),
      handledAt: new WeakMap(),
      handledKeys: new Map(),
      handledIds: new Map(),
      settleUntil: new WeakMap(),
      openBackground: () => true,
      reviewState: { lastReviewAt: 0, lastClickedBanner: '', blockedBanner: { text: '', at: 0 } },
    };
    const btns = approvalCards(false).get(card) as CardButtons;
    expect(btns).toBeTruthy();
    const key = cardKey(cardOf(card, btns));
    // 数据一致：复核通过（target 在同角色）
    expect(stillAllowed(ctx, card, btns, key, false, buttons[0], [])).toBe(true);
    // 数据里审批 ID 换人（React 重绘换了数据）→ 复核拒绝
    (comp.memoizedProps as { approval: unknown }).approval = {
      ...(approval as Record<string, unknown>),
      approvalId: 'appr-2',
    };
    expect(stillAllowed(ctx, card, btns, key, false, buttons[0], [])).toBe(false);
  });
});
