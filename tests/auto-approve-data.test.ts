// 自动审批 AA2：bridge.js 移植的数据读取层。上游 purchase.test.js 的 fiber 树用例与
// task-web.test.js 的 optionMarks 矩阵逐条搬入；另盖能力探测（A/B/C）、桥↔读取方往返、
// 稳态重标注 0 次属性变更、mcb:aa-mark token 校验、待审列表。
import { beforeEach, describe, expect, it } from 'vitest';
import {
  approvalDataLevel,
  BRIDGE_ATTR,
  forceApprovalDataLevel,
  canReadFibers,
  decisionKeyOf,
  decisionOptionsOf,
  destinationOf,
  findPending,
  freshMark,
  isPurchaseApproval,
  markItem,
  markItems,
  markPending,
  MARKED_ATTR,
  MARK_EVENT,
  MARK_REQUEST_ATTR,
  marksFor,
  newWalk,
  optionMarks,
  PENDING_ATTR,
  pendingIds,
  readCard,
  readOptions,
  resetApprovalDataLevel,
} from '../src/features/auto-approve/data';
import type { ReactFiber } from '../src/features/auto-approve/data';

// Fabricated React trees 的连线助手（上游 purchase.test.js link()）：parent.child/sibling/return。
function link(parent: ReactFiber, children: ReactFiber[]): void {
  parent.child = children[0] ?? null;
  children.forEach((c, i) => {
    c.return = parent;
    c.sibling = children[i + 1] ?? null;
  });
}

// ---- 上游 fixtures（purchase.test.js / task-web.test.js） ----

const CHECKOUT_FIELDS = [
  'browserCheckoutApproval',
  'shopifyCheckoutApproval',
  'stripeLinkCheckoutApproval',
  'flightCheckoutApproval',
  'reservationCheckoutApproval',
  'deliveryCheckoutApproval',
  'connectorCheckoutApproval',
  'paymentSetup',
  'purchasePaymentSelection',
];

// Shape of an ordinary connector approval as seen on the live site: every purchase field is null
function ordinary(extra: Record<string, unknown> = {}) {
  const approval: Record<string, unknown> = {
    approvalId: 'a1',
    policySubject: 'connector.browser.page.upload',
    payloadPreview: 'Destination: https://tmpfiles.org',
    serverPresentation: { payloadType: 'connector', paymentProvider: null, purchasePreapproval: null },
    ...extra,
  };
  for (const field of CHECKOUT_FIELDS) if (!(field in extra)) approval[field] = null;
  return approval;
}

// Upload approvals hold the connector name in their own host field
const upload = (id: string, site: string) =>
  ordinary({ approvalId: id, host: 'browser', payloadPreview: `Destination: https://${site}` });

// The approval as recorded live (fake ids and assistant name)
function grantApproval({
  id = 'network-attempt-test-1',
  options = [TASK_WEB, DENY_OPT],
  policy = 'tool.web_fetch',
} = {}) {
  return {
    approvalId: id,
    policySubject: policy,
    host: 'example.org',
    port: 443,
    scheme: 'https',
    method: 'GET',
    path: '/',
    reason: 'Fetch web content',
    workload: 'runtime_chat',
    declaredHosts: [],
    matchedPolicy: null,
    allowAlwaysScope: null,
    payloadPreview: '',
    turnGrantEligible: true,
    isExclusive: true,
    decisionOptions: Array.isArray(options) ? options.map((o) => o?.kind) : null,
    serverPresentation: {
      payloadType: 'network',
      presentationKind: 'generic',
      summaryTitle: '此任務的網路存取權限',
      permissionQuestion: { kind: 'network_turn_grant', text: '是否允許Nova存取網路以執行此任務？' },
      permissionCaption: '從⁨example.org⁩開始',
      decisionOptions: options,
    },
  };
}
const opt = (kind: string, labelKind: string, labelText: string, scope?: string | null | object) => ({
  kind,
  label: scope === undefined ? { kind: labelKind } : { kind: labelKind, scope },
  labelText,
});
const TASK_WEB = opt('allow_once', 'allow_all_web_access_for_this_task', '允許');
const DENY_OPT = opt('deny', 'deny', '拒絕');

