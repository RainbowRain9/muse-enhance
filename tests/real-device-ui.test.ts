import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS, RANGES } from '../src/config/defaults';
import { hostModalOpen } from '../src/core/overlay';
import { timelineLayout } from '../src/features/timeline/layout';
import { findNativeSettingsDialog, NativeSettingsHost } from '../src/ui/native-settings-host';
import { EntryTriggerController } from '../src/ui/entry-trigger';
import { sanitizeConfigPatch, ALL_CONFIG_KEYS } from '../src/config/defaults';
import { forAll, arb } from './pbt';
import timelineCss from '../src/features/timeline/style.css?raw';

// Rain 真机截图（2026-12-16）真实标签集与布局。
const REAL_LABELS = [
  '连接器',
  '钱包',
  '安全存储',
  '权限',
  '消息渠道',
  '设备',
  '数据控制',
  '声音和虚拟形象',
  '帮助与支持',
  '法律信息',
];
const rect = (el: Element, x: number, y: number, w: number, h: number) =>
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(new DOMRect(x, y, w, h));

function realSettingsSurface(itemTag: 'div' | 'button', dialogRole: boolean) {
  const surface = document.createElement('div');
  if (dialogRole) {
    surface.setAttribute('role', 'dialog');
    surface.setAttribute('aria-modal', 'true');
  }
  surface.innerHTML = `<div class="shell"><div class="side"><div class="title">设置</div><nav class="nav"></nav><div class="foot"></div></div>
    <div class="content"><div class="head">通用</div><section>Meta 账户</section></div></div>`;
  const nav = surface.querySelector('.nav')!;
  for (const l of REAL_LABELS) {
    const el = document.createElement(itemTag);
    el.innerHTML = `<span aria-hidden="true">◆</span><span>${l}</span>`;
    nav.appendChild(el);
  }
  const foot = surface.querySelector('.foot')!;
  const logout = document.createElement(itemTag);
  logout.innerHTML = '<span aria-hidden="true">◆</span><span>退出</span>';
  foot.appendChild(logout);
  document.body.appendChild(surface);
  rect(surface, 270, 150, 1380, 760);
  rect(surface.querySelector('.shell')!, 270, 150, 1380, 760);
  rect(surface.querySelector('.side')!, 270, 150, 300, 760);
  rect(nav, 290, 230, 260, 560);
  rect(surface.querySelector('.content')!, 570, 150, 1080, 760);
  return { surface, nav, foot };
}

beforeEach(() => {
  document.body.innerHTML = '';
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1920 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1080 });
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('real-device native settings entry (Rain screenshot labels)', () => {
  it('injects after 法律信息 before 退出 for div nav items in a plain-div modal', () => {
    const { surface, nav } = realSettingsSurface('div', false);
    const host = new NativeSettingsHost({
      onSelectBeautify: vi.fn(),
      onDeselectBeautify: vi.fn(),
      onOpenStandalone: vi.fn(),
    });
    expect(host.sync()).toBe(true);
    const btn = surface.querySelector('#mcb-native-nav-btn')!;
    expect(btn).toBeTruthy();
    expect(btn.previousElementSibling?.textContent).toContain('法律信息');
    expect(nav.querySelectorAll('#mcb-native-nav-btn')).toHaveLength(1);
    host.sync();
    expect(surface.querySelectorAll('#mcb-native-nav-btn')).toHaveLength(1);
    host.cleanup();
    expect(surface.querySelector('#mcb-native-nav-btn')).toBeNull();
  });

  it('finds a plain-div modal nested inside a portal wrapper', () => {
    const { surface } = realSettingsSurface('div', false);
    const wrap = document.createElement('div');
    document.body.append(wrap);
    wrap.append(surface);
    const host = new NativeSettingsHost({
      onSelectBeautify: vi.fn(),
      onDeselectBeautify: vi.fn(),
      onOpenStandalone: vi.fn(),
    });
    expect(host.sync()).toBe(true);
    expect(surface.querySelector('#mcb-native-nav-btn')).toBeTruthy();
    host.cleanup();
  });

  it('ignores the dialog tabindex when locating the nav list', () => {
    const { surface } = realSettingsSurface('button', true);
    surface.setAttribute('tabindex', '-1');
    const host = new NativeSettingsHost({
      onSelectBeautify: vi.fn(),
      onDeselectBeautify: vi.fn(),
      onOpenStandalone: vi.fn(),
    });
    expect(host.sync()).toBe(true);
    expect(surface.querySelector('#mcb-native-nav-btn')).toBeTruthy();
    host.cleanup();
  });

  it('never scans the whole document for div/span/p when no host modal exists', () => {
    document.body.innerHTML = '<div><div>设置</div><div>普通内容</div></div>';
    const spy = vi.spyOn(Document.prototype, 'querySelectorAll');
    expect(findNativeSettingsDialog()).toBeNull();
    expect(spy.mock.calls.some(([sel]) => String(sel).includes('div,span,p'))).toBe(false);
  });

  it('injects for button nav items even when the content column is not a sibling', () => {
    const { surface, nav } = realSettingsSurface('button', true);
    // 内容区挪到 shell 之外：找不到 contentCol 时也必须注入入口（单栏降级），不能整单放弃。
    surface.appendChild(surface.querySelector('.content')!);
    const host = new NativeSettingsHost({
      onSelectBeautify: vi.fn(),
      onDeselectBeautify: vi.fn(),
      onOpenStandalone: vi.fn(),
    });
    expect(host.sync()).toBe(true);
    expect(nav.querySelector('#mcb-native-nav-btn')).toBeTruthy();
    host.cleanup();
  });

  it('never injects into chat decoys or small popups (property over label subsets)', () => {
    forAll(
      arb.array(arb.constantFrom(...REAL_LABELS), { minLength: 3, maxLength: 6 }),
      (labels) => {
        document.body.innerHTML = '';
        const log = document.createElement('div');
        log.setAttribute('role', 'log');
        log.innerHTML = labels.map((l) => `<div><span>${l}</span></div>`).join('');
        document.body.appendChild(log);
        const host = new NativeSettingsHost({ onSelectBeautify: vi.fn(), onDeselectBeautify: vi.fn() });
        expect(host.sync()).toBe(false);
        expect(document.querySelector('#mcb-native-nav-btn')).toBeNull();
      },
      { runs: 40, seed: 616 },
    );
  });
});

