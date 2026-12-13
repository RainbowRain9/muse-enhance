import { version as APP_VERSION } from '../../package.json';
import {
  applyBuiltInTheme,
  getBuiltInTheme,
  resolveEffectiveTone,
  resolveThemePatch,
  themePaletteMatches,
} from '../config/theme-bundles';
import { exportConfigToJson, parseImportedConfig } from '../core/config-io';
import { loadConfig, saveConfig } from '../core/storage';
import { createCodeBlockControls } from '../features/code-block/settings';
import { createTimelineControls } from '../features/timeline/settings';
import settingsV2Css from '../styles/settings-v2.css?inline';
import type { SettingsTabId } from '../types/config';
import { EntryTriggerController, normalizeEntryMode } from './entry-trigger';
import { NativeSettingsHost } from './native-settings-host';
import { createThemeBundleControls } from './theme-bundles';

interface TabMeta {
  id: SettingsTabId;
  label: string;
  subtitle: string;
  icon: string;
}

const V2_TABS: readonly TabMeta[] = [
  {
    id: 'appearance',
    label: '外观主题',
    subtitle: '整套主题预设、背景画布与阅读遮罩氛围',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>`,
  },
  {
    id: 'bubbles',
    label: '气泡材质',
    subtitle: 'AI 回复与提问气泡的配色、渐变与液态毛玻璃质感',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/></svg>`,
  },
  {
    id: 'typography',
    label: '排版阅读',
    subtitle: '字体与间距、Phycat Markdown 风格、代码块与行号',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" x2="15" y1="20" y2="20"/><line x1="12" x2="12" y1="4" y2="20"/></svg>`,
  },
  {
    id: 'layout',
    label: '布局导航',
    subtitle: '聊天列宽、提问目录的位置与展开方式',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/><path d="M14 9h4"/><path d="M14 14h4"/></svg>`,
  },
  {
    id: 'general',
    label: '通用与数据',
    subtitle: '入口偏好、快捷键速查、配置备份与诊断',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/></svg>`,
  },
];

