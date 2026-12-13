import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS, STORE_KEY } from '../src/config/defaults';
import { exportConfigToJson, parseImportedConfig } from '../src/core/config-io';
import { loadConfig } from '../src/core/storage';
import { timelinePlugin } from '../src/features/timeline';
import { normalizeEntryMode } from '../src/ui/entry-trigger';
import { findNativeSettingsDialog, NativeSettingsHost } from '../src/ui/native-settings-host';
import { mapLegacyTab, mountSettingsV2 } from '../src/ui/settings-v2';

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

  it.each([['rail', 'native'], ['both', 'topbar']])('migrates %s from storage and JSON', (old, expected) => {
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

function appendNativeMuseSettingsDialog(): { dialog: HTMLElement; nativeGeneralBtn: HTMLButtonElement; nativeCloseBtn: HTMLButtonElement } {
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
    const handle = mountSettingsV2('0.14.0');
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
    vi.spyOn(dialog, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(0, 0, window.innerWidth, window.innerHeight));
    document.body.appendChild(dialog);
    return dialog;
  }

  it('hides the topbar entry trigger while a fullscreen dialog is open', async () => {
    const call = document.createElement('button');
    call.type = 'button';
    call.textContent = '通话';
    document.body.appendChild(call);
    vi.spyOn(call, 'getBoundingClientRect').mockReturnValue(new DOMRect(900, 20, 80, 36));
    const handle = mountSettingsV2('0.14.0', { ...DEFAULTS, entryMode: 'topbar' });
    expect(handle).not.toBeNull();
    const triggers = () => [...document.querySelectorAll<HTMLElement>('.mcb-trigger')];
    await vi.waitFor(() => expect(document.getElementById('mcb-trigger-topbar')!.hidden).toBe(false));
    expect(triggers().filter((el) => !el.hidden)).toHaveLength(1);

    await addBlockingDialog();
    await vi.waitFor(() => expect(triggers().every((el) => el.hidden)).toBe(true));
  });

  it('hides the floating entry trigger while a fullscreen dialog is open', async () => {
    const handle = mountSettingsV2('0.14.0', { ...DEFAULTS, entryMode: 'floating' });
    expect(handle).not.toBeNull();
    const triggers = () => [...document.querySelectorAll<HTMLElement>('.mcb-trigger')];
    await vi.waitFor(() => expect(document.getElementById('mcb-trigger-fallback')!.hidden).toBe(false));
    expect(triggers().filter((el) => !el.hidden)).toHaveLength(1);

    await addBlockingDialog();
    await vi.waitFor(() => expect(triggers().every((el) => el.hidden)).toBe(true));
  });
});

describe('Native Muse Settings tab integration & 5-tab workspace', () => {
  beforeEach(() => {
    localStorage.clear();
    document.head.innerHTML = '';
    createBaseScriptDom();
  });

  it('maps legacy tab names to v0.13 categories', () => {
    expect(mapLegacyTab('bg')).toBe('appearance');
    expect(mapLegacyTab('msg')).toBe('bubbles');
    expect(mapLegacyTab('font')).toBe('typography');
    expect(mapLegacyTab('phycat')).toBe('typography');
    expect(mapLegacyTab('layout')).toBe('layout');
    expect(mapLegacyTab('general')).toBe('general');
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

  it('injects 美化设置 tab into native Muse Settings dialog and embeds 5 top sub-tabs cleanly', () => {
    const { dialog, nativeGeneralBtn, nativeCloseBtn } = appendNativeMuseSettingsDialog();
    const closeSpy = vi.fn(() => dialog.remove());
    nativeCloseBtn.addEventListener('click', closeSpy);

    const detected = findNativeSettingsDialog();
    expect(detected).not.toBeNull();
    expect(detected?.nativeItems.length).toBe(4);

    const widthSpy = vi.fn();
    document.getElementById('mcb-width-range')!.addEventListener('input', widthSpy);

    const handle = mountSettingsV2('0.13.1');
    expect(handle).not.toBeNull();
    expect(handle!.getTriggerTarget()).toBe('native');

    // Injected nav item lives in native sidebar right after 法律信息
    const injectedTab = dialog.querySelector<HTMLButtonElement>('#mcb-native-nav-btn');
    expect(injectedTab).not.toBeNull();
    expect(injectedTab?.textContent).toContain('美化设置');

    // Click 美化设置 -> embeds #mcb-settings with 5 top tabs inside native content column
    injectedTab!.click();
    expect(handle!.isEmbeddedInNative()).toBe(true);
    const settingsEl = document.getElementById('mcb-settings')!;
    expect(settingsEl.classList.contains('mcb-v2-embedded')).toBe(true);
    expect(settingsEl.closest('#mcb-native-embed')).not.toBeNull();
    expect(settingsEl.querySelectorAll('.mcb-v2-tab-btn')).toHaveLength(5);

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
