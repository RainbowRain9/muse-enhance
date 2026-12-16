import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS, STORE_KEY, normalizeEntryMode } from '../src/config/defaults';
import { loadCustomPhycatPalettes } from '../src/config/phycat-palettes';
import { exportConfigToJson, parseImportedConfig } from '../src/core/config-io';
import { loadConfig } from '../src/core/storage';
import { timelinePlugin } from '../src/features/timeline';
import { HL_EMOJI } from '../src/runtime/phycat';
import { runtimeCss, settingsCss } from '../src/styles';
import { findNativeSettingsDialog, NativeSettingsHost } from '../src/ui/native-settings-host';
import { mapLegacyTab, mountSettings } from '../src/ui/settings';

describe('config JSON export / import', () => {
  it('exports clean bundle stripping transient local image flags', () => {
    const json = exportConfigToJson({
      ...DEFAULTS,
      width: 1320,
      bgMode: 'image',
      bgImageUrl: '',
      bgHasLocal: true,
      bgLocalMeta: 'wall.png · 1.2 MB',
    });
    const parsed = JSON.parse(json);
    expect(parsed.schema).toBe('muse-chat-beautify-config');
    expect(parsed.config.width).toBe(1320);
    expect(parsed.config.bgHasLocal).toBeUndefined();
    expect(parsed.config.bgLocalMeta).toBeUndefined();
    expect(parsed.config.bgMode).toBe('off');
  });

  it('parses valid bundle and clamps out-of-range numeric values', () => {
    const res = parseImportedConfig(
      JSON.stringify({
        schema: 'muse-chat-beautify-config',
        version: 1,
        config: {
          width: 9999,
          bgBlur: -5,
          bgColor: '#ABC',
          entryMode: 'topbar',
          settingsPeek: true,
          unknownField: 'ignored',
        },
      }),
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.patch.width).toBe(1680);
      expect(res.patch.bgBlur).toBe(0);
      expect(res.patch.bgColor).toBe('#aabbcc');
      expect(res.patch.entryMode).toBe('topbar');
      expect(res.patch.settingsPeek).toBe(true);
      expect('unknownField' in res.patch).toBe(false);
    }
  });

  it('normalizes legacy entry modes safely to avoid rail overlay', () => {
    expect(normalizeEntryMode('rail')).toBe('native');
    expect(normalizeEntryMode('both')).toBe('topbar');
    expect(normalizeEntryMode('floating')).toBe('floating');
    expect(normalizeEntryMode(undefined)).toBe('native');
  });

  it.each([
    ['rail', 'native'],
    ['both', 'topbar'],
  ])('migrates %s from storage and JSON', (old, expected) => {
    const json = JSON.stringify({ entryMode: old, width: 1320 });
    localStorage.setItem(STORE_KEY, json);
    expect(loadConfig()).toMatchObject({ entryMode: expected, width: 1320 });
    expect(parseImportedConfig(json)).toEqual({ ok: true, patch: { entryMode: expected, width: 1320 } });
    localStorage.removeItem(STORE_KEY);
  });
});

function createBaseScriptDom(): void {
  document.body.innerHTML = `
    <div id="mcb-root">
      <button id="mcb-fab" type="button"></button>
      <div id="mcb-settings" hidden>
        <div class="mcb-pane" data-pane="layout">
          <div class="mcb-col"><input id="mcb-width-range" type="range" min="820" max="1680"></div>
          <div class="mcb-row"><input id="mcb-timeline-toggle" type="checkbox"></div>
          <div class="mcb-row"><input id="mcb-bubbles-toggle" type="checkbox"></div>
          <div class="mcb-row"><input id="mcb-polish-toggle" type="checkbox"></div>
          <div class="mcb-row">
            <button id="mcb-diag" type="button">diag</button>
            <button id="mcb-reset" type="button">reset</button>
          </div>
        </div>
        <div class="mcb-pane" data-pane="font" hidden>
          <div class="mcb-preview"></div>
          <div class="mcb-col"><select id="mcb-font-preset"></select></div>
          <div class="mcb-col" id="mcb-custom-font-wrap"></div>
          <div class="mcb-col"><select id="mcb-mono-preset"></select></div>
          <div class="mcb-col" id="mcb-custom-mono-wrap"></div>
          <div class="mcb-row"><div id="mcb-scope-seg"></div></div>
          <div class="mcb-col"><input id="mcb-fontsize-range" type="range"></div>
          <div class="mcb-col"><input id="mcb-lh-range" type="range"></div>
          <div class="mcb-col"><input id="mcb-ls-range" type="range"></div>
          <div class="mcb-row"><input id="mcb-webfont-toggle" type="checkbox"></div>
          <details><summary>url</summary></details>
          <div class="mcb-row"><button id="mcb-font-reset" type="button"></button></div>
        </div>
        <div class="mcb-pane" data-pane="bg" hidden>
          <div class="mcb-bg-preview"></div>
          <div class="mcb-col"><div id="mcb-bg-mode-seg"></div></div>
          <div id="mcb-bg-preset-wrap"></div>
          <div id="mcb-bg-color-wrap"></div>
          <div id="mcb-bg-image-wrap"></div>
          <div id="mcb-bg-controls"><button id="mcb-goto-msg" type="button"></button></div>
          <div class="mcb-row"><button id="mcb-bg-reset" type="button"></button></div>
        </div>
        <div class="mcb-pane" data-pane="msg" hidden>
          <div class="mcb-msg-preview"></div>
          <div class="mcb-col"><div id="mcb-msg-presets"></div></div>
          <div class="mcb-msg-sec"></div>
          <div class="mcb-msg-sec"></div>
          <div class="mcb-msg-sec"></div>
          <div class="mcb-row"><button id="mcb-msg-reset" type="button"></button></div>
        </div>
        <div class="mcb-pane" data-pane="phycat" hidden>
          <div class="mcb-phy-preview"></div>
          <div class="mcb-row"><input id="mcb-phy-toggle" type="checkbox"></div>
          <div id="mcb-phy-controls"></div>
          <div class="mcb-row"><button id="mcb-phy-reset" type="button"></button></div>
        </div>
      </div>
    </div>
  `;
}

