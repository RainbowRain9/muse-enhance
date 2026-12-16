// 自动审批 AA5：后台审批。面板预览展开（一轮一张）、「检阅」横幅、审批页签 / 头像路径、
// hiddenPending 减去本页见过的、10 秒 / 10 分钟两段冷却、approvalBackground 关闭全部不动。
import { describe, expect, it, afterEach, beforeEach, vi } from 'vitest';
import { emptyApprovalState } from '../src/config/approval-rules';
import { loadApprovalState, saveApprovalRules, saveApprovalState } from '../src/core/approval-store';
import { approvalPlugin, scanNow } from '../src/features/auto-approve';
import { forceApprovalDataLevel } from '../src/features/auto-approve/data';
import type { MuseConfig } from '../src/types/config';

const cfgRef = {
  current: {
    approvalMode: 'trusted',
    approvalActions: false,
    approvalAlways: true,
    approvalBackground: true,
  } as MuseConfig,
};
const pctx = () => ({ getConfig: () => ({ ...cfgRef.current }) as MuseConfig, isDark: () => false });

/** 右侧审批面板：一张 panel 面卡 + 预览行。 */
function panelSection(previews: { text: string; policy?: string; id?: string }[]): void {
  const section = document.createElement('section');
  const card = document.createElement('div');
  card.setAttribute('data-testid', 'hatch-inline-approval-card');
  card.setAttribute('data-hatch-approval-surface', 'panel');
  section.append(card);
  for (const p of previews) {
    const row = document.createElement('button');
    row.setAttribute('aria-expanded', 'false');
    row.textContent = p.text;
    if (p.policy) row.setAttribute('data-mcb-aa-policy', p.policy);
    if (p.id) row.setAttribute('data-mcb-aa-approval-id', p.id);
    section.append(row);
  }
  document.body.append(section);
}

/** 「N 项工作需要检阅」横幅。 */
function banner(withButton = true): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('data-testid', 'hatch-inline-approval-card');
  el.setAttribute('data-hatch-background-approval-surface', 'true');
  el.textContent = '3 项工作需要检阅';
  if (withButton) {
    const btn = document.createElement('button');
    btn.textContent = '检阅';
    el.append(btn);
  }
  document.body.append(el);
  return el;
}

/** 审批页签与头像（横幅缺失时的后台入口）。 */
function tabAndAvatar(): { tab: HTMLElement; avatar: HTMLElement } {
  const tab = document.createElement('button');
  tab.setAttribute('aria-pressed', 'false');
  tab.setAttribute('aria-label', '承認');
  const avatar = document.createElement('div');
  avatar.setAttribute('data-hatch-avatar-interaction', 'true');
  document.body.append(tab, avatar);
  return { tab, avatar };
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};

function clickSpy(): { count: (el?: Element) => number; restore: () => void; els: Element[] } {
  const els: Element[] = [];
  const orig = HTMLElement.prototype.click;
  HTMLElement.prototype.click = function (this: HTMLElement) {
    els.push(this);
    return true;
  };
  return {
    els,
    count: (el?: Element) => (el ? els.filter((e) => e === el).length : els.length),
    restore: () => {
      HTMLElement.prototype.click = orig;
    },
  };
}

beforeEach(() => {
  document.body.innerHTML = '';
  saveApprovalRules({ sites: [], chats: [], actions: [] });
  saveApprovalState(emptyApprovalState());
  cfgRef.current = {
    approvalMode: 'trusted',
    approvalActions: false,
    approvalAlways: true,
    approvalBackground: true,
  } as MuseConfig;
  forceApprovalDataLevel('B');
});
afterEach(() => {
  approvalPlugin.dispose?.();
  forceApprovalDataLevel(null);
  vi.restoreAllMocks();
});

