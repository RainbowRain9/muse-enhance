import { OWN, ROW, mountStyle, queryIn } from '../core/dom';
import { icon as ico } from '../core/icons';
import { version as APP_VERSION } from '../../package.json';
import { DEFAULTS, MAX_CUSTOM_CSS, WIDTH_PRESETS } from '../config/defaults';
import { BG_COLOR_SWATCHES, BG_PRESETS, getBgPreset, FONT_PRESETS, MONO_PRESETS, MSG_AI_SWATCHES, MSG_USER_SWATCHES, PHYCAT_THEMES } from '../config/presets';
import { SURFACE_MATERIALS, THEME_GROUPS, applyMaterialOverlay, applyThemeEntry, clearStaleActiveTheme, getThemeBundleOrCustom, resolveEffectiveTone, resolveThemePatch, themeIsBound, type MaterialId } from '../config/theme-bundles';
import { exportConfigToJson } from '../core/config-io';
import { encodeThemeShareCode, parseConfigInput, SHARE_KEYS } from '../core/share-code';
import { deleteLocalBgRecord, loadConfig, saveConfig } from '../core/storage';
import { debounce, normalizeHex } from '../core/utils';
import { createCodeBlockControls } from '../features/code-block/settings';
import { createMdPreviewControls } from '../features/md-preview/settings';
import { createTimelineControls } from '../features/timeline/settings';
import type { RuntimeHandle } from '../runtime';
import { resolveBgView, resolveBodyFont, resolveMessageStyleTokens, resolveMonoFont, resolveScrimColor } from '../runtime/tokens';
import settingsV2Css from '../styles/settings-v2.css?inline';
import type { MuseConfig, SettingsTabId } from '../types/config';
import { EntryTriggerController, INPUTS } from './entry-trigger';
import { fields, el, trapTab, button, selectButton } from './controls';
import { NativeSettingsHost } from './native-settings-host';
import { createThemeBundleControls } from './theme-bundles';

const TABS: readonly [SettingsTabId, string, string, string][] = [
  ['appearance', '外观主题', '主题、背景和遮罩', '<path d="M12 3a9 9 0 1 0 0 18c4 0-1-5 3-5h2a5 5 0 0 0 5-5c0-4-5-8-10-8ZM7 11h.1M10 7h.1M15 8h.1M18 11h.1"/>'],
  ['bubbles', '气泡材质', '配色、渐变和毛玻璃', '<path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>'],
  ['typography', '排版阅读', '字体、间距、Phycat 与代码块', '<path d="M4 7V4h16v3M12 4v16m-3 0h6"/>'],
  ['layout', '布局导航', '列宽与提问目录', '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18m5-12h4m-4 5h4"/>'],
  ['general', '通用与数据', '入口、快捷键、备份与诊断', '<path d="M21 4h-7m-4 0H3m18 8h-9m-4 0H3m18 8h-5m-4 0H3M14 2v4M8 10v4m8 4v4"/>'],
];

export const mapLegacyTab = (raw?: string): SettingsTabId =>
  raw === 'msg' || raw === 'bubbles' ? 'bubbles'
  : raw === 'font' || raw === 'phycat' || raw === 'typography' ? 'typography'
  : raw === 'layout' || raw === 'general' ? raw : 'appearance';

const note = (text: string) => el(`<div class="mcb-v2-subnote">${text}</div>`);
const group = (title: string | null, nodes: Element[], extra = ''): HTMLElement => {
  const g = el(`<section class="mcb-v2-group">${title ? `<div class="mcb-v2-group-title">${title}</div>` : ''}<div class="mcb-v2-card ${extra}"></div></section>`);
  g.lastElementChild!.append(...nodes);
  return g;
};
const status = (id: string) => `<div class="mcb-v2-io-msg" id="mcb-v2-${id}-msg" role="status" aria-live="polite"></div>`;

export interface SettingsV2Handle {
  open: (tab?: string, anchorSection?: 'font' | 'phycat') => void;
  close: () => void; toggle: (tab?: string) => void; switchTab: (tab: string) => void;
  setPeek: (peek: boolean) => void; sync: () => void; refreshHost: () => void;
  getActiveTab: () => SettingsTabId; getTriggerTarget: () => string; isEmbeddedInNative: () => boolean;
}

