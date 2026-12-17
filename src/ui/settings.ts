import { EDITOR, OWN, ROW, afterExit, mountStyle, queryIn } from '../core/dom';
import { icon as ico } from '../core/icons';
import { version as APP_VERSION } from '../../package.json';
import { DEFAULTS, WIDTH_PRESETS } from '../config/defaults';
import { loadCustomPhycatPalettes, MAX_PHY_PALETTES, saveCustomPhycatPalettes } from '../config/phycat-palettes';
import { BG_COLOR_SWATCHES, BG_PRESETS, getBgPreset, FONT_PRESETS, MONO_PRESETS, MSG_AI_SWATCHES, MSG_USER_SWATCHES } from '../config/presets';
import { SURFACE_MATERIALS, THEME_GROUPS, adoptThemeOrigin, applyMaterialOverlay, applyThemeEntry, clearStaleActiveTheme, getThemeBundleOrCustom, resolveEffectiveTone, resolveThemePatch, themeIsBound, type MaterialId } from '../config/theme-bundles';
import { exportConfigToJson, exportWarnings } from '../core/config-io';
import { encodeThemeShareCode, parseConfigInput, SHARE_KEYS } from '../core/share-code';
import { deleteLocalBgRecord, loadConfig, onSaveError, saveConfig, watchConfigSync } from '../core/storage';
import { debounce } from '../core/utils';
import { createApprovalControls } from '../features/auto-approve/settings'; import { openExportDialog } from '../features/export/dialog'; import { createExportControls } from '../features/export/settings';
import { createCodeBlockControls } from '../features/code-block/settings';
import { createMdPreviewControls } from '../features/md-preview/settings';
import { createPanelControls } from '../features/panel/settings';
import { createTimelineControls } from '../features/timeline/settings';
import type { RuntimeHandle } from '../runtime';
import { enhancePhycat, HL_EMOJI } from '../runtime/phycat';
import { resolveBgView, resolveScrimColor } from '../runtime/tokens';
import { settingsCss } from '../styles';
import type { MuseConfig, SettingsTabId } from '../types/config';
import { EntryTriggerController, INPUTS } from './entry-trigger';
import { colorFields, fields, el, group, note, pendingExternalRow, trapTab, button, selectButton, TOKEN_KEYS } from './controls';
import { createCustomCssControls } from './custom-css-controls';
import { NativeSettingsHost } from './native-settings-host';
import { createPhycatControls } from './phycat-controls';
import { createThemeBundleControls } from './theme-bundles';

const TABS: readonly [SettingsTabId, string, string, string][] = [
  ['appearance', '外观主题', '主题、背景和遮罩', '<path d="M12 3a9 9 0 1 0 0 18c4 0-1-5 3-5h2a5 5 0 0 0 5-5c0-4-5-8-10-8ZM7 11h.1M10 7h.1M15 8h.1M18 11h.1"/>'],
  ['bubbles', '气泡材质', '配色、渐变和毛玻璃', '<path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>'],
  ['typography', '字体排版', '字体、间距与阅读增强', '<path d="M4 7V4h16v3M12 4v16m-3 0h6"/>'],
  ['markdown', 'MD风格', 'Phycat、代码块与文件预览', '<path d="M3 5v14M21 5v14M7 15V9l3 3 3-3v6M17 9v6m3-6-3 3-3-3"/>'],
  ['layout', '布局导航', '列宽、面板与提问目录', '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18m5-12h4m-4 5h4"/>'],
  ['productivity', '效率增强', '自动审批与工作流', '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/>'],
  ['general', '通用与数据', '入口、快捷键、备份与诊断', '<path d="M21 4h-7m-4 0H3m18 8h-9m-4 0H3m18 8h-5m-4 0H3M14 2v4M8 10v4m8 4v4"/>'],
];

/** `font` and `phycat` were anchors of the old single 排版阅读 tab; both legacy ids stay routable. */
export const mapLegacyTab = (raw?: string): SettingsTabId =>
  raw === 'msg' || raw === 'bubbles' ? 'bubbles'
  : raw === 'font' || raw === 'typography' ? 'typography'
  : raw === 'phycat' || raw === 'markdown' ? 'markdown'
  : raw === 'layout' || raw === 'general' || raw === 'productivity' ? raw : 'appearance';

// Named ioMsg, not `status`: the ext content script is a classic script, so a top-level
// `var status` would assign to window.status (a string accessor) and stop being a function.
const ioMsg = (id: string) => `<div class="mcb-v2-io-msg" id="mcb-v2-${id}-msg" role="status" aria-live="polite"></div>`;

export interface SettingsHandle {
  open: (tab?: string) => void;
  close: () => void; toggle: (tab?: string) => void; switchTab: (tab: string) => void;
  setPeek: (peek: boolean) => void; sync: () => void; refreshHost: () => void;
  getActiveTab: () => SettingsTabId; getTriggerTarget: () => string; isEmbeddedInNative: () => boolean; isMounted: () => boolean; dispose: () => void;
}