// Fabricated React trees: root -> card (props.approval at cardProps) -> host node, each with an optional stale alternate
function tree({
  current,
  stale,
  upper,
}: {
  current?: Record<string, unknown> | null;
  stale?: Record<string, unknown> | null;
  upper?: Record<string, unknown> | null;
} = {}) {
  const fiberRoot: Record<string, unknown> = {};
  const root: ReactFiber = { stateNode: fiberRoot, memoizedProps: {} };
  const oldRoot: ReactFiber = { stateNode: fiberRoot, memoizedProps: {}, alternate: root };
  root.alternate = oldRoot;
  fiberRoot.current = root;
  const panel: ReactFiber = { memoizedProps: upper ? { approval: upper } : {} };
  const card: ReactFiber = { memoizedProps: current ? { approval: current } : { className: 'card' } };
  const node: ReactFiber = { memoizedProps: { className: 'item' } };
  link(root, [{ memoizedProps: {} }, panel]);
  link(panel, [card]);
  link(card, [node]);
  // Previous render: the same structure with old props, linked to its own old parents
  const oldPanel: ReactFiber = { memoizedProps: panel.memoizedProps, alternate: panel };
  const oldCard: ReactFiber = { memoizedProps: stale ? { approval: stale } : card.memoizedProps, alternate: card };
  const oldNode: ReactFiber = { memoizedProps: node.memoizedProps, alternate: node };
  panel.alternate = oldPanel;
  card.alternate = oldCard;
  node.alternate = oldNode;
  link(oldRoot, [oldPanel]);
  link(oldPanel, [oldCard]);
  link(oldCard, [oldNode]);
  return { node, oldNode, card };
}

const withFiber = (el: HTMLElement, fiber: unknown) => {
  (el as unknown as Record<string, unknown>).__reactFiber$test = fiber;
  return el;
};

/** 聊天面单批卡 fixture：卡 + 两个按钮（第一个带主按钮标记），按钮挂 cta key fiber，卡挂审批。 */
function grantCard({
  surface = 'chat',
  approval = grantApproval(),
  keys,
  attach = true,
}: {
  surface?: string;
  approval?: Record<string, unknown>;
  keys?: (string | null)[] | null;
  attach?: boolean;
} = {}) {
  const options =
    (approval as { serverPresentation?: { decisionOptions?: unknown[] } }).serverPresentation?.decisionOptions ?? [];
  const card = document.createElement('div');
  card.setAttribute('data-testid', 'hatch-inline-approval-card');
  card.setAttribute('data-hatch-approval-surface', surface);
  if (surface === 'chat') card.setAttribute('data-hatch-single-approval', 'true');
  const question = document.createElement('p');
  question.textContent = '是否允許Nova存取網路以執行此任務？ 此任務來自測試聊天室。';
  card.append(question);
  const row = document.createElement('div');
  const buttons = options.map((o, i) => {
    const b = document.createElement('button');
    b.textContent = (o as { labelText: string }).labelText;
    if (i === 0) b.setAttribute('data-hatch-approval-primary-action', 'true');
    row.append(b);
    return b;
  });
  card.append(row);
  document.body.append(card);
  if (attach) attachTree(approval, card, buttons, keys);
  return { card, row, buttons, approval };
}

