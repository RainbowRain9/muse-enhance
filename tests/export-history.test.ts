import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { closeExportDialog, openExportDialog } from '../src/features/export/dialog';
import { assessHistory, backfillHistory, mergeHistoryRefs } from '../src/features/export/history';
import { renderJson } from '../src/features/export/json';
import { planPng } from '../src/features/export/layout';
import { renderMarkdown } from '../src/features/export/markdown';
import { buildPrintDocument } from '../src/features/export/print';
import { ExportSession } from '../src/features/export/session';
import type { MuseConfig } from '../src/types/config';
import type { MessageRef } from '../src/types/export';
import { arb, forAll } from './pbt';

const cfg = (): MuseConfig => ({ ...DEFAULTS });
const ref = (id: string): MessageRef => {
  const element = document.createElement('div');
  element.dataset.messageId = id;
  element.innerHTML = `<p>内容 ${id}</p>`;
  return { key: `id-${id}`, order: 0, role: 'user', element, preview: id, timestamp: null, streaming: null };
};
const refs = (from: number, to: number): MessageRef[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ref(`m${from + i}`));

/** 可滚动容器替身：scrollTop 赋值计数，几何可控（happy-dom 无布局）。 */
function scroller(opts: { top?: number; height?: number; client?: number; id?: string } = {}) {
  const el = document.createElement('div');
  el.id = opts.id ?? 'hatch-chat-scroll';
  el.style.overflowY = 'auto';
  let top = opts.top ?? 1600;
  const state = { sets: 0, height: opts.height ?? 2000 };
  Object.defineProperties(el, {
    clientHeight: { configurable: true, get: () => opts.client ?? 400 },
    scrollHeight: { configurable: true, get: () => state.height },
    scrollTop: {
      configurable: true,
      get: () => top,
      set: (v: number) => {
        state.sets++;
        top = Math.max(0, Math.min(v, Math.max(0, state.height - (opts.client ?? 400))));
      },
    },
  });
  document.body.appendChild(el);
  return { el, state, top: () => top };
}
const instant = async (): Promise<void> => {};
const discoverOf = (container: HTMLElement, queue: MessageRef[][]) => {
  let i = 0;
  return vi.fn(() => ({
    refs: queue[Math.min(i++, queue.length - 1)],
    coverage: 'unverified' as const,
    warnings: [{ code: 'HISTORY_UNVERIFIED' as const }],
    truncated: false,
    container,
  }));
};

beforeEach(() => {
  history.pushState({}, '', '/');
  document.body.innerHTML = '';
});
afterEach(() => {
  closeExportDialog();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  vi.restoreAllMocks();
});

describe('历史补采授权门禁与降级（R12）', () => {
  it('未授权：零滚动、零发现、零采集', async () => {
    const { el, state } = scroller();
    const discover = discoverOf(el, [refs(0, 9)]);
    const capture = vi.fn(() => true);
    const r = await backfillHistory({
      authorized: false,
      container: el,
      refs: refs(5, 9),
      discover,
      capture,
      wait: instant,
    });
    expect(r.outcome).toBe('unsupported');
    expect(state.sets).toBe(0);
    expect(discover).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalled();
  });

  it('判定不可靠即降级手动：非精确容器/本地身份/不可滚动均零滚动', async () => {
    for (const setup of [
      () => {
        const s = scroller({ id: 'other' });
        return { ...s, list: refs(0, 4) };
      },
      () => {
        const s = scroller();
        const list = refs(0, 4);
        list[0].key = 'local-1';
        return { ...s, list };
      },
      () => {
        const s = scroller({ height: 420 });
        return { ...s, list: refs(0, 4) };
      },
      () => {
        const s = scroller({ client: 100 });
        return { ...s, list: refs(0, 4) };
      },
    ]) {
      const { el, state, list } = setup();
      expect(assessHistory(el, list)).not.toBeNull();
      const discover = discoverOf(el, [refs(0, 4)]);
      const r = await backfillHistory({ authorized: true, container: el, refs: list, discover, wait: instant });
      expect(r.outcome).toBe('unsupported');
      expect(r.reason).toBeTruthy();
      expect(state.sets).toBe(0);
      expect(discover).not.toHaveBeenCalled();
      el.remove();
    }
  });

  it('程序滚动不生效（overflow 假象）降级且恢复位置', async () => {
    const { el } = scroller();
    Object.defineProperty(el, 'scrollTop', { get: () => 1600, set: () => {} });
    const r = await backfillHistory({
      authorized: true,
      container: el,
      refs: refs(5, 9),
      discover: discoverOf(el, [refs(0, 9)]),
      wait: instant,
    });
    expect(r.outcome).toBe('unsupported');
    expect(r.added).toBe(0);
  });
});