export function mountSettings(
  version = APP_VERSION, cfg: MuseConfig = loadConfig(),
  onAppearance?: () => void, applyAppearance?: () => void, runtime?: RuntimeHandle,
): SettingsHandle | null {
  const doc = document.documentElement, isDark = () => resolveEffectiveTone(cfg.themeMode, doc.classList.contains('mcb-dark')) === 'dark'; // effective tone (themeMode贯穿)
  let root = document.getElementById('mcb-root');
  if (!root) { if (!document.body) return null; root = document.body.appendChild(el('<div id="mcb-root"></div>')); }
  if (root.classList.contains('mcb-v2')) return null;
  root.classList.add('mcb-v2');
  root.classList.toggle('mcb-dark', isDark());

  const settingsEl = document.getElementById('mcb-settings') ?? root.appendChild(el('<div id="mcb-settings" hidden></div>'));
  if (!document.getElementById('mcb-v2-style')) mountStyle('mcb-v2-style', settingsCss);
  const backdrop = el('<div id="mcb-backdrop" hidden></div>');
  root.insertBefore(backdrop, settingsEl);

  settingsEl.innerHTML = `
    <div class="mcb-v2-header">
      <div class="mcb-v2-header-left"><h3>美化设置</h3><span class="mcb-v2-ver">v${version}</span></div>
      <div class="mcb-v2-io-msg is-err" id="mcb-v2-save-msg" role="status" aria-live="polite"></div>
      <div class="mcb-v2-header-actions">
        <button class="mcb-v2-peek-btn" id="mcb-v2-peek-btn" type="button" title="贴边预览">${ico('<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/>')}<span>贴边预览</span></button>
        <button class="mcb-v2-close-btn" id="mcb-v2-close" type="button" aria-label="关闭设置">${ico('<path d="M18 6 6 18M6 6l12 12"/>', 2)}</button>
      </div>
    </div>
    <div class="mcb-v2-top-tabs-wrap">
      <div class="mcb-v2-top-tabs" role="tablist" aria-label="美化设置分栏">${TABS.map(([id, l, , d], i) => `<button class="mcb-v2-tab-btn${i ? '' : ' is-active'}" type="button" role="tab" id="mcb-v2-tab-${id}" data-v2-tab="${id}" aria-selected="${!i}" aria-controls="mcb-v2-panel-${id}" tabindex="${i ? -1 : 0}" title="${l}">${ico(d)}<span>${l}</span></button>`).join('')}</div>
      <div class="mcb-v2-tab-sub" id="mcb-v2-subtitle">${TABS[0][2]}</div>
    </div>
    <div class="mcb-v2-content" id="mcb-v2-content">${TABS.map(([id], i) => `<div class="mcb-v2-panel" role="tabpanel" id="mcb-v2-panel-${id}" aria-labelledby="mcb-v2-tab-${id}" tabindex="0" data-v2-panel="${id}"${i ? ' hidden' : ''}></div>`).join('')}</div>`;

  const q = queryIn(settingsEl);
  const focus = (el?: HTMLElement | null) => el?.focus({ preventScroll: true });
  const tabs = settingsEl.querySelectorAll<HTMLButtonElement>('.mcb-v2-tab-btn'), panels = settingsEl.querySelectorAll<HTMLElement>('.mcb-v2-panel');
  const panelOf = (id: SettingsTabId) => q(`[data-v2-panel="${id}"]`);
  let syncFrame = 0, tokenKey = '';
  // Scrub: save+token apply coalesce to one frame, no panel sync; release settles once.
  const commit = (key?: string, settle?: boolean) => {
    if (key && TOKEN_KEYS.has(key) && runtime) {
      tokenKey = key;
      if (settle) { cancelAnimationFrame(syncFrame); syncFrame = 0; clearStaleActiveTheme(cfg, resolveEffectiveTone(cfg.themeMode, isDark())); saveConfig(cfg); runtime.settleTokens(); syncAll(); return; }
      if (!syncFrame) syncFrame = requestAnimationFrame(() => { syncFrame = 0; clearStaleActiveTheme(cfg, resolveEffectiveTone(cfg.themeMode, isDark())); saveConfig(cfg); runtime.applyTokens(tokenKey); });
      return;
    }
    cancelAnimationFrame(syncFrame); syncFrame = 0;
    clearStaleActiveTheme(cfg, resolveEffectiveTone(cfg.themeMode, isDark())); saveConfig(cfg);
    (applyAppearance ?? onAppearance)?.(); syncAll();
  };
  const saveMsg = q('#mcb-v2-save-msg');
  const abort = new AbortController(), { signal } = abort;
  const offSaveError = onSaveError(label => { const text = label ? `⚠ ${label}保存失败（存储空间不足或隐私模式），改动可能未保存` : ''; if (saveMsg.textContent !== text) saveMsg.textContent = text; });
  const markCustom = (key?: string, settle?: boolean) => { cfg.msgPreset = 'custom'; commit(key, settle); };
  const { check: mkChk, range: mkRng, seg: mkSeg, reset: mkReset, choices, syncers, sync } = fields(cfg, commit);
  const clearImage = runtime?.clearLocalBg ?? deleteLocalBgRecord;
  const scope = (id: string, key: 'fontScope' | 'bgScope', attr: string) => mkSeg(id, key, attr, [['chat', '仅聊天区'], ['global', '全局页面']], '作用范围');
  // Tab 1: Appearance. The share action lives in the group title row, out of the card body.
  const themes = createThemeBundleControls(cfg, commit, isDark);
  const themeGroup = group('主题预设包', [themes.controls]);
  themeGroup.querySelector('.mcb-v2-group-title')!.append(el(ioMsg('share')), el(`<button type="button" class="mcb-v2-title-action" id="mcb-v2-share-btn">${ico('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>')}<span>复制分享码</span></button>`));
  const bgPresetWrap = el(`<div id="mcb-bg-preset-wrap" class="mcb-col" hidden><label>渐变预设</label><div class="mcb-bg-grid" id="mcb-bg-grid">${BG_PRESETS.map((p) => `<button class="mcb-bg-tile" type="button" data-bg-preset="${p.id}" style="background:${p.css}"><span>${p.label}</span></button>`).join('')}</div></div>`);
  const { colorPair, swatches } = colorFields(cfg, syncers);
  const saveColor = (key?: string, settle?: boolean) => { const was = cfg.bgMode; cfg.bgMode = 'color'; commit(was === 'color' ? key : undefined, was === 'color' ? settle : undefined); };
  const bgColorWrap = el(`<div id="mcb-bg-color-wrap" class="mcb-col" hidden><label for="mcb-bg-color-hex">背景颜色</label></div>`);
  bgColorWrap.append(colorPair('mcb-bg-color', 'bgColor', saveColor), swatches('mcb-bg-swatches', 'swatch', BG_COLOR_SWATCHES, 'bgColor', saveColor));
  const bgImageWrap = el(`<div id="mcb-bg-image-wrap" class="mcb-col" hidden><label for="mcb-bg-url">图片链接（HTTPS URL）</label><input id="mcb-bg-url" type="text" placeholder="https://… 或上传本地图"><div class="mcb-file-row">${button('bg-upload-btn', '上传本地图片')}<button class="mcb-btn" id="mcb-bg-clear-local" type="button" hidden>清除本地图</button><input id="mcb-bg-file" type="file" accept="image/*" hidden></div><div class="mcb-bg-status" id="mcb-bg-status"></div></div>`);
  if (__MCB_STORE_SUBSET__) { bgImageWrap.querySelector('label')!.textContent = '本地图片'; bgImageWrap.querySelector('input')!.hidden = true; } bgImageWrap.append(
    mkSeg('mcb-bg-fit-seg', 'bgFit', 'fit', [['cover', '铺满'], ['contain', '完整'], ['tile', '平铺']], '填充方式'),
    mkSeg('mcb-bg-pos-seg', 'bgPos', 'pos', [['top', '顶部'], ['center', '居中'], ['bottom', '底部']], '图片对齐'),
  );
  const bgCtrls = el('<div id="mcb-bg-controls" hidden></div>');
  const gotoMsg = el('<button class="mcb-link-btn" id="mcb-goto-msg" type="button">调整气泡 →</button>');
  gotoMsg.onclick = () => switchTab('bubbles');
  bgCtrls.append(
    scope('mcb-bg-scope-seg', 'bgScope', 'bg-scope'),
    mkRng('mcb-bg-overlay-range', 'bgOverlay', '阅读遮罩浓度', '%'),
    mkSeg('mcb-bg-tone-seg', 'bgOverlayTone', 'tone', [['auto', '自动'], ['light', '柔白'], ['dark', '暗幕']], '遮罩色调'),
    mkRng('mcb-bg-blur-range', 'bgBlur', '背景模糊', 'px'),
    mkChk('mcb-bg-glass-toggle', 'bgGlass', '消息和输入框毛玻璃'), gotoMsg,
  );
  panelOf('appearance').append(
    themeGroup,
    note('切换前自动备份，自定义主题仅存本机。'),
    group(null, [el('<div class="mcb-bg-preview"><div id="mcb-bg-preview-media"></div><div id="mcb-bg-preview-scrim"></div><div id="mcb-bg-preview-card"></div></div>')], 'mcb-v2-card-preview'),
    group('背景画布', [mkSeg('mcb-bg-mode-seg', 'bgMode', 'bg-mode', [['off', '关闭'], ['preset', '渐变'], ['color', '纯色'], ['image', '图片']]), bgPresetWrap, bgColorWrap, bgImageWrap]),
    group('遮罩与氛围', [bgCtrls]),
    group(null, [mkReset('mcb-bg-reset', '重置背景设置', THEME_GROUPS.bg, clearImage)]),
    note('壁纸仅存本机，可贴边预览。'),
  );
  // Tab 2: Bubbles
  const bubbleBanner = el('<div class="mcb-v2-theme-banner" id="mcb-v2-bubble-theme-banner" hidden><span id="mcb-v2-bubble-theme-text"></span><button type="button" class="mcb-v2-theme-banner-btn" id="mcb-v2-bubble-theme-reset" hidden>还原默认质感</button></div>');
  const buildMsgSec = (p: 'ai' | 'user') => {
    const ai = p === 'ai', id = `mcb-msg-${p}`, prefix = ai ? 'msgAi' : 'msgUser';
    const mode = `${prefix}Mode` as const, key = `${prefix}Color` as const, hide = ai ? 'transparent' : 'native';
    const sec = el('<div class="mcb-msg-sec"></div>');
    const seg = mkSeg(`${id}-mode`, mode, `${p}-mode`, [['auto', ai ? '随背景' : '随主题'], ['color', '纯色'], ['gradient', '渐变'], [hide, ai ? '无框' : '原生']], undefined, markCustom);
    const colors = el(`<div class="mcb-col" id="${id}-color-wrap"><div class="mcb-color-pair"></div></div>`);
    const save = (key?: string, settle?: boolean) => { if (cfg[mode] !== 'gradient') cfg[mode] = 'color'; markCustom(key, settle); };
    const second = colorPair(id, `${key}2`, (k, settle) => { cfg[mode] = 'gradient'; markCustom(k, settle); }, '2');
    second.id = `${id}-color2-wrap`;
    colors.firstElementChild!.append(colorPair(id, key, save), second);
    colors.append(swatches(`${id}-swatches`, `${p}-swatch`, ai ? MSG_AI_SWATCHES : MSG_USER_SWATCHES, key, save));
    const opacity = el(`<div id="${id}-op-wrap"></div>`);
    opacity.append(mkRng(`${id}-op`, `${prefix}Opacity`, ai ? 'AI 框不透明度' : '提问气泡不透明度', '%', undefined, markCustom));
    sec.append(seg.firstElementChild!, colors, opacity);
    syncers.push(() => {
      const m = cfg[mode]; colors.hidden = m !== 'color' && m !== 'gradient'; second.hidden = m !== 'gradient'; opacity.hidden = m === hide;
    });
    return sec;
  };
  const matBox = el('<div class="mcb-msg-sec"></div>');
  matBox.append(
    mkRng('mcb-msg-blur', 'msgBlur', '模糊度', 'px', undefined, markCustom),
    mkRng('mcb-msg-sat', 'msgSaturate', '饱和度', '%', undefined, markCustom),
    mkRng('mcb-msg-rad', 'msgRadius', '消息框圆角', 'px', undefined, markCustom),
    mkSeg('mcb-msg-border-seg', 'msgBorder', 'border', [['none', '无'], ['subtle', '细边'], ['luminous', '高光']], '玻璃边框', markCustom),
    mkSeg('mcb-msg-shadow-seg', 'msgShadow', 'shadow', [['none', '无'], ['soft', '柔和'], ['float', '立体']], '悬浮阴影', markCustom),
    mkChk('mcb-msg-sync-composer', 'msgSyncComposer', '同步输入框和顶栏'),
  );
  const sugStyleRow = mkSeg('mcb-sug-style-seg', 'chatSuggestionStyle', 'sug-style', [['rail', '导引条'], ['pill', '胶囊'], ['soft', '极简']], '建议按钮风格');
  syncers.push(() => { sugStyleRow.hidden = !cfg.chatSuggestions; });
  panelOf('bubbles').append(
    group(null, [el('<div class="mcb-msg-preview"><div id="mcb-msg-pv-media"></div><div id="mcb-msg-pv-scrim"></div><div class="mcb-msg-pv-row is-user"><div class="mcb-msg-pv-bubble" id="mcb-msg-pv-user">提问气泡</div></div><div class="mcb-msg-pv-row is-ai"><div class="mcb-msg-pv-bubble" id="mcb-msg-pv-ai">回复气泡预览</div></div></div>')], 'mcb-v2-card-preview'),
    bubbleBanner,
    group('对话布局与质感', [mkChk('mcb-bubbles-toggle', 'bubbles', '两侧对话布局'), el(`<div class="mcb-col"><label>气泡质感（保留配色）</label><div class="mcb-msg-grid" id="mcb-msg-presets">${SURFACE_MATERIALS.map((p) => `<button class="mcb-msg-preset" type="button" data-msg-preset="${p.id}"><b>${p.label}</b><small>${p.desc}</small></button>`).join('')}</div></div>`)]),
    group('对话建议', [mkChk('mcb-sug-toggle', 'chatSuggestions', '美化对话建议按钮'), sugStyleRow]),
    group('AI 回复消息框', [buildMsgSec('ai')]),
    group('我的提问气泡', [buildMsgSec('user')]),
    group('毛玻璃质感', [matBox]),
    group(null, [mkReset('mcb-msg-reset', '重置消息框设置', THEME_GROUPS.msg)]),
  );
  // Tab 3: Typography
  const fonts = (mono: boolean) => {
    const id = mono ? 'mono' : 'font', preset = mono ? 'monoPreset' : 'fontPreset', key = mono ? 'customMono' : 'customFont';
    const select = el(`<div class="mcb-col"><label for="mcb-${id}-preset">${mono ? '等宽' : '正文'}字体</label><select id="mcb-${id}-preset"></select></div>`);
    const custom = el(`<div class="mcb-col" id="mcb-custom-${id}-wrap"><label for="mcb-custom-${id}">自定义${mono ? '等宽' : '正文'}字体</label><input id="mcb-custom-${id}" type="text" placeholder="如：${mono ? 'JetBrains Mono' : 'PingFang SC'}"></div>`);
    const menu = select.querySelector('select')!, input = custom.querySelector('input')!;
    menu.innerHTML = (mono ? MONO_PRESETS : FONT_PRESETS).map(p => `<option value="${p.id}">${p.label}</option>`).join('');
    menu.onchange = () => { cfg[preset] = menu.value; commit(); if (!custom.hidden) input.focus(); };
    input.oninput = debounce(() => { cfg[key] = input.value; commit(); }, 180);
    syncers.push(() => { menu.value = cfg[preset]; custom.hidden = menu.value !== 'custom'; input.value = cfg[key]; });
    return [select, custom];
  };
  const fontUrlWrap = __MCB_STORE_SUBSET__ ? el('<div hidden></div>') : el('<details><summary>在线字体 CSS（可选）</summary><div class="mcb-col"><textarea id="mcb-font-url" placeholder="每行一个链接"></textarea></div></details>');
  const fontGrp = group('字体与阅读间距', [
    ...fonts(false), ...fonts(true),
    scope('mcb-scope-seg', 'fontScope', 'scope'),
    mkRng('mcb-fontsize-range', 'fontSize', '正文字号', v => v ? `${v}px` : '默认'),
    mkRng('mcb-fw-range', 'fontWeight', '正文字重', v => v === 400 ? '400 默认' : String(v)),
    mkRng('mcb-lh-range', 'lineHeight', '正文行高', v => v ? v.toFixed(2) : '默认'),
    mkRng('mcb-ls-range', 'letterSpacing', '字间距', v => v ? `${v}em` : '默认'),
    mkChk('mcb-webfont-toggle', 'loadWebFont', '自动加载在线 WebFont'),
    ...(__MCB_STORE_SUBSET__ ? [] : [fontUrlWrap]),
    mkReset('mcb-font-reset', '重置字体设置', THEME_GROUPS.font),
  ]);
  const phy = createPhycatControls(cfg, commit);
  const applyPlugin = () => { saveConfig(cfg); onAppearance?.(); };
  const codeBlock = createCodeBlockControls(cfg, applyPlugin);
  const mdPreview = createMdPreviewControls(cfg, commit);
  panelOf('typography').append(
    group(null, [el('<div class="mcb-preview"><div id="mcb-preview-text">Muse 12345</div><div id="mcb-preview-code">const muse = () =&gt; "0O 1lI != ===";</div></div>')], 'mcb-v2-card-preview'),
    fontGrp, note('在线字体由 jsDelivr 加载，关闭「自动加载在线 WebFont」后只用本机已安装的字体；HarmonyOS Sans 版权归华为，MiSans 版权归小米。'),
    group('基础视觉增强', [mkChk('mcb-polish-toggle', 'polish', '阅读排版与视觉增强')]),
  );
  // Tab 4: MD风格. The preview card carries data-mcb-md-phy so the live Phycat rules paint it, and its Callout
  // sample is a real `[!tip]+` blockquote that the chat enhancer (enhancePhycat, run from syncAll) dresses up.
  const phyPreview = el(`<div class="mcb-preview" data-mcb-md-phy="preview"><h1>一级标题</h1><h2>二级标题</h2><div><strong>强调色加粗</strong>、<mark>荧光高亮</mark> ${Object.entries(HL_EMOJI).map(([c, e]) => `<mark data-mcb-hl="${c}">${e}</mark>`).join('')} 与 <em>波浪斜体</em></div><blockquote><p>[!tip]+ 点击折叠
标题栏、图标和折叠按钮都跟随当前的 Callout 样式。</p></blockquote></div>`);
  panelOf('markdown').append(
    group(null, [phyPreview], 'mcb-v2-card-preview'),
    phy.controls, group('代码块', [codeBlock.controls]), group('文件预览 Markdown', [mdPreview.controls]),
  );
  // Tab 5 & 6: Layout & General
  const timeline = createTimelineControls(cfg, commit), panel = createPanelControls(cfg, commit);
  const widthChips = el(`<div class="mcb-chips" id="mcb-width-chips">${WIDTH_PRESETS.map((w) => `<button class="mcb-chip" type="button" data-w="${w}">${w}</button>`).join('')}</div>`);
  panelOf('layout').append(
    group('聊天列宽', [mkRng('mcb-width-range', 'width', '聊天列宽度', 'px', widthChips)]),
    group('侧边面板', [panel.controls]),
    group('Timeline 提问目录', [mkChk('mcb-timeline-toggle', 'timeline', '显示提问目录'), timeline.controls]),
    note('至少两条提问时显示，窄屏点击展开；手机上按住目录按钮可拖动位置。侧边面板作用于原生左侧会话列表与右侧状态页，默认跟随气泡材质。'),
  );
  // Tab 6: Productivity（效率增强，自动审批是第一个分组）
  const approval = createApprovalControls(cfg, () => { saveConfig(cfg); (applyAppearance ?? onAppearance)?.(); }), exportControls = createExportControls(cfg, commit, () => openExportDialog(cfg));
  panelOf('productivity').append(group('自动审批', [approval.controls]),
    note('购买 / 结账 / 支付类永不自动放行；没有数据答案的非网站卡不放行。'), group('对话导出', [exportControls.controls]));
  const cssSave = () => { commit(); };
  const { editor: cssEditor, safeNote: cssSafeNote, invalidate: cssInvalidate } = createCustomCssControls(cfg, cssSave, syncers);
  panelOf('general').append(
    group('入口与打开方式', [
      mkSeg('mcb-v2-entry-seg', 'entryMode', 'entry', [['native', '仅原生设置'], ['topbar', '右上胶囊'], ['floating', '左下悬浮']], '额外快捷入口', () => { saveConfig(cfg); syncAll(); triggerCtrl.update(); }),
      mkChk('mcb-v2-default-peek', 'settingsPeek', '默认贴边预览', (on) => { saveConfig(cfg); if (!embedded) setPeek(on); }),
    ]),
    note('窄屏点顶栏或侧边图标、单栏「美化设置」打开抽屉。'),
    group('快捷键速查', [el(`<div class="mcb-v2-kbd-grid">${[['设置', ','], ['聊天宽度', 'W'], ['提问目录', 'T'], ['外观主题', 'B'], ['气泡材质', 'M'], ['字体排版', 'F'], ['MD风格', 'P']].map(([l, k]) => `<div class="mcb-v2-kbd-item"><span>${l}</span><span><kbd>Alt</kbd>+<kbd>${k}</kbd></span></div>`).join('')}</div>`)]),
    group('配置备份与分享', [
      el(`<div class="mcb-v2-io-actions">${button('v2-export-btn', '复制配置 JSON')}${button('v2-share-code-btn', '复制分享码')}</div>`),
      ...(__MCB_STORE_SUBSET__ ? [] : [el('<div class="mcb-row"><label for="mcb-v2-share-css">分享码附带自定义 CSS</label><input id="mcb-v2-share-css" type="checkbox"></div>')]),
      el('<div class="mcb-row"><label for="mcb-v2-share-phycat">分享码附带当前自定义 Phycat 配色</label><input id="mcb-v2-share-phycat" type="checkbox"></div>'),
      el(`<div class="mcb-v2-btn-row">${button('v2-import-toggle', '导入配置或分享码')}</div>`),
      el(`<div class="mcb-v2-io-box" id="mcb-v2-import-box" hidden><textarea id="mcb-v2-import-text" placeholder="粘贴分享码（MUSE1:...）或配置 JSON"></textarea>${button('v2-import-apply', '应用导入')}</div>`),
      el('<div id="mcb-v2-pending-ext"></div>'), el(ioMsg('io')),
    ]),
    ...(__MCB_STORE_SUBSET__ ? [note('商店版不含自定义 CSS / 任意字体 URL，完整版见 GitHub。')] : [group('高级自定义', [
      mkChk('mcb-v2-css-enable', 'customCssEnabled', '启用自定义 CSS', cssSave),
      cssEditor,
      mkChk('mcb-v2-css-live', 'customCssLive', '实时应用', on => on ? cssSave() : commit()),
      cssSafeNote,
      note('关闭保留代码，安全模式禁用。'),
    ])]),
    group('维护与诊断', [el(`<div class="mcb-v2-btn-row">${button('diag', '复制诊断信息')}${button('reset', '全部恢复默认')}</div>`)]),
  );
  choices(settingsEl, 'w', 'width', 'mcb-chip-on', v => { cfg.width = Number(v); });
  choices(settingsEl, 'bg-preset', 'bgPreset', 'mcb-tile-on', v => { cfg.bgMode = 'preset'; cfg.bgPreset = v; });
  choices(settingsEl, 'msg-preset', 'msgPreset', 'mcb-msg-on', v => applyMaterialOverlay(cfg, v as MaterialId));
  const bgUrl = q<HTMLInputElement>('#mcb-bg-url'), bgFile = q<HTMLInputElement>('#mcb-bg-file'), bgStatus = q('#mcb-bg-status');
  bgUrl.oninput = debounce(() => { cfg.bgImageUrl = bgUrl.value.trim(); if (cfg.bgImageUrl && cfg.bgHasLocal) cfg.bgHasLocal = false; commit(); }, 250);
  q('#mcb-bg-upload-btn').onclick = () => bgFile.click();
  bgFile.onchange = async () => {
    const f = bgFile.files?.[0]; bgFile.value = ''; if (!f || !runtime) return;
    bgStatus.textContent = '正在缓存…';
    const res = await runtime.uploadLocalBg(f);
    if (!res.ok && res.error) { bgStatus.textContent = res.error; bgStatus.classList.add('mcb-err'); }
    syncAll();
  };
  q('#mcb-bg-clear-local').onclick = async () => { await clearImage(); syncAll(); };
  const fontUrl = fontUrlWrap.querySelector<HTMLTextAreaElement>('textarea');
  if (fontUrl) fontUrl.oninput = debounce(() => { cfg.customFontUrl = fontUrl.value; commit(); }, 300);
  q('#mcb-v2-bubble-theme-reset').onclick = () => { const b = cfg.activeThemeId ? getThemeBundleOrCustom(cfg.activeThemeId) : undefined; if (b) { applyThemeEntry(cfg, b, resolveEffectiveTone(cfg.themeMode, isDark()), false); commit(); } };
  const syncAll = () => {
    sync();
    const dark = isDark(), tone = resolveEffectiveTone(cfg.themeMode, dark), sampled = runtime?.getSampledBgRgb() ?? null;
    root!.classList.toggle('mcb-dark', dark);
    themes.sync(); timeline.sync(); panel.sync(); codeBlock.sync(); mdPreview.sync(); phy.sync(); approval.sync(); exportControls.sync(); enhancePhycat(cfg, [phyPreview]);
    const bound = cfg.activeThemeId ? getThemeBundleOrCustom(cfg.activeThemeId) : undefined;
    if (!bound || bound.id === 'default' || !themeIsBound(cfg, bound, tone)) bubbleBanner.hidden = true;
    else {
      const base = resolveThemePatch(bound, tone);
      const ch = (['msgPreset','msgAiMode','msgBlur','msgBorder','msgShadow'] as const).some(k => cfg[k] !== base[k]);
      bubbleBanner.hidden = false;
      q('#mcb-v2-bubble-theme-text').textContent = `${bound.label} · ${ch ? '自定义质感' : '切换质感保留配色'}`;
      q<HTMLButtonElement>('#mcb-v2-bubble-theme-reset').hidden = !ch;
    }
    bgPresetWrap.hidden = cfg.bgMode !== 'preset'; bgColorWrap.hidden = cfg.bgMode !== 'color'; bgImageWrap.hidden = cfg.bgMode !== 'image'; bgCtrls.hidden = cfg.bgMode === 'off';
    if (document.activeElement !== bgUrl) bgUrl.value = cfg.bgImageUrl || '';
    q('#mcb-bg-clear-local').hidden = !cfg.bgHasLocal;
    const bgErr = runtime?.getBgLoadError() || '';
    bgStatus.classList.toggle('mcb-err', !!bgErr);
    bgStatus.textContent = bgErr || (cfg.bgHasLocal ? `本地图：${cfg.bgLocalMeta || '已缓存'}` : cfg.bgImageUrl ? '网络图片' : '本地支持 PNG / JPG / WebP / GIF');
    const { previewCss, src } = resolveBgView(cfg, dark, sampled, runtime?.getLocalBgUrl());
    const scrim = cfg.bgMode === 'off' ? 'transparent' : resolveScrimColor(cfg, dark);
    for (const id of ['#mcb-bg-preview', '#mcb-msg-pv']) {
      Object.assign(q(id + '-media').style, { filter: `blur(${Math.min(10, cfg.bgBlur / 2)}px)`, background: previewCss });
      q(id + '-scrim').style.backgroundColor = scrim;
    }
    q('#mcb-bg-preview-card').textContent = cfg.bgMode === 'off' ? '原生背景' : cfg.bgMode === 'preset' ? getBgPreset(cfg.bgPreset).label : cfg.bgMode === 'color' ? previewCss : src ? '壁纸预览' : '请添加图片';
    if (fontUrl) fontUrl.value = cfg.customFontUrl || '';
  };

  // Navigation, Dual-host, IO & Shortcuts
  let activeTab: SettingsTabId = 'appearance', embedded = false, shown = false;
  const contentEl = q('#mcb-v2-content'), subtitleEl = q('#mcb-v2-subtitle'), peekBtn = q<HTMLButtonElement>('#mcb-v2-peek-btn');
  const ioMsgEl = q('#mcb-v2-io-msg'), importBoxEl = q('#mcb-v2-import-box'), importTextEl = q<HTMLTextAreaElement>('#mcb-v2-import-text');
  let lastFocus: HTMLElement | null = null;
  const updateSheet = () => {
    const standalone = !embedded && shown, peek = !embedded && root!.classList.contains('mcb-v2-peek'), modal = standalone && !peek;
    doc.classList.toggle('mcb-sheet-lock', modal);
    for (const [attr, value] of [['role', standalone && 'dialog'], ['aria-label', standalone && '美化设置'], ['aria-modal', modal && 'true']] as const)
      if (value) settingsEl.setAttribute(attr, value); else settingsEl.removeAttribute(attr);
    peekBtn.querySelector('span')!.textContent = peek ? '居中窗口' : '贴边预览';
    peekBtn.setAttribute('aria-pressed', String(peek));
  };
  const setPeek = (peek: boolean) => { root!.classList.toggle('mcb-v2-peek', peek); updateSheet(); };
  const dock = (host: HTMLElement) => {
    embedded = host !== root; settingsEl.classList.toggle('mcb-v2-embedded', embedded); root!.classList.remove('mcb-v2-scrubbing');
    if (settingsEl.parentElement !== host) host.appendChild(settingsEl);
  };
  const switchTab = (raw: string) => {
    activeTab = mapLegacyTab(raw);
    subtitleEl.textContent = (TABS.find((t) => t[0] === activeTab) || TABS[0])[2];
    for (const b of tabs) { selectButton(b, b.dataset.v2Tab === activeTab, 'is-active', 'aria-selected'); b.tabIndex = b.dataset.v2Tab === activeTab ? 0 : -1; }
    for (const p of panels) p.hidden = p.dataset.v2Panel !== activeTab;
    contentEl.scrollTop = 0;
    syncAll();
  };

  const triggerCtrl = new EntryTriggerController({ root, getMode: () => cfg.entryMode, onToggle: () => embedded ? open() : toggle() });
  const nativeHost = new NativeSettingsHost({
    onSelectBeautify: embed => { dock(embed); backdrop.hidden = true; settingsEl.hidden = false; shown = true; settingsEl.dataset.state = 'open'; syncAll(); updateSheet(); triggerCtrl.setOpenState(true); },
    onDeselectBeautify: () => { if (embedded) { const had = settingsEl.contains(document.activeElement); dock(root!); lastFocus = null; close(); settingsEl.hidden = backdrop.hidden = true; if (had) focus(document.querySelector<HTMLElement>('#mcb-native-nav-btn')); } },
    onOpenStandalone: () => openStandalone(),
  });
  const closeBtn = q('#mcb-v2-close');
  const openStandalone = (tab?: string, forcePeek?: boolean) => {
    if (!shown) lastFocus = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : root!.querySelector('.mcb-trigger:not([hidden])');
    dock(root!); settingsEl.hidden = backdrop.hidden = false; shown = true; settingsEl.dataset.state = backdrop.dataset.state = 'open';
    setPeek(forcePeek ?? !!cfg.settingsPeek);
    if (tab) switchTab(tab); else syncAll(); triggerCtrl.setOpenState(true);
    focus(closeBtn);
  };
  const open = (tab?: string) => { if (nativeHost.sync() && nativeHost.isDialogOpen()) { nativeHost.activateBeautify(); if (tab) switchTab(tab); return; } openStandalone(tab); };
  const close = () => {
    if (embedded) { nativeHost.closeNativeDialog(); return; }
    shown = false; updateSheet(); root!.classList.remove('mcb-v2-scrubbing');
    triggerCtrl.setOpenState(false);
    const back = lastFocus?.isConnected && !lastFocus.hidden ? lastFocus : root!.querySelector<HTMLElement>('.mcb-trigger:not([hidden])');
    if (back) focus(back);
    lastFocus = null;
    // Muse 原生 Sheet / Dialog 的退场：面板滑出、遮罩淡出后才真正隐藏；没有动画在跑时立即隐藏。
    settingsEl.dataset.state = backdrop.dataset.state = 'closed';
    afterExit(settingsEl, () => { settingsEl.hidden = true; }); afterExit(backdrop, () => { backdrop.hidden = true; triggerCtrl.update(); }); triggerCtrl.update();
  };
  const toggle = (tab?: string) => { if (!shown) open(tab); else if (!tab || mapLegacyTab(tab) === activeTab) close(); else if (embedded) switchTab(tab); else open(tab); };

  for (const b of tabs) b.onclick = () => switchTab(b.dataset.v2Tab!);
  q('.mcb-v2-top-tabs').addEventListener('keydown', (e) => {
    const i = [...tabs].indexOf(document.activeElement as HTMLButtonElement); if (i < 0) return;
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length : -1;
    if (j >= 0) { e.preventDefault(); switchTab(tabs[j].dataset.v2Tab!); focus(tabs[j]); }
  });
  peekBtn.onclick = () => {
    if (embedded) { const top = contentEl.scrollTop; nativeHost.closeNativeDialog(); openStandalone(undefined, true); contentEl.scrollTop = top; focus(peekBtn); }
    else setPeek(!root!.classList.contains('mcb-v2-peek'));
  };
  closeBtn.onclick = backdrop.onclick = close;
  settingsEl.onpointerdown = (e) => { if (!embedded && e.target instanceof HTMLInputElement && e.target.type === 'range') root!.classList.add('mcb-v2-scrubbing'); };
  for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, () => root!.classList.remove('mcb-v2-scrubbing'), { passive: true, signal });

  const setMsg = (el: HTMLElement, msg: string, st: 'ok' | 'err' | '' = '') => { el.textContent = msg; el.classList.toggle('is-ok', st === 'ok'); el.classList.toggle('is-err', st === 'err'); };
  const showIo = (msg: string, st: 'ok' | 'err' | '' = '') => setMsg(ioMsgEl, msg, st);
  const copy = async (target: HTMLElement, share = true) => {
    const includeCss = !__MCB_STORE_SUBSET__ && !!settingsEl.querySelector<HTMLInputElement>('#mcb-v2-share-css')?.checked && !!cfg.customCss.trim();
    const includePhycat = q<HTMLInputElement>('#mcb-v2-share-phycat').checked && !!cfg.phycatCustomId;
    let text: string;
    try { text = share ? await encodeThemeShareCode(cfg, { includeCss, includePhycat }) : exportConfigToJson(cfg); }
    catch (err) { setMsg(target, err instanceof Error ? err.message : '导出失败', 'err'); return; }
    try {
      await navigator.clipboard.writeText(text);
      const warn = exportWarnings(cfg, share ? includeCss : true);
      setMsg(target, `${share ? `分享码已复制（${includeCss ? '含' : '不含'}自定义 CSS，${includePhycat ? '含自定义 Phycat 配色' : '不含完整配色'}）` : '配置 JSON 已复制 ✓'}${warn.length ? `；注意：${warn.join('、')}，分享前请确认` : ''}`, 'ok');
    } catch {
      switchTab('general'); importBoxEl.hidden = false; importTextEl.value = text; importTextEl.select();
      showIo('请手动复制上方内容', 'err');
    }
  };
  q('#mcb-v2-share-btn').onclick = () => copy(q('#mcb-v2-share-msg'));
  q('#mcb-v2-share-code-btn').onclick = () => copy(ioMsgEl);
  q('#mcb-v2-export-btn').onclick = () => copy(ioMsgEl, false);
  q('#mcb-v2-import-toggle').onclick = () => { importBoxEl.hidden = !importBoxEl.hidden; if (!importBoxEl.hidden) importTextEl.focus(); };
  const refreshConfig = () => { commit(); runtime?.refreshNow(); triggerCtrl.update(); };
  q('#mcb-v2-import-apply').onclick = async () => {
    const res = await parseConfigInput(importTextEl.value);
    if (!res.ok) { showIo(res.error, 'err'); return; }
    const count = Object.keys(res.patch).length + (res.palettes?.length ?? 0), src = res.via === 'share' ? '分享码' : '配置 JSON';
    if (res.includesCss) res.patch.customCssEnabled = res.patch.customCssLive = false;
    if (res.palettes?.length) {
      const merged = new Map(res.palettes.map(p => [p.id, p]));
      for (const p of loadCustomPhycatPalettes()) if (!merged.has(p.id)) merged.set(p.id, p);
      if (merged.size > MAX_PHY_PALETTES) return showIo(`配色库上限 ${MAX_PHY_PALETTES} 套，超出 ${merged.size - MAX_PHY_PALETTES} 套，请精简后重试`, 'err');
      if (!saveCustomPhycatPalettes([...merged.values()])) return showIo('无法写入配色库', 'err');
    }
    themes.backup(`导入${src}前`, res.includesCss);
    // 分享码只编码与 DEFAULTS 的差量，未附带调色盘时清除本机自定义绑定，避免旧配置残留。
    if (res.via === 'share') {
      const dst = cfg as unknown as Record<keyof MuseConfig, unknown>;
      for (const k of SHARE_KEYS) dst[k] = DEFAULTS[k];
      cfg.bgHasLocal = false; cfg.bgLocalMeta = cfg.activeThemeId = cfg.phycatCustomId = '';
    }
    Object.assign(cfg, res.patch); adoptThemeOrigin(cfg, res.patch, res.via === 'share'); refreshConfig();
    const pendingBox = q('#mcb-v2-pending-ext'); pendingBox.replaceChildren();
    for (const p of res.pendingExternal ?? [])
      pendingBox.append(pendingExternalRow(p.label, p.hosts, () => { cfg[p.key] = p.urls.join('\n'); refreshConfig(); showIo(`已启用导入的${p.label}（${p.hosts.join('、')}）`, 'ok'); }));
    if (res.pendingBehavior) { const b = res.pendingBehavior; pendingBox.append(pendingExternalRow('行为设置', b.labels, () => { Object.assign(cfg, b.patch); refreshConfig(); showIo(`已应用导入的行为设置（${b.labels.join('、')}）`, 'ok'); })); }
    const summary = count ? `已从${src}导入 ${count} 项配置` : '已从分享码还原默认外观';
    showIo(`${summary}${res.includesCss ? (__MCB_STORE_SUBSET__ ? '；含完整版功能字段，已保留但本版本不生效' : '；自定义 CSS 默认关闭，请检查后在高级自定义开启') : ''}${res.pendingExternal?.length ? '；外部链接待逐项确认，未确认前不会加载' : ''}${res.pendingBehavior ? '；审批等行为设置待确认，未确认前不生效' : ''}${res.droppedExternal?.length ? `；已丢弃非 https 链接：${res.droppedExternal.join('、')}` : ''}`, 'ok');
  };
  q('#mcb-diag').onclick = async (e) => {
    const btn = e.currentTarget as HTMLButtonElement, txt = JSON.stringify(runtime?.getDiagnostics() ?? { version }, null, 2);
    showIo('诊断信息已脱敏：不含完整配置、链接参数与自定义 CSS 原文', 'ok');
    console.log('[Muse 美化] 诊断信息\n', txt);
    try { await navigator.clipboard.writeText(txt); btn.textContent = '已复制 ✓'; showIo('诊断信息已复制', 'ok'); } catch { btn.textContent = '见控制台'; showIo('复制失败，诊断信息已输出到控制台', 'err'); }
    setTimeout(() => { btn.textContent = '复制诊断信息'; }, 1600);
  };
  q('#mcb-reset').onclick = async () => {
    await clearImage();
    cssInvalidate(); Object.assign(cfg, DEFAULTS); refreshConfig();
  };

  document.addEventListener('focusin', e => { if (settingsEl.isConnected && settingsEl.hasAttribute('aria-modal') && !document.getElementById('mcb-export') && !settingsEl.contains(e.target as Node)) focus(closeBtn); }, { capture: true, signal });
  document.addEventListener('keydown', (e) => {
    if (!settingsEl.isConnected || document.getElementById('mcb-export')) return; // 导出窗口 modal 优先：Esc/Tab 只归它，不形成双锁
    if (e.key === 'Tab' && settingsEl.hasAttribute('aria-modal')) return trapTab(e, settingsEl);
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === 'Escape' && !embedded && shown) { stop(); close(); return; }
    if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.isComposing) return;
    // Alt+, stays global (closes the panel from its own inputs); every other Alt+ chord is left to
    // editors, where Option+key types characters on macOS. Repeat never re-fires a shortcut.
    if (e.code === 'Comma' || e.key === ',') { stop(); if (!e.repeat) toggle(); return; }
    if (e.repeat || (e.target instanceof Element && e.target.closest(`${EDITOR},input,select`))) return;
    else if (e.code === 'KeyW') { e.preventDefault(); if (runtime) runtime.cycleWidth(); else { cfg.width = WIDTH_PRESETS.find((w) => w > cfg.width + 10) ?? WIDTH_PRESETS[0]; commit(); } syncAll(); }
    else if (e.code === 'KeyT') { e.preventDefault(); cfg.timeline = !cfg.timeline; applyPlugin(); syncAll(); }
    else if (e.code === 'KeyB' || e.code === 'KeyM') { stop(); toggle(e.code === 'KeyB' ? 'appearance' : 'bubbles'); }
    else if (e.code === 'KeyF' || e.code === 'KeyP') { stop(); toggle(e.code === 'KeyF' ? 'typography' : 'markdown'); }
  }, { capture: true, signal });

  let syncRaf = 0;
  const syncHost = () => { syncRaf = 0; nativeHost.sync(); triggerCtrl.update(); };
  const schedHost = () => { syncRaf ||= requestAnimationFrame(syncHost); };
  const onViewportChange = () => { triggerCtrl.invalidate(); schedHost(); };
  const ignore = `${OWN},[data-mcb-gen],[role="log"],${ROW}`;
  const hostObs = new MutationObserver(ms => {
    for (const m of ms) {
      const t = m.target;
      if (!(t instanceof Element) || t.closest(ignore)) continue;
      if (m.attributeName) {
        if (m.attributeName !== 'style' || t.matches(`${INPUTS},[role="dialog"],[aria-modal="true"],dialog`)) schedHost();
        continue;
      }
      for (const n of [...m.addedNodes, ...m.removedNodes]) {
        if (!(n instanceof Element)) continue;
        if (n.matches(ignore) && (n.isConnected || !n.id.startsWith('mcb-native-'))) continue;
        if (n.matches('button,[role="button"]') || n.querySelector('button,[role="button"]')) return onViewportChange();
        schedHost();
      }
    }
  });
  hostObs.observe(doc, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-hidden', 'data-state', 'open', 'style'] });
  window.addEventListener('resize', onViewportChange, { passive: true, signal });
  document.addEventListener('fullscreenchange', onViewportChange, { signal });
  watchConfigSync(next => { Object.assign(cfg, next); (applyAppearance ?? onAppearance)?.(); syncAll(); triggerCtrl.update(); }, signal);
  syncHost(); syncAll();
  return {
    open, close, toggle, switchTab, setPeek, sync: syncAll,
    refreshHost: () => { syncHost(); syncAll(); },
    getActiveTab: () => activeTab, getTriggerTarget: () => triggerCtrl.getActiveTarget(),
    isEmbeddedInNative: () => embedded && nativeHost.isBeautifyActive(), isMounted: () => root!.isConnected && settingsEl.isConnected,
    dispose: () => { // zero residue: global listeners, host observer, triggers, nodes, classes, sheet
      abort.abort(); offSaveError(); hostObs.disconnect(); cancelAnimationFrame(syncFrame); cancelAnimationFrame(syncRaf); approval.dispose();
      nativeHost.cleanup(); triggerCtrl.dispose(); backdrop.remove(); settingsEl.remove();
      root!.classList.remove('mcb-v2', 'mcb-dark', 'mcb-v2-peek', 'mcb-v2-scrubbing'); doc.classList.remove('mcb-sheet-lock');
      document.getElementById('mcb-v2-style')?.remove();
    },
  };
}