describe('timeline modal layering and panel geometry', () => {
  it('treats a ~50%-coverage host settings modal as modal (below the 60% blocking threshold)', () => {
    const d = document.createElement('div');
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    document.body.appendChild(d);
    rect(d, 270, 150, 1380, 760); // 1380*760 / (1920*1080) ≈ 50.6%
    expect(hostModalOpen()).toBe(true);
    d.hidden = true;
    expect(hostModalOpen()).toBe(false);
  });

  it('caps panel width/height to a directory drawer, not half the chat', () => {
    const l = timelineLayout(
      { left: 420, right: 1500, top: 0, bottom: 980 },
      { ...DEFAULTS, timelineWidth: 420 },
      1920,
    )!;
    expect(l.panelWidth).toBeLessThanOrEqual(300);
    expect(l.maxHeight).toBeLessThanOrEqual(480);
    expect(RANGES.timelineWidth[1]).toBe(300);
    expect(DEFAULTS.timelineWidth).toBeLessThanOrEqual(300);
    const narrow = timelineLayout({ left: 0, right: 700, top: 0, bottom: 700 }, DEFAULTS, 760)!;
    expect(narrow.panelWidth).toBeLessThanOrEqual(300);
  });

  it('panel hugs the rail and items are denser (style contract)', () => {
    expect(timelineCss).toMatch(/#mcb-panel-list \{[^}]*padding-right: 4px; width: calc\(var\(--tl-width\) \+ 4px\)/);
    expect(timelineCss).toMatch(/#mcb-timeline \.mcb-item \{[^}]*padding: 4px 7px 4px 5px;[^}]*line-height: 17px/);
    expect(timelineCss).toMatch(/#mcb-list-body \{[^}]*scroll-padding-top: 4px/);
    expect(timelineCss).not.toMatch(/z-index: 2147482999/);
  });
});

describe('hatch-md-code-header layout (DOM Review 779d7d41)', () => {
  it('header spans full width with language left and native actions right', async () => {
    const { CodeBlock } = await import('../src/features/code-block/block');
    document.body.innerHTML = `<article data-message-item><div class="prose"><div class="hatch-md-code">
      <div class="hatch-md-code-header"><span>JavaScript</span><div><button aria-label="复制代码"><svg></svg></button><button aria-label="下载代码"><svg></svg></button></div></div>
      <div class="body-wrap"><pre><code>const a = 1;</code></pre></div></div></div></article>`;
    const pre = document.querySelector('pre')!;
    const block = new CodeBlock(pre, DEFAULTS);
    block.update(DEFAULTS);
    const header = document.querySelector('.hatch-md-code-header')!;
    expect(header.getAttribute('data-mcb-code-toolbar')).toBe('1');
    expect(header.querySelector('.mcb-code-language')?.textContent).toBe('JavaScript');
    const css = (await import('../src/features/code-block/style.css?raw')).default;
    // 容器纵向拉伸、头部整行不被 flex 挤成 81px；语言左、原生按钮右、按钮定尺寸。
    expect(css).toMatch(
      /\.hatch-md-code:has\(pre\[data-mcb-code\]\) \{[^}]*flex-direction: column !important;[^}]*align-items: stretch !important/,
    );
    expect(css).toMatch(
      /\.hatch-md-code \.hatch-md-code-header \{[^}]*width: 100% !important;[^}]*justify-content: space-between !important;[^}]*min-height: 40px/,
    );
    expect(css).toMatch(/\.hatch-md-code-header button \{[^}]*min-width: 28px;[^}]*height: 28px/);
    block.dispose();
  });
});