describe('历史补采合并与覆盖度诚实', () => {
  it('属性：重叠窗口合并保序无重复，无重叠返回 null', () => {
    forAll(arb.tuple(arb.int(2, 12), arb.int(0, 10)), ([n, raw]) => {
      const cut = 1 + (raw % (n - 1));
      const all = refs(0, n - 1);
      const merged = mergeHistoryRefs(all.slice(cut), all.slice(0, cut + 1))!;
      expect(merged.map((r) => r.key)).toEqual(all.map((r) => r.key));
      expect(new Set(merged.map((r) => r.key)).size).toBe(n);
      expect(mergeHistoryRefs(refs(50, 55), refs(0, 4))).toBeNull();
    });
  });

  it('逐窗补采到无新增：新增计数、保序、恢复位置、覆盖度不虚报', async () => {
    const { el, top } = scroller();
    const initial = refs(10, 19);
    for (const r of initial) el.appendChild(r.element);
    const captured: string[] = [];
    const discover = discoverOf(el, [refs(5, 14), refs(0, 9), refs(0, 9), refs(0, 9), refs(0, 9)]);
    const r = await backfillHistory({
      authorized: true,
      container: el,
      refs: initial,
      discover,
      wait: instant,
      capture: (m) => {
        captured.push(m.key);
        return true;
      },
    });
    expect(r.outcome).toBe('exhausted');
    expect(r.added).toBe(10);
    expect(r.refs.map((m) => m.key)).toEqual(refs(0, 19).map((m) => m.key));
    expect(r.coverage).toBe('unverified'); // 连续无新增不证明完整（§6.6）
    expect(r.warnings.map((w) => w.code)).toEqual(['HISTORY_UNVERIFIED']);
    expect(new Set(captured).size).toBe(20); // 每条只快照一次
    expect(top()).toBe(1600); // 恢复原滚动位置
    expect(r.restored).toBe(true);
  });

  it('身份断裂：保留已采、partial、恢复位置', async () => {
    const { el, top } = scroller();
    const r = await backfillHistory({
      authorized: true,
      container: el,
      refs: refs(10, 19),
      discover: discoverOf(el, [refs(0, 4)]),
      wait: instant,
    });
    expect(r.outcome).toBe('identity-lost');
    expect(r.coverage).toBe('partial');
    expect(r.warnings.map((w) => w.code)).toContain('HISTORY_PARTIAL');
    expect(r.refs).toHaveLength(10);
    expect(top()).toBe(1600);
  });
});

