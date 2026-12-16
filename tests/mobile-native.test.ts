import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { EntryTriggerController } from '../src/ui/entry-trigger';
import { findNativeSettingsDialog, NativeSettingsHost } from '../src/ui/native-settings-host';
import { mountSettings } from '../src/ui/settings';

let vw = 1024;
let vh = 768;

const setViewport = (width: number, height = 844): void => {
  vw = width;
  vh = height;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
};

const rect = (el: Element, x: number, y: number, width: number, height: number): void => {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(new DOMRect(x, y, width, height));
};

function button(label: string, attrs: Record<string, string> = {}): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v);
  return b;
}

function makeRoot(): HTMLElement {
  const root = document.createElement('div');
  root.id = 'mcb-root';
  document.body.appendChild(root);
  return root;
}

const LABELS = ['通用', '浏览器', '连接器', '法律信息'];

function singleColumnSurface(role: 'dialog' | 'page'): {
  surface: HTMLElement;
  list: HTMLElement;
  close?: HTMLButtonElement;
} {
  const surface = document.createElement('div');
  if (role === 'dialog') {
    surface.setAttribute('role', 'dialog');
    surface.setAttribute('aria-modal', 'true');
    surface.setAttribute('aria-label', '设置');
  }
  const head = document.createElement('h2');
  head.textContent = '设置';
  const list = document.createElement('div');
  list.className = 'native-single-list';
  list.append(...LABELS.map((l) => button(l)));
  const body = document.createElement('div');
  body.className = 'native-single-body';
  body.innerHTML = '<section>原生设置内容</section>';
  let close: HTMLButtonElement | undefined;
  if (role === 'dialog') {
    close = button('×', { 'aria-label': '关闭' });
    close.addEventListener('click', () => surface.remove());
    surface.append(head, close, list, body);
  } else surface.append(head, list, body);
  document.body.appendChild(surface);
  rect(surface, 0, 0, 390, 844);
  rect(head, 16, 20, 120, 30);
  rect(list, 8, 80, 374, 420);
  rect(body, 8, 520, 374, 280);
  return { surface, list, close };
}

function dualColumnSurface(): {
  dialog: HTMLElement;
  nav: HTMLElement;
  content: HTMLElement;
  close: HTMLButtonElement;
} {
  const dialog = document.createElement('div');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.innerHTML = `
    <div class="native-shell">
      <div class="native-sidebar"><div class="native-title">设置</div><div class="native-nav-list"></div><div class="native-footer"><button type="button">退出</button></div></div>
      <div class="native-content"><span>通用</span><button type="button" aria-label="关闭">×</button><section>原生设置内容</section></div>
    </div>`;
  const nav = dialog.querySelector<HTMLElement>('.native-nav-list')!;
  nav.append(...LABELS.map((l) => button(l)));
  document.body.appendChild(dialog);
  const shell = dialog.firstElementChild as HTMLElement;
  const sidebar = dialog.querySelector<HTMLElement>('.native-sidebar')!;
  const content = dialog.querySelector<HTMLElement>('.native-content')!;
  const close = dialog.querySelector<HTMLButtonElement>('[aria-label="关闭"]')!;
  rect(dialog, 0, 0, 1000, 720);
  rect(shell, 0, 0, 1000, 720);
  rect(sidebar, 0, 0, 240, 720);
  rect(nav, 8, 60, 224, 420);
  rect(content, 240, 0, 760, 720);
  rect(close, 940, 12, 32, 32);
  return { dialog, nav, content, close };
}

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  vw = 1024;
  vh = 768;
  setViewport(1024, 768);
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  setViewport(vw, vh);
});

