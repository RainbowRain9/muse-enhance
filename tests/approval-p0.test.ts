// astra 审查 P0 回归（2026-12-17）：一次性授权绑实例、requireOnce 不回退、生命周期撤销。
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  emptyApprovalState,
  findOnceGrant,
  onceGrantMatches,
  sanitizeApprovalState,
  type OnceGrant,
} from '../src/config/approval-rules';
import {
  claimOnceGrant,
  clearMemoryOnce,
  grantOnceMemory,
  matchOnceGrant,
  restoreOnceGrant,
  saveApprovalState,
} from '../src/core/approval-store';
import { canAutoApprove, clickTarget, type ApprovalPolicy } from '../src/features/auto-approve/decide';
import { clickAllow, stillAllowed, type ScanCtx } from '../src/features/auto-approve/click';
import { cardKey, parseCard } from '../src/features/auto-approve/labels';
import { arb, forAll } from './pbt';

const grant = (approvalId: string, key = 'example.com|Chat A'): OnceGrant => ({ key, approvalId, ts: 1 });
const policy = (mode: ApprovalPolicy['mode']): ApprovalPolicy => ({
  sites: [],
  chats: [],
  actions: [],
  mode,
  includeActions: true,
});

beforeEach(() => {
  localStorage.clear();
  clearMemoryOnce();
  document.body.innerHTML = '';
});
afterEach(() => {
  clearMemoryOnce();
});

describe('P0-1 一次性授权绑具体审批实例', () => {
  it('最小反例：授权 A，同业务键不同 ID 的 B 不能消费', () => {
    const grants = [grant('appr-A')];
    expect(findOnceGrant(grants, 'example.com|Chat A', 'appr-A')).toEqual(grants[0]);
    expect(findOnceGrant(grants, 'example.com|Chat A', 'appr-B')).toBeNull();
    expect(findOnceGrant(grants, 'example.com|Chat A', '')).toBeNull();
    expect(findOnceGrant(grants, 'other.com|Chat A', 'appr-A')).toBeNull();
  });

  it('属性：任意键/ID 组合，只有键与 ID 同时相等才匹配', () => {
    forAll(
      arb.record({ key: arb.string(), id: arb.string(), cardKey: arb.string(), cardId: arb.string() }),
      ({ key, id, cardKey: ck, cardId }) => {
        const g: OnceGrant = { key, approvalId: id, ts: 0 };
        expect(onceGrantMatches(g, ck, cardId)).toBe(!!cardId && id === cardId && key === ck);
      },
    );
  });

  it('旧版纯字符串 allowOnce 安全失效；记录去重', () => {
    const out = sanitizeApprovalState({
      allowOnce: ['example.com|', grant('a'), grant('a'), { key: 'k' }, { approvalId: 'b' }, null, 7],
    });
    expect(out.allowOnce).toEqual([grant('a')]);
    expect(sanitizeApprovalState({ allowOnce: ['k1', 'k2'] }).allowOnce).toEqual([]);
  });

  it('认领防重复/跨标签：第一次认领成功，第二次（另一标签视角）失败；拒绝后可恢复', () => {
    saveApprovalState({ ...emptyApprovalState(), allowOnce: [grant('appr-A')] });
    expect(matchOnceGrant('example.com|Chat A', 'appr-B')).toBeNull();
    const token = matchOnceGrant('example.com|Chat A', 'appr-A');
    expect(token).toBe('id:appr-A');
    expect(claimOnceGrant(token!)).toBe(true);
    expect(claimOnceGrant(token!)).toBe(false);
    expect(matchOnceGrant('example.com|Chat A', 'appr-A')).toBeNull();
    restoreOnceGrant(token!, 'example.com|Chat A');
    expect(matchOnceGrant('example.com|Chat A', 'appr-A')).toBe(token);
  });

  it('无 ID 授权只在内存：单次消费、过期失效、不落盘', () => {
    const token = grantOnceMemory('k|', 1000);
    expect(matchOnceGrant('k|', '', 2000)).toBe(token);
    expect(matchOnceGrant('k|', 'appr-A', 2000)).toBeNull();
    expect(claimOnceGrant(token)).toBe(true);
    expect(matchOnceGrant('k|', '', 2000)).toBeNull();
    grantOnceMemory('k|', 1000);
    expect(matchOnceGrant('k|', '', 1000 + 61000)).toBeNull();
  });
});