// Component holding the approval data -> host div (the card) -> button row -> Button(key) -> span -> <button>.
// comp 挂在 fiberRoot 之下：currentOf 靠根的 stateNode.current 确认 current（上游 attachTree 同构）。
function attachTree(
  props: unknown,
  el: HTMLElement,
  buttons: HTMLElement[],
  keys?: (string | null)[] | null,
  keyless = false,
) {
  const container: { current?: ReactFiber } = {};
  const rootF: ReactFiber = { stateNode: container, memoizedProps: {} };
  container.current = rootF;
  // 上游形态：审批对象是组件 props 的一项（approvalsInProps 扫 props 的值），不是 props 本身
  const comp: ReactFiber = { memoizedProps: { approval: props } };
  const host: ReactFiber = { memoizedProps: {} };
  const rowF: ReactFiber = { memoizedProps: {} };
  link(rootF, [comp]);
  link(comp, [host]);
  link(host, [rowF]);
  const fallbackKey = (i: number) =>
    `${(props as { approvalId: string }).approvalId}-cta-${i}-${(props as { serverPresentation?: { decisionOptions?: { kind: string }[] } }).serverPresentation?.decisionOptions?.[i]?.kind}`;
  const wrappers = buttons.map((b, i) => {
    const key = keys ? keys[i] : fallbackKey(i);
    const button: ReactFiber = { ...(key ? { key } : {}), memoizedProps: { variant: 'primary' } };
    const span: ReactFiber = { memoizedProps: {} };
    const leaf: ReactFiber = { memoizedProps: { type: 'button' } };
    link(button, [span]);
    link(span, [leaf]);
    withFiber(b, leaf);
    return button;
  });
  link(rowF, wrappers);
  if (keyless) {
    // A button whose current fiber sits under the card's host without a cta key, as a details toggle would
    const b = document.createElement('button');
    b.textContent = '允许';
    el.querySelector('div')!.append(b);
    const leaf: ReactFiber = { memoizedProps: { type: 'button' } };
    link(host, [host.child, leaf].filter(Boolean) as ReactFiber[]);
    withFiber(b, leaf);
    buttons.push(b);
  }
  withFiber(el, host);
  return comp;
}

// ---- isPurchaseApproval：数据字段逐个触发否决（上游 purchase.test.js） ----

describe('isPurchaseApproval（上游 purchase.test.js 样例）', () => {
  it('an ordinary connector approval is not a purchase', () => {
    expect(isPurchaseApproval(ordinary())).toBe(false);
    expect(isPurchaseApproval(null)).toBe(false);
  });

  it('each known checkout field holding an object is a purchase', () => {
    for (const field of CHECKOUT_FIELDS) expect(isPurchaseApproval(ordinary({ [field]: {} })), field).toBe(true);
  });

  it('each known purchase payload type is a purchase', () => {
    for (const payloadType of [
      'purchase_preapproval',
      'delivery_checkout',
      'browser_checkout',
      'connector_checkout',
      'flight_checkout',
      'reservation_checkout',
      'shopify_checkout',
    ]) {
      expect(
        isPurchaseApproval(
          ordinary({ serverPresentation: { payloadType, paymentProvider: null, purchasePreapproval: null } }),
        ),
        payloadType,
      ).toBe(true);
    }
  });

  it('paymentProvider or purchasePreapproval set in serverPresentation is a purchase', () => {
    expect(
      isPurchaseApproval(
        ordinary({
          serverPresentation: { payloadType: 'connector', paymentProvider: 'stripe', purchasePreapproval: null },
        }),
      ),
    ).toBe(true);
    expect(
      isPurchaseApproval(
        ordinary({ serverPresentation: { payloadType: 'connector', paymentProvider: null, purchasePreapproval: {} } }),
      ),
    ).toBe(true);
  });

  it('an unknown future checkout key is a purchase', () => {
    expect(isPurchaseApproval(ordinary({ hotelCheckoutApproval: {} }))).toBe(true);
  });

  it('empty values are not a purchase', () => {
    for (const value of [null, undefined, false, [], '']) {
      expect(
        isPurchaseApproval(ordinary({ browserCheckoutApproval: value, hotelCheckoutApproval: value })),
        String(value),
      ).toBe(false);
    }
  });

  it('destinationOf：上传目标取自 payloadPreview', () => {
    expect(destinationOf(ordinary())).toBe('tmpfiles.org');
    expect(destinationOf({ payloadPreview: 'Destination: not-a-url ??' })).toBe('');
    expect(destinationOf({})).toBe('');
  });
});

// ---- marksFor：fiber 树三态（上游 purchase.test.js 树用例逐条） ----