describe('entry capsule fallback + native icon rows + timeline card style', () => {
  it('desktop topbar mode shows a clickable capsule even with no anchor', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1478, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 1001, configurable: true });
    const root = document.createElement('div');
    document.body.append(root);
    let toggled = 0;
    const ctrl = new EntryTriggerController({ root, getMode: () => 'topbar', onToggle: () => toggled++ });
    ctrl.update(true);
    const btn = root.querySelector<HTMLButtonElement>('#mcb-trigger-topbar')!;
    expect(btn.hidden).toBe(false);
    btn.click();
    expect(toggled).toBe(1);
    ctrl.dispose();
  });

  it('keeps the topbar capsule left of the call button while own backdrop is open', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true });
    const call = document.createElement('button');
    call.setAttribute('aria-label', '通话');
    call.textContent = '通话';
    rect(call, 1000, 12, 78, 36);
    const root = document.createElement('div');
    root.id = 'mcb-root';
    const backdrop = document.createElement('div');
    backdrop.id = 'mcb-backdrop';
    root.append(backdrop);
    document.body.append(call, root);
    Object.defineProperty(document, 'elementsFromPoint', {
      configurable: true,
      writable: true,
      value: () => [backdrop, call],
    });
    const ctrl = new EntryTriggerController({ root, getMode: () => 'topbar', onToggle: () => {} });
    ctrl.update(true);
    const btn = root.querySelector<HTMLButtonElement>('#mcb-trigger-topbar')!;
    expect(btn.hidden).toBe(false);
    expect(btn.style.top).toBe('12px');
    expect(parseFloat(btn.style.right)).toBe(1280 - (1000 - 8 - 82) - 82);
    ctrl.dispose();
    Reflect.deleteProperty(document, 'elementsFromPoint');
  });

  it('native nav rows of svg+label divs inject before logout', () => {
    const surface = document.createElement('div');
    surface.setAttribute('role', 'dialog');
    surface.innerHTML =
      '<div class="shell"><div class="side"><div>设置</div><nav class="nav"></nav></div><div class="content"><div>通用</div><section>Meta 账户</section></div></div>';
    const nav = surface.querySelector('.nav')!;
    for (const l of [...REAL_LABELS, '退出']) {
      const row = document.createElement('div');
      row.innerHTML = `<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg><span>${l}</span>`;
      nav.append(row);
    }
    document.body.append(surface);
    const host = new NativeSettingsHost({
      onSelectBeautify: vi.fn(),
      onDeselectBeautify: vi.fn(),
      onOpenStandalone: vi.fn(),
    });
    expect(host.sync()).toBe(true);
    const btn = nav.querySelector('#mcb-native-nav-btn')!;
    expect(btn).toBeTruthy();
    expect(btn.nextElementSibling?.textContent).toContain('退出');
    // Same anatomy as Muse's own rows: a 20px icon box holding a 15px glyph, then the label.
    expect([...btn.children].map((c) => c.tagName)).toEqual(['SPAN', 'SPAN']);
    expect(btn.firstElementChild!.className).toBe('mcb-native-nav-ic');
    expect(btn.querySelector('.mcb-native-nav-ic > svg')).not.toBeNull();
    expect(btn.lastElementChild!.textContent).toBe('美化设置');
    host.cleanup();
  });

  it('timeline card style defaults keep current glass look; sanitize rejects unknown', () => {
    expect(DEFAULTS.timelineStyle).toBe('glass');

    expect(sanitizeConfigPatch({ timelineStyle: 'solid' }, ALL_CONFIG_KEYS).patch.timelineStyle).toBe('solid');
    expect(sanitizeConfigPatch({ timelineStyle: 'hacked' }, ALL_CONFIG_KEYS).patch.timelineStyle).toBeUndefined();
    for (const st of ['solid']) expect(timelineCss).toContain(`html #mcb-timeline[data-style="${st}"] { --tg:`);
    expect(timelineCss).toContain('font-size: 12px; line-height: 17px');
  });
});
