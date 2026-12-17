// 自动审批 AA4：待决清单落盘（上游 content.test.js 待决用例的改编）+ 页内浮层。
// 覆盖：waiting 行 pending→handled、busy 保持、off→untracked 的 resumed 语义、作用域写出的规则
// 与 isTrusted 命中一致（穷举）、purchase 只有「仅此一次」、allowOnce 恰好点一次、浮层出现/移除。
import { describe, expect, it, afterEach, beforeEach } from 'vitest';
import { emptyApprovalState, type WaitingItem } from '../src/config/approval-rules';
import {
  addChatRule,
  isTrusted,
  loadApprovalRules,
  loadApprovalState,
  patchApprovalRules,
  patchApprovalState,
  ruleChange,
  saveApprovalRules,
  saveApprovalState,
} from '../src/core/approval-store';
import { approvalPlugin, scanNow } from '../src/features/auto-approve';
import { approvalPanelNode, scopeOptions } from '../src/features/auto-approve/panel';
import { isPurchase } from '../src/features/auto-approve/labels';
import type { ReactFiber } from '../src/features/auto-approve/data';
import type { MuseConfig } from '../src/types/config';

// Fabricated React trees 的连线助手（上游 purchase.test.js link()）。
function link(parent: ReactFiber, children: ReactFiber[]): void {
  parent.child = children[0] ?? null;
  children.forEach((c, i) => {
    c.return = parent;
    c.sibling = children[i + 1] ?? null;
  });
}

const TASK_WEB = opt('allow_once', 'allow_once', 'Allow once', true);
const DENY_OPT = opt('deny', 'deny_for_this_task', 'Deny', false);
function opt(kind: string, labelKind: string, labelText: string, primary: boolean) {
  return { kind, label: { kind: labelKind }, labelText, primary };
}

const cfgRef = {
  current: { approvalMode: 'all', approvalActions: true, approvalAlways: true, approvalBackground: true } as MuseConfig,
};
const pctx = () => ({ getConfig: () => ({ ...cfgRef.current }) as MuseConfig, isDark: () => false });

/** 网站访问审批卡（fiber 树同 AA3 flow）。 */
function siteCard({ chat = '', text = '' } = {}): HTMLElement {
  const a: Record<string, unknown> = {
    approvalId: `appr-${Math.random().toString(36).slice(2, 8)}`,
    policySubject: 'connector.browser.page.open',
    host: '',
    payloadPreview: '',
    decisionOptions: ['allow_once', 'deny'],
    serverPresentation: { decisionOptions: [TASK_WEB, DENY_OPT] },
  };
  const body =
    text || `Access example.com? ${chat ? `此任務來自${chat}。` : ''}The assistant wants to open this website.`;
  const card = document.createElement('div');
  card.setAttribute('data-testid', 'hatch-inline-approval-card');
  card.setAttribute('data-hatch-approval-surface', 'chat');
  card.setAttribute('data-hatch-single-approval', 'true');
  const p = document.createElement('p');
  p.textContent = body;
  const row = document.createElement('div');
  const buttons = [TASK_WEB, DENY_OPT].map((o) => {
    const b = document.createElement('button');
    b.textContent = o.labelText;
    if (o.primary) b.setAttribute('data-hatch-approval-primary-action', 'true');
    row.append(b);
    return b;
  });
  card.append(p, row);
  document.body.append(card);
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
    const button: ReactFiber = {
      key: `cta-${i}-${i === 0 ? 'allow_once' : 'deny'}`,
      memoizedProps: { variant: 'primary' },
    };
    const span: ReactFiber = { memoizedProps: {} };
    const leaf: ReactFiber = { memoizedProps: { type: 'button' } };
    link(button, [span]);
    link(span, [leaf]);
    (b as unknown as Record<string, unknown>).__reactFiber$test = leaf;
    return button;
  });
  link(rowF, wrappers);
  (card as unknown as Record<string, unknown>).__reactFiber$test = host;
  return card;
}

// patchApprovalState 是 promise 链，深排几个微任务让队列回调与事件派发跑完
const flush = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};

beforeEach(() => {
  document.body.innerHTML = '';
  localStorage.removeItem('muse-enhance:approval-intro:v1');
  localStorage.removeItem('muse-enhance:approval-rules:v1');
  localStorage.removeItem('muse-enhance:approval-state:v1');
  saveApprovalRules({ sites: [], chats: [], actions: [] });
  saveApprovalState(emptyApprovalState());
  cfgRef.current = {
    approvalMode: 'all',
    approvalActions: true,
    approvalAlways: true,
    approvalBackground: true,
  } as MuseConfig;
});
afterEach(async () => {
  approvalPlugin.dispose?.();
  // 排干写队列：残留回调不得写进下一个用例的新存储
  await patchApprovalState(() => null);
  await patchApprovalRules(() => null);
});