function appendNativeMuseSettingsDialog(): {
  dialog: HTMLElement;
  nativeGeneralBtn: HTMLButtonElement;
  nativeCloseBtn: HTMLButtonElement;
} {
  const dialog = document.createElement('div');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.innerHTML = `
    <div class="native-shell">
      <div class="native-sidebar">
        <div class="native-title">设置</div>
        <div class="native-nav-list">
          <button type="button" id="native-tab-general">通用</button>
          <button type="button" id="native-tab-browser">浏览器</button>
          <button type="button" id="native-tab-connectors">连接器</button>
          <button type="button" id="native-tab-legal">法律信息</button>
        </div>
        <div class="native-footer">
          <button type="button">退出</button>
        </div>
      </div>
      <div class="native-content">
        <div class="native-content-head">
          <span>通用</span>
          <button type="button" id="native-close-btn" aria-label="关闭">×</button>
        </div>
        <div class="native-content-body">原生设置内容</div>
      </div>
    </div>
  `;
  document.body.appendChild(dialog);
  return {
    dialog,
    nativeGeneralBtn: dialog.querySelector<HTMLButtonElement>('#native-tab-general')!,
    nativeCloseBtn: dialog.querySelector<HTMLButtonElement>('#native-close-btn')!,
  };
}

describe('Font propagation and blocking-overlay entry triggers', () => {
  beforeEach(() => {
    localStorage.clear();
    document.head.innerHTML = '';
    createBaseScriptDom();
  });

  it('injects font stacks that follow --mcb-font-body for the settings panel and Timeline', () => {
    const handle = mountSettings('0.14.0');
    expect(handle).not.toBeNull();
    const v2Css = document.getElementById('mcb-v2-style')?.textContent ?? '';
    expect(v2Css).toMatch(/#mcb-root\.mcb-v2[^{]*\{[^}]*font-family:\s*var\(--mcb-font-body/);

    const scroll = document.createElement('div');
    scroll.id = 'hatch-chat-scroll';
    document.body.appendChild(scroll);
    vi.spyOn(scroll, 'getBoundingClientRect').mockReturnValue(new DOMRect(72, 0, 848, 678));
    const timelineQuestions = [0, 1].map((i) => ({ element: document.createElement('article'), text: `提问${i}` }));
    timelinePlugin.onRefresh!({
      getConfig: () => ({ ...DEFAULTS }),
      isDark: () => false,
      getChat: () => ({ scroll, questions: timelineQuestions }),
    });
    const timelineCss = document.getElementById('mcb-timeline-style')?.textContent ?? '';
    expect(timelineCss).toMatch(/#mcb-timeline\s*\{[^}]*font-family:\s*var\(--mcb-font-body/);
    timelinePlugin.dispose?.();
  });

  async function addBlockingDialog(): Promise<HTMLElement> {
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.style.position = 'fixed';
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, window.innerWidth, window.innerHeight));
    document.body.appendChild(dialog);
    return dialog;
  }

  it('hides the topbar entry trigger while a fullscreen dialog is open', async () => {
    const call = document.createElement('button');
    call.type = 'button';
    call.textContent = '通话';
    document.body.appendChild(call);
    vi.spyOn(call, 'getBoundingClientRect').mockReturnValue(new DOMRect(900, 20, 80, 36));
    const handle = mountSettings('0.14.0', { ...DEFAULTS, entryMode: 'topbar' });
    expect(handle).not.toBeNull();
    const triggers = () => [...document.querySelectorAll<HTMLElement>('.mcb-trigger')];
    await vi.waitFor(() => expect(document.getElementById('mcb-trigger-topbar')!.hidden).toBe(false));
    expect(triggers().filter((el) => !el.hidden)).toHaveLength(1);

    await addBlockingDialog();
    await vi.waitFor(() => expect(triggers().every((el) => el.hidden)).toBe(true));
  });

  it('hides the floating entry trigger while a fullscreen dialog is open', async () => {
    const handle = mountSettings('0.14.0', { ...DEFAULTS, entryMode: 'floating' });
    expect(handle).not.toBeNull();
    const triggers = () => [...document.querySelectorAll<HTMLElement>('.mcb-trigger')];
    await vi.waitFor(() => expect(document.getElementById('mcb-trigger-fallback')!.hidden).toBe(false));
    expect(triggers().filter((el) => !el.hidden)).toHaveLength(1);

    await addBlockingDialog();
    await vi.waitFor(() => expect(triggers().every((el) => el.hidden)).toBe(true));
  });
});

