/**
 * 真实运行 `dist/muse-enhance.web.js`（纯 IIFE）的冒烟检查。
 *
 * 先执行 `pnpm build:web`，再运行 `node scripts/check-web.mjs [file]`。
 * 环境刻意不提供 GM_* / unsafeWindow，验证 Web 独立分发不依赖油猴宿主：
 *   1. document-start 同步注入样式、Token 与挂载设置面板；
 *   2. 设置入口可打开 / 关闭；
 *   3. history.pushState / replaceState 均能触发路由增量处理；
 *   4. 分享码导出（剪贴板不可用时回填文本框）与导入可往返恢复配置。
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Window } from 'happy-dom';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, process.argv[2] || 'dist/muse-enhance.web.js');
let code;
try {
  code = readFileSync(file, 'utf8');
} catch {
  console.error(`[check-web] 找不到 ${file}，请先运行 pnpm build:web`);
  process.exit(1);
}
const failures = [];
let passed = 0;

const check = async (name, run) => {
  try {
    await run();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (err) {
    failures.push(`${name}: ${err instanceof Error ? err.message : String(err)}`);
    console.error(`  FAIL ${name}: ${err instanceof Error ? err.message : String(err)}`);
  }
};

const waitFor = async (label, predicate, timeout = 3000) => {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error(`等待超时：${label}`);
};

const chatSkeleton = `
  <main data-hatch-pane-frame>
    <aside style="width:240px">导航</aside>
    <div data-hatch-chat-column style="width:900px">
      <div id="hatch-chat-scroll"><div role="log" data-hatch-chat-column>
        <div data-message-item data-message-role="assistant"><div>你好，世界</div></div>
        <div data-message-item data-message-role="user"><div>测试提问</div></div>
      </div></div>
      <div data-hatch-chat-composer-anchor><textarea aria-label="输入消息"></textarea></div>
    </div>
  </main>`;

const win = new Window({ url: 'https://muse.ai/chat/1', width: 390, height: 844 });
win.document.body.innerHTML = chatSkeleton;
// 模拟非安全上下文 / 无剪贴板权限，强制走 main 内置的“回填导入框”回退分支。
Object.defineProperty(win.navigator, 'clipboard', { value: undefined, configurable: true });

// S2: no diagnostics global on window; read persisted config (v2 envelope) instead.
const storedCfg = () => {
  const raw = JSON.parse(win.localStorage.getItem('muse-chat-beautify:v1') || '{}');
  return raw.cfg ?? raw;
};
const settings = () => win.document.getElementById('mcb-settings');
const importText = () => win.document.getElementById('mcb-v2-import-text');

console.log(`[check-web] ${file}`);

await check('产物是纯 IIFE，不含 UserScript 头与 ESM 语句', () => {
  assert.ok(code.length > 10_000, '构建产物过小，疑似未完成打包');
  assert.ok(!code.includes('==UserScript=='), 'Web 产物不应包含油猴头');
  assert.ok(!/^\s*(?:import|export)\s/m.test(code), 'IIFE 产物不应保留 ESM import/export');
  assert.ok(!/vite-plugin-monkey/.test(code), 'Web 产物不应依赖油猴客户端模块');
});

await check('无 GM_* / unsafeWindow 宿主全局', () => {
  assert.equal(typeof win.GM_registerMenuCommand, 'undefined');
  assert.equal(typeof win.unsafeWindow, 'undefined');
});

await check('document-start 同步完成样式、Token 与设置面板挂载', () => {
  win.eval(code);
  const style = win.document.getElementById('mcb-style');
  assert.ok(style?.isConnected, '缺少同步注入的 #mcb-style');
  assert.ok((style.textContent || '').length > 1000, '运行时样式内容为空');
  assert.match(win.document.documentElement.className, /\bmcb-[a-z-]+/, '根节点未应用运行时开关类');
  assert.match(win.document.documentElement.style.getPropertyValue('--mcb-width'), /^\d+px$/, '未写入聊天宽度 Token');
  assert.equal(typeof win.__MUSE_BEAUTIFY_DEBUG__, 'undefined', '不应暴露运行时诊断入口');
  const root = win.document.getElementById('mcb-root');
  assert.ok(root?.classList.contains('mcb-v2'), '设置面板未挂载到 #mcb-root');
  assert.ok(win.document.getElementById('mcb-settings'), '缺少设置容器');
  assert.match(win.document.documentElement.style.getPropertyValue('--mcb-width'), /^[1-9]\d*px$/, '配置宽度未加载');
});

await check('设置入口可打开 / 关闭，快捷键可再次呼出', async () => {
  const entry = win.document.getElementById('mcb-trigger-fallback');
  assert.ok(entry?.isConnected && !entry.closest('[hidden]') && !entry.disabled, '手机默认入口不可用');
  const style = win.getComputedStyle(entry);
  assert.ok(
    style.display !== 'none' && style.visibility !== 'hidden' && style.pointerEvents !== 'none',
    '手机入口被样式隐藏',
  );
  entry.focus();
  entry.click();
  assert.equal(settings().hidden, false, '点击入口后设置面板仍隐藏');
  assert.ok(win.document.getElementById('mcb-root').classList.contains('mcb-v2'));
  assert.equal(settings().querySelectorAll('[data-v2-tab]').length, 6, '设置分栏应恰为 6 栏');
  win.document.getElementById('mcb-v2-close').click();
  assert.equal(settings().hidden, true, '关闭按钮未隐藏设置面板');
  win.document.dispatchEvent(
    new win.KeyboardEvent('keydown', {
      key: ',',
      code: 'Comma',
      altKey: true,
      bubbles: true,
      cancelable: true,
    }),
  );
  assert.equal(settings().hidden, false, 'Alt+, 未重新呼出设置面板');
});

await check('已有 body 时，面板诊断和本地壁纸上传使用真实运行时', async () => {
  const d = win.document;
  let copied;
  Object.defineProperty(win.navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: async (text) => {
        copied = text;
      },
    },
  });
  try {
    d.getElementById('mcb-diag').click();
    assert.equal(JSON.parse(copied).mounted?.style, true, '面板未获取运行时诊断');
    const file = d.getElementById('mcb-bg-file');
    Object.defineProperty(file, 'files', {
      configurable: true,
      value: [new win.File(['text'], 'notes.txt', { type: 'text/plain' })],
    });
    file.dispatchEvent(new win.Event('change'));
    await waitFor('上传触发运行时校验', () => d.getElementById('mcb-bg-status')?.textContent.includes('图片'));
    const image = new win.File(['<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'], 'wall.svg', {
      type: 'image/svg+xml',
    });
    Object.defineProperty(file, 'files', { configurable: true, value: [image] });
    file.dispatchEvent(new win.Event('change'));
    await waitFor('本地壁纸应用', () => storedCfg().bgHasLocal && storedCfg().bgMode === 'image');
    assert.match(d.getElementById('mcb-bg-img').src, /^blob:/);
    d.getElementById('mcb-bg-clear-local').click();
    await waitFor('本地壁纸清除', () => !storedCfg().bgHasLocal);
  } finally {
    Object.defineProperty(win.navigator, 'clipboard', { configurable: true, value: undefined });
  }
});

await check('history.pushState / replaceState 驱动 SPA 路由响应', () => {
  const pushCol = win.document.createElement('div');
  pushCol.setAttribute('data-hatch-chat-column', '');
  pushCol.id = 'route-push-col';
  win.document.querySelector('main').appendChild(pushCol);
  let routeEvents = 0;
  win.addEventListener('mcb:route-change', () => routeEvents++);

  win.history.pushState({ page: 2 }, '', '/chat/2');
  assert.equal(win.location.pathname, '/chat/2');
  assert.equal(routeEvents, 1, 'pushState 未派发路由事件');
  assert.equal(pushCol.dataset.mcbWide, 'max', 'pushState 后未同步标记新聊天列');

  const replaceCol = win.document.createElement('div');
  replaceCol.setAttribute('data-hatch-chat-column', '');
  replaceCol.id = 'route-replace-col';
  win.document.querySelector('main').appendChild(replaceCol);
  win.history.replaceState({ page: 3 }, '', '/chat/3');
  assert.equal(win.location.pathname, '/chat/3');
  assert.equal(routeEvents, 2, 'replaceState 未派发路由事件');
  assert.equal(replaceCol.dataset.mcbWide, 'max', 'replaceState 后未同步标记新聊天列');
});

await check('popstate / hashchange / urlchange 同步拓宽新聊天列', () => {
  for (const name of ['popstate', 'hashchange', 'urlchange']) {
    const col = win.document.createElement('div');
    col.setAttribute('data-hatch-chat-column', '');
    win.document.querySelector('main').appendChild(col);
    assert.equal(col.dataset.mcbWide, undefined);
    win.dispatchEvent(new win.Event(name));
    assert.equal(col.dataset.mcbWide, 'max', `${name} 未在 DOM 观察器执行前同步响应`);
    col.remove();
  }
});

await check('document-start 在 body 出现前同步就绪，DOMContentLoaded 后再挂载 UI', async () => {
  const early = new Window({ url: 'https://muse.ai/chat/0', width: 1440, height: 900 });
  const body = early.document.body;
  early.document.documentElement.removeChild(body);
  assert.equal(early.document.body, null);
  try {
    early.eval(code);
    assert.ok(early.document.getElementById('mcb-style')?.isConnected, 'body 未出现时未注入样式');
    assert.match(
      early.document.documentElement.style.getPropertyValue('--mcb-width'),
      /^\d+px$/,
      'body 未出现时未写入 Token',
    );
    assert.equal(early.document.getElementById('mcb-root'), null, 'body 未出现时不应挂载设置面板');
    early.document.documentElement.appendChild(body);
    early.document.dispatchEvent(new early.Event('DOMContentLoaded'));
    await waitFor('DOMContentLoaded 后挂载设置面板', () => !!early.document.getElementById('mcb-root'));
    assert.ok(early.document.getElementById('mcb-settings'), 'DOMContentLoaded 后缺少设置容器');
  } finally {
    early.close();
  }
});

await check('200 条提问下，助手流式追加不触发目录重提取，提问变化仍更新', async () => {
  const w = new Window({ url: 'https://muse.ai/chat/stream', width: 390, height: 844 });
  try {
    const d = w.document;
    d.body.innerHTML = '<main><div id="hatch-chat-scroll" role="log"></div></main>';
    const scroll = d.getElementById('hatch-chat-scroll');
    scroll.innerHTML =
      Array.from({ length: 200 }, (_, i) => `<div data-message-item data-message-role="user">Q${i}</div>`).join('') +
      '<div data-message-item data-message-role="assistant"><p>回答</p></div>';
    const answer = scroll.lastElementChild.firstElementChild;
    w.eval(code);
    const count = () => d.querySelectorAll('#mcb-list-body .mcb-item').length;
    await waitFor('目录初始化', () => count() === 200);
    const frame = () => new Promise((resolve) => w.requestAnimationFrame(() => w.requestAnimationFrame(resolve)));
    await frame();
    const query = scroll.querySelectorAll.bind(scroll);
    let scans = 0;
    scroll.querySelectorAll = (selector) => {
      const hits = query(selector);
      if (selector.includes('user') && hits.length >= 200) scans++;
      return hits;
    };
    for (const chunk of ['第一段', '第二段']) {
      answer.append(chunk);
      await frame();
    }
    assert.equal(scans, 0, '助手正文触发提问列表全扫');
    scroll.firstElementChild.firstChild.data = '修改后的提问';
    await waitFor('提问编辑', () => d.querySelector('#mcb-list-body .mcb-item')?.title === '修改后的提问');
    assert.ok(scans > 0, '未覆盖真实目录提取路径');
    scroll.firstElementChild.remove();
    await waitFor('提问删除', () => count() === 199);
  } finally {
    w.close();
  }
});

await check('分享码导出 / 导入可往返恢复配置', async () => {
  const click = (sel) => {
    const el = win.document.querySelector(sel);
    assert.ok(el, `缺少 ${sel}`);
    el.click();
  };

  click('[data-bg-mode="color"]');
  assert.equal(storedCfg().bgMode, 'color', '切换背景模式未写入内存配置');
  assert.match(win.localStorage.getItem('muse-chat-beautify:v1') || '', /"bgMode":"color"/);

  click('#mcb-v2-share-btn');
  await waitFor('分享码回填到导入框', () => /^MUSE1[R]?:/.test(importText()?.value || ''));
  const shareCode = importText().value.trim();
  assert.ok(shareCode.startsWith('MUSE1:') || shareCode.startsWith('MUSE1R:'), '分享码前缀不正确');

  click('[data-bg-mode="off"]');
  assert.equal(storedCfg().bgMode, 'off');

  importText().value = shareCode;
  click('#mcb-v2-import-apply');
  await waitFor('导入分享码后恢复背景模式', () => storedCfg().bgMode === 'color');
  assert.match(win.localStorage.getItem('muse-chat-beautify:v1') || '', /"bgMode":"color"/);
  assert.equal(importText().value.trim(), shareCode, '导入后不应改写原始分享码');
});

// happy-dom 窗口内运行时注册的 observer / 定时器会让 Node 事件循环常驻：
// 先关窗口清理，再显式退出，避免全过打印后进程不退出持续吃 CPU（2026-12-15 实测）。
try {
  win.close();
} catch {
  /* 清理失败不掩盖检查结果，下方显式退出兜底 */
}

if (failures.length) {
  console.error(`\n[check-web] ${failures.length} 项失败，${passed} 项通过`);
  process.exit(1);
} else {
  console.log(`\n[check-web] 全部 ${passed} 项通过`);
  process.exit(0);
}
