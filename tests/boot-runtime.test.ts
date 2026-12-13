import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { bootLegacyRuntime } from '../src/legacy/boot-runtime.js';

/**
 * boot-runtime 在 happy-dom 中没有真实布局：所有参与识别/收敛的元素都必须显式
 * mock getBoundingClientRect，并给需要 isVisible() 的节点补 opacity: 1
 * （happy-dom 的 computed opacity 默认为空串，Number('') === 0 会被判定为不可见）。
 */
const config = { ...DEFAULTS };

function rect(el: Element, x: number, y: number, width: number, height: number): void {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(new DOMRect(x, y, width, height));
}

function triggerRefresh(): void {
  window.dispatchEvent(new Event('resize'));
}

async function waitFor(assertion: () => void): Promise<void> {
  triggerRefresh();
  await vi.waitFor(assertion, { timeout: 4000, interval: 25 });
}

beforeAll(() => {
  bootLegacyRuntime({ config });
});

beforeEach(() => {
  document.body.replaceChildren();
  document.documentElement.classList.remove('mcb-bubbles');
});

afterEach(() => {
  vi.restoreAllMocks();
});

function shortUserMessageFixture(): {
  scroll: HTMLElement;
  row: HTMLElement;
  shell: HTMLElement;
  bubble: HTMLElement;
  actions: HTMLElement;
} {
  document.body.innerHTML = `
    <div id="hatch-chat-scroll" role="log" style="opacity: 1">
      <div data-message-item data-message-role="user" id="row">
        <div id="shell">
          <div id="bubble"><p>这是一条二十四个字的用户短消息内容用于回归测试啊</p></div>
          <div id="actions" style="display: none"><button id="reply" type="button" aria-label="回复">↩</button></div>
        </div>
      </div>
    </div>`;
  const scroll = document.getElementById('hatch-chat-scroll')!;
  const row = document.getElementById('row')!;
  const shell = document.getElementById('shell')!;
  const bubble = document.getElementById('bubble')!;
  const actions = document.getElementById('actions')!;
  rect(scroll, 72, 0, 848, 678);
  rect(row, 72, 100, 848, 72);
  rect(shell, 72, 100, 848, 72);
  rect(bubble, 572, 100, 248, 48);
  rect(actions, 572, 156, 64, 24);
  rect(document.getElementById('reply')!, 580, 158, 40, 20);
  bubble.style.borderRadius = '12px';
  bubble.style.backgroundColor = '#ffffff';
  return { scroll, row, shell, bubble, actions };
}

describe('legacy runtime action bars and message surfaces', () => {
  it('never marks the short-message layout shell as an action bar and keeps a single inner surface', async () => {
    const { scroll, row, shell, bubble, actions } = shortUserMessageFixture();

    await waitFor(() => {
      expect(actions.dataset.mcbActions).toBe('true');
      expect(bubble.dataset.mcbMsgSurface).toBe('user');
    });

    // 操作栏只允许落在纯按钮包装上，外层布局壳/消息行/滚动容器都不得被标成操作栏。
    expect(shell.hasAttribute('data-mcb-actions')).toBe(false);
    expect(row.hasAttribute('data-mcb-actions')).toBe(false);
    expect(scroll.hasAttribute('data-mcb-actions')).toBe(false);

    // 短消息只允许一个内层表面标记，行与外壳不得同时带框。
    const surfaces = [...row.querySelectorAll('[data-mcb-msg-surface]')];
    expect(surfaces).toHaveLength(1);
    expect(surfaces[0]).toBe(bubble);
    expect(row.hasAttribute('data-mcb-msg-surface')).toBe(false);
    expect(shell.hasAttribute('data-mcb-msg-surface')).toBe(false);
    expect(bubble.parentElement?.closest('[data-mcb-msg-surface]')).toBeNull();
    expect(bubble.querySelector('[data-mcb-msg-surface]')).toBeNull();
  });

  it('recognizes a rounded media bubble without painted background instead of the action-bar shell', async () => {
    document.body.innerHTML = `
      <div id="hatch-chat-scroll" role="log" style="opacity: 1">
        <div data-message-item data-message-role="assistant" id="row">
          <div id="shell">
            <div id="media" style="border-radius: 16px"><img id="pic" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></div>
            <div id="actions" style="display: none"><button id="more" type="button" aria-label="更多">…</button></div>
          </div>
        </div>
      </div>`;
    const scroll = document.getElementById('hatch-chat-scroll')!;
    const row = document.getElementById('row')!;
    const shell = document.getElementById('shell')!;
    const media = document.getElementById('media')!;
    const actions = document.getElementById('actions')!;
    rect(scroll, 72, 0, 848, 678);
    rect(row, 72, 100, 848, 360);
    rect(shell, 72, 100, 848, 360);
    rect(media, 100, 110, 400, 300);
    rect(actions, 600, 420, 64, 24);
    rect(document.getElementById('more')!, 608, 422, 40, 20);

    await waitFor(() => {
      expect(actions.dataset.mcbActions).toBe('true');
      expect(media.dataset.mcbMsgSurface).toBe('assistant');
    });

    const surfaces = [...row.querySelectorAll('[data-mcb-msg-surface]')];
    expect(surfaces).toHaveLength(1);
    expect(surfaces[0]).toBe(media);
    expect(row.hasAttribute('data-mcb-msg-surface')).toBe(false);
    expect(shell.hasAttribute('data-mcb-msg-surface')).toBe(false);
    // 表面标记绝不能落在包含操作栏的通栏壳上。
    expect(media.contains(actions)).toBe(false);
    expect(shell.hasAttribute('data-mcb-actions')).toBe(false);
    expect(row.hasAttribute('data-mcb-actions')).toBe(false);
  });
});

