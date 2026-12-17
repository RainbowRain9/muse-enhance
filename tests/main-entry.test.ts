import { expect, it, vi } from 'vitest';
import { STORE_KEY } from '../src/config/defaults';

/**
 * 入口层油猴沙箱契约（T3 前半）：GM 菜单注册路径 + unsafeWindow history hook + onurlchange。
 * 三家脚本管理器（Tampermonkey / ScriptCat / Violentmonkey）的沙箱差异无法本地验证，真机待验（见 docs/archive/HARDENING_TODO.md 批次 2 T3）。
 */
const menuCommands = new Map<string, () => void>();
vi.mock('$', () => ({
  GM_registerMenuCommand: vi.fn((title: string, run: () => void) => {
    menuCommands.set(title, run);
  }),
}));

const skeleton = `
  <main data-hatch-pane-frame>
    <div data-hatch-chat-column>
      <div id="hatch-chat-scroll"><div role="log" data-hatch-chat-column>
        <div data-message-item data-message-role="assistant"><div>你好</div></div>
      </div></div>
      <div data-hatch-chat-composer-anchor><textarea aria-label="输入消息"></textarea></div>
    </div>
  </main>`;

const storedCfg = () => {
  const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
  return raw.cfg ?? raw;
};

it('registers the full GM menu and each command drives the booted app', async () => {
  localStorage.setItem(STORE_KEY, JSON.stringify({ customCssEnabled: true, timeline: true }));
  document.body.innerHTML = skeleton;
  // unsafeWindow 指向与 window 不同的宿主对象：其 history 必须被 hook，路由事件派发回脚本侧 window。
  const hostLocation = { href: 'https://muse.ai/chat/1' };
  const hostHistory = {
    pushState: (_state: unknown, _title: string, url: string) => {
      hostLocation.href = `https://muse.ai${url}`;
    },
    replaceState: (_state: unknown, _title: string, url: string) => {
      hostLocation.href = `https://muse.ai${url}`;
    },
  };
  (globalThis as { unsafeWindow?: unknown }).unsafeWindow = { history: hostHistory, location: hostLocation };
  let routeEvents = 0;
  window.addEventListener('mcb:route-change', () => routeEvents++);

  await import('../src/main');

  expect([...menuCommands.keys()]).toEqual([
    '打开美化设置 (Alt+,)',
    '导出当前对话',
    '外观主题 (Alt+B)',
    '气泡材质 (Alt+M)',
    '字体排版 (Alt+F)',
    'MD风格 (Alt+P)',
    '切换聊天宽度 (Alt+W)',
    '开关 Timeline 目录 (Alt+T)',
    '安全模式：紧急停用自定义 CSS',
  ]);
  const settings = document.getElementById('mcb-settings')!;
  expect(settings.hidden).toBe(true);

  menuCommands.get('打开美化设置 (Alt+,)')!();
  expect(settings.hidden).toBe(false);
  menuCommands.get('打开美化设置 (Alt+,)')!();
  expect(settings.hidden).toBe(true);

  menuCommands.get('字体排版 (Alt+F)')!();
  expect(settings.hidden).toBe(false);
  expect(settings.querySelector('.mcb-v2-tab-btn.is-active')?.getAttribute('data-v2-tab')).toBe('typography');

  const widthBefore = storedCfg().width ?? document.documentElement.style.getPropertyValue('--mcb-width');
  menuCommands.get('切换聊天宽度 (Alt+W)')!();
  expect(storedCfg().width).not.toBe(widthBefore);

  menuCommands.get('开关 Timeline 目录 (Alt+T)')!();
  expect(storedCfg().timeline).toBe(false);

  menuCommands.get('安全模式：紧急停用自定义 CSS')!();
  expect(storedCfg().customCssEnabled).toBe(false);

  // unsafeWindow.history 被 hook：宿主侧 pushState 派发路由事件。
  hostHistory.pushState({}, '', '/chat/2');
  expect(routeEvents).toBe(1);

  // window.onurlchange 通道：urlchange 事件同步拓宽新聊天列。
  const col = document.createElement('div');
  col.setAttribute('data-hatch-chat-column', '');
  document.querySelector('main')!.appendChild(col);
  window.dispatchEvent(new Event('urlchange'));
  expect(col.dataset.mcbWide).toBe('max');
});