describe('P0-2 requireOnce 不回退始终允许', () => {
  it('最小反例：无数据卡只有 always 时 requireOnce 返回 null', () => {
    const always = document.createElement('button');
    expect(clickTarget({ always, once: null, data: false, state: '' }, 'requireOnce')).toBeNull();
    expect(clickTarget({ always, once: null, data: false, state: '' }, 'preferOnce')).toBe(always);
  });

  it('属性：任意按钮组合，requireOnce 结果只能是 once 或 null', () => {
    const always = document.createElement('button');
    const once = document.createElement('button');
    forAll(
      arb.record({
        hasAlways: arb.bool(),
        hasOnce: arb.bool(),
        data: arb.bool(),
        state: arb.constantFrom('', 'clean', 'anomalous'),
      }),
      ({ hasAlways, hasOnce, data, state }) => {
        const out = clickTarget(
          { always: hasAlways ? always : null, once: hasOnce ? once : null, data, state },
          'requireOnce',
        );
        expect(out === null || out === once).toBe(true);
        expect(out).toBe(hasOnce ? once : null);
      },
    );
  });

  it('requireOnce 不打开永久允许菜单', async () => {
    const node = document.createElement('div');
    node.innerHTML =
      '<button aria-haspopup="menu" aria-expanded="false" aria-controls="m1">More</button><button>Always allow</button>';
    document.body.append(node);
    let pointerdowns = 0;
    node.querySelector('[aria-haspopup]')!.addEventListener('pointerdown', () => pointerdowns++);
    const buttons = {
      always: node.querySelectorAll('button')[1],
      once: null,
      data: false,
      state: '',
      menu: node.querySelector('[aria-haspopup]'),
      body: node,
      heading: '',
      surface: '',
      approvalId: '',
      muse: false,
      textRules: false,
    };
    expect(await clickAllow(node, buttons, 'requireOnce', () => true)).toBeNull();
    expect(pointerdowns).toBe(0);
  });
});

describe('P0-3 生命周期撤销与最终复核', () => {
  it('mode=off 时 canAutoApprove 恒 false（属性：任意卡/onceOnly）', () => {
    forAll(
      arb.record({
        onceOnly: arb.bool(),
        purchase: arb.constantFrom(true, false, null),
        host: arb.constantFrom('', 'example.com'),
      }),
      ({ onceOnly, purchase, host }) => {
        const card = { ...parseCard('Access example.com? Deny'), host, purchase };
        expect(canAutoApprove(policy('off'), card, onceOnly)).toBe(false);
      },
    );
  });

  it('菜单等待期间 abort：不点击、菜单关闭', async () => {
    const node = document.createElement('div');
    node.innerHTML =
      '<button aria-haspopup="menu" aria-expanded="false" aria-controls="m2">More</button><button>Allow once</button>';
    document.body.append(node);
    const menu = node.querySelector<HTMLElement>('[aria-haspopup]')!;
    menu.addEventListener('pointerdown', () => menu.setAttribute('aria-expanded', 'true'));
    let clicks = 0;
    node.querySelectorAll('button')[1].addEventListener('click', () => clicks++);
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
    const pending = clickAllow(node, buttons, 'preferAlways', () => true, ac.signal);
    ac.abort();
    expect(await pending).toBeNull();
    expect(clicks).toBe(0);
  });

  it('文案路径按钮改角色后 stillAllowed 拒绝', () => {
    const node = document.createElement('div');
    node.innerHTML = '<p>Access example.com?</p><button>Allow once</button><button>Deny</button>';
    document.body.append(node);
    const onceBtn = node.querySelectorAll('button')[0];
    const buttons = {
      always: null,
      once: onceBtn,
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
    const ctx: ScanCtx = {
      policy: () => policy('all'),
      preferAlways: () => false,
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
    const key = cardKey({ host: 'example.com', chat: '' });
    expect(stillAllowed(ctx, node, buttons, key, false, onceBtn, [], { strategy: 'preferOnce' })).toBe(true);
    onceBtn.textContent = 'Always allow';
    expect(stillAllowed(ctx, node, buttons, key, false, onceBtn, [], { strategy: 'preferOnce' })).toBe(false);
  });
});
