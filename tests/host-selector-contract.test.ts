import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 宿主选择器清单契约（T3 后半，离线版）：src 中依赖 Muse 宿主 DOM 的选择器 token
 * 必须逐项登记在此并能在 fixture 中命中；新增宿主选择器未登记即红，登记过期（src 已删）也红。
 * 这不是真实 DOM 快照——脱敏真实 Muse DOM 快照需登录态抓取，待 Rain 提供后在此基础上补命中率断言
 * （见 docs/archive/HARDENING_TODO.md 批次 2 T3 后半），此处不伪造快照。
 *
 * token 提取口径：data-hatch-* / data-message-* / data-pel-* / data-radix-* / data-floating-ui-portal
 * 属性名，#hatch-* id，.hatch-* class，--hatch-* CSS 变量，以及引号内裸 hatch-* 字符串
 * （getElementById / classList.contains 等）。脚本自生 data-mcb-* 不在宿主契约内。
 */
const REGISTERED: Record<string, string> = {
  '#hatch-chat-scroll': '#hatch-chat-scroll',
  '--hatch-panel-bg': '[style*="--hatch-panel-bg"]',
  '.hatch-chat-groupable-bubble': '.hatch-chat-groupable-bubble',
  '.hatch-md-code': '.hatch-md-code',
  '.hatch-md-code-header': '.hatch-md-code-header',
  'data-floating-ui-portal': '[data-floating-ui-portal]',
  'data-hatch-avatar-interaction': '[data-hatch-avatar-interaction="true"]',
  'data-hatch-approval-card-deck': '[data-hatch-approval-card-deck]',
  'data-hatch-approval-primary-action': '[data-hatch-approval-primary-action="true"]',
  'data-hatch-approval-surface': '[data-hatch-approval-surface]',
  'data-hatch-composer-approval-stack': '[data-hatch-composer-approval-stack]',
  'data-hatch-background-approval-surface': '[data-hatch-background-approval-surface="true"]',
  'data-hatch-chat-column': '[data-hatch-chat-column]',
  'data-hatch-chat-composer-anchor': '[data-hatch-chat-composer-anchor]',
  'data-hatch-chat-content': '[data-hatch-chat-content]',
  'data-hatch-chat-scroll-affordance': '[data-hatch-chat-scroll-affordance]',
  'data-hatch-full-page-shell': '[data-hatch-full-page-shell]',
  'data-hatch-pane-frame': '[data-hatch-pane-frame]',
  'data-hatch-status-panel-surface': '[data-hatch-status-panel-surface]',
  'data-hatch-thread-media': '[data-hatch-thread-media]',
  'data-hatch-video-wrapper': '[data-hatch-video-wrapper]',
  'data-message-accessibility-surrogate': '[data-message-accessibility-surrogate]',
  'data-message-author-role': '[data-message-author-role]',
  'data-message-grouped-with-next': '[data-message-grouped-with-next]',
  'data-message-grouped-with-previous': '[data-message-grouped-with-previous]',
  'data-message-id': '[data-message-id]',
  'data-message-item': '[data-message-item]',
  'data-message-role': '[data-message-role]',
  'data-pel-click': '[data-pel-click]',
  'data-radix-menu-content': '[data-radix-menu-content]',
  'data-radix-popper-content-wrapper': '[data-radix-popper-content-wrapper]',
  'data-radix-portal': '[data-radix-portal]',
  'hatch-chat-groupable-bubble': '.hatch-chat-groupable-bubble',
  'hatch-chat-scroll': '#hatch-chat-scroll',
  'hatch-inline-approval-card': '[data-testid="hatch-inline-approval-card"]',
  'hatch-side-chats-panel-shell': '[data-testid="hatch-side-chats-panel-shell"]',
  'hatch-thread-row': '[data-testid="hatch-thread-row"]',
};