describe('Native Muse Settings tab integration & 6-tab workspace', () => {
  beforeEach(() => {
    localStorage.clear();
    document.head.innerHTML = '';
    createBaseScriptDom();
  });

  it('maps legacy tab names to v0.13 categories', () => {
    expect(mapLegacyTab('bg')).toBe('appearance');
    expect(mapLegacyTab('msg')).toBe('bubbles');
    expect(mapLegacyTab('font')).toBe('typography');
    expect(mapLegacyTab('phycat')).toBe('markdown');
    expect(mapLegacyTab('layout')).toBe('layout');
    expect(mapLegacyTab('productivity')).toBe('productivity');
    expect(mapLegacyTab('general')).toBe('general');
  });

  it('routes the six ids and every pre-split alias to exactly one Stage 3 tab', () => {
    const ids = ['appearance', 'bubbles', 'typography', 'markdown', 'layout', 'productivity', 'general'] as const;
    for (const id of ids) expect(mapLegacyTab(id)).toBe(id);
    // msg/bubbles were one tab, font/phycat shared the old 排版阅读 tab: each alias keeps landing on the tab that now owns it.
    expect(mapLegacyTab('msg')).toBe('bubbles');
    expect(mapLegacyTab('phycat')).toBe('markdown');
    // Unknown, empty and absent ids fall back to the first tab instead of opening nothing.
    for (const raw of ['', 'nope', 'tab-7', undefined]) expect(mapLegacyTab(raw)).toBe('appearance');
  });

  const createHost = () => new NativeSettingsHost({ onSelectBeautify: vi.fn(), onDeselectBeautify: vi.fn() });

  it('inserts between legal and logout even with wrappers and a shared navigation list', () => {
    const { dialog } = appendNativeMuseSettingsDialog();
    const nav = dialog.querySelector('.native-nav-list')!;
    const footer = dialog.querySelector('.native-footer')!;
    nav.append(footer);
    const legal = document.getElementById('native-tab-legal')!;
    const wrapper = document.createElement('div');
    legal.replaceWith(wrapper);
    wrapper.append(legal);
    const host = createHost();
    host.sync();
    host.sync();
    expect(wrapper.nextElementSibling?.id).toBe('mcb-native-nav-btn');
    expect(footer.previousElementSibling?.id).toBe('mcb-native-nav-btn');
    expect(nav.querySelectorAll('#mcb-native-nav-btn')).toHaveLength(1);
    expect(findNativeSettingsDialog()?.contentCol).toBe(dialog.querySelector('.native-content'));
    host.cleanup();
    expect(dialog.querySelector('[data-mcb-native-item], [data-mcb-gen]')).toBeNull();
  });

  it('moves existing nodes when React replaces both columns without replacing the dialog', () => {
    const { dialog } = appendNativeMuseSettingsDialog();
    const host = createHost();
    const nextShell = dialog.firstElementChild!.cloneNode(true);
    host.sync();
    const tab = document.getElementById('mcb-native-nav-btn')!;
    const embed = document.getElementById('mcb-native-embed')!;
    tab.click();
    const oldContent = dialog.querySelector('.native-content')!;
    dialog.replaceChildren(nextShell);
    host.sync();
    expect(host.isBeautifyActive()).toBe(true);
    expect(oldContent.classList.contains('mcb-native-host-active')).toBe(false);
    expect(dialog.querySelector('.native-content.mcb-native-host-active > #mcb-native-embed')).toBe(embed);
    expect(document.getElementById('mcb-native-nav-btn')).toBe(tab);
    document.getElementById('native-tab-browser')!.click();
    expect(host.isBeautifyActive()).toBe(false);
    expect(embed.hidden).toBe(true);
    host.cleanup();
  });

  it('ignores hidden dialogs and releases native styles on in-place close', () => {
    const { dialog } = appendNativeMuseSettingsDialog();
    const host = createHost();
    dialog.hidden = true;
    expect(host.sync()).toBe(false);
    dialog.hidden = false;
    host.sync();
    host.activateBeautify();
    dialog.setAttribute('aria-hidden', 'true');
    expect(host.sync()).toBe(false);
    expect(dialog.querySelector('.mcb-native-host-active, .mcb-native-beautify-selected, [data-mcb-gen]')).toBeNull();
    dialog.removeAttribute('aria-hidden');
    expect(host.sync()).toBe(true);
    expect(host.isBeautifyActive()).toBe(false);
    host.cleanup();
  });

  it('never mistakes 关闭通知 for the dialog close action, and sends Escape only once', () => {
    const { dialog, nativeCloseBtn } = appendNativeMuseSettingsDialog();
    nativeCloseBtn.remove();
    const other = document.createElement('button');
    other.textContent = '关闭通知';
    const spy = vi.fn();
    other.addEventListener('click', spy);
    dialog.querySelector('.native-content')!.append(other);
    const onEscape = vi.fn();
    document.addEventListener('keydown', onEscape);
    const host = createHost();
    host.activateBeautify();
    host.closeNativeDialog();
    document.removeEventListener('keydown', onEscape);
    expect(spy).not.toHaveBeenCalled();
    expect(onEscape).toHaveBeenCalledTimes(1);
    host.cleanup();
  });

  it('injects 美化设置 tab into native Muse Settings dialog and embeds 7 top sub-tabs cleanly', () => {
    const { dialog, nativeGeneralBtn, nativeCloseBtn } = appendNativeMuseSettingsDialog();
    const closeSpy = vi.fn(() => dialog.remove());
    nativeCloseBtn.addEventListener('click', closeSpy);

    const detected = findNativeSettingsDialog();
    expect(detected).not.toBeNull();
    expect(detected?.nativeItems.length).toBe(4);

    const handle = mountSettings('0.13.1');
    expect(handle).not.toBeNull();
    expect(handle!.getTriggerTarget()).toBe('native');

    const widthSpy = vi.fn();
    document.getElementById('mcb-width-range')!.addEventListener('input', widthSpy);

    // Injected nav item lives in native sidebar right after 法律信息
    const injectedTab = dialog.querySelector<HTMLButtonElement>('#mcb-native-nav-btn');
    expect(injectedTab).not.toBeNull();
    expect(injectedTab?.textContent).toContain('美化设置');

    // Click 美化设置 -> embeds #mcb-settings with 7 top tabs inside native content column
    injectedTab!.click();
    expect(handle!.isEmbeddedInNative()).toBe(true);
    const settingsEl = document.getElementById('mcb-settings')!;
    expect(settingsEl.classList.contains('mcb-v2-embedded')).toBe(true);
    expect(settingsEl.closest('#mcb-native-embed')).not.toBeNull();
    expect(settingsEl.querySelectorAll('.mcb-v2-tab-btn')).toHaveLength(7);

    // Live control listeners remain intact while embedded
    document.getElementById('mcb-width-range')!.dispatchEvent(new Event('input'));
    expect(widthSpy).toHaveBeenCalledTimes(1);

    // Switch top sub-tab inside native panel
    settingsEl.querySelector<HTMLButtonElement>('.mcb-v2-tab-btn[data-v2-tab="bubbles"]')!.click();
    expect(handle!.getActiveTab()).toBe('bubbles');

    // Clicking a native tab cleanly restores native panel & hides beautify embed
    nativeGeneralBtn.click();
    expect(handle!.isEmbeddedInNative()).toBe(false);
    expect(dialog.querySelector('.native-content')!.classList.contains('mcb-native-host-active')).toBe(false);

    // Clicking 美化设置 then 贴边预览 closes native modal and pops out Live Peek drawer
    injectedTab!.click();
    expect(handle!.isEmbeddedInNative()).toBe(true);
    document.getElementById('mcb-v2-peek-btn')!.click();
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(document.getElementById('mcb-root')!.classList.contains('mcb-v2-peek')).toBe(true);
    expect(settingsEl.hidden).toBe(false);
    expect(settingsEl.classList.contains('mcb-v2-embedded')).toBe(false);

    // Switching entryMode persists cleanly
    settingsEl.querySelector<HTMLButtonElement>('#mcb-v2-entry-seg button[data-entry="topbar"]')!.click();
    expect(loadConfig().entryMode).toBe('topbar');
  });
});