describe('待决清单落盘（上游 content.test.js 待决用例改编）', () => {
  it('不被信任的卡列为等待：waiting 行 pending 落盘，卡消失后转 handled', async () => {
    cfgRef.current = { ...cfgRef.current, approvalMode: 'trusted' } as MuseConfig;
    const card = siteCard();
    approvalPlugin.init?.(pctx());
    scanNow();
    await flush();
    const state = loadApprovalState();
    expect(state.log).toHaveLength(1);
    expect(state.log[0]).toMatchObject({ key: 'example.com|', result: 'pending', host: 'example.com' });
    expect(state.log[0].waitingInput).toMatchObject({ key: 'example.com|', host: 'example.com' });
    // 卡消失：使用者自己在 muse 处理 → handled
    card.remove();
    scanNow();
    await flush();
    expect(loadApprovalState().log[0]).toMatchObject({ key: 'example.com|', result: 'handled' });
  });

  it('信任的卡被点后写 allowed 行，行里不再有 pending（busy 不转 handled）', async () => {
    let clicks = 0;
    const orig = HTMLElement.prototype.click;
    HTMLElement.prototype.click = () => {
      clicks++;
      return true;
    };
    try {
      siteCard();
      approvalPlugin.init?.(pctx());
      scanNow();
      await flush();
      // 卡还在、已被点过（busy）→ 再扫描不把行转 handled
      scanNow();
      await flush();
      const rows = loadApprovalState().log.filter((e) => e.key === 'example.com|');
      expect(rows.some((e) => e.result === 'allowed')).toBe(true);
      expect(rows.filter((e) => e.result === 'pending')).toHaveLength(0);
      expect(clicks).toBe(1);
    } finally {
      HTMLElement.prototype.click = orig;
    }
  });

  it('off 期间列过的卡：恢复后不再见到 → 转 handled（untracked resumed）', async () => {
    cfgRef.current = { ...cfgRef.current, approvalMode: 'trusted' } as MuseConfig;
    const card = siteCard();
    approvalPlugin.init?.(pctx());
    scanNow();
    await flush();
    expect(loadApprovalState().log[0]?.result).toBe('pending');
    // off：等待表清空（untracked 记账）
    cfgRef.current = { ...cfgRef.current, approvalMode: 'off' } as MuseConfig;
    scanNow();
    await flush();
    // 恢复且卡已消失 → resumed 转 handled
    cfgRef.current = { ...cfgRef.current, approvalMode: 'all', approvalActions: true } as MuseConfig;
    card.remove();
    scanNow();
    await flush();
    expect(loadApprovalState().log[0]).toMatchObject({ key: 'example.com|', result: 'handled' });
  });
});