const DOCK_ICON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/></svg>`;
const CLOSE_ICON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;

/** 将旧版 v0.12 Tab 名称映射到 v0.13 规范栏位 */
export function mapLegacyTab(raw?: string): SettingsTabId {
  switch (raw) {
    case 'bg':
    case 'appearance':
      return 'appearance';
    case 'msg':
    case 'bubbles':
      return 'bubbles';
    case 'font':
    case 'phycat':
    case 'typography':
      return 'typography';
    case 'layout':
      return 'layout';
    case 'general':
      return 'general';
    default:
      return 'appearance';
  }
}

function makeGroup(title: string | null, nodes: (Element | null | undefined)[], extraCardClass = ''): HTMLElement {
  const group = document.createElement('section');
  group.className = 'mcb-v2-group';
  if (title) {
    const label = document.createElement('div');
    label.className = 'mcb-v2-group-title';
    label.textContent = title;
    group.appendChild(label);
  }
  const card = document.createElement('div');
  card.className = `mcb-v2-card${extraCardClass ? ` ${extraCardClass}` : ''}`;
  for (const node of nodes) {
    if (node) card.appendChild(node);
  }
  group.appendChild(card);
  return group;
}

export interface SettingsV2Handle {
  open: (tab?: string, anchorSection?: 'font' | 'phycat') => void;
  close: () => void;
  toggle: (tab?: string) => void;
  switchTab: (tab: string) => void;
  setPeek: (peek: boolean) => void;
  sync: () => void;
  refreshHost: () => void;
  getActiveTab: () => SettingsTabId;
  getTriggerTarget: () => string;
  isEmbeddedInNative: () => boolean;
}

export function mountSettingsV2(
  version = APP_VERSION,
  cfg = loadConfig(),
  onAppearance?: () => void,
  applyAppearance?: () => void,
): SettingsV2Handle | null {
  const root = document.getElementById('mcb-root');
  const settingsEl = document.getElementById('mcb-settings');
  if (!root || !settingsEl) return null;

  if (root.classList.contains('mcb-v2')) return null;
  root.classList.add('mcb-v2');

  let v2Style = document.getElementById('mcb-v2-style');
  if (!v2Style) {
    v2Style = document.createElement('style');
    v2Style.id = 'mcb-v2-style';
    v2Style.textContent = settingsV2Css;
    (document.head || document.documentElement).appendChild(v2Style);
  }

  const q = <T extends Element = HTMLElement>(sel: string): T | null => settingsEl.querySelector<T>(sel);
  const oldPane = (name: string) => q<HTMLElement>(`.mcb-pane[data-pane="${name}"]`);

  const paneFont = oldPane('font');
  const paneBg = oldPane('bg');
  const paneMsg = oldPane('msg');
  const panePhycat = oldPane('phycat');

  // 无损提取原有 v0.12.1 真实 DOM 节点（完整保留全部事件监听器）
  const widthCol = q('#mcb-width-range')?.closest('.mcb-col');
  const timelineRow = q('#mcb-timeline-toggle')?.closest('.mcb-row');
  const bubblesRow = q('#mcb-bubbles-toggle')?.closest('.mcb-row');
  const polishRow = q('#mcb-polish-toggle')?.closest('.mcb-row');
  const diagBtn = q('#mcb-diag');
  const resetBtn = q('#mcb-reset');

  const bgPreview = paneBg?.querySelector('.mcb-bg-preview');
  const bgModeCol = q('#mcb-bg-mode-seg')?.closest('.mcb-col');
  const bgPresetWrap = q('#mcb-bg-preset-wrap');
  const bgColorWrap = q('#mcb-bg-color-wrap');
  const bgImageWrap = q('#mcb-bg-image-wrap');
  const bgControls = q('#mcb-bg-controls');
  const bgResetRow = q('#mcb-bg-reset')?.closest('.mcb-row');
  const gotoMsgBtn = q('#mcb-goto-msg');

  const msgPreview = paneMsg?.querySelector('.mcb-msg-preview');
  const msgPresetCol = q('#mcb-msg-presets')?.closest('.mcb-col');
  const msgSecs = paneMsg ? [...paneMsg.querySelectorAll('.mcb-msg-sec')] : [];
  const msgResetRow = q('#mcb-msg-reset')?.closest('.mcb-row');

  const fontPreview = paneFont?.querySelector('.mcb-preview');
  const fontPresetCol = q('#mcb-font-preset')?.closest('.mcb-col');
  const customFontWrap = q('#mcb-custom-font-wrap');
  const monoPresetCol = q('#mcb-mono-preset')?.closest('.mcb-col');
  const customMonoWrap = q('#mcb-custom-mono-wrap');
  const fontScopeRow = q('#mcb-scope-seg')?.closest('.mcb-row');
  const fsCol = q('#mcb-fontsize-range')?.closest('.mcb-col');
  const lhCol = q('#mcb-lh-range')?.closest('.mcb-col');
  const lsCol = q('#mcb-ls-range')?.closest('.mcb-col');
  const webFontRow = q('#mcb-webfont-toggle')?.closest('.mcb-row');
  const fontUrlDetails = paneFont?.querySelector('details');
  const fontResetRow = q('#mcb-font-reset')?.closest('.mcb-row');

  const phyPreview = panePhycat?.querySelector('.mcb-phy-preview');
  const phyToggleRow = q('#mcb-phy-toggle')?.closest('.mcb-row');
  const phyControls = q('#mcb-phy-controls');
  const phyResetRow = q('#mcb-phy-reset')?.closest('.mcb-row');

  // 独立弹出态遮罩
  const backdrop = document.createElement('div');
  backdrop.id = 'mcb-backdrop';
  backdrop.hidden = true;
  root.insertBefore(backdrop, settingsEl);

  // 重建统一面板骨架：标题栏 + 顶部 5 大实装分栏 Tab + 分组卡片滚动区
  settingsEl.innerHTML = `
    <div class="mcb-v2-header">
      <div class="mcb-v2-header-left">
        <h3>美化设置</h3>
        <span class="mcb-v2-ver">v${version}</span>
      </div>
      <div class="mcb-v2-header-actions">
        <button class="mcb-v2-peek-btn" id="mcb-v2-peek-btn" type="button" title="弹到右侧贴边实时预览，边看聊天区边调参">
          ${DOCK_ICON_SVG}<span>贴边预览</span>
        </button>
        <button class="mcb-v2-close-btn" id="mcb-v2-close" type="button" aria-label="关闭设置">
          ${CLOSE_ICON_SVG}
        </button>
      </div>
    </div>
    <div class="mcb-v2-top-tabs-wrap">
      <div class="mcb-v2-top-tabs" role="tablist" aria-label="美化设置分栏">
        ${V2_TABS.map(
          (t, i) => `
          <button class="mcb-v2-tab-btn${i === 0 ? ' is-active' : ''}" type="button" role="tab" data-v2-tab="${t.id}" aria-selected="${i === 0 ? 'true' : 'false'}" title="${t.label}">
            ${t.icon}<span>${t.label}</span>
          </button>`,
        ).join('')}
      </div>
      <div class="mcb-v2-tab-sub" id="mcb-v2-subtitle">${V2_TABS[0].subtitle}</div>
    </div>
    <div class="mcb-v2-content" id="mcb-v2-content">
      <div class="mcb-v2-panel" data-v2-panel="appearance"></div>
      <div class="mcb-v2-panel" data-v2-panel="bubbles" hidden></div>
      <div class="mcb-v2-panel" data-v2-panel="typography" hidden></div>
      <div class="mcb-v2-panel" data-v2-panel="layout" hidden></div>
      <div class="mcb-v2-panel" data-v2-panel="general" hidden></div>
    </div>
  `;

  const panelOf = (id: SettingsTabId) => settingsEl.querySelector<HTMLElement>(`[data-v2-panel="${id}"]`)!;

  // ---- Tab 1: 外观主题 ----
  const pAppearance = panelOf('appearance');
  const commitTheme = () => {
    saveConfig(cfg);
    if (applyAppearance) applyAppearance();
    else onAppearance?.();
    syncBubbleThemeBanner();
  };
  const themes = createThemeBundleControls(
    cfg,
    commitTheme,
    () => document.documentElement.classList.contains('mcb-dark'),
  );
  pAppearance.appendChild(makeGroup('主题预设包', [themes.controls]));
  const themeNote = document.createElement('div');
  themeNote.className = 'mcb-v2-subnote';
  themeNote.textContent = '每套主题均内置浅/深双模并可跟随系统自动切换；切换前自动备份，自定义主题仅保存在本机。';
  pAppearance.appendChild(themeNote);
  if (bgPreview) pAppearance.appendChild(makeGroup(null, [bgPreview], 'mcb-v2-card-preview'));
  pAppearance.appendChild(makeGroup('背景画布', [bgModeCol, bgPresetWrap, bgColorWrap, bgImageWrap]));
  if (bgControls) pAppearance.appendChild(makeGroup('遮罩与氛围', [bgControls]));
  if (bgResetRow) pAppearance.appendChild(makeGroup(null, [bgResetRow]));
  const bgNote = document.createElement('div');
  bgNote.className = 'mcb-v2-subnote';
  bgNote.textContent = '本地壁纸存于浏览器 IndexedDB；点右上角「贴边预览」可收起原版弹窗并在右侧边看聊天区边精调。';
  pAppearance.appendChild(bgNote);

  // ---- Tab 2: 气泡材质 ----
  const pBubbles = panelOf('bubbles');
  if (msgPreview) pBubbles.appendChild(makeGroup(null, [msgPreview], 'mcb-v2-card-preview'));
  const bubbleThemeBanner = document.createElement('div');
  bubbleThemeBanner.className = 'mcb-v2-theme-banner';
  bubbleThemeBanner.id = 'mcb-v2-bubble-theme-banner';
  bubbleThemeBanner.hidden = true;
  bubbleThemeBanner.innerHTML = `
    <span class="mcb-v2-theme-banner-text" id="mcb-v2-bubble-theme-text"></span>
    <button type="button" class="mcb-v2-theme-banner-btn" id="mcb-v2-bubble-theme-reset" hidden>还原主题默认质感</button>`;
  const bubbleThemeText = bubbleThemeBanner.querySelector<HTMLElement>('#mcb-v2-bubble-theme-text')!;
  const bubbleThemeReset = bubbleThemeBanner.querySelector<HTMLButtonElement>('#mcb-v2-bubble-theme-reset')!;

  function syncBubbleThemeBanner(): void {
    const bound = cfg.activeThemeId ? getBuiltInTheme(cfg.activeThemeId) : undefined;
    if (!bound || bound.id === 'default' || (!themePaletteMatches(cfg, bound.light) && !themePaletteMatches(cfg, bound.dark))) {
      bubbleThemeBanner.hidden = true;
      return;
    }
    const tone = resolveEffectiveTone(cfg.themeMode || 'auto', document.documentElement.classList.contains('mcb-dark'));
    const basePatch = resolveThemePatch(bound, tone);
    const materialChanged = cfg.msgPreset !== basePatch.msgPreset
      || cfg.msgAiMode !== basePatch.msgAiMode
      || cfg.msgBlur !== basePatch.msgBlur
      || cfg.msgBorder !== basePatch.msgBorder
      || cfg.msgShadow !== basePatch.msgShadow;
    bubbleThemeBanner.hidden = false;
    bubbleThemeText.textContent = materialChanged
      ? `当前配色：${bound.label}（已叠加自定义气泡质感）`
      : `当前配色：${bound.label}（切换下方质感不清除主题配色）`;
    bubbleThemeReset.hidden = !materialChanged;
  }

  bubbleThemeReset.addEventListener('click', () => {
    const bound = cfg.activeThemeId ? getBuiltInTheme(cfg.activeThemeId) : undefined;
    if (!bound) return;
    const tone = resolveEffectiveTone(cfg.themeMode || 'auto', document.documentElement.classList.contains('mcb-dark'));
    applyBuiltInTheme(cfg, bound, tone, false);
    commitTheme();
    themes.sync();
  });

  pBubbles.appendChild(bubbleThemeBanner);
  pBubbles.appendChild(makeGroup('对话布局与质感', [bubblesRow, msgPresetCol]));
  if (msgSecs[0]) pBubbles.appendChild(makeGroup('AI 回复消息框', [msgSecs[0]]));
  if (msgSecs[1]) pBubbles.appendChild(makeGroup('我的提问气泡', [msgSecs[1]]));
  if (msgSecs[2]) pBubbles.appendChild(makeGroup('毛玻璃材质与立体感', [msgSecs[2]]));
  if (msgResetRow) pBubbles.appendChild(makeGroup(null, [msgResetRow]));

  // ---- Tab 3: 排版阅读 ----
  const pTypography = panelOf('typography');
  if (fontPreview) pTypography.appendChild(makeGroup(null, [fontPreview], 'mcb-v2-card-preview'));
  const fontGroup = makeGroup('字体与阅读间距', [
    fontPresetCol,
    customFontWrap,
    monoPresetCol,
    customMonoWrap,
    fontScopeRow,
    fsCol,
    lhCol,
    lsCol,
    webFontRow,
    fontUrlDetails,
    fontResetRow,
  ]);
  fontGroup.dataset.v2Anchor = 'font';
  pTypography.appendChild(fontGroup);

  const phyGroup = makeGroup('Phycat Markdown 风格', [phyPreview, phyToggleRow, phyControls, phyResetRow]);
  phyGroup.dataset.v2Anchor = 'phycat';
  pTypography.appendChild(phyGroup);

  const codeBlock = createCodeBlockControls(cfg, () => {
    saveConfig(cfg);
    onAppearance?.();
  });
  pTypography.appendChild(makeGroup('代码块', [codeBlock.controls]));
  if (polishRow) pTypography.appendChild(makeGroup('基础视觉增强', [polishRow]));

  // ---- Tab 4: 布局导航 ----
  const pLayout = panelOf('layout');
  pLayout.appendChild(makeGroup('聊天列宽与视野', [widthCol]));
  const timeline = createTimelineControls(cfg, () => {
    saveConfig(cfg);
    onAppearance?.();
  });
  timelineRow?.querySelector('input')?.addEventListener('change', timeline.sync);
  pLayout.appendChild(makeGroup('Timeline 提问目录', [timelineRow, timeline.controls]));
  const layoutNote = document.createElement('div');
  layoutNote.className = 'mcb-v2-subnote';
  layoutNote.textContent = 'Alt+W 切换列宽，Alt+T 开关目录。至少两条提问时显示，窄屏下点击目录图标展开。';
  pLayout.appendChild(layoutNote);

  // ---- Tab 5: 通用与数据 ----
  const pGeneral = panelOf('general');
  const entryWrap = document.createElement('div');
  entryWrap.innerHTML = `
    <div class="mcb-row">
      <span>额外快捷入口</span>
      <div class="mcb-seg" id="mcb-v2-entry-seg">
        <button type="button" data-entry="native">仅原生设置</button>
        <button type="button" data-entry="topbar">右上胶囊</button>
        <button type="button" data-entry="floating">左下悬浮</button>
      </div>
    </div>
    <div class="mcb-row">
      <label for="mcb-v2-default-peek">快捷键呼出时默认「贴边预览」</label>
      <input id="mcb-v2-default-peek" type="checkbox">
    </div>
  `;
  pGeneral.appendChild(makeGroup('入口与打开方式', [...entryWrap.children]));

  const kbdCardBody = document.createElement('div');
  kbdCardBody.className = 'mcb-v2-kbd-grid';
  kbdCardBody.innerHTML = `
    <div class="mcb-v2-kbd-item"><span>打开 / 关闭设置</span><span><kbd>Alt</kbd>+<kbd>,</kbd></span></div>
    <div class="mcb-v2-kbd-item"><span>循环切换聊天宽度</span><span><kbd>Alt</kbd>+<kbd>W</kbd></span></div>
    <div class="mcb-v2-kbd-item"><span>开关提问目录</span><span><kbd>Alt</kbd>+<kbd>T</kbd></span></div>
    <div class="mcb-v2-kbd-item"><span>直达外观主题</span><span><kbd>Alt</kbd>+<kbd>B</kbd></span></div>
    <div class="mcb-v2-kbd-item"><span>直达气泡材质</span><span><kbd>Alt</kbd>+<kbd>M</kbd></span></div>
    <div class="mcb-v2-kbd-item"><span>直达排版与 Phycat</span><span><kbd>Alt</kbd>+<kbd>F</kbd> / <kbd>P</kbd></span></div>
  `;
  pGeneral.appendChild(makeGroup('快捷键速查', [kbdCardBody]));

  const ioNode = document.createElement('div');
  ioNode.innerHTML = `
    <div class="mcb-v2-io-actions">
      <button class="mcb-btn" id="mcb-v2-export-btn" type="button">复制配置 JSON</button>
      <button class="mcb-btn" id="mcb-v2-import-toggle" type="button">导入配置 JSON</button>
    </div>
    <div class="mcb-v2-io-box" id="mcb-v2-import-box" hidden>
      <textarea id="mcb-v2-import-text" placeholder="粘贴之前导出的 Muse 美化配置 JSON…"></textarea>
      <button class="mcb-btn" id="mcb-v2-import-apply" type="button">应用导入并刷新</button>
    </div>
    <div class="mcb-v2-io-msg" id="mcb-v2-io-msg"></div>
  `;
  pGeneral.appendChild(makeGroup('配置备份与分享', [...ioNode.children]));

  const maintRow = document.createElement('div');
  maintRow.className = 'mcb-v2-btn-row';
  if (diagBtn) maintRow.appendChild(diagBtn);
  if (resetBtn) maintRow.appendChild(resetBtn);
  pGeneral.appendChild(makeGroup('维护与诊断', [maintRow]));

  // ---- 状态与双宿主切换 ----
  let activeTab: SettingsTabId = 'appearance';
  let embedded = false;

  const contentEl = settingsEl.querySelector<HTMLElement>('#mcb-v2-content')!;
  const subtitleEl = settingsEl.querySelector<HTMLElement>('#mcb-v2-subtitle')!;
  const peekBtn = settingsEl.querySelector<HTMLButtonElement>('#mcb-v2-peek-btn')!;
  const closeBtn = settingsEl.querySelector<HTMLButtonElement>('#mcb-v2-close')!;
  const entrySegBtns = [...settingsEl.querySelectorAll<HTMLButtonElement>('#mcb-v2-entry-seg button')];
  const defaultPeekInput = settingsEl.querySelector<HTMLInputElement>('#mcb-v2-default-peek')!;
  const ioMsgEl = settingsEl.querySelector<HTMLElement>('#mcb-v2-io-msg')!;
  const importBoxEl = settingsEl.querySelector<HTMLElement>('#mcb-v2-import-box')!;
  const importTextEl = settingsEl.querySelector<HTMLTextAreaElement>('#mcb-v2-import-text')!;

  const syncGeneralControls = () => {
    timeline.sync();
    themes.sync();
    const mode = normalizeEntryMode(cfg.entryMode);
    entrySegBtns.forEach((b) => {
      const selected = b.dataset.entry === mode;
      b.classList.toggle('mcb-seg-on', selected);
      b.setAttribute('aria-pressed', String(selected));
    });
    defaultPeekInput.checked = !!cfg.settingsPeek;
  };

  const updatePeekButtonLabel = () => {
    const span = peekBtn.querySelector('span');
    if (!span) return;
    if (embedded) {
      span.textContent = '贴边预览';
      peekBtn.setAttribute('aria-pressed', 'false');
    } else {
      const isPeek = root.classList.contains('mcb-v2-peek');
      span.textContent = isPeek ? '居中窗口' : '贴边预览';
      peekBtn.setAttribute('aria-pressed', String(isPeek));
    }
  };

  const setPeek = (peek: boolean) => {
    root.classList.toggle('mcb-v2-peek', peek);
    updatePeekButtonLabel();
  };

  const dockToRoot = () => {
    embedded = false;
    settingsEl.classList.remove('mcb-v2-embedded');
    if (settingsEl.parentElement !== root) {
      root.appendChild(settingsEl);
    }
    updatePeekButtonLabel();
  };

  const dockIntoNative = (embedContainer: HTMLElement) => {
    embedded = true;
    backdrop.hidden = true;
    root.classList.remove('mcb-v2-scrubbing');
    settingsEl.classList.add('mcb-v2-embedded');
    if (settingsEl.parentElement !== embedContainer) {
      embedContainer.appendChild(settingsEl);
    }
    settingsEl.hidden = false;
    syncGeneralControls();
    updatePeekButtonLabel();
  };

  const switchTab = (rawTab: string, anchorSection?: 'font' | 'phycat') => {
    const target = mapLegacyTab(rawTab);
    activeTab = target;
    const meta = V2_TABS.find((t) => t.id === target) || V2_TABS[0];
    subtitleEl.textContent = meta.subtitle;
    settingsEl.querySelectorAll<HTMLButtonElement>('.mcb-v2-tab-btn').forEach((btn) => {
      const on = btn.dataset.v2Tab === target;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
    });
    settingsEl.querySelectorAll<HTMLElement>('.mcb-v2-panel').forEach((p) => {
      p.hidden = p.dataset.v2Panel !== target;
    });
    contentEl.scrollTop = 0;
    if (anchorSection) {
      const anchorEl = panelOf(target).querySelector<HTMLElement>(`[data-v2-anchor="${anchorSection}"]`);
      if (anchorEl) {
        requestAnimationFrame(() => anchorEl.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      }
    }
    syncGeneralControls();
  };

  const triggerCtrl = new EntryTriggerController({
    root,
    getMode: () => cfg.entryMode,
    onToggle: () => {
      if (!embedded && !settingsEl.hidden) close();
      else open();
    },
  });

  const nativeHost = new NativeSettingsHost({
    onSelectBeautify: (embedContainer) => {
      dockIntoNative(embedContainer);
      triggerCtrl.setOpenState(true);
    },
    onDeselectBeautify: () => {
      if (embedded) {
        dockToRoot();
        settingsEl.hidden = true;
        backdrop.hidden = true;
        triggerCtrl.setOpenState(false);
      }
    },
  });

  const openStandalone = (tab?: string, anchorSection?: 'font' | 'phycat', forcePeek?: boolean) => {
    dockToRoot();
    setPeek(forcePeek !== undefined ? forcePeek : !!cfg.settingsPeek);
    settingsEl.hidden = false;
    backdrop.hidden = false;
    if (tab) switchTab(tab, anchorSection);
    else syncGeneralControls();
    triggerCtrl.setOpenState(true);
  };

  const open = (tab?: string, anchorSection?: 'font' | 'phycat') => {
    // 若 Muse 原生设置弹窗已打开，优先直接切到原生设置里的「美化设置」Tab
    if (nativeHost.sync() && nativeHost.isDialogOpen()) {
      nativeHost.activateBeautify();
      if (tab) switchTab(tab, anchorSection);
      return;
    }
    openStandalone(tab, anchorSection);
  };

  const close = () => {
    if (embedded) {
      nativeHost.closeNativeDialog();
      return;
    }
    settingsEl.hidden = true;
    backdrop.hidden = true;
    root.classList.remove('mcb-v2-scrubbing');
    triggerCtrl.setOpenState(false);
  };

  const toggle = (tab?: string) => {
    if (embedded && nativeHost.isBeautifyActive()) {
      if (!tab || mapLegacyTab(tab) === activeTab) close();
      else switchTab(tab);
      return;
    }
    if (!settingsEl.hidden && (!tab || mapLegacyTab(tab) === activeTab)) close();
    else open(tab);
  };

  // 监听外部修改 settingsEl.hidden，保持遮罩同步
  new MutationObserver(() => {
    if (embedded) return;
    const isOpen = !settingsEl.hidden;
    backdrop.hidden = !isOpen;
    triggerCtrl.setOpenState(isOpen);
    if (isOpen) syncGeneralControls();
  }).observe(settingsEl, { attributes: true, attributeFilter: ['hidden'] });

  // 顶部 5 栏切换
  settingsEl.querySelectorAll<HTMLButtonElement>('.mcb-v2-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.v2Tab || 'appearance'));
  });

  // 旧版控件改动后，主题卡片需要及时从「已应用」切回「自定义搭配」，并刷新气泡页主题提示。
  let themeSyncRaf = 0;
  const syncThemeUi = () => {
    themes.sync();
    syncBubbleThemeBanner();
  };
  const scheduleThemeSync = () => {
    if (themeSyncRaf) return;
    themeSyncRaf = requestAnimationFrame(() => {
      themeSyncRaf = 0;
      syncThemeUi();
    });
  };
  settingsEl.addEventListener('click', scheduleThemeSync);
  settingsEl.addEventListener('input', scheduleThemeSync);
  settingsEl.addEventListener('change', scheduleThemeSync);

  if (gotoMsgBtn) {
    gotoMsgBtn.addEventListener(
      'click',
      (e) => {
        e.stopImmediatePropagation();
        switchTab('bubbles');
      },
      true,
    );
  }

  // 贴边预览：若当前嵌在原生设置弹窗里，关闭原生弹窗并无缝弹到右侧实时抽屉
  peekBtn.addEventListener('click', () => {
    if (embedded) {
      const scrollTop = contentEl.scrollTop;
      nativeHost.closeNativeDialog();
      openStandalone(undefined, undefined, true);
      contentEl.scrollTop = scrollTop;
      peekBtn.focus({ preventScroll: true });
      return;
    }
    setPeek(!root.classList.contains('mcb-v2-peek'));
  });

  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', close);

  // 独立模式下拖动滑块自动透明遮罩
  settingsEl.addEventListener('pointerdown', (e) => {
    if (!embedded && e.target instanceof HTMLInputElement && e.target.type === 'range') {
      root.classList.add('mcb-v2-scrubbing');
    }
  });
  const endScrub = () => root.classList.remove('mcb-v2-scrubbing');
  window.addEventListener('pointerup', endScrub, { passive: true });
  window.addEventListener('pointercancel', endScrub, { passive: true });

  // 入口偏好切换
  entrySegBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      cfg.entryMode = normalizeEntryMode(btn.dataset.entry);
      saveConfig(cfg);
      syncGeneralControls();
      triggerCtrl.update();
    });
  });

  defaultPeekInput.addEventListener('change', () => {
    cfg.settingsPeek = defaultPeekInput.checked;
    saveConfig(cfg);
    if (!embedded) setPeek(cfg.settingsPeek);
  });

  // JSON 导入 / 导出
  const showIoMsg = (msg: string, state: 'ok' | 'err' | '' = '') => {
    ioMsgEl.textContent = msg;
    ioMsgEl.classList.toggle('is-ok', state === 'ok');
    ioMsgEl.classList.toggle('is-err', state === 'err');
  };

  settingsEl.querySelector('#mcb-v2-export-btn')?.addEventListener('click', async () => {
    const json = exportConfigToJson(cfg);
    try {
      await navigator.clipboard.writeText(json);
      showIoMsg('配置 JSON 已复制到剪贴板 ✓', 'ok');
    } catch {
      importBoxEl.hidden = false;
      importTextEl.value = json;
      importTextEl.select();
      showIoMsg('无法写入剪贴板，已展开 JSON 供手动复制', '');
    }
  });

  settingsEl.querySelector('#mcb-v2-import-toggle')?.addEventListener('click', () => {
    importBoxEl.hidden = !importBoxEl.hidden;
    if (!importBoxEl.hidden) importTextEl.focus();
  });

  settingsEl.querySelector('#mcb-v2-import-apply')?.addEventListener('click', () => {
    const res = parseImportedConfig(importTextEl.value);
    if (!res.ok) {
      showIoMsg(res.error, 'err');
      return;
    }
    Object.assign(cfg, res.patch);
    saveConfig(cfg);
    showIoMsg('配置已导入，正在刷新页面生效…', 'ok');
    setTimeout(() => location.reload(), 420);
  });

  // 快捷键路由
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && !embedded && !settingsEl.hidden) {
        e.preventDefault();
        e.stopImmediatePropagation();
        close();
        return;
      }
      if (!e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.code === 'Comma' || e.key === ',') {
        if (e.shiftKey || e.isComposing) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) toggle();
      } else if (e.code === 'KeyB') {
        e.preventDefault();
        e.stopImmediatePropagation();
        toggle('appearance');
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        e.stopImmediatePropagation();
        toggle('bubbles');
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!settingsEl.hidden && activeTab === 'typography') close();
        else open('typography', 'font');
      } else if (e.code === 'KeyP') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!settingsEl.hidden && activeTab === 'typography') close();
        else open('typography', 'phycat');
      }
    },
    true,
  );

  // 实时监听 DOM 变化：只要用户点开 Muse 原生设置弹窗，立即注入「美化设置」Tab
  let syncRaf = 0;
  const scheduleNativeSync = () => {
    if (syncRaf) return;
    syncRaf = requestAnimationFrame(() => {
      syncRaf = 0;
      nativeHost.sync();
      triggerCtrl.update();
    });
  };
  const hostObserver = new MutationObserver((mutations) => {
    const touchedExternal = mutations.some((m) => {
      const target = m.target instanceof Element ? m.target : m.target.parentElement;
      if (!target || target.closest('#mcb-root, #mcb-native-embed, [data-mcb-gen], [role="log"], [data-message-item]')) return false;
      if (m.type === 'attributes') {
        return target.matches('[role="dialog"], [aria-modal="true"], dialog') ||
          !!target.querySelector('[role="dialog"], [aria-modal="true"], dialog');
      }
      // 跳过脚本自己的插入；若宿主单独删除了入口/容器，则需重新挂载。
      return [...m.addedNodes, ...m.removedNodes].some((node) =>
        node instanceof Element && !node.matches('#mcb-root, #mcb-bg-layer, [data-message-item], [data-mcb-gen]'),
      ) || [...m.removedNodes].some((node) => !node.isConnected && node instanceof Element &&
        node.matches('#mcb-native-nav-btn, #mcb-native-embed'));
    });
    if (touchedExternal) scheduleNativeSync();
  });
  hostObserver.observe(document.documentElement, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-hidden', 'data-state', 'open'],
  });

  nativeHost.sync();
  triggerCtrl.update();
  window.addEventListener('resize', scheduleNativeSync, { passive: true });
  syncGeneralControls();
  syncThemeUi();

  return {
    open,
    close,
    toggle,
    switchTab: (t: string) => switchTab(t),
    setPeek,
    sync: () => {
      syncThemeUi();
      if (!settingsEl.hidden) syncGeneralControls();
    },
    refreshHost: () => {
      nativeHost.sync();
      triggerCtrl.update();
      codeBlock.sync();
      syncThemeUi();
      if (!settingsEl.hidden) syncGeneralControls();
    },
    getActiveTab: () => activeTab,
    getTriggerTarget: () => triggerCtrl.getActiveTarget(),
    isEmbeddedInNative: () => embedded && nativeHost.isBeautifyActive(),
  };
}