describe('single-column / fullscreen native settings host', () => {
  it('keeps delayed native focus restoration inside a modal but permits it during Peek', async () => {
    setViewport(390);
    const opener = button('设置');
    document.body.append(opener);
    const { list, close } = singleColumnSurface('dialog');
    close!.addEventListener('click', () => requestAnimationFrame(() => opener.focus()));
    const ui = mountSettings('test', { ...DEFAULTS })!;
    list.querySelector<HTMLButtonElement>('#mcb-native-nav-btn')!.click();
    await new Promise(requestAnimationFrame);
    expect(document.activeElement?.id).toBe('mcb-v2-close');
    ui.setPeek(true);
    opener.focus();
    expect(document.activeElement).toBe(opener);
    ui.close();
  });

  it('detects a mobile single-column dialog, injects exactly one beautify item, and opens the standalone drawer after closing the native layer', () => {
    setViewport(390, 844);
    makeRoot();
    const { surface, list, close } = singleColumnSurface('dialog');
    const seenClosed: boolean[] = [];
    const onOpenStandalone = vi.fn(() => seenClosed.push(!surface.isConnected));
    const host = new NativeSettingsHost({ onSelectBeautify: vi.fn(), onDeselectBeautify: vi.fn(), onOpenStandalone });

    expect(findNativeSettingsDialog()).toMatchObject({ single: true, contentCol: null });
    host.sync();
    host.sync();
    expect(list.querySelectorAll('#mcb-native-nav-btn')).toHaveLength(1);
    expect(document.querySelectorAll('#mcb-native-nav-btn')).toHaveLength(1);
    expect(surface.querySelector('#mcb-native-embed')).toBeNull();

    list.querySelector<HTMLButtonElement>('#mcb-native-nav-btn')!.click();
    expect(close).toBeTruthy();
    expect(onOpenStandalone).toHaveBeenCalledTimes(1);
    expect(seenClosed).toEqual([true]);
    expect(surface.isConnected).toBe(false);
    expect(host.isBeautifyActive()).toBe(false);
    expect(document.querySelector('#mcb-native-nav-btn')).toBeNull();
    expect(host.sync()).toBe(false);
  });

  it('closes a real open dialog element before opening the standalone drawer', () => {
    setViewport(390, 844);
    makeRoot();
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    dialog.innerHTML = '<h2>设置</h2><div class="native-single-list"></div>';
    const list = dialog.querySelector<HTMLElement>('.native-single-list')!;
    list.append(...LABELS.map((l) => button(l)));
    document.body.appendChild(dialog);
    const onOpenStandalone = vi.fn(() => expect(dialog.open).toBe(false));
    const host = new NativeSettingsHost({ onSelectBeautify: vi.fn(), onDeselectBeautify: vi.fn(), onOpenStandalone });
    host.sync();
    list.querySelector<HTMLButtonElement>('#mcb-native-nav-btn')!.click();
    expect(dialog.open).toBe(false);
    expect(onOpenStandalone).toHaveBeenCalledTimes(1);
    expect(dialog.querySelector('[data-mcb-gen]')).toBeNull();
    host.cleanup();
  });

  it('handles a fullscreen settings page titled by a heading without dialog role and opens the same standalone drawer', async () => {
    setViewport(390, 844);
    const { surface, list } = singleColumnSurface('page');
    const host = mountSettings('0.16.0', { ...DEFAULTS });
    expect(host).not.toBeNull();
    expect(findNativeSettingsDialog()).toMatchObject({ single: true });
    expect(list.querySelectorAll('#mcb-native-nav-btn')).toHaveLength(1);

    list.querySelector<HTMLButtonElement>('#mcb-native-nav-btn')!.click();
    const settings = document.getElementById('mcb-settings')!;
    expect(settings.hidden).toBe(false);
    expect(settings.parentElement?.id).toBe('mcb-root');
    expect(settings.classList.contains('mcb-v2-embedded')).toBe(false);
    expect(settings.closest('#mcb-native-embed')).toBeNull();
    expect(host!.isEmbeddedInNative()).toBe(false);
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('mcb-v2-close'));
    expect(surface.isConnected).toBe(true);
  });

  it('detects a desktop single-column dialog without rect mocks and never forces it into a content column', () => {
    setViewport(1280, 800);
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.innerHTML =
      '<h2>设置</h2><div class="native-single-list"></div><div class="native-single-body"><section>原生设置内容</section><button type="button">通知设置</button></div><button type="button" aria-label="关闭">×</button>';
    const list = dialog.querySelector<HTMLElement>('.native-single-list')!;
    list.append(...LABELS.map((l) => button(l)));
    dialog.querySelector<HTMLButtonElement>('[aria-label="关闭"]')!.addEventListener('click', () => dialog.remove());
    document.body.appendChild(dialog);
    const onOpenStandalone = vi.fn();
    const host = new NativeSettingsHost({ onSelectBeautify: vi.fn(), onDeselectBeautify: vi.fn(), onOpenStandalone });
    expect(findNativeSettingsDialog()).toMatchObject({ single: true, contentCol: null });
    host.sync();
    list.querySelector<HTMLButtonElement>('#mcb-native-nav-btn')!.click();
    expect(onOpenStandalone).toHaveBeenCalledTimes(1);
    expect(dialog.querySelector('#mcb-native-embed')).toBeNull();
    expect(dialog.isConnected).toBe(false);
  });

  it('keeps the desktop two-column layout and embeds into the content column instead of falling back', () => {
    setViewport(1280, 800);
    const { content } = dualColumnSurface();
    const onSelectBeautify = vi.fn();
    const onOpenStandalone = vi.fn();
    const host = new NativeSettingsHost({ onSelectBeautify, onDeselectBeautify: vi.fn(), onOpenStandalone });
    host.sync();
    expect(findNativeSettingsDialog()).toMatchObject({ single: false });
    expect(host.activateBeautify()).toBe(true);
    expect(onSelectBeautify).toHaveBeenCalledTimes(1);
    expect(onOpenStandalone).not.toHaveBeenCalled();
    expect(content.classList.contains('mcb-native-host-active')).toBe(true);
    expect(content.querySelector('#mcb-native-embed')).not.toBeNull();
    expect(host.isBeautifyActive()).toBe(true);
  });

  it('releases the injected item when the native surface closes, re-injects after reopen, and follows list re-renders without duplicates', () => {
    setViewport(390, 844);
    const { surface, list } = singleColumnSurface('dialog');
    const onDeselect = vi.fn();
    const host = new NativeSettingsHost({
      onSelectBeautify: vi.fn(),
      onDeselectBeautify: onDeselect,
      onOpenStandalone: vi.fn(),
    });
    host.sync();
    const firstTab = list.querySelector('#mcb-native-nav-btn')!;

    surface.hidden = true;
    expect(host.sync()).toBe(false);
    expect(list.querySelector('#mcb-native-nav-btn')).toBeNull();
    expect(document.querySelector('#mcb-native-nav-btn, #mcb-native-embed')).toBeNull();
    expect(document.querySelector('[data-mcb-native-item="1"]')).toBeNull();
    expect(onDeselect).not.toHaveBeenCalled();

    surface.hidden = false;
    expect(host.sync()).toBe(true);
    expect(list.querySelectorAll('#mcb-native-nav-btn')).toHaveLength(1);
    expect(list.querySelector('#mcb-native-nav-btn')).toBe(firstTab);

    const next = document.createElement('div');
    next.className = 'native-single-list';
    next.append(...LABELS.map((l) => button(l)));
    list.replaceWith(next);
    rect(next, 8, 80, 374, 420);
    host.sync();
    expect(document.querySelectorAll('#mcb-native-nav-btn')).toHaveLength(1);
    expect(next.querySelectorAll('#mcb-native-nav-btn')).toHaveLength(1);
    expect(next.querySelector('#mcb-native-nav-btn')).toBe(firstTab);

    surface.remove();
    expect(host.sync()).toBe(false);
    expect(document.querySelector('#mcb-native-nav-btn, #mcb-native-embed')).toBeNull();
  });

  it('rejects non-settings dialogs, titles without a nav list, hidden/own surfaces, and lone settings labels', () => {
    setViewport(390, 844);

    const chatDialog = document.createElement('div');
    chatDialog.setAttribute('role', 'dialog');
    chatDialog.innerHTML = '<h2>设置</h2><button>评论</button><button>分享</button><button>收藏</button>';
    document.body.appendChild(chatDialog);
    rect(chatDialog, 0, 0, 390, 600);
    expect(findNativeSettingsDialog()).toBeNull();

    const untitled = document.createElement('div');
    untitled.setAttribute('role', 'dialog');
    untitled.innerHTML = '<div><button>通用</button><button>浏览器</button><button>法律信息</button></div>';
    document.body.appendChild(untitled);
    rect(untitled, 0, 0, 390, 600);
    expect(findNativeSettingsDialog()).toBeNull();

    const lone = document.createElement('div');
    lone.setAttribute('role', 'dialog');
    lone.innerHTML = '<h2>设置</h2><button>通用</button><button>关闭通知</button>';
    document.body.appendChild(lone);
    rect(lone, 0, 0, 390, 600);
    expect(findNativeSettingsDialog()).toBeNull();

    const hidden = document.createElement('div');
    hidden.setAttribute('role', 'dialog');
    hidden.hidden = true;
    hidden.innerHTML = `<h2>设置</h2><div>${LABELS.map((l) => `<button>${l}</button>`).join('')}</div>`;
    document.body.appendChild(hidden);
    rect(hidden, 0, 0, 390, 600);
    expect(findNativeSettingsDialog()).toBeNull();

    const transparent = document.createElement('div');
    transparent.setAttribute('role', 'dialog');
    transparent.style.opacity = '0';
    transparent.innerHTML = `<h2>设置</h2><div>${LABELS.map((l) => `<button>${l}</button>`).join('')}</div>`;
    document.body.appendChild(transparent);
    rect(transparent, 0, 0, 390, 600);
    expect(findNativeSettingsDialog()).toBeNull();
    transparent.remove();

    document.body.innerHTML = `<div id="mcb-root"><h2>设置</h2>${LABELS.map((l) => `<button>${l}</button>`).join('')}</div>`;
    expect(findNativeSettingsDialog()).toBeNull();

    const smallCard = document.createElement('div');
    smallCard.innerHTML = `<h2>设置</h2>${LABELS.map((l) => `<button>${l}</button>`).join('')}`;
    document.body.appendChild(smallCard);
    rect(smallCard, 0, 0, 300, 200);
    expect(findNativeSettingsDialog()).toBeNull();

    document.body.innerHTML = `<div role="log"><div role="dialog"><h2>设置</h2>${LABELS.map((l) => `<button>${l}</button>`).join('')}</div></div>`;
    expect(findNativeSettingsDialog()).toBeNull();
  });
});