export function mountSettingsV2(
  version = APP_VERSION, cfg: MuseConfig = loadConfig(),
  onAppearance?: () => void, applyAppearance?: () => void, runtime?: RuntimeHandle,
): SettingsV2Handle | null {
  const doc = document.documentElement, isDark = () => doc.classList.contains('mcb-dark');
  let root = document.getElementById('mcb-root');
  if (!root) { if (!document.body) return null; root = document.body.appendChild(el('<div id="mcb-root"></div>')); }
  if (root.classList.contains('mcb-v2')) return null;
  root.classList.add('mcb-v2');
  root.classList.toggle('mcb-dark', isDark());

  const settingsEl = document.getElementById('mcb-settings') ?? root.appendChild(el('<div id="mcb-settings" hidden></div>'));
  if (!document.getElementById('mcb-v2-style')) mountStyle('mcb-v2-style', settingsV2Css);
  const backdrop = el('<div id="mcb-backdrop" hidden></div>');
  root.insertBefore(backdrop, settingsEl);

  settingsEl.innerHTML = `
    <div class="mcb-v2-header">
      <div class="mcb-v2-header-left"><h3>美化设置</h3><span class="mcb-v2-ver">v${version}</span></div>
      <div class="mcb-v2-header-actions">
        <button class="mcb-v2-peek-btn" id="mcb-v2-peek-btn" type="button" title="贴边预览">${ico('<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/>')}<span>贴边预览</span></button>
        <button class="mcb-v2-close-btn" id="mcb-v2-close" type="button" aria-label="关闭设置">${ico('<path d="M18 6 6 18M6 6l12 12"/>', 2)}</button>
      </div>
    </div>
    <div class="mcb-v2-top-tabs-wrap">
      <div class="mcb-v2-top-tabs" role="tablist" aria-label="美化设置分栏">${TABS.map(([id, l, , d], i) => `<button class="mcb-v2-tab-btn${i ? '' : ' is-active'}" type="button" role="tab" data-v2-tab="${id}" aria-selected="${!i}" title="${l}">${ico(d)}<span>${l}</span></button>`).join('')}</div>
      <div class="mcb-v2-tab-sub" id="mcb-v2-subtitle">${TABS[0][2]}</div>
    </div>
    <div class="mcb-v2-content" id="mcb-v2-content">${TABS.map(([id], i) => `<div class="mcb-v2-panel" data-v2-panel="${id}"${i ? ' hidden' : ''}></div>`).join('')}</div>`;

  const q = queryIn(settingsEl);
  const paint = (id: string, styles: Partial<CSSStyleDeclaration>) => Object.assign(q(id).style, styles);
  const focus = (el?: HTMLElement | null) => el?.focus({ preventScroll: true });
  const tabs = settingsEl.querySelectorAll<HTMLButtonElement>('.mcb-v2-tab-btn'), panels = settingsEl.querySelectorAll<HTMLElement>('.mcb-v2-panel');
  const panelOf = (id: SettingsTabId) => q(`[data-v2-panel="${id}"]`);
  const commit = () => { clearStaleActiveTheme(cfg, resolveEffectiveTone(cfg.themeMode, isDark())); saveConfig(cfg); (applyAppearance ?? onAppearance)?.(); syncAll(); };
  const markCustom = () => { cfg.msgPreset = 'custom'; commit(); };
  const { check: mkChk, range: mkRng, seg: mkSeg, reset: mkReset, choices, syncers, sync } = fields(cfg, commit);
  const clearImage = runtime?.clearLocalBg ?? deleteLocalBgRecord;
  const scope = (id: string, key: 'fontScope' | 'bgScope', attr: string) =>
    mkSeg(id, key, attr, [['chat', '仅聊天区'], ['global', '全局页面']], '作用范围');

  // Tab 1: Appearance
  const themes = createThemeBundleControls(cfg, commit, isDark);
  const shareRow = el(`<div class="mcb-v2-share-row">${button('v2-share-btn', '复制分享码')}${status('share')}</div>`);
  const bgPresetWrap = el(`<div id="mcb-bg-preset-wrap" class="mcb-col" hidden><label>渐变预设</label><div class="mcb-bg-grid" id="mcb-bg-grid">${BG_PRESETS.map((p) => `<button class="mcb-bg-tile" type="button" data-bg-preset="${p.id}" style="background:${p.css}"><span>${p.label}</span></button>`).join('')}</div></div>`);
  // Native picker, typed hex and preset swatches share one commit/sync path.
  const colorPair = (id: string, key: 'bgColor' | `msg${'Ai' | 'User'}Color${'' | '2'}`, save: () => void, suffix = '') => {
    const row = el(`<div class="mcb-color-${key === 'bgColor' ? 'row' : 'mini'}"><input id="${id}-picker${suffix}" type="color"><input id="${id}-hex${suffix}" type="text" maxlength="9"></div>`);
    const [picker, hex] = row.querySelectorAll('input');
    picker.oninput = () => { cfg[key] = hex.value = picker.value; save(); };
    hex.oninput = debounce(() => { const color = normalizeHex(hex.value, ''); if (color) { cfg[key] = color; save(); } }, 150);
    syncers.push(() => { picker.value = normalizeHex(cfg[key], DEFAULTS[key]); if (document.activeElement !== hex) hex.value = picker.value; });
    return row;
  };
  const swatches = (id: string, attr: string, list: typeof BG_COLOR_SWATCHES, key: 'bgColor' | 'msgAiColor' | 'msgUserColor', save: () => void) => {
    const row = el(`<div class="mcb-swatches" id="${id}"></div>`);
    for (const { hex, label } of list) {
      const item = el(`<button class="mcb-swatch" type="button" data-${attr}="${hex}" title="${label}" style="background:${hex}"></button>`);
      item.onclick = () => { cfg[key] = hex; save(); };
      if (key === 'bgColor') syncers.push(() => item.classList.toggle('mcb-swatch-on', cfg[key] === hex));
      row.append(item);
    }
    return row;
  };
  const saveColor = () => { cfg.bgMode = 'color'; commit(); };
  const bgColorWrap = el(`<div id="mcb-bg-color-wrap" class="mcb-col" hidden><label for="mcb-bg-color-hex">背景颜色</label></div>`);
  bgColorWrap.append(colorPair('mcb-bg-color', 'bgColor', saveColor), swatches('mcb-bg-swatches', 'swatch', BG_COLOR_SWATCHES, 'bgColor', saveColor));
  const bgImageWrap = el(`<div id="mcb-bg-image-wrap" class="mcb-col" hidden><label for="mcb-bg-url">图片链接（HTTPS URL）</label><input id="mcb-bg-url" type="text" placeholder="https://… 或上传本地图"><div class="mcb-file-row">${button('bg-upload-btn', '上传本地图片')}<button class="mcb-btn" id="mcb-bg-clear-local" type="button" hidden>清除本地图</button><input id="mcb-bg-file" type="file" accept="image/*" hidden></div><div class="mcb-bg-status" id="mcb-bg-status"></div></div>`);
  bgImageWrap.append(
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
    group('主题预设包', [shareRow, themes.controls]),
    note('切换前自动备份，自定义主题仅存本机。'),
    group(null, [el('<div class="mcb-bg-preview"><div class="mcb-bg-preview-media" id="mcb-bg-preview-media"></div><div class="mcb-bg-preview-scrim" id="mcb-bg-preview-scrim"></div><div class="mcb-bg-preview-card" id="mcb-bg-preview-card"></div></div>')], 'mcb-v2-card-preview'),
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
    const save = () => { if (cfg[mode] !== 'gradient') cfg[mode] = 'color'; markCustom(); };
    const second = colorPair(id, `${key}2`, () => { cfg[mode] = 'gradient'; markCustom(); }, '2');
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
    group(null, [el('<div class="mcb-msg-preview"><div class="mcb-msg-pv-bg" id="mcb-msg-pv-bg"></div><div class="mcb-msg-pv-scrim" id="mcb-msg-pv-scrim"></div><div class="mcb-msg-pv-row is-user"><div class="mcb-msg-pv-bubble" id="mcb-msg-pv-user">提问气泡</div></div><div class="mcb-msg-pv-row is-ai"><div class="mcb-msg-pv-bubble" id="mcb-msg-pv-ai">回复气泡预览</div></div></div>')], 'mcb-v2-card-preview'),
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
  const fontGrp = group('字体与阅读间距', [
    ...fonts(false), ...fonts(true),
    scope('mcb-scope-seg', 'fontScope', 'scope'),
    mkRng('mcb-fontsize-range', 'fontSize', '正文字号', v => v ? `${v}px` : '默认'),
    mkRng('mcb-lh-range', 'lineHeight', '正文行高', v => v ? v.toFixed(2) : '默认'),
    mkRng('mcb-ls-range', 'letterSpacing', '字间距', v => v ? `${v}em` : '默认'),
    mkChk('mcb-webfont-toggle', 'loadWebFont', '自动加载在线 WebFont'),
    el('<details><summary>在线字体 CSS（可选）</summary><div class="mcb-col"><textarea id="mcb-font-url" placeholder="每行一个链接"></textarea></div></details>'),
    mkReset('mcb-font-reset', '重置字体设置', THEME_GROUPS.font),
  ]);
  fontGrp.dataset.v2Anchor = 'font';
  const phyCtrls = el('<div id="mcb-phy-controls"></div>');
  phyCtrls.append(
    el(`<div class="mcb-col"><label>主题配色方案</label><div id="mcb-phy-themes">${PHYCAT_THEMES.map((t) => `<button class="mcb-phy-chip" type="button" data-phy-theme="${t.id}"><span class="mcb-phy-dot" style="background:${t.light.grad}"></span><span>${t.label}</span></button>`).join('')}</div></div>`),
    mkChk('mcb-phy-callout', 'phycatCallout', '解析 Callout'),
    mkChk('mcb-phy-mark', 'phycatMark', '加粗与高亮'),
    mkChk('mcb-phy-heading', 'phycatHeading', '标题与分割线'),
    mkChk('mcb-phy-wm', 'phycatWatermark', 'Callout 水印'),
  );
  const phyGrp = group('Phycat Markdown 风格', [
    el('<div class="mcb-phy-preview"><div class="mcb-phy-pv-h2">二级标题</div><div>支持 <span class="mcb-phy-pv-bold">强调色加粗</span>、<span class="mcb-phy-pv-mark">==荧光高亮==</span> 与 <span class="mcb-phy-pv-em">波浪斜体</span></div><div class="mcb-phy-pv-co"><b>💡 Tip 提示框</b>：&gt; [!type]，+/- 折叠</div></div>'),
    mkChk('mcb-phy-toggle', 'phycat', '启用 Phycat Markdown 风格'), phyCtrls,
    mkReset('mcb-phy-reset', '重置 Phycat 设置', THEME_GROUPS.phy),
  ]);
  phyGrp.dataset.v2Anchor = 'phycat';
  const applyPlugin = () => { saveConfig(cfg); onAppearance?.(); };
  const codeBlock = createCodeBlockControls(cfg, applyPlugin);
  const mdPreview = createMdPreviewControls(cfg, commit);
  panelOf('typography').append(
    group(null, [el('<div class="mcb-preview"><div id="mcb-preview-text">Muse 12345</div><div class="mcb-preview-code" id="mcb-preview-code">const muse = () =&gt; "0O 1lI != ===";</div></div>')], 'mcb-v2-card-preview'),
    fontGrp, phyGrp, group('文件预览 Markdown', [mdPreview.controls]), group('代码块', [codeBlock.controls]), group('基础视觉增强', [mkChk('mcb-polish-toggle', 'polish', '阅读排版与视觉增强')]),
  );

  // Tab 4 & 5: Layout & General
  const timeline = createTimelineControls(cfg, applyPlugin);
  const widthChips = el(`<div class="mcb-chips" id="mcb-width-chips">${WIDTH_PRESETS.map((w) => `<button class="mcb-chip" type="button" data-w="${w}">${w}</button>`).join('')}</div>`);
  panelOf('layout').append(
    group('聊天列宽', [mkRng('mcb-width-range', 'width', '聊天列宽度', 'px', widthChips)]),
    group('Timeline 提问目录', [mkChk('mcb-timeline-toggle', 'timeline', '显示提问目录'), timeline.controls]),
    note('至少两条提问时显示，窄屏点击展开。'),
  );
  const cssSafeNote = note('安全模式：移除 mcb-safe 并刷新以恢复 CSS。');
  cssSafeNote.classList.add('mcb-v2-safe-note'); cssSafeNote.hidden = true;
  const cssEditor = el(`<div class="mcb-col mcb-v2-css-editor"><div class="mcb-col-head"><label for="mcb-v2-custom-css">自定义 CSS</label><span class="mcb-v2-css-count" id="mcb-v2-css-count"></span></div><textarea id="mcb-v2-custom-css" maxlength="${MAX_CUSTOM_CSS}" spellcheck="false" placeholder="/* 仅作用于本机聊天页 */"></textarea><div class="mcb-v2-css-actions">${button('v2-css-apply', '应用')}${button('v2-css-clear', '清空')}</div></div>`);
  const cssText = cssEditor.querySelector<HTMLTextAreaElement>('#mcb-v2-custom-css')!, cssCount = cssEditor.querySelector<HTMLElement>('#mcb-v2-css-count')!;
  const cssSave = () => { cfg.customCss = cssText.value.slice(0, MAX_CUSTOM_CSS); commit(); };
  const countCss = () => { cssCount.textContent = `${cssText.value.length} / ${MAX_CUSTOM_CSS} 字符`; };
  const cssLive = debounce(cssSave, 180);
  cssText.oninput = () => { countCss(); if (cfg.customCssLive && cfg.customCssEnabled) cssLive(); };
  cssText.onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); cssSave(); } };
  cssEditor.querySelector<HTMLElement>('#mcb-v2-css-apply')!.onclick = cssSave;
  cssEditor.querySelector<HTMLElement>('#mcb-v2-css-clear')!.onclick = () => { cssText.value = ''; cfg.customCss = ''; commit(); };
  let cssBound: string | null = null;
  syncers.push(() => {
    if (cfg.customCss !== cssBound) { if (cssText.value !== cfg.customCss) cssText.value = cfg.customCss; cssBound = cfg.customCss; }
    countCss();
    cssSafeNote.hidden = !doc.hasAttribute('data-mcb-safe-mode');
  });

  panelOf('general').append(
    group('入口与打开方式', [
      mkSeg('mcb-v2-entry-seg', 'entryMode', 'entry', [['native', '仅原生设置'], ['topbar', '右上胶囊'], ['floating', '左下悬浮']], '额外快捷入口', () => { saveConfig(cfg); syncAll(); triggerCtrl.update(); }),
      mkChk('mcb-v2-default-peek', 'settingsPeek', '默认贴边预览', (on) => { saveConfig(cfg); if (!embedded) setPeek(on); }),
    ]),
    note('窄屏点顶栏或侧边图标、单栏「美化设置」打开抽屉。'),
    group('快捷键速查', [el(`<div class="mcb-v2-kbd-grid">${[['设置', ','], ['聊天宽度', 'W'], ['提问目录', 'T'], ['外观主题', 'B'], ['气泡材质', 'M'], ['字体 / Phycat', 'F / P']].map(([l, k]) => `<div class="mcb-v2-kbd-item"><span>${l}</span><span><kbd>Alt</kbd>+<kbd>${k}</kbd></span></div>`).join('')}</div>`)]),
    group('配置备份与分享', [
      el(`<div class="mcb-v2-io-actions">${button('v2-export-btn', '复制配置 JSON')}${button('v2-share-code-btn', '复制分享码')}</div>`),
      el('<div class="mcb-row"><label for="mcb-v2-share-css">分享码附带自定义 CSS</label><input id="mcb-v2-share-css" type="checkbox"></div>'),
      el(`<div class="mcb-v2-btn-row">${button('v2-import-toggle', '导入配置或分享码')}</div>`),
      el(`<div class="mcb-v2-io-box" id="mcb-v2-import-box" hidden><textarea id="mcb-v2-import-text" placeholder="粘贴分享码（MUSE1:...）或配置 JSON"></textarea>${button('v2-import-apply', '应用导入')}</div>`),
      el(status('io')),
    ]),
    group('高级自定义', [
      mkChk('mcb-v2-css-enable', 'customCssEnabled', '启用自定义 CSS', cssSave),
      cssEditor,
      mkChk('mcb-v2-css-live', 'customCssLive', '实时应用', on => on ? cssSave() : commit()),
      cssSafeNote,
      note('关闭保留代码，安全模式禁用。'),
    ]),
    group('维护与诊断', [el(`<div class="mcb-v2-btn-row">${button('diag', '复制诊断信息')}${button('reset', '全部恢复默认')}</div>`)]),
  );

  choices(settingsEl, 'w', 'width', 'mcb-chip-on', v => { cfg.width = Number(v); });
  choices(settingsEl, 'bg-preset', 'bgPreset', 'mcb-tile-on', v => { cfg.bgMode = 'preset'; cfg.bgPreset = v; });
  choices(settingsEl, 'msg-preset', 'msgPreset', 'mcb-msg-on', v => applyMaterialOverlay(cfg, v as MaterialId));
  choices(settingsEl, 'phy-theme', 'phycatTheme', 'mcb-phy-on', v => { cfg.phycat = true; cfg.phycatTheme = v as MuseConfig['phycatTheme']; });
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

  const fontUrl = q<HTMLTextAreaElement>('#mcb-font-url');
  fontUrl.oninput = debounce(() => { cfg.customFontUrl = fontUrl.value; commit(); }, 300);
  q('#mcb-v2-bubble-theme-reset').onclick = () => { const b = cfg.activeThemeId ? getThemeBundleOrCustom(cfg.activeThemeId) : undefined; if (b) { applyThemeEntry(cfg, b, resolveEffectiveTone(cfg.themeMode, isDark()), false); commit(); } };
  const syncAll = () => {
    sync();
    const dark = isDark(), tone = resolveEffectiveTone(cfg.themeMode, dark), sampled = runtime?.getSampledBgRgb() ?? null;
    root!.classList.toggle('mcb-dark', dark);
    themes.sync(); timeline.sync(); codeBlock.sync(); mdPreview.sync();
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
    const t = resolveMessageStyleTokens(cfg, dark, sampled);
    const scrim = cfg.bgMode === 'off' ? 'transparent' : resolveScrimColor(cfg, dark);
    const { src: imgSrc, previewCss: bgCss } = resolveBgView(cfg, dark, sampled, runtime?.getLocalBgUrl());
    paint('#mcb-bg-preview-media', { filter: cfg.bgBlur > 0 ? `blur(${Math.min(10, cfg.bgBlur * 0.5)}px)` : '', background: bgCss });
    q('#mcb-bg-preview-scrim').style.backgroundColor = scrim;
    const pvCard = q('#mcb-bg-preview-card'), pvGlass = cfg.bgMode !== 'off' && cfg.bgGlass && !t.aiTransparent;
    pvCard.textContent = cfg.bgMode === 'off' ? '原生背景' : cfg.bgMode === 'preset' ? `渐变：${getBgPreset(cfg.bgPreset).label}` : cfg.bgMode === 'color' ? `纯色：${bgCss}` : imgSrc ? '壁纸预览' : '请添加图片';
    Object.assign(pvCard.style, { backgroundColor: pvGlass ? 'var(--mcb-ai-bg)' : 'transparent', color: cfg.bgMode === 'off' ? '' : ((pvGlass ? t.aiSurfaceDark : t.bgDark) ? '#f3f4f6' : '#111827') });
    paint('#mcb-msg-pv-bg', { filter: cfg.bgBlur > 0 ? `blur(${Math.min(8, cfg.bgBlur * 0.4)}px)` : '', background: bgCss || (dark ? 'linear-gradient(135deg,#111520,#191e2e)' : 'linear-gradient(135deg,#eef2ff,#f8fafc)') });
    q('#mcb-msg-pv-scrim').style.backgroundColor = scrim;
    for (const role of ['ai', 'user'] as const) {
      const on = t[`${role}On`];
      paint(`#mcb-msg-pv-${role}`, {
        background: on ? t[`${role}Bg`] : role === 'ai' ? 'var(--mcb-panel)' : 'var(--mcb-input-bg)',
        border: `1px solid ${on ? t[`${role}Border`] : 'var(--mcb-border)'}`, borderRadius: `${Math.min(18, t.radiusPx)}px`,
        color: on && t[`${role}Fg`] || 'var(--mcb-fg)',
      });
    }
    fontUrl.value = cfg.customFontUrl || '';
    paint('#mcb-preview-text', { fontFamily: resolveBodyFont(cfg) || '', fontSize: cfg.fontSize >= 13 ? `${cfg.fontSize}px` : '14px', lineHeight: cfg.lineHeight >= 1.4 ? String(cfg.lineHeight) : '1.6', letterSpacing: cfg.letterSpacing > 0 ? `${cfg.letterSpacing}em` : 'normal' });
    q('#mcb-preview-code').style.fontFamily = resolveMonoFont(cfg) || 'ui-monospace, monospace';
    phyCtrls.hidden = !cfg.phycat;
  };

  // Navigation, Dual-host, IO & Shortcuts
  let activeTab: SettingsTabId = 'appearance', embedded = false;
  const contentEl = q('#mcb-v2-content'), subtitleEl = q('#mcb-v2-subtitle'), peekBtn = q<HTMLButtonElement>('#mcb-v2-peek-btn');
  const ioMsgEl = q('#mcb-v2-io-msg'), importBoxEl = q('#mcb-v2-import-box'), importTextEl = q<HTMLTextAreaElement>('#mcb-v2-import-text');
  let lastFocus: HTMLElement | null = null;
  const updateSheet = () => {
    const standalone = !embedded && !settingsEl.hidden, peek = !embedded && root!.classList.contains('mcb-v2-peek');
    const modal = standalone && !peek;
    doc.classList.toggle('mcb-sheet-lock', modal);
    for (const [attr, value] of [['role', standalone && 'dialog'], ['aria-label', standalone && '美化设置'], ['aria-modal', modal && 'true']] as const)
      if (value) settingsEl.setAttribute(attr, value); else settingsEl.removeAttribute(attr);
    peekBtn.querySelector('span')!.textContent = peek ? '居中窗口' : '贴边预览';
    peekBtn.setAttribute('aria-pressed', String(peek));
  };
  const setPeek = (peek: boolean) => { root!.classList.toggle('mcb-v2-peek', peek); updateSheet(); };
  const dock = (host: HTMLElement) => {
    embedded = host !== root; settingsEl.classList.toggle('mcb-v2-embedded', embedded);
    root!.classList.remove('mcb-v2-scrubbing');
    if (settingsEl.parentElement !== host) host.appendChild(settingsEl);
  };
  const switchTab = (raw: string, anchor?: 'font' | 'phycat') => {
    activeTab = mapLegacyTab(raw);
    subtitleEl.textContent = (TABS.find((t) => t[0] === activeTab) || TABS[0])[2];
    for (const b of tabs) selectButton(b, b.dataset.v2Tab === activeTab, 'is-active', 'aria-selected');
    for (const p of panels) p.hidden = p.dataset.v2Panel !== activeTab;
    contentEl.scrollTop = 0;
    if (anchor) panelOf(activeTab).querySelector<HTMLElement>(`[data-v2-anchor="${anchor}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    syncAll();
  };

  const triggerCtrl = new EntryTriggerController({ root, getMode: () => cfg.entryMode, onToggle: () => embedded ? open() : toggle() });
  const nativeHost = new NativeSettingsHost({
    onSelectBeautify: embed => { dock(embed); backdrop.hidden = true; settingsEl.hidden = false; syncAll(); updateSheet(); triggerCtrl.setOpenState(true); },
    onDeselectBeautify: () => { if (embedded) { dock(root!); lastFocus = null; close(); } },
    onOpenStandalone: () => openStandalone(),
  });
  const closeBtn = q('#mcb-v2-close');
  const openStandalone = (tab?: string, anchor?: 'font' | 'phycat', forcePeek?: boolean) => {
    if (settingsEl.hidden) lastFocus = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : root!.querySelector('.mcb-trigger:not([hidden])');
    dock(root!); settingsEl.hidden = backdrop.hidden = false; setPeek(forcePeek ?? !!cfg.settingsPeek);
    if (tab) switchTab(tab, anchor); else syncAll(); triggerCtrl.setOpenState(true);
    focus(closeBtn);
  };
  const open = (tab?: string, anchor?: 'font' | 'phycat') => { if (nativeHost.sync() && nativeHost.isDialogOpen()) { nativeHost.activateBeautify(); if (tab) switchTab(tab, anchor); return; } openStandalone(tab, anchor); };
  const close = () => {
    if (embedded) { nativeHost.closeNativeDialog(); return; }
    settingsEl.hidden = true; backdrop.hidden = true; updateSheet(); root!.classList.remove('mcb-v2-scrubbing');
    triggerCtrl.setOpenState(false);
    if (lastFocus?.isConnected && !lastFocus.hidden) focus(lastFocus);
    lastFocus = null;
  };
  const toggle = (tab?: string) => { if (settingsEl.hidden) open(tab); else if (!tab || mapLegacyTab(tab) === activeTab) close(); else if (embedded) switchTab(tab); else open(tab); };

  for (const b of tabs) b.onclick = () => switchTab(b.dataset.v2Tab!);
  peekBtn.onclick = () => {
    if (embedded) { const top = contentEl.scrollTop; nativeHost.closeNativeDialog(); openStandalone(undefined, undefined, true); contentEl.scrollTop = top; focus(peekBtn); }
    else setPeek(!root!.classList.contains('mcb-v2-peek'));
  };
  closeBtn.onclick = backdrop.onclick = close;
  settingsEl.onpointerdown = (e) => { if (!embedded && e.target instanceof HTMLInputElement && e.target.type === 'range') root!.classList.add('mcb-v2-scrubbing'); };
  for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, () => root!.classList.remove('mcb-v2-scrubbing'), { passive: true });

  const setMsg = (el: HTMLElement, msg: string, st: 'ok' | 'err' | '' = '') => { el.textContent = msg; el.classList.toggle('is-ok', st === 'ok'); el.classList.toggle('is-err', st === 'err'); };
  const showIo = (msg: string, st: 'ok' | 'err' | '' = '') => setMsg(ioMsgEl, msg, st);
  const copy = async (target: HTMLElement, share = true) => {
    const includeCss = q<HTMLInputElement>('#mcb-v2-share-css').checked && !!cfg.customCss.trim();
    let text: string;
    try { text = share ? await encodeThemeShareCode(cfg, { includeCss }) : exportConfigToJson(cfg); }
    catch (err) { setMsg(target, err instanceof Error ? err.message : '导出失败', 'err'); return; }
    try {
      await navigator.clipboard.writeText(text);
      setMsg(target, share ? `分享码已复制（${includeCss ? '含' : '不含'}自定义 CSS）` : '配置 JSON 已复制 ✓', 'ok');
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
    const count = Object.keys(res.patch).length, src = res.via === 'share' ? '分享码' : '配置 JSON';
    if (res.includesCss) res.patch.customCssEnabled = res.patch.customCssLive = false;
    themes.backup(`导入${src}前`, res.includesCss);
    // 分享码只编码与 DEFAULTS 的差量，应用前需先还原视觉键并清除本机壁纸/主题绑定，避免旧主题残留。
    if (res.via === 'share') {
      const dst = cfg as unknown as Record<keyof MuseConfig, unknown>;
      for (const k of SHARE_KEYS) dst[k] = DEFAULTS[k];
      cfg.bgHasLocal = false; cfg.bgLocalMeta = ''; cfg.activeThemeId = '';
    }
    Object.assign(cfg, res.patch);
    refreshConfig();
    const summary = count ? `已从${src}导入 ${count} 项配置` : '已从分享码还原默认外观';
    showIo(`${summary}${res.includesCss ? '；自定义 CSS 默认关闭，请检查后在高级自定义开启' : ''}`, 'ok');
  };
  q('#mcb-diag').onclick = async (e) => {
    const btn = e.currentTarget as HTMLButtonElement, txt = JSON.stringify(runtime?.getDiagnostics() ?? { version, cfg }, null, 2);
    console.log('[Muse 美化] 诊断信息\n', txt);
    try { await navigator.clipboard.writeText(txt); btn.textContent = '已复制 ✓'; } catch { btn.textContent = '见控制台'; }
    setTimeout(() => { btn.textContent = '复制诊断信息'; }, 1600);
  };
  q('#mcb-reset').onclick = async () => {
    await clearImage();
    cssBound = null; Object.assign(cfg, DEFAULTS); refreshConfig();
  };

  document.addEventListener('focusin', e => { if (settingsEl.isConnected && settingsEl.hasAttribute('aria-modal') && !settingsEl.contains(e.target as Node)) focus(closeBtn); }, true);
  document.addEventListener('keydown', (e) => {
    if (!settingsEl.isConnected) return;
    if (e.key === 'Tab' && settingsEl.hasAttribute('aria-modal')) return trapTab(e, settingsEl);
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === 'Escape' && !embedded && !settingsEl.hidden) { stop(); close(); return; }
    if (!e.altKey || e.metaKey || e.ctrlKey) return;
    if ((e.code === 'Comma' || e.key === ',') && !e.shiftKey && !e.isComposing) { stop(); if (!e.repeat) toggle(); }
    else if (e.code === 'KeyW') { e.preventDefault(); if (runtime) runtime.cycleWidth(); else { cfg.width = WIDTH_PRESETS.find((w) => w > cfg.width + 10) ?? WIDTH_PRESETS[0]; commit(); } syncAll(); }
    else if (e.code === 'KeyT') { e.preventDefault(); cfg.timeline = !cfg.timeline; applyPlugin(); syncAll(); }
    else if (e.code === 'KeyB' || e.code === 'KeyM') { stop(); toggle(e.code === 'KeyB' ? 'appearance' : 'bubbles'); }
    else if (e.code === 'KeyF' || e.code === 'KeyP') { stop(); if (!settingsEl.hidden && activeTab === 'typography') close(); else open('typography', e.code === 'KeyF' ? 'font' : 'phycat'); }
  }, true);

  let syncRaf = 0;
  const syncHost = () => { syncRaf = 0; nativeHost.sync(); triggerCtrl.update(); };
  const schedHost = () => { syncRaf ||= requestAnimationFrame(syncHost); };
  const onViewportChange = () => { triggerCtrl.invalidate(); schedHost(); };
  const ignore = `${OWN},[data-mcb-gen],[role="log"],${ROW}`;
  new MutationObserver(ms => {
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
  }).observe(doc, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-hidden', 'data-state', 'open', 'style'] });
  window.addEventListener('resize', onViewportChange, { passive: true });
  document.addEventListener('fullscreenchange', onViewportChange);
  syncHost(); syncAll();
  return {
    open, close, toggle, switchTab, setPeek, sync: syncAll,
    refreshHost: () => { syncHost(); syncAll(); },
    getActiveTab: () => activeTab, getTriggerTarget: () => triggerCtrl.getActiveTarget(),
    isEmbeddedInNative: () => embedded && nativeHost.isBeautifyActive(),
  };
}