describe('marksFor（手工 fiber 树，上游样例）', () => {
  it('steady state: the DOM node points at the current fiber', () => {
    const el = withFiber(document.createElement('div'), tree({ current: upload('a1', 'tmpfiles.org') }).node);
    expect(marksFor(el)).toEqual({
      approvalId: 'a1',
      policy: 'connector.browser.page.upload',
      site: 'tmpfiles.org',
      host: 'browser',
      purchase: false,
      found: true,
    });
  });

  it('an approval host that is not a string is not read', () => {
    for (const host of [null, 7, { name: 'a.example' }]) {
      const el = withFiber(document.createElement('div'), tree({ current: ordinary({ host }) }).node);
      expect(marksFor(el)!.host, String(host)).toBe('');
    }
  });

  it('the DOM node points at the alternate: answer comes from the current tree', () => {
    const { oldNode } = tree({ current: upload('a1', 'tmpfiles.org'), stale: upload('a1', 'tmpfiles.org') });
    const el = withFiber(document.createElement('div'), oldNode);
    expect(marksFor(el)!.approvalId).toBe('a1');
  });

  it('purchase one level up on the current side wins over an ordinary stale approval', () => {
    const { oldNode } = tree({
      current: null,
      stale: ordinary({ approvalId: 'old' }),
      upper: ordinary({ approvalId: 'new', shopifyCheckoutApproval: {} }),
    });
    const el = withFiber(document.createElement('div'), oldNode);
    const marks = marksFor(el)!;
    expect([marks.approvalId, marks.purchase, marks.found]).toEqual(['new', true, true]);
  });

  it('different ordinary ids on the two sides: the current one, with its site and policy', () => {
    const current = ordinary({
      approvalId: 'new',
      policySubject: 'connector.gmail.users.messages.send',
      payloadPreview: '',
    });
    const { oldNode, node } = tree({ current, stale: upload('old', 'tmpfiles.org') });
    for (const start of [node, oldNode]) {
      const el = withFiber(document.createElement('div'), start);
      expect(marksFor(el)).toEqual({
        approvalId: 'new',
        policy: 'connector.gmail.users.messages.send',
        site: '',
        host: '',
        purchase: false,
        found: true,
      });
    }
  });

  it('a broken tree is unknown', () => {
    const { node, card } = tree({ current: ordinary() });
    (card.return as { child: unknown }).child = null;
    (card.alternate as { return: { child: unknown } }).return.child = null;
    const el = withFiber(document.createElement('div'), node);
    expect(marksFor(el)).toBeNull();
    const orphan: ReactFiber = { memoizedProps: { approval: ordinary() }, return: { memoizedProps: {} } };
    expect(marksFor(withFiber(document.createElement('div'), orphan))).toBeNull();
    expect(marksFor(null)).toBeNull();
    expect(marksFor(document.createElement('div'))).toBeNull();
  });
});

// ---- optionMarks：clean / anomalous / 无数据三态（上游 task-web.test.js 矩阵） ----