describe('legacy runtime transient chat UI markers', () => {
  it('marks the AI loading dots capsule with data-mcb-loading-bubble', async () => {
    document.body.innerHTML = `
      <div id="hatch-chat-scroll" role="log" style="opacity: 1">
        <div id="loading" role="status" style="opacity: 1; border-radius: 12px">
          <span class="dot"></span><span class="dot"></span><span class="dot"></span>
        </div>
      </div>`;
    const scroll = document.getElementById('hatch-chat-scroll')!;
    const loading = document.getElementById('loading')!;
    rect(scroll, 0, 0, 848, 678);
    rect(loading, 100, 200, 60, 24);
    for (const dot of [...loading.children]) rect(dot, 110, 208, 6, 6);

    await waitFor(() => expect(loading.dataset.mcbLoadingBubble).toBe('1'));
  });

  it('marks the 查看更多 floating control above the composer', async () => {
    document.body.innerHTML = `
      <div id="hatch-chat-scroll" role="log" style="opacity: 1"></div>
      <textarea id="composer" style="opacity: 1"></textarea>
      <button id="more" type="button" style="opacity: 1; border-radius: 12px">查看更多</button>`;
    const scroll = document.getElementById('hatch-chat-scroll')!;
    const composer = document.getElementById('composer')!;
    const more = document.getElementById('more')!;
    rect(scroll, 0, 0, 848, 678);
    rect(composer, 300, 700, 400, 40);
    rect(more, 500, 620, 100, 32);

    await waitFor(() => expect(more.dataset.mcbScrollBottom).toBe('1'));
  });
});

describe('legacy runtime bubbles switch', () => {
  async function waitForInitialMarkers(): Promise<{ row: HTMLElement; bubble: HTMLElement }> {
    const { row, bubble, actions } = shortUserMessageFixture();
    await waitFor(() => {
      expect(actions.dataset.mcbActions).toBe('true');
      expect(bubble.dataset.mcbMsgSurface).toBe('user');
    });
    return { row, bubble };
  }

  it('clears action-bar markers when bubbles is disabled', async () => {
    const { row } = await waitForInitialMarkers();
    config.bubbles = false;
    try {
      await waitFor(() => {
        expect(document.querySelector('[data-mcb-actions]')).toBeNull();
        expect(document.querySelector('[data-mcb-actions-mode]')).toBeNull();
        expect(document.querySelector('[data-mcb-actions-parent]')).toBeNull();
        expect(row.hasAttribute('data-mcb-action-done')).toBe(false);
      });
    } finally {
      config.bubbles = true;
    }
  });

  // 回归要求：关闭「两侧对话布局」后必须主动清除已写入的表面标记。
  // 当前 markMessageSurfaces()（src/legacy/boot-runtime.js:1934）没有 cfg.bubbles 守卫/清理，
  // 因此本用例目前为红；按任务约定不放宽断言，冲突记录在 FixResult.risks。
  it('clears message-surface markers when bubbles is disabled', async () => {
    const { row } = await waitForInitialMarkers();
    config.bubbles = false;
    try {
      await waitFor(() => {
        expect(row.hasAttribute('data-mcb-msg-surface')).toBe(false);
        expect(document.querySelector('[data-mcb-msg-surface]')).toBeNull();
      });
    } finally {
      config.bubbles = true;
    }
  });
});
