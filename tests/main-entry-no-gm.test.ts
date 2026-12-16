import { expect, it, vi } from 'vitest';

/**
 * 入口层无 GM 安全入口（T3 前半）：Web 构建的 GM shim 让 GM_registerMenuCommand 为 undefined，
 * 且宿主不提供 unsafeWindow 时，入口仍须完整启动、设置可呼出、路由通道可用。
 * 与 main-entry.test.ts 分文件隔离，避免同一窗口二次 boot。
 */
vi.mock('$', () => ({ GM_registerMenuCommand: undefined }));

it('boots safely without GM_registerMenuCommand or unsafeWindow', async () => {
  expect((globalThis as { unsafeWindow?: unknown }).unsafeWindow).toBeUndefined();
  document.body.innerHTML = `
    <main data-hatch-pane-frame>
      <div data-hatch-chat-column>
        <div id="hatch-chat-scroll"><div role="log" data-hatch-chat-column>
          <div data-message-item data-message-role="assistant"><div>你好</div></div>
        </div></div>
        <div data-hatch-chat-composer-anchor><textarea aria-label="输入消息"></textarea></div>
      </div>
    </main>`;

  await import('../src/main');

  expect(document.getElementById('mcb-style')?.isConnected).toBe(true);
  const settings = document.getElementById('mcb-settings')!;
  expect(settings).toBeTruthy();
  expect(settings.querySelectorAll('[data-v2-tab]')).toHaveLength(7);
  expect(settings.hidden).toBe(true);

  document.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: ',',
      code: 'Comma',
      altKey: true,
      bubbles: true,
      cancelable: true,
    }),
  );
  expect(settings.hidden).toBe(false);

  const col = document.createElement('div');
  col.setAttribute('data-hatch-chat-column', '');
  document.querySelector('main')!.appendChild(col);
  window.dispatchEvent(new Event('urlchange'));
  expect(col.dataset.mcbWide).toBe('max');
});