describe('optionMarks 三态（上游 task-web.test.js）', () => {
  const fiberOfButton = (b: HTMLElement) => (b as unknown as Record<string, ReactFiber>).__reactFiber$test ?? null;

  it('recorded card reads clean: the grant is vetoed on the data path, deny carries its mark', () => {
    const { buttons, approval } = grantCard();
    const read = optionMarks(
      approval as never,
      buttons.map((b) => ({ fiber: fiberOfButton(b) })),
    );
    expect(read.state).toBe('clean');
    expect(read.missing).toBe(false);
    expect(read.marks).toEqual([
      { kind: 'allow_once', labelKind: 'allow_all_web_access_for_this_task', scope: '' },
      { kind: 'deny', labelKind: 'deny', scope: '' },
    ]);
    // optionRole/pickAllowButtons 的数据路径否决在 AA1 已断言；这里确认 mark 本身不可自动点
    expect(read.marks![0]).toMatchObject({ kind: 'allow_once', labelKind: 'allow_all_web_access_for_this_task' });
  });

  it('deny key does not map -> anomalous', () => {
    const approval = grantApproval();
    const { buttons } = grantCard({
      approval,
      keys: [`${approval.approvalId}-cta-0-allow_once`, `${approval.approvalId}-cta-5-deny`],
    });
    const read = optionMarks(
      approval as never,
      buttons.map((b) => ({ fiber: fiberOfButton(b) })),
    );
    expect(read.state).toBe('anomalous');
    // 上游语义：anomalous 卡上与来源一致的键仍带标注（后面只允许点确认过的 once），映射失败的那颗是 null
    expect(read.marks![0]).toEqual({ kind: 'allow_once', labelKind: 'allow_all_web_access_for_this_task', scope: '' });
    expect(read.marks![1]).toBeNull();
  });

  it('key without the approval id -> anomalous', () => {
    const approval = grantApproval();
    const { buttons } = grantCard({
      approval,
      keys: ['other-id-cta-0-allow_once', `${approval.approvalId}-cta-1-deny`],
    });
    expect(
      optionMarks(
        approval as never,
        buttons.map((b) => ({ fiber: fiberOfButton(b) })),
      ).state,
    ).toBe('anomalous');
  });

  it('button belongs to another approval -> anomalous', () => {
    const approval = grantApproval();
    const other = grantApproval({ id: 'other-1' });
    const { buttons } = grantCard({ approval });
    // 第二个按钮的 fiber 挂在另一棵带 own approval 的树下
    attachTree(other, buttons[1], [buttons[1]], [`${other.approvalId}-cta-0-deny`]);
    expect(
      optionMarks(
        approval as never,
        buttons.map((b) => ({ fiber: fiberOfButton(b) })),
      ).state,
    ).toBe('anomalous');
  });

  it('pending entry with the same id but disagreeing options -> anomalous', () => {
    const approval = grantApproval();
    const { buttons } = grantCard({ approval });
    const pending = [
      grantApproval({
        id: approval.approvalId as string,
        options: [opt('allow_once', 'allow_for_this_task', '允許'), DENY_OPT],
      }),
    ];
    const byId = (id: string) => pending.find((a) => a.approvalId === id) ?? null;
    const read = optionMarks(
      approval as never,
      buttons.map((b) => ({ fiber: fiberOfButton(b) })),
      newWalk(),
      byId,
    );
    expect(read.state).toBe('anomalous');
  });

  it('pending entry with the same id and same options -> clean', () => {
    const approval = grantApproval();
    const { buttons } = grantCard({ approval });
    const pending = [grantApproval({ id: approval.approvalId as string })];
    const byId = (id: string) => pending.find((a) => a.approvalId === id) ?? null;
    expect(
      optionMarks(
        approval as never,
        buttons.map((b) => ({ fiber: fiberOfButton(b) })),
        newWalk(),
        byId,
      ).state,
    ).toBe('clean');
  });

  it('grant variants stay clean but keep their vetoed marks（round-2 形态）', () => {
    const cases = [
      [
        'extra single-site always',
        [TASK_WEB, opt('allow_always', 'allow_always_scoped', '一律允許此網站', 'destination'), DENY_OPT],
      ],
      [
        'extra broad always',
        [TASK_WEB, opt('allow_always', 'allow_always_scoped', '一律允許所有動作', 'connector_all_actions'), DENY_OPT],
      ],
      ['second allow once', [TASK_WEB, opt('allow_once', 'allow_once', '允許一次'), DENY_OPT]],
      [
        'grant with a scope',
        [opt('allow_once', 'allow_all_web_access_for_this_task', '允許', 'destination'), DENY_OPT],
      ],
      [
        'grant with a non-string scope',
        [opt('allow_once', 'allow_all_web_access_for_this_task', '允許', {}), DENY_OPT],
      ],
      ['grant as allow_always', [opt('allow_always', 'allow_all_web_access_for_this_task', '允許'), DENY_OPT]],
      ['other allow label kind', [opt('allow_once', 'allow_for_this_task', '允許'), DENY_OPT]],
    ] as const;
    for (const [name, options] of cases) {
      const approval = grantApproval({ options: [...options] });
      const { buttons } = grantCard({ approval });
      const read = optionMarks(
        approval as never,
        buttons.map((b) => ({ fiber: fiberOfButton(b) })),
      );
      expect(read.state, name).toBe('clean');
      expect(
        read.marks!.map((m) => m!.labelKind),
        name,
      ).toEqual(options.map((o) => (o.label as { kind: string }).kind));
    }
  });

  it('every button keyless -> no data（回到文案规则）', () => {
    const approval = grantApproval();
    const { buttons } = grantCard({ approval, keys: [null, null] });
    const read = optionMarks(
      approval as never,
      buttons.map((b) => ({ fiber: fiberOfButton(b) })),
    );
    expect(read.state).toBe('');
    expect(read.missing).toBe(true);
    expect(read.marks!.every((m) => m === null)).toBe(true);
  });

  it('decisionKeyOf：key 向上找、没 key 返回 null、断树返回 undefined', () => {
    const { buttons, approval } = grantCard();
    expect(decisionKeyOf(fiberOfButton(buttons[0]), newWalk())).toBe(`${approval.approvalId}-cta-0-allow_once`);
    const { card } = grantCard({ keys: [null, null] });
    const el = (card as unknown as Record<string, ReactFiber>).__reactFiber$test;
    expect(decisionKeyOf(el, newWalk())).toBeNull();
    const broken: ReactFiber = { memoizedProps: {} };
    expect(decisionKeyOf(broken, newWalk())).toBeUndefined();
  });

  it('decisionOptionsOf：两处 decisionOptions 都读（server 为判定来源，top 暴露供核对）', () => {
    const approval = grantApproval();
    const both = decisionOptionsOf(approval as never);
    expect(both.server).toBe(approval.serverPresentation.decisionOptions);
    expect(both.top).toEqual(['allow_once', 'deny']);
    expect(decisionOptionsOf({ serverPresentation: {} }).server).toBeNull();
    expect(decisionOptionsOf({ decisionOptions: ['allow_once'] }).top).toEqual(['allow_once']);
    expect(decisionOptionsOf(null).server).toBeNull();
  });
});