describe('narrow entry trigger fallback', () => {
  it('[review] updates the actual search obstruction after moving or removing the field without a resize', async () => {
    setViewport(390);
    const field = document.createElement('div');
    field.setAttribute('role', 'textbox');
    document.body.append(field);
    rect(field, 0, 12, 170, 32);
    mountSettings('test', { ...DEFAULTS });
    const btn = document.getElementById('mcb-trigger-fallback')!;
    expect(btn.hidden).toBe(false);
    expect(btn.style.top).toBe('10px');
    rect(field, 0, 12, 390, 32);
    field.style.width = '100%';
    await vi.waitFor(() => expect(parseFloat(btn.style.top)).toBeGreaterThanOrEqual(44));
    field.remove();
    await vi.waitFor(() => expect(btn.style.top).toBe('10px'));
    expect(btn.hidden).toBe(false);
  });

  it('exposes the default native entry on narrow screens without config changes and keeps it clear of the composer', () => {
    setViewport(390, 844);
    const root = makeRoot();
    const composer = document.createElement('textarea');
    document.body.appendChild(composer);
    rect(composer, 0, 700, 390, 120);
    const ctrl = new EntryTriggerController({ root, getMode: () => 'native', onToggle: vi.fn() });
    ctrl.update();
    const fab = document.getElementById('mcb-trigger-fallback')!;
    const topbar = document.getElementById('mcb-trigger-topbar')!;
    expect(topbar.hidden).toBe(true);
    expect(fab.hidden).toBe(false);
    expect(fab.style.top).toBe('10px');
    expect(fab.style.right).toBe('10px');
    expect(fab.style.bottom).toBe('');
    expect(fab.style.left).toBe('');
    expect(parseFloat(fab.style.top) + 32).toBeLessThanOrEqual(700);
    expect(ctrl.getActiveTarget()).toBe('floating');
    fab.click();
  });

  it('anchors a Muse-sized 36x36 icon beside an icon-only topbar control without covering neighbours', () => {
    setViewport(390, 844);
    makeRoot();
    const call = button('', { 'aria-label': '语音通话' });
    const neighbour = button('', { 'aria-label': '更多' });
    document.body.append(call, neighbour);
    rect(call, 300, 12, 32, 32);
    rect(neighbour, 342, 12, 32, 32);
    const ctrl = new EntryTriggerController({
      root: document.getElementById('mcb-root')!,
      getMode: () => 'topbar',
      onToggle: vi.fn(),
    });
    ctrl.update();
    const topbar = document.getElementById('mcb-trigger-topbar') as HTMLButtonElement;
    expect(topbar.hidden).toBe(false);
    expect(topbar.style.width).toBe('36px');
    expect(topbar.style.height).toBe('36px');
    // Centered on the 32px anchor (12 + (32 - 36) / 2) with its right edge exactly 8px left of it.
    expect(topbar.style.top).toBe('10px');
    expect(topbar.style.right).toBe('98px');
    expect(topbar.querySelector('span')!.hidden).toBe(true);
  });

  /** Inline top/right/size of a placed trigger as a viewport rect. */
  const placed = (btn: HTMLElement) =>
    new DOMRect(
      vw - parseFloat(btn.style.right) - parseFloat(btn.style.width),
      parseFloat(btn.style.top),
      parseFloat(btn.style.width),
      parseFloat(btn.style.height),
    );
  const overlaps = (a: DOMRect, b: DOMRect) =>
    a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

  /** Muse's phone top bar (markup verified against the live DOM): menu button, a centred avatar, the invite ("礼物") icon. */
  function phoneTopBar(gift: HTMLElement, giftX = vw - 12 - 36) {
    const menu = button('', { 'aria-label': '菜单' }),
      avatar = document.createElement('div'),
      layer = document.createElement('a');
    avatar.setAttribute('role', 'button');
    avatar.setAttribute('aria-label', 'Kain');
    layer.href = '#';
    document.body.append(layer, menu, avatar, gift);
    // A 40px status-bar inset, an 88px header and a full-width click layer behind the three controls.
    rect(layer, 0, 40, vw, 88);
    rect(menu, 12, 46, 36, 36);
    rect(avatar, vw / 2 - 28, 34, 56, 56);
    rect(gift, giftX, 46, 36, 36);
    return { menu, avatar, layer, gift };
  }

  it('sits beside the unlabelled gift icon even when a header-wide click layer covers the top bar', () => {
    setViewport(390, 844);
    makeRoot();
    const bar = phoneTopBar(button('')),
      onToggle = vi.fn();
    const ctrl = new EntryTriggerController({
      root: document.getElementById('mcb-root')!,
      getMode: () => 'native',
      onToggle,
    });
    ctrl.update();
    const topbar = document.getElementById('mcb-trigger-topbar') as HTMLButtonElement,
      box = placed(topbar);
    expect(topbar.hidden).toBe(false);
    expect(ctrl.getActiveTarget()).toBe('topbar');
    // Same size and vertical center as the 36px gift button, 8px to its left: side by side instead of below it.
    expect([box.width, box.height, box.top + box.height / 2]).toEqual([36, 36, 64]);
    expect(box.right).toBe(bar.gift.getBoundingClientRect().left - 8);
    // The layer spans the whole header and is ignored; the gift, menu and avatar are real controls and stay clear.
    expect(bar.layer.getBoundingClientRect().width).toBe(390);
    expect(overlaps(box, bar.layer.getBoundingClientRect())).toBe(true);
    for (const el of [bar.gift, bar.menu, bar.avatar]) expect(overlaps(box, el.getBoundingClientRect())).toBe(false);
    topbar.click();
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('recognises the labelled invite control wherever it sits, ahead of an unlabelled icon on the edge', () => {
    setViewport(390, 844);
    makeRoot();
    // aria-label="邀请" data-testid="hatch-invite-friends-button"; a further icon keeps it 44px off the right edge.
    const bar = phoneTopBar(
      button('', { 'aria-label': '邀请', 'data-testid': 'hatch-invite-friends-button' }),
      390 - 12 - 36 - 44,
    );
    const edgeIcon = button('');
    rect(edgeIcon, 390 - 12 - 36, 46, 36, 36);
    document.body.appendChild(edgeIcon);
    const ctrl = new EntryTriggerController({
      root: document.getElementById('mcb-root')!,
      getMode: () => 'native',
      onToggle: vi.fn(),
    });
    ctrl.update();
    const topbar = document.getElementById('mcb-trigger-topbar') as HTMLButtonElement;
    expect(topbar.hidden).toBe(false);
    // Anchored to the labelled control, not to the edge icon whose only free side is already taken by it.
    expect(placed(topbar).right).toBe(bar.gift.getBoundingClientRect().left - 8);
  });

  it("ignores an unlabelled icon that does not hug the top bar's right edge", () => {
    setViewport(390, 844);
    makeRoot();
    phoneTopBar(button(''), 200);
    const ctrl = new EntryTriggerController({
      root: document.getElementById('mcb-root')!,
      getMode: () => 'native',
      onToggle: vi.fn(),
    });
    ctrl.update();
    expect(document.getElementById('mcb-trigger-topbar')!.hidden).toBe(true);
    expect(document.getElementById('mcb-trigger-fallback')!.hidden).toBe(false);
    expect(ctrl.getActiveTarget()).toBe('floating');
  });

  it('falls back to a safe floating button when the topbar anchor has no free neighbour space', () => {
    setViewport(390, 844);
    makeRoot();
    const call = button('', { 'aria-label': '语音通话' });
    const left = button('', { 'aria-label': '左邻' });
    const right = button('', { 'aria-label': '右邻' });
    document.body.append(call, left, right);
    rect(call, 300, 12, 32, 32);
    rect(left, 258, 12, 32, 32);
    rect(right, 342, 12, 32, 32);
    const ctrl = new EntryTriggerController({
      root: document.getElementById('mcb-root')!,
      getMode: () => 'topbar',
      onToggle: vi.fn(),
    });
    ctrl.update();
    expect(document.getElementById('mcb-trigger-topbar')!.hidden).toBe(true);
    expect(document.getElementById('mcb-trigger-fallback')!.hidden).toBe(false);
    expect(ctrl.getActiveTarget()).toBe('floating');
  });

  it('caches the topbar scan across streaming refreshes and rescans only after invalidation or resize', () => {
    setViewport(390, 844);
    makeRoot();
    const ctrl = new EntryTriggerController({
      root: document.getElementById('mcb-root')!,
      getMode: () => 'floating',
      onToggle: vi.fn(),
    });
    const spy = vi.spyOn(document, 'querySelectorAll');
    const scans = () => spy.mock.calls.filter(([sel]) => String(sel).includes('button')).length;
    ctrl.update();
    const initial = scans();
    expect(initial).toBeGreaterThan(0);
    for (let i = 0; i < 5; i++) ctrl.update();
    expect(scans()).toBe(initial);
    ctrl.invalidate();
    ctrl.update();
    expect(scans()).toBeGreaterThan(initial);
    const afterInvalidate = scans();
    setViewport(412, 844);
    ctrl.update();
    expect(scans()).toBeGreaterThan(afterInvalidate);
    const afterResize = scans();
    const href = window.location.href;
    window.history.pushState({}, '', '/next-chat');
    ctrl.update();
    expect(scans()).toBeGreaterThan(afterResize);
    window.history.replaceState({}, '', href);
  });

  it('keeps desktop semantics: native shows no trigger, topbar keeps the wide pill, floating keeps the CSS corner', () => {
    setViewport(1280, 800);
    const nativeRoot = makeRoot();
    const nativeCtrl = new EntryTriggerController({ root: nativeRoot, getMode: () => 'native', onToggle: vi.fn() });
    nativeCtrl.update();
    expect(nativeRoot.querySelector<HTMLElement>('#mcb-trigger-topbar')!.hidden).toBe(true);
    expect(nativeRoot.querySelector<HTMLElement>('#mcb-trigger-fallback')!.hidden).toBe(true);
    expect(nativeCtrl.getActiveTarget()).toBe('native');

    const call = button('通话');
    document.body.appendChild(call);
    rect(call, 900, 20, 80, 36);
    const topbarRoot = makeRoot();
    const topbarCtrl = new EntryTriggerController({ root: topbarRoot, getMode: () => 'topbar', onToggle: vi.fn() });
    topbarCtrl.update();
    const topbar = topbarRoot.querySelector<HTMLElement>('#mcb-trigger-topbar')!;
    expect(topbar.hidden).toBe(false);
    expect(topbar.querySelector('span')!.hidden).toBe(false);
    expect(topbar.style.height).toBe('36px');
    expect(topbar.style.top).toBe('20px');

    const floatingRoot = makeRoot();
    const floatingCtrl = new EntryTriggerController({
      root: floatingRoot,
      getMode: () => 'floating',
      onToggle: vi.fn(),
    });
    floatingCtrl.update();
    const fab = floatingRoot.querySelector<HTMLElement>('#mcb-trigger-fallback')!;
    expect(fab.hidden).toBe(false);
    expect(fab.style.right).toBe('');
    expect(fab.style.top).toBe('');
  });
});