describe('历史补采有界与取消', () => {
  it('步数/时长/条数上限均 partial + LIMIT_REACHED 且恢复位置', async () => {
    {
      // 步数
      const { el, top } = scroller({ height: 100000, top: 90000 });
      let start = 100;
      const discover = vi.fn(() => {
        start -= 5;
        return {
          refs: refs(start, start + 9),
          coverage: 'unverified' as const,
          warnings: [],
          truncated: false,
          container: el,
        };
      });
      const r = await backfillHistory({
        authorized: true,
        container: el,
        refs: refs(100, 109),
        discover,
        wait: instant,
        limits: { steps: 3 },
      });
      expect(r.outcome).toBe('limit');
      expect(r.steps).toBe(3);
      expect(r.coverage).toBe('partial');
      expect(r.warnings.map((w) => w.code)).toContain('LIMIT_REACHED');
      expect(top()).toBe(90000);
      el.remove();
    }
    {
      // 时长
      const { el } = scroller({ height: 100000, top: 90000 });
      let t = 0;
      const r = await backfillHistory({
        authorized: true,
        container: el,
        refs: refs(10, 19),
        wait: instant,
        discover: discoverOf(el, [refs(5, 14), refs(0, 9)]),
        now: () => (t += 20000),
        limits: { durationMs: 30000 },
      });
      expect(r.outcome).toBe('limit');
      expect(r.reason).toContain('时长');
      el.remove();
    }
    {
      // 条数
      const { el } = scroller();
      const r = await backfillHistory({
        authorized: true,
        container: el,
        refs: refs(10, 19),
        wait: instant,
        discover: discoverOf(el, [refs(5, 14)]),
        limits: { messages: 15 },
      });
      expect(r.outcome).toBe('limit');
      expect(r.coverage).toBe('partial');
      el.remove();
    }
    {
      // 正文总量（capture 返回 false）
      const { el } = scroller();
      const r = await backfillHistory({
        authorized: true,
        container: el,
        refs: refs(10, 19),
        wait: instant,
        discover: discoverOf(el, [refs(0, 9)]),
        capture: () => false,
      });
      expect(r.outcome).toBe('limit');
      expect(r.steps).toBe(0);
      el.remove();
    }
  });

  it('取消与用户滚动均停止、partial、恢复位置', async () => {
    {
      // 显式取消
      const { el, top } = scroller();
      const ctrl = new AbortController();
      const r = await backfillHistory({
        authorized: true,
        container: el,
        refs: refs(10, 19),
        signal: ctrl.signal,
        discover: discoverOf(el, [refs(5, 14), refs(0, 9)]),
        wait: async () => {
          ctrl.abort();
        },
      });
      expect(r.outcome).toBe('cancelled');
      expect(r.coverage).toBe('partial');
      expect(top()).toBe(1600);
      el.remove();
    }
    {
      // 用户 wheel 抢滚动
      const { el, top } = scroller();
      const r = await backfillHistory({
        authorized: true,
        container: el,
        refs: refs(10, 19),
        discover: discoverOf(el, [refs(5, 14), refs(0, 9)]),
        wait: async () => {
          el.dispatchEvent(new Event('wheel'));
        },
      });
      expect(r.outcome).toBe('interrupted');
      expect(r.coverage).toBe('partial');
      expect(top()).toBe(1600);
      el.remove();
    }
  });

  it('路由失效不向新页面恢复滚动', async () => {
    const { el, state } = scroller();
    let valid = true;
    const r = await backfillHistory({
      authorized: true,
      container: el,
      refs: refs(10, 19),
      valid: () => valid,
      discover: discoverOf(el, [refs(5, 14)]),
      wait: async () => {
        valid = false;
      },
    });
    expect(r.outcome).toBe('identity-lost');
    expect(r.restored).toBe(false);
    expect(state.sets).toBe(1); // 只有补采那一步，没有恢复写入
  });
});