// ---- 差量标注与读取：markItem / markItems / readCard / freshMark / 往返 ----

describe('桥标注（写面）与读取方', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    document.documentElement.removeAttribute(BRIDGE_ATTR);
    document.documentElement.removeAttribute(PENDING_ATTR);
    resetApprovalDataLevel();
  });

  const fiberOfButton = (b: HTMLElement) => (b as unknown as Record<string, ReactFiber>).__reactFiber$test ?? null;

  it('markItem 写出 data-mcb-aa-* 且稳态重标注 0 次属性变更', () => {
    const { card, buttons } = grantCard();
    expect(markItem(card)).toBe(true);
    expect(card.getAttribute('data-mcb-aa-approval-id')).toBe('network-attempt-test-1');
    expect(card.getAttribute('data-mcb-aa-policy')).toBe('tool.web_fetch');
    expect(card.getAttribute('data-mcb-aa-host')).toBe('example.org');
    expect(card.getAttribute('data-mcb-aa-purchase')).toBeNull();
    expect(card.getAttribute('data-mcb-aa-state')).toBe('clean');
    expect(buttons[0].getAttribute('data-mcb-aa-option-kind')).toBe('allow_once');
    expect(buttons[0].getAttribute('data-mcb-aa-label-kind')).toBe('allow_all_web_access_for_this_task');
    expect(buttons[1].getAttribute('data-mcb-aa-option-kind')).toBe('deny');

    // 稳态：同样的数据再标一遍，属性零变更
    let writes = 0;
    const origSet = Element.prototype.setAttribute,
      origRemove = Element.prototype.removeAttribute;
    Element.prototype.setAttribute = function (...a: Parameters<Element['setAttribute']>) {
      writes++;
      return origSet.apply(this, a);
    };
    Element.prototype.removeAttribute = function (...a: Parameters<Element['removeAttribute']>) {
      writes++;
      return origRemove.apply(this, a);
    };
    try {
      markItem(card);
    } finally {
      Element.prototype.setAttribute = origSet;
      Element.prototype.removeAttribute = origRemove;
    }
    expect(writes).toBe(0);
  });

  it('无数据卡：approval-id 不写、chat 面标 data-path=missing', () => {
    const { card } = grantCard({ approval: { approvalId: 'nope' } as never });
    expect(markItem(card)).toBe(true); // found=true（有审批数据），但没有可用的 decisionOptions
    expect(card.getAttribute('data-mcb-aa-approval-id')).toBe('nope');
    expect(card.getAttribute('data-mcb-aa-state')).toBeNull();
    // 完全没有 fiber 的节点：未知
    const bare = document.createElement('div');
    bare.setAttribute('data-testid', 'hatch-inline-approval-card');
    bare.setAttribute('data-hatch-approval-surface', 'chat');
    document.body.append(bare);
    expect(markItem(bare)).toBe(false);
    expect(bare.getAttribute('data-mcb-aa-data-path')).toBe('missing');
    expect(card.getAttribute('data-mcb-aa-approval-id')).toBe('nope');
  });

  it('面板面不读 state（留给文案规则），合并多项卡把按钮留给子项', () => {
    const { card, buttons } = grantCard({ surface: 'panel' });
    markItem(card);
    expect(card.getAttribute('data-mcb-aa-state')).toBeNull();
    expect(buttons[0].getAttribute('data-mcb-aa-option-kind')).toBeNull();
    expect(card.getAttribute('data-mcb-aa-data-path')).toBeNull();
  });

  it('markItems 只处理卡与面板副本（section 内的 aria-expanded 子项）', () => {
    const { card } = grantCard();
    const stray = document.createElement('div');
    stray.setAttribute('aria-expanded', 'false');
    document.body.append(stray);
    markItems();
    expect(card.hasAttribute('data-mcb-aa-approval-id')).toBe(true);
    expect(stray.hasAttribute('data-mcb-aa-approval-id')).toBe(false);
  });

  it('往返：B 级读属性 == A 级现算；freshMark token 校验', () => {
    const { card, buttons, approval } = grantCard();
    const walk = newWalk();
    const approvals = approval ? [approval as never] : null;
    const aRead = readOptions(card, approvals, walk, () => null);
    // 强制 B 级（happy-dom 里 fiber 可见，探测永远先到 A；桥标记仍设置，模拟扩展环境）
    document.documentElement.setAttribute(BRIDGE_ATTR, '1');
    forceApprovalDataLevel('B');
    // 未标注前读取：无 marks
    expect(readCard(card).marks).toBeNull();
    expect(readCard(card).fresh).toBe(false);
    // 桥标注后往返一致
    markItem(card);
    const bRead = readCard(card);
    expect(bRead.state).toBe(aRead.state);
    expect(bRead.options).toEqual(aRead.marks);
    expect(bRead.marks).toEqual({
      approvalId: 'network-attempt-test-1',
      policy: 'tool.web_fetch',
      site: '',
      host: 'example.org',
      purchase: false,
      found: true,
    });
    // 没有 MAIN world 监听时：请求后无应答，fresh=false
    expect(freshMark(card)).toBe(false);
    expect(card.hasAttribute(MARKED_ATTR)).toBe(false);
    // 有监听时：dispatch 同步应答，token 回填一致
    document.addEventListener(MARK_EVENT, onMarkListener);
    try {
      card.setAttribute(MARK_REQUEST_ATTR, 'tok-1');
      card.dispatchEvent(new CustomEvent(MARK_EVENT, { bubbles: true }));
      expect(card.getAttribute(MARKED_ATTR)).toBe('tok-1');
      expect(freshMark(card)).toBe(true);
      expect(card.getAttribute(MARKED_ATTR)).toBe(card.getAttribute(MARK_REQUEST_ATTR));
      // 按钮级标注也随重标写上
      expect(buttons.map((b) => fiberOfButton(b) && b.getAttribute('data-mcb-aa-option-kind'))).toEqual([
        'allow_once',
        'deny',
      ]);
    } finally {
      document.removeEventListener(MARK_EVENT, onMarkListener);
    }
  });

  function onMarkListener(e: Event) {
    const el = e.target as Element;
    el.removeAttribute(MARKED_ATTR);
    if (markItem(el)) el.setAttribute(MARKED_ATTR, el.getAttribute(MARK_REQUEST_ATTR) || '');
  }

  it('待审列表：A 级读 react-query，markPending 写到 documentElement', () => {
    const decided = ordinary({ approvalId: 'a2', decidedAtMs: 123 });
    const client = {
      getQueryCache: () => ({
        getAll: () => [{ state: { data: { pending: [upload('a1', 'tmpfiles.org'), decided], recent: [] } } }],
      }),
    };
    // Provider 组件挂在 fiber 树顶：memoizedProps.value = client
    const card = document.createElement('div');
    card.setAttribute('data-testid', 'hatch-inline-approval-card');
    document.body.append(card);
    const container: { current?: ReactFiber } = {};
    const providerRoot: ReactFiber = { stateNode: container, memoizedProps: { value: client } };
    container.current = providerRoot;
    const host: ReactFiber = { memoizedProps: {} };
    link(providerRoot, [host]);
    withFiber(card, host);
    const pending = findPending();
    expect(pending!.length).toBe(2);
    expect(pendingIds()).toEqual(['a1']);
    markPending();
    expect(document.documentElement.getAttribute(PENDING_ATTR)).toBe('a1');
  });
});

