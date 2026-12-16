import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { FONT_PRESETS, MONO_PRESETS } from '../src/config/presets';
import { bootRuntime, type RuntimeHandle } from '../src/runtime';

const config = { ...DEFAULTS };
let runtime: RuntimeHandle;

function rect(el: Element, x: number, y: number, width: number, height: number): void {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(new DOMRect(x, y, width, height));
}

async function waitFor(assertion: () => void): Promise<void> {
  runtime.refreshNow();
  await vi.waitFor(assertion, { timeout: 1000, interval: 10 });
}

beforeAll(() => {
  runtime = bootRuntime({ config });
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

  it('clears pointer-events-none scroll-affordance fades, styles chat_scroll_to_bottom (9条消息) and marks right status panel', async () => {
    const prevBgMode = config.bgMode;
    const prevBgScope = config.bgScope;
    config.bgMode = 'color';
    config.bgScope = 'global';
    try {
      document.body.innerHTML = `
        <div data-hatch-pane-frame="true">
          <div data-hatch-chat-content="true" id="pane" style="opacity: 1">
            <div id="top-fade" class="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b to-transparent" style="pointer-events: none; --tw-gradient-from: var(--hatch-panel-bg); opacity: 1"></div>
            <div id="hatch-chat-scroll" role="log" style="opacity: 1"></div>
            <div data-hatch-chat-scroll-affordance="true" id="affordance" class="pointer-events-none relative shrink-0 px-8" style="pointer-events: none; opacity: 1">
              <div data-hatch-chat-column="true" class="mx-auto w-full max-w-3xl min-w-0 relative h-full">
                <div class="pointer-events-auto">
                  <div id="bottom-fade" class="pointer-events-none absolute inset-x-0 -top-12 h-20 bg-gradient-to-t to-transparent" style="pointer-events: none; --tw-gradient-from: var(--hatch-panel-bg); opacity: 1"></div>
                  <div class="absolute inset-x-0 -top-12 flex justify-center">
                    <button id="scroll-btn" type="button" data-slot="button" data-pel-click="chat_scroll_to_bottom" style="opacity: 1">
                      <span><span>9条消息</span></span>
                      <span><svg viewBox="0 0 24 24" fill="currentColor" width="15" height="15"><path d="M19.38 8.38L12 15.76L4.62 8.38Z"></path></svg></span>
                    </button>
                  </div>
                </div>
                <div id="bottom-solid" class="pointer-events-none absolute inset-x-0 bottom-0 h-10" style="pointer-events: none; background-color: var(--hatch-panel-bg); opacity: 1"></div>
              </div>
            </div>
            <div id="composer-wrap" style="opacity: 1"><textarea id="composer" style="opacity: 1"></textarea></div>
          </div>
          <div data-hatch-status-panel-surface="true" id="right-panel" style="opacity: 1"><div>Kain</div></div>
        </div>`;
      const pane = document.getElementById('pane')!;
      const scroll = document.getElementById('hatch-chat-scroll')!;
      const topFade = document.getElementById('top-fade')!;
      const affordance = document.getElementById('affordance')!;
      const bottomFade = document.getElementById('bottom-fade')!;
      const bottomSolid = document.getElementById('bottom-solid')!;
      const scrollBtn = document.getElementById('scroll-btn')!;
      const composer = document.getElementById('composer')!;
      const rightPanel = document.getElementById('right-panel')!;
      rect(pane, 72, 0, 848, 760);
      rect(scroll, 72, 0, 848, 660);
      rect(topFade, 72, 0, 848, 64);
      rect(affordance, 72, 660, 848, 96);
      rect(bottomFade, 104, 612, 784, 80);
      rect(bottomSolid, 104, 720, 784, 40);
      rect(scrollBtn, 440, 612, 96, 32);
      rect(composer, 120, 700, 720, 44);
      rect(rightPanel, 920, 0, 320, 760);

      await waitFor(() => {
        expect(affordance.dataset.mcbComposerDock).toBe('1');
        expect(bottomFade.dataset.mcbComposerDock).toBe('1');
        expect(bottomSolid.dataset.mcbComposerDock).toBe('1');
        expect(topFade.dataset.mcbComposerDock).toBe('1');
        expect(scrollBtn.dataset.mcbScrollBottom).toBe('1');
        expect(rightPanel.dataset.mcbBgSide).toBe('1');
      });

      expect(scrollBtn.hasAttribute('data-mcb-composer-dock')).toBe(false);
      const css = document.getElementById('mcb-style')?.textContent || '';
      expect(css).toContain('[data-hatch-chat-scroll-affordance="true"] .pointer-events-none');
      expect(css).toContain('[data-pel-click="chat_scroll_to_bottom"]');
      expect(css).toContain('var(--mcb-composer-bg, #ffffff94)');
    } finally {
      config.bgMode = prevBgMode;
      config.bgScope = prevBgScope;
    }
  });

  it('recognizes an SVG dot-cluster loading capsule', async () => {
    document.body.innerHTML = `
      <div id="hatch-chat-scroll" role="log" style="opacity: 1">
        <div id="row">
          <div id="capsule" style="opacity: 1; border-radius: 14px">
            <svg id="dots" viewBox="0 0 36 12" width="36" height="12"><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="30" cy="6" r="3"/></svg>
          </div>
        </div>
      </div>`;
    const scroll = document.getElementById('hatch-chat-scroll')!;
    const row = document.getElementById('row')!;
    const capsule = document.getElementById('capsule')!;
    const dots = document.getElementById('dots')!;
    rect(scroll, 0, 0, 848, 678);
    rect(row, 0, 200, 848, 36);
    rect(capsule, 24, 204, 56, 28);
    rect(dots, 34, 212, 36, 12);

    await waitFor(() => expect(capsule.dataset.mcbLoadingBubble).toBe('1'));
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

describe('web font loading policy', () => {
  const url = 'https://example.com/mcb-font.css';
  const fontLinks = () =>
    [...document.head.querySelectorAll<HTMLLinkElement>('link[data-mcb-font-link]')].map((l) => l.href);

  it('ships every downloadable preset from jsDelivr with a pinned version, online fonts first and system fonts named by device', () => {
    expect({
      body: FONT_PRESETS.filter((p) => p.url).map((p) => p.id),
      mono: MONO_PRESETS.filter((p) => p.url).map((p) => p.id),
    }).toEqual({
      body: ['lxgw-wenkai', 'noto-sans', 'noto-serif', 'harmony', 'misans', 'sarasa'],
      mono: ['jetbrains', 'fira', 'maple', 'cascadia'],
    });
    for (const presets of [FONT_PRESETS, MONO_PRESETS]) {
      for (const p of presets.filter((s) => s.url)) {
        // 国内可达的单一 CDN，版本写死；样式表声明的族名排在回退栈里，本机没装时才会用到后面的系统字体。
        for (const u of p.url.split('\n'))
          expect(u).toMatch(/^https:\/\/cdn\.jsdelivr\.net\/npm\/[\w.@/-]+@\d+\.\d+\.\d+\/[\w./-]+\.css$/);
        expect(p.family.startsWith('"')).toBe(true);
      }
      expect(presets[0].id).toBe('default');
      expect(presets.slice(1, 1 + presets.filter((s) => s.url).length).every((s) => !!s.url)).toBe(true);
      expect(presets.slice(1 + presets.filter((s) => s.url).length).every((s) => !s.url)).toBe(true);
      for (const p of presets) expect(p.label).not.toContain('本地');
      for (const p of presets.filter((s) => !s.url && s.id !== 'default' && s.id !== 'custom'))
        expect(p.label).toMatch(/（.+自带/);
    }
  });

  it('mounts every stylesheet of the selected presets, swaps them with the preset and drops them when disabled', () => {
    // Links stay where the DOM first appended them, so compare as sets.
    const want = () =>
      [
        ...FONT_PRESETS.find((p) => p.id === config.fontPreset)!.url.split('\n'),
        ...MONO_PRESETS.find((p) => p.id === config.monoPreset)!.url.split('\n'),
      ].sort();
    const links = () => fontLinks().sort();
    try {
      config.fontPreset = 'harmony';
      config.monoPreset = 'maple';
      runtime.applyAppearance();
      expect(links()).toEqual(want());
      expect(links()).toHaveLength(6);
      config.fontPreset = 'noto-sans';
      runtime.applyAppearance();
      expect(links()).toEqual(want());
      expect(links()).toHaveLength(3);
      config.loadWebFont = false;
      runtime.applyAppearance();
      expect(links()).toEqual([]);
      config.loadWebFont = true;
      config.fontPreset = 'yahei';
      config.monoPreset = 'default';
      runtime.applyAppearance();
      expect(links()).toEqual([]);
    } finally {
      config.loadWebFont = DEFAULTS.loadWebFont;
      config.fontPreset = DEFAULTS.fontPreset;
      config.monoPreset = DEFAULTS.monoPreset;
      runtime.applyAppearance();
    }
  });

  it('loads custom font URLs only when web fonts are enabled and not in safe mode', () => {
    const appended: HTMLLinkElement[] = [];
    const original = document.head.appendChild.bind(document.head);
    const append = vi.spyOn(document.head, 'appendChild').mockImplementation((node: Node) => {
      if (node instanceof HTMLLinkElement && node.dataset.mcbFontLink === url) {
        appended.push(node);
        return node;
      }
      return original(node);
    });

    config.customFontUrl = url;
    try {
      config.loadWebFont = false;
      runtime.applyAppearance();
      expect(appended).toHaveLength(0);

      config.loadWebFont = true;
      runtime.applyAppearance();
      expect(appended).toHaveLength(1);

      history.replaceState(null, '', '/?mcb-safe=1');
      runtime.applyAppearance();
      expect(appended).toHaveLength(1);
    } finally {
      append.mockRestore();
      history.replaceState(null, '', '/');
      config.loadWebFont = DEFAULTS.loadWebFont;
      config.customFontUrl = DEFAULTS.customFontUrl;
      runtime.applyAppearance();
    }
  });
});