describe('面板预览（reviewPreviews）', () => {
  it('可信的预览行被展开，一轮只展开一张、单张 5 秒冷却；不可信的进等待', async () => {
    // 站点规则让两条预览都可信
    saveApprovalRules({
      sites: [{ id: 's', host: 'a.example', sub: false, chats: [], on: true }],
      chats: [],
      actions: [],
    });
    panelSection([
      { text: 'Access a.example?', id: 'p1' },
      { text: 'Access a.example?', id: 'p2' },
      { text: 'Post to somewhere?' },
    ]);
    const spy = clickSpy();
    approvalPlugin.init?.(pctx());
    scanNow();
    await flush();
    expect(spy.count()).toBe(1);
    // 单张预览 5 秒冷却：立刻再扫不展开
    scanNow();
    await flush();
    expect(spy.count()).toBe(1);
    // 越过冷却：本轮 trusted=0 → 展开第二条（一轮只一张）
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 6 * 1000);
    scanNow();
    await flush();
    expect(spy.count()).toBe(2);
    expect(spy.els.every((e) => e.getAttribute('aria-expanded') === 'false')).toBe(true);
    spy.restore();
    // 不可信的第三条出现在等待与活动记录
    expect(loadApprovalState().log.some((e) => e.key.startsWith('Post to somewhere') && e.result === 'pending')).toBe(
      true,
    );
  });

  it('approvalBackground 关闭：预览不展开、横幅与页签不点', async () => {
    saveApprovalRules({
      sites: [{ id: 's', host: 'a.example', sub: false, chats: [], on: true }],
      chats: [],
      actions: [],
    });
    panelSection([{ text: 'Access a.example?', id: 'p1' }]);
    banner();
    document.documentElement.setAttribute('data-mcb-aa-pending', 'p9');
    const spy = clickSpy();
    cfgRef.current = { ...cfgRef.current, approvalBackground: false } as MuseConfig;
    approvalPlugin.init?.(pctx());
    scanNow();
    await flush();
    scanNow();
    await flush();
    expect(spy.count()).toBe(0);
    spy.restore();
  });
});

describe('后台入口与冷却（openBackgroundApproval）', () => {
  it('有「检阅」横幅就点它；10 秒冷却住连续扫描；面板打开又关上后同一批 10 分钟内不反复', async () => {
    document.documentElement.setAttribute('data-mcb-aa-pending', 'p1 p2');
    const bannerEl = banner();
    const reviewBtn = bannerEl.querySelector('button') as HTMLElement;
    const spy = clickSpy();
    approvalPlugin.init?.(pctx());
    scanNow();
    await flush();
    expect(spy.count(reviewBtn)).toBe(1);
    // 10 秒冷却：马上再扫不点（横幅还在）
    scanNow();
    await flush();
    expect(spy.count(reviewBtn)).toBe(1);
    // 越过 10 秒重试窗 → 点第二次（blocked 窗口未设：面板还没开过）
    let now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 20 * 1000);
    scanNow();
    await flush();
    expect(spy.count(reviewBtn)).toBe(2);
    // 面板打开了（预览行在场 → panelOpen）：每轮记 blocked；面板关上后同签名 10 分钟内不再点
    panelSection([{ text: 'Post to somewhere?', id: 'p3' }]);
    scanNow();
    await flush();
    document.body.querySelector('section')?.remove();
    now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 40 * 1000);
    scanNow();
    await flush();
    expect(spy.count(reviewBtn)).toBe(2);
    // 越过 10 分钟 blocked 窗口 → 再点
    vi.spyOn(Date, 'now').mockReturnValue(now + 11 * 60 * 1000);
    scanNow();
    await flush();
    expect(spy.count(reviewBtn)).toBe(3);
    spy.restore();
  });

  it('画面外待审减去本页见过的：无横幅时切审批页签；已打开（aria-pressed）就不点', async () => {
    document.documentElement.setAttribute('data-mcb-aa-pending', 'p5');
    const { tab } = tabAndAvatar();
    const spy = clickSpy();
    approvalPlugin.init?.(pctx());
    scanNow();
    await flush();
    expect(spy.count(tab)).toBe(1);
    // 已在审批页（aria-pressed=true）→ 不点
    tab.setAttribute('aria-pressed', 'true');
    scanNow();
    await flush();
    expect(spy.count(tab)).toBe(1);
    spy.restore();
  });

  it('本页出现过的审批不算画面外（seenIds 扣除）：面板里已有其预览行 → 不点页签', async () => {
    document.documentElement.setAttribute('data-mcb-aa-pending', 'p5');
    // 预览行带 p5 的审批 ID → rememberSeen 记住 → hidden 扣除后为空
    panelSection([{ text: 'Post to somewhere?', id: 'p5' }]);
    const { tab } = tabAndAvatar();
    const spy = clickSpy();
    approvalPlugin.init?.(pctx());
    scanNow();
    await flush();
    scanNow();
    await flush();
    expect(spy.count(tab)).toBe(0);
    spy.restore();
  });
});