describe('补采与四格式集成', () => {
  const msg = (id: string, role: string, text: string) =>
    `<div data-message-item data-message-id="${id}" data-message-role="${role}"><p>${text}</p></div>`;

  it('虚拟列表卸载后仍从逐窗快照导出，Markdown/JSON/PNG/PDF 一致不虚报', async () => {
    document.body.innerHTML = `<div id="hatch-chat-scroll" style="overflow-y:auto">${msg('b', 'assistant', '较新回复')}${msg('c', 'user', '最新问题')}</div>`;
    const el = document.getElementById('hatch-chat-scroll')!;
    let top = 1600;
    Object.defineProperties(el, {
      clientHeight: { configurable: true, get: () => 400 },
      scrollHeight: { configurable: true, get: () => 2000 },
      scrollTop: {
        get: () => top,
        set: (v: number) => {
          top = Math.max(0, Math.min(v, 1600));
          // 宿主虚拟列表：滚到顶部附近才挂载更早消息 a
          if (top < 400 && !el.querySelector('[data-message-id="a"]'))
            el.insertAdjacentHTML('afterbegin', msg('a', 'user', '更早的问题'));
        },
      },
    });
    const session = new ExportSession();
    expect(session.index()).toBe(true);
    expect(session.refs).toHaveLength(2);
    const result = await session.backfill(true, 'placeholder', new AbortController().signal);
    expect(result?.outcome).toBe('exhausted');
    expect(result?.added).toBe(1);
    expect(session.refs.map((r) => r.key)).toEqual(['id-a', 'id-b', 'id-c']);
    expect(session.coverage).toBe('unverified');
    expect(top).toBe(1600); // 恢复位置
    el.querySelector('[data-message-id="a"]')!.remove(); // 虚拟列表卸载已补采消息
    const snap = await session.collect(session.refs, { scope: 'loaded', title: 't', imagePolicy: 'placeholder' });
    expect(snap).not.toBeNull();
    expect(snap!.messages).toHaveLength(3);
    expect(snap!.coverage).toBe('unverified');
    const md = renderMarkdown(snap!, { frontmatter: true, timestamps: false });
    expect(md).toContain('更早的问题');
    expect(md).toContain('无法确认是否包含全部历史');
    expect(md).not.toContain('已导出全部');
    const json = JSON.parse(renderJson(snap!)) as { coverage: string; messageCount: number };
    expect(json.coverage).toBe('unverified');
    expect(json.messageCount).toBe(3);
    const plan = planPng(snap!, { width: 720, theme: 'light', timestamps: false, measure: (t) => t.length * 10 });
    expect(plan.shards.length).toBeGreaterThan(0);
    const doc = document.implementation.createHTMLDocument('t');
    buildPrintDocument(doc, snap!, { theme: 'light', timestamps: false, title: 't', docTitle: 't' });
    expect(doc.body.textContent).toContain('更早的问题');
    expect(doc.body.textContent).toContain('无法确认是否包含全部历史');
  });

  it('窗口授权门禁：未勾选按钮禁用；勾选后不可判定降级提示且不滚动', async () => {
    document.body.innerHTML = `<div id="hatch-chat-scroll">${msg('a', 'user', '问题')}${msg('b', 'assistant', '回复')}</div>`;
    const root = openExportDialog(cfg())!;
    const btn = root.querySelector<HTMLButtonElement>('[data-act="history"]')!;
    const box = root.querySelector<HTMLInputElement>('[data-opt="history"]')!;
    expect(box.checked).toBe(false);
    expect(btn.disabled).toBe(true);
    box.click();
    expect(btn.disabled).toBe(false);
    btn.click();
    await new Promise((r) => setTimeout(r, 20));
    const status = root.querySelector('.mcb-export-status')?.textContent ?? '';
    expect(status).toContain('未自动补采');
    expect(status).toContain('手动上滚');
    expect(box.checked).toBe(false); // 授权用后即清
    expect(document.getElementById('hatch-chat-scroll')!.scrollTop).toBe(0);
  });

  it('源码门禁：history 不产出 verified、不点击宿主、不联网', () => {
    const src = readFileSync('src/features/export/history.ts', 'utf8');
    expect(src).not.toContain("'verified'");
    expect(src).not.toContain('.click(');
    expect(src).not.toMatch(/fetch\(|XMLHttpRequest|WebSocket|sendBeacon/);
  });
});
