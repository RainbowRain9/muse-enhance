// astra P2-4 组合属性测试（2026-12-17）：授权身份 × 授权强度 × 异步撤销三维组合。
// P0 修复后行为的锁：任一维度被破坏（换实例/强度回退/等待中撤销/按钮改角色），
// 最终点击数必须为零；三维全完好时才允许恰好一次正确强度的点击。
import { beforeEach, describe, expect, it } from 'vitest';
import { onceGrantMatches, type OnceGrant } from '../src/config/approval-rules';
import { clickAllow, stillAllowed, type ScanCtx } from '../src/features/auto-approve/click';
import { clickTarget, type ApprovalPolicy, type ButtonStrategy } from '../src/features/auto-approve/decide';
import { cardKey } from '../src/features/auto-approve/labels';
import { arb, forAll } from './pbt';

const policy = (mode: ApprovalPolicy['mode']): ApprovalPolicy => ({
  sites: [],
  chats: [],
  actions: [],
  mode,
  includeActions: true,
});
const ctxOf = (mode: ApprovalPolicy['mode'], signal?: AbortSignal): ScanCtx => ({
  policy: () => policy(mode),
  preferAlways: () => false,
  allowOnce: () => [],
  signal: () => signal,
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
});

beforeEach(() => {
  document.body.innerHTML = '';
});

/** 文案卡 fixture：once/always 按钮按参数出现，返回节点与按钮组。 */
function textCard(hasOnce: boolean, hasAlways: boolean) {
  const node = document.createElement('div');
  node.innerHTML = `<p>Access example.com?</p>${hasOnce ? '<button>Allow once</button>' : ''}${hasAlways ? '<button>Always allow</button>' : ''}<button>Deny</button>`;
  document.body.append(node);
  const byText = (t: string) => [...node.querySelectorAll('button')].find((b) => b.textContent === t) ?? null;
  const buttons = {
    always: byText('Always allow'),
    once: byText('Allow once'),
    data: false,
    state: '',
    menu: null,
    body: node,
    heading: '',
    surface: '',
    approvalId: '',
    muse: false,
    textRules: false,
  };
  return { node, buttons };
}

describe('P2-4 组合：身份 × 强度 × 撤销（stillAllowed 最终复核）', () => {
  it('最小反例：同业务键不同审批 ID + requireOnce + 无数据卡只有 always → 三重拒绝', () => {
    const grant: OnceGrant = { key: 'example.com|', approvalId: 'appr-A', ts: 1 };
    expect(onceGrantMatches(grant, 'example.com|', 'appr-B')).toBe(false);
    const { node, buttons } = textCard(false, true);
    const key = cardKey({ host: 'example.com', chat: '' });
    expect(clickTarget(buttons, 'requireOnce')).toBeNull();
    expect(
      stillAllowed(ctxOf('all'), node, buttons, key, true, buttons.always, [], {
        onceToken: 'id:appr-A',
        strategy: 'requireOnce',
      }),
    ).toBe(false);
  });

  it('属性：onceOnly 时令牌缺失/绑错实例、mode=off、已 abort、按钮改角色，任一成立即拒绝', () => {
    forAll(
      arb.record({
        token: arb.constantFrom<string | null>(null, 'id:appr-A', 'id:appr-B', 'mem:x'),
        mode: arb.constantFrom<ApprovalPolicy['mode']>('off', 'all', 'trusted'),
        aborted: arb.bool(),
        roleSwap: arb.bool(),
        strategy: arb.constantFrom<ButtonStrategy>('requireOnce', 'preferOnce', 'preferAlways'),
      }),
      ({ token, mode, aborted, roleSwap, strategy }) => {
        document.body.innerHTML = '';
        const { node, buttons } = textCard(true, true);
        const target = buttons.once!;
        if (roleSwap) target.textContent = 'Always allow';
        const ac = new AbortController();
        if (aborted) ac.abort();
        const key = cardKey({ host: 'example.com', chat: '' });
        const ok = stillAllowed(ctxOf(mode, ac.signal), node, buttons, key, true, target, [], {
          onceToken: token,
          strategy,
        });
        // 文案卡无审批 ID：id: 令牌恒绑错实例；只有 mem: 令牌 + 非 off + 未 abort + 未改角色才放行
        expect(ok).toBe(token === 'mem:x' && mode !== 'off' && !aborted && !roleSwap);
      },
    );
  });
});

describe('P2-4 组合：菜单等待中撤销 × 策略（clickAllow 异步路径）', () => {
  it('属性：等待期间切 off（守卫变 false）或 dispose（abort），任意策略零点击', async () => {
    const cases: { strategy: ButtonStrategy; revoke: 'off' | 'dispose' | 'none' }[] = [];
    for (const strategy of ['requireOnce', 'preferOnce', 'preferAlways'] as const)
      for (const revoke of ['off', 'dispose', 'none'] as const) cases.push({ strategy, revoke });
    for (const { strategy, revoke } of cases) {
      document.body.innerHTML = '';
      const node = document.createElement('div');
      node.innerHTML =
        '<button aria-haspopup="menu" aria-expanded="false" aria-controls="mc">More</button><button>Allow once</button><div id="mc" role="menu"><button role="menuitem">Always allow</button></div>';
      document.body.append(node);
      const menu = node.querySelector<HTMLElement>('[aria-haspopup]')!;
      menu.addEventListener('pointerdown', () => menu.setAttribute('aria-expanded', 'true'));
      let clicks = 0;
      for (const b of node.querySelectorAll('button')) b.addEventListener('click', () => clicks++);
      const buttons = {
        always: null,
        once: node.querySelectorAll('button')[1],
        data: false,
        state: '',
        menu,
        body: node,
        heading: '',
        surface: '',
        approvalId: '',
        muse: false,
        textRules: false,
      };
      const ac = new AbortController();
      let allowedNow = true;
      // 只有 preferAlways 打开菜单存在异步等待窗；requireOnce/preferOnce 同步点击，
      // 撤销必须发生在调用前才有意义（调用后撤销不追溯已完成的点击）。
      if (strategy !== 'preferAlways') {
        if (revoke === 'off') allowedNow = false;
        if (revoke === 'dispose') ac.abort();
      }
      const pending = clickAllow(node, buttons, strategy, () => allowedNow, ac.signal);
      if (strategy === 'preferAlways') {
        if (revoke === 'off') allowedNow = false;
        if (revoke === 'dispose') ac.abort();
      }
      const out = await pending;
      if (revoke !== 'none') {
        expect(out, `${strategy}/${revoke}`).toBeNull();
        expect(clicks, `${strategy}/${revoke}`).toBe(0);
      } else if (strategy === 'preferAlways') {
        expect(out).toBe('always');
      } else {
        // requireOnce/preferOnce 不打开永久菜单，只点 once
        expect(out).toBe('once');
      }
    }
  });
});