// ---- 能力探测（A → B → C，缓存） ----

describe('能力探测', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    document.documentElement.removeAttribute(BRIDGE_ATTR);
    resetApprovalDataLevel();
  });

  it('无 fiber 无桥标记 → C 级', () => {
    expect(canReadFibers()).toBe(false);
    expect(approvalDataLevel()).toBe('C');
  });

  it('桥标记在、fiber 不可见 → B 级（探测一次后缓存；fiber 出现也不翻级别）', () => {
    document.documentElement.setAttribute(BRIDGE_ATTR, '1');
    expect(approvalDataLevel()).toBe('B');
    // 缓存：再挂上 fiber 也不改级别
    const el = withFiber(document.createElement('main').appendChild(document.createElement('div')), {
      memoizedProps: {},
    });
    document.body.append(el.parentElement!);
    expect(canReadFibers()).toBe(true);
    expect(approvalDataLevel()).toBe('B');
    // 真实环境里 fiber 可见时探测优先 A（重置缓存后）
    resetApprovalDataLevel();
    expect(approvalDataLevel()).toBe('A');
  });

  it('fiber 可见 → A 级', () => {
    const el = withFiber(document.createElement('div'), { memoizedProps: {} });
    document.body.append(el);
    expect(approvalDataLevel()).toBe('A');
  });

  it('C 级不永久缓存：首次扫描早于 hydration 时，fiber 挂载后恢复 A 级（修复信任按钮不生效）', () => {
    expect(approvalDataLevel()).toBe('C');
    const el = withFiber(document.createElement('div'), { memoizedProps: {} });
    document.body.append(el);
    expect(approvalDataLevel()).toBe('A');
  });

  it('沙箱节点看不到 fiber 时经 unsafeWindow 映射页面节点读 A 级（动作卡信任按钮生效的前提）', () => {
    const { node } = tree({ current: ordinary() });
    const pageEl = withFiber(document.createElement('div'), node);
    const sandboxEl = document.createElement('div');
    document.body.append(sandboxEl);
    const g = globalThis as { unsafeWindow?: unknown };
    g.unsafeWindow = { document: { evaluate: () => ({ singleNodeValue: pageEl }) } };
    try {
      expect(Object.keys(sandboxEl).some((k) => k.startsWith('__reactFiber$'))).toBe(false);
      expect(canReadFibers()).toBe(true);
      expect(marksFor(sandboxEl)).toMatchObject({ approvalId: 'a1', found: true, purchase: false });
    } finally {
      delete g.unsafeWindow;
    }
  });
});