describe('Stage 3: seven-column workspace', () => {
  beforeEach(() => {
    localStorage.clear();
    document.head.innerHTML = '';
    createBaseScriptDom();
  });

  const TAB_ORDER = ['appearance', 'bubbles', 'typography', 'markdown', 'layout', 'productivity', 'general'];
  const tabBtn = (id: string) => document.querySelector<HTMLButtonElement>(`.mcb-v2-tab-btn[data-v2-tab="${id}"]`)!;
  const panel = (id: string) => document.querySelector<HTMLElement>(`.mcb-v2-panel[data-v2-panel="${id}"]`)!;
  const shownPanels = () =>
    [...document.querySelectorAll<HTMLElement>('.mcb-v2-panel')].filter((p) => !p.hidden).map((p) => p.dataset.v2Panel);
  const alt = (code: string, extra: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent('keydown', { altKey: true, code, bubbles: true, cancelable: true, ...extra });
    document.dispatchEvent(event);
    return event;
  };

  it('renders seven columns in order and shows exactly one panel per tab', () => {
    const handle = mountSettings('0.19.1')!;
    expect([...document.querySelectorAll<HTMLElement>('.mcb-v2-tab-btn')].map((b) => b.dataset.v2Tab)).toEqual(
      TAB_ORDER,
    );
    expect([...document.querySelectorAll<HTMLElement>('.mcb-v2-panel')].map((p) => p.dataset.v2Panel)).toEqual(
      TAB_ORDER,
    );
    expect(shownPanels()).toEqual(['appearance']);
    const subtitles = new Set<string>();
    for (const id of TAB_ORDER) {
      tabBtn(id).click();
      expect(handle.getActiveTab()).toBe(id);
      expect(shownPanels()).toEqual([id]);
      expect(document.querySelectorAll('.mcb-v2-tab-btn.is-active')).toHaveLength(1);
      expect(tabBtn(id).getAttribute('aria-selected')).toBe('true');
      expect(tabBtn(id).querySelector('svg')).not.toBeNull();
      subtitles.add(document.getElementById('mcb-v2-subtitle')!.textContent!);
    }
    expect(subtitles.size).toBe(7);
    // Pre-split ids land on the column that now owns their content.
    handle.switchTab('phycat');
    expect(shownPanels()).toEqual(['markdown']);
    handle.switchTab('msg');
    expect(shownPanels()).toEqual(['bubbles']);
    handle.switchTab('font');
    expect(shownPanels()).toEqual(['typography']);
  });

  it('keeps typography and Markdown content in their own columns', () => {
    mountSettings('0.19.1');
    const typography = [
      '#mcb-preview-text',
      '#mcb-font-preset',
      '#mcb-mono-preset',
      '#mcb-fontsize-range',
      '#mcb-lh-range',
      '#mcb-ls-range',
      '#mcb-scope-seg',
      '#mcb-webfont-toggle',
      '#mcb-polish-toggle',
      '#mcb-font-reset',
    ];
    const markdown = [
      '#mcb-phy-toggle',
      '#mcb-phy-themes',
      '#mcb-phy-custom-select',
      '#mcb-phy-import-text',
      '#mcb-phy-h1',
      '#mcb-phy-h2',
      '#mcb-phy-callout',
      '#mcb-phy-reset',
      '#mcb-code-enable',
      '#mcb-code-fold-after',
      '#mcb-md-preview-phycat',
      '#mcb-md-preview-width',
    ];
    for (const id of typography) {
      expect(panel('typography').querySelector(id), id).not.toBeNull();
      expect(panel('markdown').querySelector(id), id).toBeNull();
    }
    for (const id of markdown) {
      expect(panel('markdown').querySelector(id), id).not.toBeNull();
      expect(panel('typography').querySelector(id), id).toBeNull();
    }
    for (const id of [...typography, ...markdown])
      expect(document.querySelectorAll(`#mcb-settings ${id}`), id).toHaveLength(1);
    const titles = (id: string) => [...panel(id).querySelectorAll('.mcb-v2-group-title')].map((t) => t.textContent);
    expect(titles('typography')).toEqual(['字体与阅读间距', '基础视觉增强']);
    expect(titles('markdown')).toEqual(['Phycat 风格与配色', '标题、高亮与 Callout', '代码块', '文件预览 Markdown']);
  });

  it('carries a live Phycat preview card in the MD风格 column, its Callout sample dressed like chat', () => {
    mountSettings('0.19.1');
    const card = panel('markdown').querySelector<HTMLElement>('.mcb-preview[data-mcb-md-phy="preview"]')!;
    expect([...card.children].map((c) => c.tagName)).toEqual(['H1', 'H2', 'DIV', 'BLOCKQUOTE']);
    expect(card.querySelector('h1')!.textContent).toBe('一级标题');
    expect(card.querySelector('h2')!.textContent).toBe('二级标题');
    expect(card.querySelector('strong')!.textContent).toBe('强调色加粗');
    expect(card.querySelector('mark:not([data-mcb-hl])')!.textContent).toBe('荧光高亮');
    expect(card.querySelector('em')!.textContent).toBe('波浪斜体');
    expect(
      [...card.querySelectorAll('mark[data-mcb-hl]')].map((m) => [m.getAttribute('data-mcb-hl'), m.textContent]),
    ).toEqual(Object.entries(HL_EMOJI));
    // The sample is a real `[!tip]+` source that the chat enhancer turns into the current Callout: title bar,
    // line icon, an operable fold control, and the raw header hidden away.
    const callout = card.querySelector<HTMLElement>('blockquote.mcb-callout')!;
    expect(callout.dataset.mcbCallout).toBe('tip');
    expect(callout.querySelector('.mcb-callout-title-text')?.textContent).toBe('点击折叠');
    expect(callout.querySelector('.mcb-callout-icon')).not.toBeNull();
    expect(callout.querySelector('.mcb-callout-fold')?.getAttribute('role')).toBe('button');
    expect(callout.textContent).toContain('标题栏、图标和折叠按钮都跟随当前的 Callout 样式。');
    expect([...card.querySelectorAll('[data-mcb-callout-src="1"]')].map((n) => n.textContent).join('')).toBe(
      '[!tip]+ 点击折叠\n',
    );
    // Live: switching Callout parsing off reverts the sample to its raw source, switching it on dresses it again.
    const toggle = panel('markdown').querySelector<HTMLInputElement>('#mcb-phy-callout')!;
    toggle.click();
    expect(card.querySelector('blockquote.mcb-callout')).toBeNull();
    expect(card.querySelector('blockquote')!.textContent).toContain('[!tip]+ 点击折叠');
    toggle.click();
    expect(card.querySelector<HTMLElement>('blockquote.mcb-callout')!.dataset.mcbCallout).toBe('tip');
    // The Phycat heading and Callout rules are shared with chat, so the card is painted exactly like it.
    expect(runtimeCss).toMatch(/html\.mcb-phycat-heading :is\(\[data-message-item\],\[data-mcb-md-phy\]\) h2 \{/);
    expect(runtimeCss).toMatch(/html\.mcb-phycat-callout blockquote\.mcb-callout \{/);
    expect(settingsCss).not.toContain('mcb-phy-pv-co');
  });

  it('routes Alt+F and Alt+P to their own column: open, switch, press again to close', () => {
    const handle = mountSettings('0.19.1')!;
    const settings = document.getElementById('mcb-settings')!;
    expect(settings.hidden).toBe(true);
    // Plain keys and other modifiers never touch the panel.
    for (const extra of [{}, { ctrlKey: true }, { metaKey: true }])
      document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', bubbles: true, cancelable: true, ...extra }));
    expect(settings.hidden).toBe(true);

    expect(alt('KeyF').defaultPrevented).toBe(true);
    expect(settings.hidden).toBe(false);
    expect(handle.getActiveTab()).toBe('typography');
    expect(shownPanels()).toEqual(['typography']);
    expect(alt('KeyP').defaultPrevented).toBe(true);
    expect(settings.hidden).toBe(false);
    expect(handle.getActiveTab()).toBe('markdown');
    expect(shownPanels()).toEqual(['markdown']);
    expect(document.getElementById('mcb-v2-subtitle')!.textContent).toBe('Phycat、代码块与文件预览');
    // Columns are reached by switching panels, never by scrolling to an in-panel anchor.
    expect(settings.querySelector('[data-v2-anchor], a[href^="#"]')).toBeNull();
    expect(alt('KeyP').defaultPrevented).toBe(true);
    expect(settings.hidden).toBe(true);
    expect(alt('KeyF').defaultPrevented).toBe(true);
    expect(handle.getActiveTab()).toBe('typography');
    // The earlier Alt+B / Alt+M routes keep working next to them.
    alt('KeyB');
    expect(handle.getActiveTab()).toBe('appearance');
    alt('KeyM');
    expect(handle.getActiveTab()).toBe('bubbles');
    const kbd = panel('general').querySelector('.mcb-v2-kbd-grid')!.textContent!;
    expect(kbd).toContain('字体排版Alt+F');
    expect(kbd).toContain('MD风格Alt+P');
    // The column is labelled MD风格 everywhere it is named; the id and every alias keep routing to it.
    expect(document.getElementById('mcb-v2-tab-markdown')!.textContent).toBe('MD风格');
    expect(document.getElementById('mcb-v2-tab-markdown')!.getAttribute('title')).toBe('MD风格');
  });

  it('switches columns in place while embedded in the native Muse dialog', () => {
    appendNativeMuseSettingsDialog();
    const handle = mountSettings('0.19.1')!;
    document.getElementById('mcb-native-nav-btn')!.click();
    const settings = document.getElementById('mcb-settings')!;
    expect(handle.isEmbeddedInNative()).toBe(true);
    alt('KeyP');
    expect(handle.getActiveTab()).toBe('markdown');
    expect(handle.isEmbeddedInNative()).toBe(true);
    expect(settings.classList.contains('mcb-v2-embedded')).toBe(true);
    expect(settings.closest('#mcb-native-embed')).not.toBeNull();
    expect(settings.hidden).toBe(false);
    expect(shownPanels()).toEqual(['markdown']);
    alt('KeyF');
    expect(handle.getActiveTab()).toBe('typography');
    expect(handle.isEmbeddedInNative()).toBe(true);
  });

  it('creates, updates, exports and deletes a custom Phycat palette from the Markdown column', async () => {
    const cfg = { ...DEFAULTS };
    mountSettings('0.19.1', cfg);
    const copied: string[] = [],
      clip = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          copied.push(text);
        },
      },
    });
    let answer = true;
    vi.stubGlobal('confirm', () => answer);
    try {
      const inMd = <T extends HTMLElement = HTMLButtonElement>(selector: string) =>
        panel('markdown').querySelector<T>(selector)!;
      const text = () => inMd<HTMLTextAreaElement>('#mcb-phy-import-text');
      const message = () => inMd('.mcb-v2-io-msg').textContent;
      const select = () => inMd<HTMLSelectElement>('#mcb-phy-custom-select');
      expect(select().value).toBe('');
      expect(inMd('#mcb-phy-custom-export').disabled).toBe(true);

      // Invalid input is rejected with a reason and leaves the library untouched.
      text().value = '{oops';
      inMd('#mcb-phy-import-apply').click();
      expect(message()).toBe('JSON 格式无效');
      text().value = JSON.stringify({ name: 'x' });
      inMd('#mcb-phy-import-apply').click();
      expect(message()).toBe('未找到有效的 Phycat 配色');
      expect(loadCustomPhycatPalettes()).toEqual([]);

      // Create from a dual-mode document and apply it.
      text().value = JSON.stringify({
        'phycat-colors@@primary-color@@light': '#112233',
        'phycat-colors@@primary-color@@dark': '#ddeeff',
        unrelated: 1,
      });
      inMd('#mcb-phy-import-apply').click();
      const [rec] = loadCustomPhycatPalettes();
      expect(rec).toMatchObject({ label: '配色 1', light: { primary: '#112233' }, dark: { primary: '#ddeeff' } });
      expect(cfg.phycatCustomId).toBe(rec.id);
      expect(message()).toBe('已导入 2 项，忽略 1 项，过滤 0 项');
      expect(text().value).toBe('');
      expect(select().value).toBe(rec.id);
      expect(inMd('#mcb-phy-custom-export').disabled).toBe(false);
      expect(inMd('[data-phy-theme].is-active')).toBeNull();

      // 补入 merges into the selected palette instead of creating a second one.
      text().value = JSON.stringify({
        'phycat-colors@@secondary-color@@light': '#445566',
        'phycat-colors@@primary-color@@dark': 'nope',
      });
      inMd('#mcb-phy-import-update').click();
      expect(loadCustomPhycatPalettes()).toHaveLength(1);
      expect(loadCustomPhycatPalettes()[0].light).toEqual({ primary: '#112233', secondary: '#445566' });
      expect(loadCustomPhycatPalettes()[0].dark).toEqual({ primary: '#ddeeff' });
      expect(message()).toBe('已导入 1 项，忽略 0 项，过滤 1 项');

      inMd('#mcb-phy-custom-export').click();
      await vi.waitFor(() => expect(message()).toBe('已复制配色 JSON'));
      expect(JSON.parse(copied[0])).toEqual({
        'phycat-colors@@primary-color@@light': '#112233',
        'phycat-colors@@secondary-color@@light': '#445566',
        'phycat-colors@@primary-color@@dark': '#ddeeff',
      });

      // Deleting asks first; declining keeps the palette.
      answer = false;
      inMd('#mcb-phy-custom-delete').click();
      expect(loadCustomPhycatPalettes()).toHaveLength(1);
      answer = true;
      inMd('#mcb-phy-custom-delete').click();
      expect(loadCustomPhycatPalettes()).toEqual([]);
      expect(cfg.phycatCustomId).toBe('');
      expect(message()).toBe('配色已删除');
      expect(select().value).toBe('');
      expect(inMd('#mcb-phy-custom-export').disabled).toBe(true);

      // The palette library and the detail switches only matter while Phycat is on.
      const toggle = inMd<HTMLInputElement>('#mcb-phy-toggle');
      expect(toggle.checked).toBe(true);
      toggle.click();
      expect(cfg.phycat).toBe(false);
      expect(inMd('#mcb-phy-palettes').hidden).toBe(true);
      expect(inMd('#mcb-phy-h1').closest('section')!.hidden).toBe(true);
      toggle.click();
      expect(inMd('#mcb-phy-palettes').hidden).toBe(false);
      expect(inMd('#mcb-phy-h1').closest('section')!.hidden).toBe(false);
    } finally {
      if (clip) Object.defineProperty(navigator, 'clipboard', clip);
      else delete (navigator as { clipboard?: unknown }).clipboard;
      vi.unstubAllGlobals();
    }
  });

  it('shares the accent variables and one surface scale across every control', () => {
    const css = settingsCss;
    /** Body of a rule or at-rule found by `marker`, brace-matched so nested blocks stay intact. */
    const block = (marker: RegExp) => {
      const open = css.indexOf('{', marker.exec(css)!.index);
      for (let depth = 0, i = open; i < css.length; i++) {
        if (css[i] === '{') depth++;
        else if (css[i] === '}' && --depth === 0) return css.slice(open + 1, i);
      }
      return '';
    };
    // Six equal columns on wide surfaces; a no-wrap capsule below 520 whose labels are never squeezed or cut.
    expect(css).toMatch(/\.mcb-v2-top-tabs \{[^}]*grid-template-columns: repeat\(7,minmax\(0,1fr\)\)/);
    expect(css).not.toMatch(/repeat\(5,/);
    expect(block(/\.mcb-v2-tab-btn \{[^}]*white-space/)).toMatch(/white-space: nowrap/);
    const capsule = block(/@container \(max-width: 520px\)/);
    expect(capsule).toMatch(
      /\.mcb-v2-top-tabs \{[^}]*overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none/,
    );
    expect(capsule).toMatch(/\.mcb-v2-tab-btn \{[^}]*flex: 0 0 auto; min-width: 64px; border-radius: 999px/);
    // Icons drop out at 641px already, so six cells keep their labels one step before the capsule.
    expect(block(/@container \(max-width: 640px\)/)).toMatch(/\.mcb-v2-tab-btn svg \{ display: none; \}/);

    // Embedded: transparent, so the native dialog color shows through. Window and Peek drawer repaint one neutral surface.
    const embedded = block(/#mcb-settings\.mcb-v2-embedded \{/);
    expect(embedded).toMatch(/width: 100%/);
    expect(embedded).not.toMatch(/background|border/);
    expect(block(/#mcb-settings:not\(\[hidden\]\) \{/)).toMatch(/background: #0000; border: 0;/);
    expect(block(/#mcb-settings:not\(\.mcb-v2-embedded\) \{/)).toMatch(
      /background: var\(--v2-bg\); border: 1px solid var\(--mcb-border\)/,
    );

    // Accent tokens are injected by resolveAccentTokens; no stylesheet ships a static copy.
    expect(css).not.toMatch(/--v2-active-(?:ring|bg|fg)\s*:/);
    expect(css).not.toMatch(/--mcb-accent\s*:/);
    for (const re of [
      /tab-btn\.is-active, #mcb-settings \.mcb-seg \.mcb-seg-on \{ background: var\(--v2-active-bg\); color: var\(--v2-active-fg\);[^}]*var\(--v2-ring\)/,
      /input\[type="checkbox"\]:checked \{ background: var\(--v2-ring\); \}/,
      /::-webkit-slider-thumb \{[^}]*border: 1px solid var\(--v2-ring\)/,
      /\.mcb-chip\.mcb-chip-on \{ border-color: var\(--v2-ring\); \}/,
      /\.mcb-badge,\.mcb-chip\.mcb-chip-on,\.mcb-theme-badge\) \{ color: var\(--v2-active-fg\); background: var\(--v2-active-bg\); \}/,
      /\.mcb-native-nav-btn\.is-active \{[^}]*var\(--v2-active-bg\)[^}]*var\(--v2-active-fg\)[^}]*var\(--v2-ring\)/,
      /#mcb-native-nav-btn:focus-visible[^{]*\{ outline: 2px solid var\(--v2-ring\)/,
      // The native nav row borrows Muse's own metrics: 32px tall, 14px/20px regular text, a 15px glyph in a 20px box.
      /\.mcb-native-nav-btn \{[^}]*height: 32px; padding: 4px 8px;[^}]*border-radius: 12px;[^}]*font-size: 14px; line-height: 20px; font-weight: 400;/,
      /\.mcb-native-nav-ic \{[^}]*width: 20px; height: 20px; \}/,
      /\.mcb-native-nav-btn svg \{ width: 15px; height: 15px;/,
      /\.mcb-native-nav-btn\.is-active \{[^}]*font-weight: 500 !important;/,
      /\.mcb-link-btn \{[^}]*color: var\(--mcb-accent\)/,
      /:is\(select,input\[type="text"\],textarea\):focus \{ border-color: var\(--v2-ring\); \}/,
      // The selection ring is state-gated: resting theme cards and code theme tiles keep the neutral border and only tint it on hover.
      /#mcb-settings :is\(\.mcb-theme-card,\.mcb-code-theme-tile,\.mcb-btn\)\.is-active \{ color: var\(--mcb-fg\); border-color: var\(--v2-ring\); box-shadow: 0 0 0 1\.5px var\(--v2-ring\); \}/,
      /#mcb-settings :is\(\.mcb-theme-card,\.mcb-code-theme-tile\):not\(\.is-active\):hover \{ border-color: color-mix\(in srgb, var\(--v2-ring\) 34%, var\(--mcb-border\)\); \}/,
    ])
      expect(css).toMatch(re);

    // One radius, one 1px border and one secondary-text scale for cards and inputs.
    expect(css).toMatch(/\.mcb-msg-preset,\.mcb-preview,\.mcb-theme-card\) \{ border-radius: var\(--v2-radius\); \}/);
    expect(css).toMatch(
      /\.mcb-theme-card,\.mcb-v2-peek-btn,\.mcb-v2-top-tabs,\.mcb-btn,\.mcb-code-theme-tile,\.mcb-v2-theme-banner,\.mcb-v2-theme-banner-btn,\.mcb-upload-btn\), #mcb-settings :is\(select,textarea,input\[type="text"\],input\[type="color"\],\.mcb-seg\) \{ border: 1px solid var\(--mcb-border\); \}/,
    );
    expect(block(/\.mcb-v2-tab-sub,\.mcb-theme-slot-note,\.mcb-theme-desc\), #mcb-settings summary \{/)).toMatch(
      /color: var\(--mcb-muted\); font-size: 11\.5px;/,
    );
    // Dividers are a single translucent hairline per tone.
    expect([...css.matchAll(/--v2-divider: (#[0-9a-f]{8})/g)].map((m) => m[1])).toEqual(['#14182014', '#ffffff1a']);
  });
});