describe('作用域按钮（浮层）', () => {
  const itemOf = (over: Partial<WaitingItem>): WaitingItem => ({
    key: 'k',
    ts: 1,
    host: '',
    chat: '',
    title: '',
    action: '',
    policy: '',
    site: '',
    approvalId: '',
    approvalPolicy: '',
    approvalHost: '',
    purchase: null,
    mixed: false,
    ...over,
  });

  it('scopeOptions：站点 / 操作 / 上传 / 购买各自的作用域集合（上游 scopeOptions）', () => {
    expect(scopeOptions(itemOf({ host: 'a.example' }))).toEqual(['site', 'once']);
    expect(scopeOptions(itemOf({ host: 'a.example', chat: 'Chat A' }))).toEqual(['site', 'siteChat', 'chat', 'once']);
    expect(scopeOptions(itemOf({ action: 'Post', policy: 'connector.x' }))).toEqual(['action', 'once']);
    expect(scopeOptions(itemOf({ action: 'Post', policy: 'connector.x', chat: 'Chat A' }))).toEqual([
      'action',
      'actionChat',
      'chat',
      'once',
    ]);
    expect(
      scopeOptions(itemOf({ action: 'Upload', policy: 'connector.browser.page.upload', site: 'f.example' })),
    ).toEqual(['action', 'once']);
    const purchase = itemOf({ action: '下单', title: '下单', purchase: true });
    expect(scopeOptions(purchase)).toEqual(['once']);
    expect(isPurchase(purchase as never)).toBe(true);
  });

  it('每种作用域写出的规则与 isTrusted 的命中范围一致（穷举站点/操作 × 会话限定）', () => {
    const POST = 'connector.example.post.create';
    for (const host of ['a.example', 'www.a.example']) {
      for (const hasChat of [false, true]) {
        const chat = hasChat ? 'Chat A' : '';
        const siteItem = itemOf({ key: 'k', host, chat });
        const actionItem = itemOf({ key: 'k', action: 'Post', policy: POST, chat });
        const siteCardShape = { host, chat, action: '', policy: '', site: '' };
        const actionCardShape = { host: '', chat, action: 'Post', policy: POST, site: '' };
        saveApprovalRules({ sites: [], chats: [], actions: [] });
        expect(isTrusted(loadApprovalRules(), siteCardShape)).toBe(false);
        saveApprovalRules({
          ...loadApprovalRules(),
          ...ruleChange(loadApprovalRules(), siteItem, hasChat ? 'siteChat' : 'site'),
        });
        expect(isTrusted(loadApprovalRules(), { ...siteCardShape, chat: 'Chat A' })).toBe(true);
        // 仅此会话限定时其他会话不命中；不限会话时命中
        expect(isTrusted(loadApprovalRules(), { ...siteCardShape, chat: 'Chat B' })).toBe(!hasChat);
        saveApprovalRules({ sites: [], chats: [], actions: [] });
        expect(isTrusted(loadApprovalRules(), actionCardShape)).toBe(false);
        saveApprovalRules({
          ...loadApprovalRules(),
          ...ruleChange(loadApprovalRules(), actionItem, hasChat ? 'actionChat' : 'action'),
        });
        expect(isTrusted(loadApprovalRules(), { ...actionCardShape, chat: 'Chat A' })).toBe(true);
        expect(isTrusted(loadApprovalRules(), { ...actionCardShape, chat: 'Chat B' })).toBe(!hasChat);
      }
    }
    // 「此会话的全部」：chat 规则对该会话的一切生效
    saveApprovalRules({ sites: [], chats: [], actions: [] });
    saveApprovalRules({ ...loadApprovalRules(), chats: addChatRule(loadApprovalRules().chats, 'Chat A') });
    expect(
      isTrusted(loadApprovalRules(), { host: 'any.example', chat: 'Chat A', action: 'Anything', policy: '', site: '' }),
    ).toBe(true);
    expect(
      isTrusted(loadApprovalRules(), { host: 'any.example', chat: 'Chat B', action: 'Anything', policy: '', site: '' }),
    ).toBe(false);
  });

  it('浮层：有待决项出现、含一次性说明与作用域按钮；清空后移除；dispose 移除', () => {
    cfgRef.current = { ...cfgRef.current, approvalMode: 'trusted' } as MuseConfig;
    expect(approvalPanelNode()).toBeNull();
    siteCard();
    approvalPlugin.init?.(pctx());
    scanNow();
    const panel = approvalPanelNode();
    expect(panel).toBeTruthy();
    expect(panel!.getAttribute('data-mcb-gen')).toBe('1');
    expect(panel!.textContent).toContain('等你决定');
    // 首次含一次性说明（当前模式 + 如何信任 + 购买红线）
    expect(panel!.textContent).toContain('只放行可信清单');
    expect(panel!.textContent).toContain('购买 / 结账 / 支付类永不自动放行');
    expect(panel!.querySelectorAll('.aa-scopes button').length).toBeGreaterThan(0);
    // 清空：卡消失 → 浮层移除
    document.body.querySelector('[data-testid="hatch-inline-approval-card"]')?.remove();
    scanNow();
    expect(approvalPanelNode()).toBeNull();
    // dispose 也移除
    siteCard();
    scanNow();
    expect(approvalPanelNode()).toBeTruthy();
    approvalPlugin.dispose?.();
    expect(approvalPanelNode()).toBeNull();
  });

  it('浮层按购买文案只给「仅此一次」；点它写 allowOnce，扫描恰好点一次并消费掉', async () => {
    cfgRef.current = { ...cfgRef.current, approvalMode: 'trusted' } as MuseConfig;
    siteCard({ text: '要在商店下单购买吗？' });
    approvalPlugin.init?.(pctx());
    scanNow();
    await flush();
    const panel = approvalPanelNode();
    expect(panel).toBeTruthy();
    const waitKey = loadApprovalState().log[0]?.key ?? '';
    expect(waitKey).not.toBe('example.com|');
    const btns = [...panel!.querySelectorAll('.aa-scopes button')].map((b) => b.textContent);
    expect(btns).toEqual(['仅此一次']);
    // 点「仅此一次」：写 allowOnce 并请求扫描（mcb:aa-scan）
    let scanRequested = false;
    document.addEventListener('mcb:aa-scan', () => {
      scanRequested = true;
    });
    panel!.querySelector<HTMLButtonElement>('.aa-scopes button')!.click();
    await flush();
    expect(scanRequested).toBe(true);
    // 一次性授权绑具体审批实例落盘（astra P0-1）：记录带 approvalId，不再是纯业务键
    expect(loadApprovalState().allowOnce).toHaveLength(1);
    expect(loadApprovalState().allowOnce[0].key).toBe(waitKey);
    expect(loadApprovalState().allowOnce[0].approvalId).toBeTruthy();
    // 立即扫描：卡被点一次，allowOnce 被消费移除；再来一轮不再点（恰好一次）
    let clicks = 0;
    const orig = HTMLElement.prototype.click;
    HTMLElement.prototype.click = () => {
      clicks++;
      return true;
    };
    try {
      scanNow();
      await flush();
      expect(clicks).toBe(1);
      expect(loadApprovalState().allowOnce).toEqual([]);
      scanNow();
      await flush();
      expect(clicks).toBe(1);
    } finally {
      HTMLElement.prototype.click = orig;
    }
  });
});