const extractHostTokens = (): Set<string> => {
  const tokens = new Set<string>();
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      return entry.isDirectory() ? walk(path) : /\.(ts|css)$/.test(entry.name) ? [path] : [];
    });
  for (const file of walk('src')) {
    const source = readFileSync(file, 'utf8');
    for (const m of source.matchAll(/data-(?:hatch|message|pel|radix)-[a-z0-9-]+/g)) tokens.add(m[0]);
    for (const m of source.matchAll(/data-floating-ui-portal/g)) tokens.add(m[0]);
    for (const m of source.matchAll(/#(hatch-[a-z0-9-]+)/g)) tokens.add(`#${m[1]}`);
    for (const m of source.matchAll(/\.(hatch-[a-z0-9-]+)/g)) tokens.add(`.${m[1]}`);
    for (const m of source.matchAll(/--(hatch-[a-z0-9-]+)/g)) tokens.add(`--${m[1]}`);
    for (const m of source.matchAll(/['"`](hatch-[a-z0-9-]+)['"`]/g)) tokens.add(m[1]);
  }
  return tokens;
};

/** 手写 fixture：每个登记 token 至少一个可命中节点（结构示意，非真实快照）。 */
const fixture = `
  <div data-hatch-full-page-shell>
    <main data-hatch-pane-frame data-hatch-chat-content>
      <div data-hatch-chat-column>
        <div id="hatch-chat-scroll" role="log">
          <div data-message-item data-message-id="m1" data-message-role="assistant" data-message-author-role="assistant"
               data-message-grouped-with-next data-message-grouped-with-previous>
            <span data-message-accessibility-surrogate></span>
            <div class="hatch-chat-groupable-bubble"><div class="hatch-md-code"><div class="hatch-md-code-header"></div></div></div>
            <div data-hatch-thread-media></div>
            <div data-hatch-video-wrapper></div>
          </div>
        </div>
        <button data-hatch-chat-scroll-affordance data-pel-click="chat_scroll_to_bottom"></button>
        <div data-hatch-chat-composer-anchor><textarea aria-label="输入消息"></textarea></div>
      </div>
      <aside data-hatch-status-panel-surface style="--hatch-panel-bg: #fff"></aside>
    </main>
    <div data-radix-portal><div data-radix-popper-content-wrapper><div data-radix-menu-content></div></div></div>
    <div data-floating-ui-portal></div>
    <div data-testid="hatch-inline-approval-card" data-hatch-approval-surface="chat" data-hatch-single-approval="true">
      <button data-hatch-approval-primary-action="true" aria-haspopup="menu" aria-controls="aa-menu"></button>
    </div>
    <div data-testid="hatch-inline-approval-card" data-hatch-background-approval-surface="true"></div>
    <div data-hatch-composer-approval-stack>
      <div data-hatch-approval-card-deck></div>
    </div>
    <div data-testid="hatch-thread-row" data-slot="context-menu-trigger"><span title="副聊天室"></span></div>
    <div data-testid="hatch-side-chats-panel-shell"><nav></nav></div>
    <div data-hatch-avatar-interaction="true"></div>
  </div>`;

describe('host selector registry contract', () => {
  it('every host selector token in src is registered, and no registration is stale', () => {
    const extracted = extractHostTokens();
    const registered = new Set(Object.keys(REGISTERED));
    const unregistered = [...extracted].filter((token) => !registered.has(token));
    const stale = [...registered].filter((token) => !extracted.has(token));
    expect(unregistered, `新增宿主选择器未登记到 host-selector-contract: ${unregistered.join(', ')}`).toEqual([]);
    expect(stale, `登记已过期（src 中不再出现）: ${stale.join(', ')}`).toEqual([]);
  });

  it('every registered selector hits the fixture', () => {
    document.body.innerHTML = fixture;
    for (const [token, selector] of Object.entries(REGISTERED)) {
      expect(document.querySelector(selector), `${token} (${selector}) 未命中 fixture`).toBeTruthy();
    }
  });
});
