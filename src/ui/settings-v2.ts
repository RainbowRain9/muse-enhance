import { version as APP_VERSION } from '../../package.json';
import { DEFAULTS, MAX_CUSTOM_CSS, MAX_WIDTH, MIN_WIDTH, WIDTH_PRESETS } from '../config/defaults';
import { BG_COLOR_SWATCHES, BG_PRESETS, FONT_PRESETS, MONO_PRESETS, MSG_AI_SWATCHES, MSG_USER_SWATCHES, PHYCAT_THEMES } from '../config/presets';
import { SURFACE_MATERIALS, applyBuiltInTheme, applyMaterialOverlay, getBuiltInTheme, pushThemeBackup, resolveEffectiveTone, resolveThemePatch, themePaletteMatches, type MaterialId } from '../config/theme-bundles';
import { exportConfigToJson } from '../core/config-io';
import { encodeThemeShareCode, parseConfigInput, SHARE_KEYS } from '../core/share-code';
import { deleteLocalBgRecord, loadConfig, saveConfig } from '../core/storage';
import { clamp, debounce, normalizeHex } from '../core/utils';
import { createCodeBlockControls } from '../features/code-block/settings';
import { createTimelineControls } from '../features/timeline/settings';
import type { RuntimeHandle } from '../runtime';
import { getActiveOverlay, getEffectiveBgContext, resolveBodyFont, resolveMessageStyleTokens, resolveMonoFont, resolveScrimColor, setActiveOverlay } from '../runtime/tokens';
import settingsV2Css from '../styles/settings-v2.css?inline';
import type { MuseConfig, SettingsTabId } from '../types/config';
import { EntryTriggerController, normalizeEntryMode } from './entry-trigger';
import { NativeSettingsHost } from './native-settings-host';
import { createThemeBundleControls } from './theme-bundles';

const ico = (d: string, w = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const TABS: readonly [SettingsTabId, string, string, string][] = [
  ['appearance', '外观主题', '整套主题预设、背景画布与阅读遮罩氛围', '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.84-.44-1.13a1.64 1.64 0 0 1 1.23-2.79h2c3.05 0 5.56-2.5 5.56-5.55C21.97 6.01 17.46 2 12 2z"/>'],
  ['bubbles', '气泡材质', 'AI 回复与提问气泡的配色、渐变与液态毛玻璃质感', '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83ZM22 17.65l-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65m20-5-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>'],
  ['typography', '排版阅读', '字体与间距、Phycat Markdown 风格、代码块与行号', '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" x2="15" y1="20" y2="20"/><line x1="12" x2="12" y1="4" y2="20"/>'],
  ['layout', '布局导航', '聊天列宽、提问目录的位置与展开方式', '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18m5-12h4m-4 5h4"/>'],
  ['general', '通用与数据', '入口偏好、快捷键速查、配置备份与诊断', '<path d="M21 4h-7m-4 0H3m18 8h-9m-4 0H3m18 8h-5m-4 0H3M14 2v4M8 10v4m8 4v4"/>'],
];

export const mapLegacyTab = (raw?: string): SettingsTabId =>
  raw === 'msg' || raw === 'bubbles' ? 'bubbles'
  : raw === 'font' || raw === 'phycat' || raw === 'typography' ? 'typography'
  : raw === 'layout' || raw === 'general' ? raw : 'appearance';

const el = (html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };
const note = (text: string) => { const d = document.createElement('div'); d.className = 'mcb-v2-subnote'; d.textContent = text; return d; };
const group = (title: string | null, nodes: Element[], extra = ''): HTMLElement => {
  const g = document.createElement('section'); g.className = 'mcb-v2-group';
  if (title) { const l = document.createElement('div'); l.className = 'mcb-v2-group-title'; l.textContent = title; g.appendChild(l); }
  const c = document.createElement('div'); c.className = `mcb-v2-card${extra ? ` ${extra}` : ''}`; c.append(...nodes); g.appendChild(c);
  return g;
};
const hOpts = (list: readonly { id: string; label: string }[]) => list.map((p) => `<option value="${p.id}">${p.label}</option>`).join('');
const hSwatches = (id: string, attr: string, list: readonly { hex: string; label: string }[]) =>
  `<div class="mcb-swatches" id="${id}">${list.map((s) => `<button class="mcb-swatch" type="button" data-${attr}="${s.hex}" title="${s.label}" style="background:${s.hex}"></button>`).join('')}</div>`;
const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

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
  let root = document.getElementById('mcb-root');
  if (!root) { if (!document.body) return null; root = document.createElement('div'); root.id = 'mcb-root'; document.body.appendChild(root); }
  if (root.classList.contains('mcb-v2')) return null;
  root.classList.add('mcb-v2');
  root.classList.toggle('mcb-dark', document.documentElement.classList.contains('mcb-dark'));

  let settingsEl = document.getElementById('mcb-settings');
  if (!settingsEl) { settingsEl = document.createElement('div'); settingsEl.id = 'mcb-settings'; settingsEl.hidden = true; root.appendChild(settingsEl); }
  if (!document.getElementById('mcb-v2-style')) {
    const s = document.createElement('style'); s.id = 'mcb-v2-style'; s.textContent = settingsV2Css;
    (document.head || document.documentElement).appendChild(s);
  }
  const backdrop = document.createElement('div'); backdrop.id = 'mcb-backdrop'; backdrop.hidden = true;
  root.insertBefore(backdrop, settingsEl);

  settingsEl.innerHTML = `
    <div class="mcb-v2-header">
      <div class="mcb-v2-header-left"><h3>美化设置</h3><span class="mcb-v2-ver">v${version}</span></div>
      <div class="mcb-v2-header-actions">
        <button class="mcb-v2-peek-btn" id="mcb-v2-peek-btn" type="button" title="弹到右侧贴边实时预览">${ico('<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/>')}<span>贴边预览</span></button>
        <button class="mcb-v2-close-btn" id="mcb-v2-close" type="button" aria-label="关闭设置">${ico('<path d="M18 6 6 18M6 6l12 12"/>', 2)}</button>
      </div>
    </div>
    <div class="mcb-v2-top-tabs-wrap">
      <div class="mcb-v2-top-tabs" role="tablist" aria-label="美化设置分栏">${TABS.map(([id, l, , d], i) => `<button class="mcb-v2-tab-btn${i ? '' : ' is-active'}" type="button" role="tab" data-v2-tab="${id}" aria-selected="${!i}" title="${l}">${ico(d)}<span>${l}</span></button>`).join('')}</div>
      <div class="mcb-v2-tab-sub" id="mcb-v2-subtitle">${TABS[0][2]}</div>
    </div>
    <div class="mcb-v2-content" id="mcb-v2-content">${TABS.map(([id], i) => `<div class="mcb-v2-panel" data-v2-panel="${id}"${i ? ' hidden' : ''}></div>`).join('')}</div>`;

  const q = <T extends Element = HTMLElement>(s: string) => settingsEl!.querySelector<T>(s)!;
  const qa = <T extends Element = HTMLElement>(s: string) => [...settingsEl!.querySelectorAll<T>(s)];
  const panelOf = (id: SettingsTabId) => q(`[data-v2-panel="${id}"]`);
  const isDark = () => document.documentElement.classList.contains('mcb-dark');
  const syncers: (() => void)[] = [];
  const cfgRec = cfg as unknown as Record<string, unknown>;
  const commit = () => { saveConfig(cfg); if (applyAppearance) applyAppearance(); else onAppearance?.(); syncAll(); };
  const markCustom = () => { if (cfg.msgPreset !== 'custom') cfg.msgPreset = 'custom'; };

  // Declarative control factories (markup + binding + sync in one declaration)
  const mkChk = (id: string, key: keyof MuseConfig, label: string, onSet?: (v: boolean) => void) => {
    const row = el(`<div class="mcb-row"><label for="${id}">${label}</label><input id="${id}" type="checkbox"></div>`);
    const inp = row.querySelector('input')!;
    inp.addEventListener('change', () => { cfgRec[key] = inp.checked; if (onSet) onSet(inp.checked); else commit(); });
    syncers.push(() => { inp.checked = Boolean(cfg[key]); });
    return row;
  };
  const mkRng = (id: string, valId: string, label: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void, fmt: (v: number) => string, extra?: Element) => {
    const col = el(`<div class="mcb-col"><div class="mcb-col-head"><span>${label}</span><span class="mcb-badge" id="${valId}"></span></div><input id="${id}" type="range" min="${min}" max="${max}" step="${step}"></div>`);
    if (extra) col.appendChild(extra);
    const r = col.querySelector('input')!, b = col.querySelector(`#${valId}`)!;
    r.addEventListener('input', () => { set(Number(r.value)); commit(); });
    syncers.push(() => { const v = get(); r.value = String(v); b.textContent = fmt(v); });
    return col;
  };
  const mkSeg = (id: string, attr: string, items: [string, string][], get: () => string, set: (v: string) => void, label?: string, grid4 = false, onCommit = commit) => {
    const seg = el(`<div class="mcb-seg${grid4 ? ' mcb-seg-4' : ''}" id="${id}">${items.map(([v, l]) => `<button type="button" data-${attr}="${v}">${l}</button>`).join('')}</div>`);
    const k = attr.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const btns = [...seg.querySelectorAll<HTMLButtonElement>('button')];
    btns.forEach((b) => b.addEventListener('click', () => { set(b.dataset[k] || ''); onCommit(); }));
    syncers.push(() => { const cur = get(); btns.forEach((b) => { const on = b.dataset[k] === cur; b.classList.toggle('mcb-seg-on', on); b.setAttribute('aria-pressed', String(on)); }); });
    if (!label) { const wrap = document.createElement('div'); wrap.className = 'mcb-col'; wrap.appendChild(seg); return wrap; }
    const row = el(`<div class="mcb-row"><span>${label}</span></div>`); row.appendChild(seg); return row;
  };
  const mkReset = (id: string, label: string, keys: (keyof MuseConfig)[], pre?: () => Promise<void>) => {
    const row = el(`<div class="mcb-row"><button class="mcb-btn" id="${id}" type="button" style="width:100%;">${label}</button></div>`);
    row.firstElementChild!.addEventListener('click', async () => { if (pre) await pre(); for (const k of keys) cfgRec[k] = DEFAULTS[k]; commit(); });
    return row;
  };

  // Tab 1: Appearance
  const themes = createThemeBundleControls(cfg, commit, isDark);
  const shareRow = el('<div class="mcb-v2-share-row"><button class="mcb-btn" id="mcb-v2-share-btn" type="button">复制分享码</button><span class="mcb-v2-io-msg" id="mcb-v2-share-msg" role="status" aria-live="polite"></span></div>');
  const bgPresetWrap = el(`<div id="mcb-bg-preset-wrap" class="mcb-col" hidden><label>精选渐变预设</label><div class="mcb-bg-grid" id="mcb-bg-grid">${BG_PRESETS.map((p) => `<button class="mcb-bg-tile" type="button" data-bg-preset="${p.id}" style="background:${p.css}"><span>${p.label}</span></button>`).join('')}</div></div>`);
  const bgColorWrap = el(`<div id="mcb-bg-color-wrap" class="mcb-col" hidden><label for="mcb-bg-color-hex">自定义背景颜色</label><div class="mcb-color-row"><input id="mcb-bg-color-picker" type="color"><input id="mcb-bg-color-hex" type="text" maxlength="9"></div>${hSwatches('mcb-bg-swatches', 'swatch', BG_COLOR_SWATCHES)}</div>`);
  const bgImageWrap = el('<div id="mcb-bg-image-wrap" class="mcb-col" hidden><label for="mcb-bg-url">图片链接（HTTPS URL）</label><input id="mcb-bg-url" type="text" placeholder="粘贴图片直链 https://... 或下方本地上传"><div class="mcb-file-row"><button class="mcb-btn" id="mcb-bg-upload-btn" type="button">上传本地图片</button><button class="mcb-btn" id="mcb-bg-clear-local" type="button" hidden>清除本地图</button><input id="mcb-bg-file" type="file" accept="image/*" hidden></div><div class="mcb-bg-status" id="mcb-bg-status"></div></div>');
  bgImageWrap.append(
    mkSeg('mcb-bg-fit-seg', 'fit', [['cover', '铺满'], ['contain', '完整'], ['tile', '平铺']], () => cfg.bgFit, (v) => { cfg.bgFit = v as MuseConfig['bgFit']; }, '填充方式'),
    mkSeg('mcb-bg-pos-seg', 'pos', [['top', '顶部'], ['center', '居中'], ['bottom', '底部']], () => cfg.bgPos, (v) => { cfg.bgPos = v as MuseConfig['bgPos']; }, '图片对齐'),
  );
  const bgCtrls = document.createElement('div'); bgCtrls.id = 'mcb-bg-controls'; bgCtrls.hidden = true;
  const gotoMsg = el('<button class="mcb-link-btn" id="mcb-goto-msg" type="button">自定义消息框颜色、透明度与毛玻璃质感 →</button>');
  gotoMsg.addEventListener('click', () => switchTab('bubbles'));
  bgCtrls.append(
    mkSeg('mcb-bg-scope-seg', 'bg-scope', [['chat', '仅聊天区'], ['global', '全局页面']], () => cfg.bgScope, (v) => { cfg.bgScope = v as MuseConfig['bgScope']; }, '作用范围'),
    mkRng('mcb-bg-overlay-range', 'mcb-bg-overlay-val', '阅读遮罩浓度', 0, 90, 5, () => getActiveOverlay(cfg), (v) => setActiveOverlay(cfg, v), (v) => `${v}%`),
    mkSeg('mcb-bg-tone-seg', 'tone', [['auto', '自动'], ['light', '柔白'], ['dark', '暗幕']], () => cfg.bgOverlayTone, (v) => { cfg.bgOverlayTone = v as MuseConfig['bgOverlayTone']; }, '遮罩色调'),
    mkRng('mcb-bg-blur-range', 'mcb-bg-blur-val', '背景模糊', 0, 24, 1, () => clamp(cfg.bgBlur, 0, 24), (v) => { cfg.bgBlur = clamp(v, 0, 24); }, (v) => `${v}px`),
    mkChk('mcb-bg-glass-toggle', 'bgGlass', '消息与输入区毛玻璃卡片'), gotoMsg,
  );
  panelOf('appearance').append(
    group('主题预设包', [shareRow, themes.controls]),
    note('每套主题均内置浅/深双模并可跟随系统自动切换；切换前自动备份，自定义主题仅保存在本机。'),
    group(null, [el('<div class="mcb-bg-preview"><div class="mcb-bg-preview-media" id="mcb-bg-preview-media"></div><div class="mcb-bg-preview-scrim" id="mcb-bg-preview-scrim"></div><div class="mcb-bg-preview-card" id="mcb-bg-preview-card"></div></div>')], 'mcb-v2-card-preview'),
    group('背景画布', [mkSeg('mcb-bg-mode-seg', 'bg-mode', [['off', '关闭'], ['preset', '渐变'], ['color', '纯色'], ['image', '图片']], () => cfg.bgMode, (v) => { cfg.bgMode = v as MuseConfig['bgMode']; }, undefined, true), bgPresetWrap, bgColorWrap, bgImageWrap]),
    group('遮罩与氛围', [bgCtrls]),
    group(null, [mkReset('mcb-bg-reset', '重置背景设置', ['bgMode', 'bgPreset', 'bgColor', 'bgImageUrl', 'bgHasLocal', 'bgLocalMeta', 'bgScope', 'bgOverlay', 'bgToneOverlay', 'bgOverlayTone', 'bgBlur', 'bgFit', 'bgPos', 'bgGlass'], async () => { await (runtime ? runtime.clearLocalBg() : deleteLocalBgRecord()); })]),
    note('本地壁纸存于浏览器 IndexedDB；点右上角「贴边预览」可收起原版弹窗并在右侧边看聊天区边精调。'),
  );

  // Tab 2: Bubbles
  const bubbleBanner = el('<div class="mcb-v2-theme-banner" id="mcb-v2-bubble-theme-banner" hidden><span id="mcb-v2-bubble-theme-text"></span><button type="button" class="mcb-v2-theme-banner-btn" id="mcb-v2-bubble-theme-reset" hidden>还原主题默认质感</button></div>');
  const buildMsgSec = (p: 'ai' | 'user', modes: [string, string][], swatches: readonly { hex: string; label: string }[], opLbl: string, minOp: number, kMode: 'msgAiMode' | 'msgUserMode', k1: 'msgAiColor' | 'msgUserColor', k2: 'msgAiColor2' | 'msgUserColor2', kOp: 'msgAiOpacity' | 'msgUserOpacity', d1: string, d2: string, hideOp: string) => {
    const sec = document.createElement('div'); sec.className = 'mcb-msg-sec';
    const segWrap = mkSeg(`mcb-msg-${p}-mode`, `${p}-mode`, modes, () => cfg[kMode], (v) => { (cfgRec[kMode] = v); markCustom(); }, undefined, true);
    const colWrap = el(`<div id="mcb-msg-${p}-color-wrap" class="mcb-col" hidden><div class="mcb-color-pair"><div class="mcb-color-mini"><input id="mcb-msg-${p}-picker" type="color"><input id="mcb-msg-${p}-hex" type="text" maxlength="9"></div><div class="mcb-color-mini" id="mcb-msg-${p}-color2-wrap" hidden><input id="mcb-msg-${p}-picker2" type="color"><input id="mcb-msg-${p}-hex2" type="text" maxlength="9"></div></div>${hSwatches(`mcb-msg-${p}-swatches`, `${p}-swatch`, swatches)}</div>`);
    const opWrap = document.createElement('div'); opWrap.id = `mcb-msg-${p}-op-wrap`;
    opWrap.appendChild(mkRng(`mcb-msg-${p}-op`, `mcb-msg-${p}-op-val`, opLbl, minOp, 100, 2, () => clamp(cfg[kOp], minOp, 100), (v) => { cfg[kOp] = clamp(v, minOp, 100); markCustom(); }, (v) => `${v}%`));
    sec.append(segWrap.firstElementChild!, colWrap, opWrap);
    const p1 = colWrap.querySelector<HTMLInputElement>(`#mcb-msg-${p}-picker`)!, h1 = colWrap.querySelector<HTMLInputElement>(`#mcb-msg-${p}-hex`)!;
    const p2 = colWrap.querySelector<HTMLInputElement>(`#mcb-msg-${p}-picker2`)!, h2 = colWrap.querySelector<HTMLInputElement>(`#mcb-msg-${p}-hex2`)!;
    const c2Wrap = colWrap.querySelector<HTMLElement>(`#mcb-msg-${p}-color2-wrap`)!;
    const setC1 = (val: string) => { cfg[k1] = val; if (cfg[kMode] !== 'gradient') cfgRec[kMode] = 'color'; markCustom(); commit(); };
    const setC2 = (val: string) => { cfg[k2] = val; cfgRec[kMode] = 'gradient'; markCustom(); commit(); };
    p1.addEventListener('input', () => { h1.value = p1.value; setC1(p1.value); });
    h1.addEventListener('input', debounce(() => { if (HEX_RE.test(h1.value.trim())) setC1(normalizeHex(h1.value, d1)); }, 150));
    p2.addEventListener('input', () => { h2.value = p2.value; setC2(p2.value); });
    h2.addEventListener('input', debounce(() => { if (HEX_RE.test(h2.value.trim())) setC2(normalizeHex(h2.value, d2)); }, 150));
    colWrap.querySelectorAll<HTMLButtonElement>('.mcb-swatch').forEach((s) => s.addEventListener('click', () => setC1(s.dataset[`${p}Swatch`] || d1)));
    syncers.push(() => {
      const m = cfg[kMode], n1 = normalizeHex(cfg[k1], d1), n2 = normalizeHex(cfg[k2], d2);
      colWrap.hidden = m !== 'color' && m !== 'gradient'; c2Wrap.hidden = m !== 'gradient'; opWrap.hidden = m === hideOp;
      p1.value = n1; p2.value = n2; if (document.activeElement !== h1) h1.value = n1; if (document.activeElement !== h2) h2.value = n2;
    });
    return sec;
  };
  const matBox = document.createElement('div'); matBox.className = 'mcb-msg-sec';
  matBox.append(
    mkRng('mcb-msg-blur', 'mcb-msg-blur-val', '毛玻璃模糊度', 0, 32, 1, () => clamp(cfg.msgBlur, 0, 32), (v) => { cfg.msgBlur = clamp(v, 0, 32); markCustom(); }, (v) => `${v}px`),
    mkRng('mcb-msg-sat', 'mcb-msg-sat-val', '背景透色饱和度', 100, 200, 5, () => clamp(cfg.msgSaturate, 100, 200), (v) => { cfg.msgSaturate = clamp(v, 100, 200); markCustom(); }, (v) => `${v}%`),
    mkRng('mcb-msg-rad', 'mcb-msg-rad-val', '消息框圆角', 6, 26, 1, () => clamp(cfg.msgRadius, 6, 26), (v) => { cfg.msgRadius = clamp(v, 6, 26); markCustom(); }, (v) => `${v}px`),
    mkSeg('mcb-msg-border-seg', 'border', [['none', '无'], ['subtle', '细边'], ['luminous', '高光']], () => cfg.msgBorder, (v) => { cfg.msgBorder = v as MuseConfig['msgBorder']; markCustom(); }, '玻璃边框'),
    mkSeg('mcb-msg-shadow-seg', 'shadow', [['none', '无'], ['soft', '柔和'], ['float', '立体']], () => cfg.msgShadow, (v) => { cfg.msgShadow = v as MuseConfig['msgShadow']; markCustom(); }, '悬浮阴影'),
    mkChk('mcb-msg-sync-composer', 'msgSyncComposer', '输入框与顶栏同步毛玻璃'),
  );
  panelOf('bubbles').append(
    group(null, [el('<div class="mcb-msg-preview"><div class="mcb-msg-pv-bg" id="mcb-msg-pv-bg"></div><div class="mcb-msg-pv-scrim" id="mcb-msg-pv-scrim"></div><div class="mcb-msg-pv-row is-user"><div class="mcb-msg-pv-bubble" id="mcb-msg-pv-user">帮我调一个通透的毛玻璃消息框 ✨</div></div><div class="mcb-msg-pv-row is-ai"><div class="mcb-msg-pv-bubble" id="mcb-msg-pv-ai">已联动当前背景：支持独立配色、渐变、透明度与高光边框。</div></div></div>')], 'mcb-v2-card-preview'),
    bubbleBanner,
    group('对话布局与质感', [mkChk('mcb-bubbles-toggle', 'bubbles', '两侧对话布局'), el(`<div class="mcb-col"><label>气泡质感（保留当前主题配色）</label><div class="mcb-msg-grid" id="mcb-msg-presets">${SURFACE_MATERIALS.map((p) => `<button class="mcb-msg-preset" type="button" data-msg-preset="${p.id}"><b>${p.label}</b><small>${p.desc}</small></button>`).join('')}</div></div>`)]),
    group('AI 回复消息框', [buildMsgSec('ai', [['auto', '随背景'], ['color', '纯色'], ['gradient', '渐变'], ['transparent', '无框']], MSG_AI_SWATCHES, 'AI 框不透明度', 0, 'msgAiMode', 'msgAiColor', 'msgAiColor2', 'msgAiOpacity', '#ffffff', '#eef2ff', 'transparent')]),
    group('我的提问气泡', [buildMsgSec('user', [['auto', '随主题'], ['color', '纯色'], ['gradient', '渐变'], ['native', '原生']], MSG_USER_SWATCHES, '提问气泡不透明度', 10, 'msgUserMode', 'msgUserColor', 'msgUserColor2', 'msgUserOpacity', '#4d6bfe', '#8b5cf6', 'native')]),
    group('毛玻璃材质与立体感', [matBox]),
    group(null, [mkReset('mcb-msg-reset', '重置消息框设置', ['msgPreset', 'msgAiMode', 'msgAiColor', 'msgAiColor2', 'msgAiOpacity', 'msgUserMode', 'msgUserColor', 'msgUserColor2', 'msgUserOpacity', 'msgBlur', 'msgSaturate', 'msgRadius', 'msgBorder', 'msgShadow', 'msgSyncComposer'])]),
  );

  // Tab 3: Typography
  const fontGrp = group('字体与阅读间距', [
    el(`<div class="mcb-col"><label for="mcb-font-preset">正文字体</label><select id="mcb-font-preset">${hOpts(FONT_PRESETS)}</select></div>`),
    el('<div class="mcb-col" id="mcb-custom-font-wrap" hidden><label for="mcb-custom-font">自定义正文字体名</label><input id="mcb-custom-font" type="text" placeholder="如：LXGW WenKai, PingFang SC"></div>'),
    el(`<div class="mcb-col"><label for="mcb-mono-preset">代码 / 等宽字体</label><select id="mcb-mono-preset">${hOpts(MONO_PRESETS)}</select></div>`),
    el('<div class="mcb-col" id="mcb-custom-mono-wrap" hidden><label for="mcb-custom-mono">自定义代码字体名</label><input id="mcb-custom-mono" type="text" placeholder="如：Maple Mono, JetBrains Mono"></div>'),
    mkSeg('mcb-scope-seg', 'scope', [['chat', '仅聊天区'], ['global', '全局页面']], () => cfg.fontScope, (v) => { cfg.fontScope = v as MuseConfig['fontScope']; }, '作用范围'),
    mkRng('mcb-fontsize-range', 'mcb-fontsize-val', '正文字号', 12.5, 20, 0.5, () => (cfg.fontSize >= 13 ? cfg.fontSize : 12.5), (v) => { cfg.fontSize = v < 13 ? 0 : v; }, (v) => (v >= 13 ? `${v}px` : '默认')),
    mkRng('mcb-lh-range', 'mcb-lh-val', '正文行高', 1.35, 2.1, 0.05, () => (cfg.lineHeight >= 1.4 ? cfg.lineHeight : 1.35), (v) => { cfg.lineHeight = v < 1.4 ? 0 : Number(v.toFixed(2)); }, (v) => (v >= 1.4 ? v.toFixed(2) : '默认')),
    mkRng('mcb-ls-range', 'mcb-ls-val', '字间距', 0, 0.08, 0.005, () => cfg.letterSpacing || 0, (v) => { cfg.letterSpacing = Math.round(v * 1000) / 1000; }, (v) => (v > 0 ? `${v}em` : '默认')),
    mkChk('mcb-webfont-toggle', 'loadWebFont', '自动加载在线 WebFont'),
    el('<details><summary>自定义在线字体 CSS 链接（可选）</summary><div class="mcb-col"><textarea id="mcb-font-url" placeholder="粘贴 CSS 链接，每行一个"></textarea></div></details>'),
    mkReset('mcb-font-reset', '重置字体设置', ['fontPreset', 'customFont', 'monoPreset', 'customMono', 'fontScope', 'fontSize', 'lineHeight', 'letterSpacing', 'loadWebFont', 'customFontUrl']),
  ]);
  fontGrp.dataset.v2Anchor = 'font';
  const phyCtrls = document.createElement('div'); phyCtrls.id = 'mcb-phy-controls';
  phyCtrls.append(
    el(`<div class="mcb-col"><label>主题配色方案</label><div id="mcb-phy-themes">${PHYCAT_THEMES.map((t) => `<button class="mcb-phy-chip" type="button" data-phy-theme="${t.id}"><span class="mcb-phy-dot" style="background:${t.light.grad}"></span><span>${t.label}</span></button>`).join('')}</div></div>`),
    mkChk('mcb-phy-callout', 'phycatCallout', '解析 Callout 提示框（> [!type]）'),
    mkChk('mcb-phy-mark', 'phycatMark', '强调色加粗与 ==高亮== 解析'),
    mkChk('mcb-phy-heading', 'phycatHeading', '胶囊标题与菱形分割线装饰'),
    mkChk('mcb-phy-wm', 'phycatWatermark', 'Callout 角落水印图标'),
  );
  const phyGrp = group('Phycat Markdown 风格', [
    el('<div class="mcb-phy-preview"><div class="mcb-phy-pv-h2">Phycat 二级胶囊标题</div><div>支持 <span class="mcb-phy-pv-bold">强调色加粗</span>、<span class="mcb-phy-pv-mark">==荧光高亮==</span> 与 <span class="mcb-phy-pv-em">波浪斜体</span></div><div class="mcb-phy-pv-co"><b>💡 Tip 提示框</b>：自动解析 &gt; [!type] 与 +/- 折叠</div></div>'),
    mkChk('mcb-phy-toggle', 'phycat', '启用 Phycat Markdown 风格'), phyCtrls,
    mkReset('mcb-phy-reset', '重置 Phycat 设置', ['phycat', 'phycatTheme', 'phycatCallout', 'phycatMark', 'phycatHeading', 'phycatWatermark']),
  ]);
  phyGrp.dataset.v2Anchor = 'phycat';
  const codeBlock = createCodeBlockControls(cfg, () => { saveConfig(cfg); onAppearance?.(); });
  panelOf('typography').append(
    group(null, [el('<div class="mcb-preview"><div id="mcb-preview-text">落霞与孤鹜齐飞，Muse 排版预览 12345</div><div class="mcb-preview-code" id="mcb-preview-code">const muse = () =&gt; "0O 1lI != ===";</div></div>')], 'mcb-v2-card-preview'),
    fontGrp, phyGrp, group('代码块', [codeBlock.controls]), group('基础视觉增强', [mkChk('mcb-polish-toggle', 'polish', '阅读排版与视觉增强')]),
  );

  // Tab 4 & 5: Layout & General
  const timeline = createTimelineControls(cfg, () => { saveConfig(cfg); onAppearance?.(); });
  const widthChips = el(`<div class="mcb-chips" id="mcb-width-chips">${WIDTH_PRESETS.map((w) => `<button class="mcb-chip" type="button" data-w="${w}">${w}</button>`).join('')}</div>`);
  panelOf('layout').append(
    group('聊天列宽与视野', [mkRng('mcb-width-range', 'mcb-width-val', '聊天列宽度', MIN_WIDTH, MAX_WIDTH, 20, () => cfg.width, (v) => { cfg.width = clamp(v, MIN_WIDTH, MAX_WIDTH); }, (v) => `${v}px`, widthChips)]),
    group('Timeline 提问目录', [mkChk('mcb-timeline-toggle', 'timeline', '显示提问目录'), timeline.controls]),
    note('Alt+W 切换列宽，Alt+T 开关目录。至少两条提问时显示，窄屏下点击目录图标展开。'),
  );
  const cssSafeNote = note('当前处于安全模式（?mcb-safe=1），自定义 CSS 已停用；移除 URL 参数并刷新即可恢复');
  cssSafeNote.classList.add('mcb-v2-safe-note'); cssSafeNote.hidden = true;
  const cssEditor = el(`<div class="mcb-col mcb-v2-css-editor"><div class="mcb-col-head"><label for="mcb-v2-custom-css">自定义 CSS</label><span class="mcb-v2-css-count" id="mcb-v2-css-count"></span></div><textarea id="mcb-v2-custom-css" maxlength="${MAX_CUSTOM_CSS}" spellcheck="false" placeholder="/* 仅作用于本机聊天页 */"></textarea><div class="mcb-v2-css-actions"><button class="mcb-btn" id="mcb-v2-css-apply" type="button">应用</button><button class="mcb-btn" id="mcb-v2-css-clear" type="button">清空</button></div></div>`);
  const cssText = cssEditor.querySelector<HTMLTextAreaElement>('#mcb-v2-custom-css')!, cssCount = cssEditor.querySelector<HTMLElement>('#mcb-v2-css-count')!;
  const cssSave = () => { cfg.customCss = cssText.value.slice(0, MAX_CUSTOM_CSS); commit(); };
  const cssLive = debounce(cssSave, 180);
  cssText.addEventListener('input', () => { cssCount.textContent = `已用 ${cssText.value.length} / ${MAX_CUSTOM_CSS} 字符`; if (cfg.customCssLive && cfg.customCssEnabled) cssLive(); });
  cssText.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); cssSave(); } });
  cssEditor.querySelector('#mcb-v2-css-apply')!.addEventListener('click', cssSave);
  cssEditor.querySelector('#mcb-v2-css-clear')!.addEventListener('click', () => { cssText.value = ''; cfg.customCss = ''; commit(); });
  let cssBound: string | null = null;
  syncers.push(() => {
    if (cfg.customCss !== cssBound) { if (cssText.value !== cfg.customCss) cssText.value = cfg.customCss; cssBound = cfg.customCss; }
    cssCount.textContent = `已用 ${cssText.value.length} / ${MAX_CUSTOM_CSS} 字符`;
    cssSafeNote.hidden = !document.documentElement.hasAttribute('data-mcb-safe-mode');
  });

  panelOf('general').append(
    group('入口与打开方式', [
      mkSeg('mcb-v2-entry-seg', 'entry', [['native', '仅原生设置'], ['topbar', '右上胶囊'], ['floating', '左下悬浮']], () => normalizeEntryMode(cfg.entryMode), (v) => { cfg.entryMode = normalizeEntryMode(v); }, '额外快捷入口', false, () => { saveConfig(cfg); syncAll(); triggerCtrl.update(); }),
      mkChk('mcb-v2-default-peek', 'settingsPeek', '快捷键呼出时默认「贴边预览」', (on) => { saveConfig(cfg); if (!embedded) setPeek(on); }),
    ]),
    group('快捷键速查', [el(`<div class="mcb-v2-kbd-grid">${[['打开 / 关闭设置', '<kbd>Alt</kbd>+<kbd>,</kbd>'], ['循环切换聊天宽度', '<kbd>Alt</kbd>+<kbd>W</kbd>'], ['开关提问目录', '<kbd>Alt</kbd>+<kbd>T</kbd>'], ['直达外观主题', '<kbd>Alt</kbd>+<kbd>B</kbd>'], ['直达气泡材质', '<kbd>Alt</kbd>+<kbd>M</kbd>'], ['直达排版与 Phycat', '<kbd>Alt</kbd>+<kbd>F</kbd> / <kbd>P</kbd>']].map(([l, k]) => `<div class="mcb-v2-kbd-item"><span>${l}</span><span>${k}</span></div>`).join('')}</div>`)]),
    group('配置备份与分享', [
      el('<div class="mcb-v2-io-actions"><button class="mcb-btn" id="mcb-v2-export-btn" type="button">复制配置 JSON</button><button class="mcb-btn" id="mcb-v2-share-code-btn" type="button">复制分享码</button></div>'),
      el('<div class="mcb-row"><label for="mcb-v2-share-css">分享码附带自定义 CSS</label><input id="mcb-v2-share-css" type="checkbox"></div>'),
      el('<div class="mcb-v2-btn-row"><button class="mcb-btn" id="mcb-v2-import-toggle" type="button">导入配置或分享码</button></div>'),
      el('<div class="mcb-v2-io-box" id="mcb-v2-import-box" hidden><textarea id="mcb-v2-import-text" placeholder="粘贴分享码（MUSE1:...）或配置 JSON"></textarea><button class="mcb-btn" id="mcb-v2-import-apply" type="button">应用导入</button></div>'),
      el('<div class="mcb-v2-io-msg" id="mcb-v2-io-msg" role="status" aria-live="polite"></div>'),
    ]),
    group('高级自定义', [
      mkChk('mcb-v2-css-enable', 'customCssEnabled', '启用自定义 CSS', () => { cfg.customCss = cssText.value.slice(0, MAX_CUSTOM_CSS); commit(); }),
      cssEditor,
      mkChk('mcb-v2-css-live', 'customCssLive', '实时同步（输入即生效）', () => { if (cfg.customCssLive) cfg.customCss = cssText.value.slice(0, MAX_CUSTOM_CSS); commit(); }),
      cssSafeNote,
      note('关闭开关只停止注入并清空已生效样式，文本框中的代码仍会保留；安全模式优先于开关。'),
    ]),
    group('维护与诊断', [el('<div class="mcb-v2-btn-row"><button class="mcb-btn" id="mcb-diag" type="button">复制诊断信息</button><button class="mcb-btn" id="mcb-reset" type="button">全部恢复默认</button></div>')]),
  );

  // Remaining specialized bindings
  qa<HTMLButtonElement>('#mcb-width-chips .mcb-chip').forEach((c) => c.addEventListener('click', () => { cfg.width = clamp(Number(c.dataset.w), MIN_WIDTH, MAX_WIDTH); commit(); }));
  qa<HTMLButtonElement>('#mcb-bg-grid .mcb-bg-tile').forEach((t) => t.addEventListener('click', () => { cfg.bgMode = 'preset'; cfg.bgPreset = t.dataset.bgPreset || 'aurora-mist'; commit(); }));
  qa<HTMLButtonElement>('#mcb-bg-swatches .mcb-swatch').forEach((s) => s.addEventListener('click', () => { cfg.bgMode = 'color'; cfg.bgColor = s.dataset.swatch || DEFAULTS.bgColor; commit(); }));
  const bgPicker = q<HTMLInputElement>('#mcb-bg-color-picker'), bgHex = q<HTMLInputElement>('#mcb-bg-color-hex'), bgUrl = q<HTMLInputElement>('#mcb-bg-url'), bgFile = q<HTMLInputElement>('#mcb-bg-file'), bgStatus = q('#mcb-bg-status');
  bgPicker.addEventListener('input', () => { cfg.bgMode = 'color'; cfg.bgColor = bgPicker.value; bgHex.value = bgPicker.value; commit(); });
  bgHex.addEventListener('input', debounce(() => { if (HEX_RE.test(bgHex.value.trim())) { cfg.bgMode = 'color'; cfg.bgColor = normalizeHex(bgHex.value); commit(); } }, 150));
  bgUrl.addEventListener('input', debounce(() => { cfg.bgImageUrl = bgUrl.value.trim(); if (cfg.bgImageUrl && cfg.bgHasLocal) cfg.bgHasLocal = false; commit(); }, 250));
  q('#mcb-bg-upload-btn').addEventListener('click', () => bgFile.click());
  bgFile.addEventListener('change', async () => {
    const f = bgFile.files?.[0]; bgFile.value = ''; if (!f || !runtime) return;
    bgStatus.textContent = '正在处理并缓存图片…';
    const res = await runtime.uploadLocalBg(f);
    if (!res.ok && res.error) { bgStatus.textContent = res.error; bgStatus.classList.add('mcb-err'); }
    syncAll();
  });
  q('#mcb-bg-clear-local').addEventListener('click', async () => { await (runtime ? runtime.clearLocalBg() : deleteLocalBgRecord()); syncAll(); });
  qa<HTMLButtonElement>('#mcb-msg-presets .mcb-msg-preset').forEach((b) => b.addEventListener('click', () => { applyMaterialOverlay(cfg, b.dataset.msgPreset as MaterialId); commit(); }));
  const fontSel = q<HTMLSelectElement>('#mcb-font-preset'), customFont = q<HTMLInputElement>('#mcb-custom-font'), monoSel = q<HTMLSelectElement>('#mcb-mono-preset'), customMono = q<HTMLInputElement>('#mcb-custom-mono'), fontUrl = q<HTMLTextAreaElement>('#mcb-font-url');
  fontSel.addEventListener('change', () => { cfg.fontPreset = fontSel.value; commit(); if (cfg.fontPreset === 'custom') customFont.focus(); });
  customFont.addEventListener('input', debounce(() => { cfg.customFont = customFont.value; commit(); }, 180));
  monoSel.addEventListener('change', () => { cfg.monoPreset = monoSel.value; commit(); if (cfg.monoPreset === 'custom') customMono.focus(); });
  customMono.addEventListener('input', debounce(() => { cfg.customMono = customMono.value; commit(); }, 180));
  fontUrl.addEventListener('input', debounce(() => { cfg.customFontUrl = fontUrl.value; commit(); }, 300));
  qa<HTMLButtonElement>('#mcb-phy-themes .mcb-phy-chip').forEach((c) => c.addEventListener('click', () => { cfg.phycat = true; cfg.phycatTheme = c.dataset.phyTheme as MuseConfig['phycatTheme']; commit(); }));
  q('#mcb-v2-bubble-theme-reset').addEventListener('click', () => { const b = cfg.activeThemeId ? getBuiltInTheme(cfg.activeThemeId) : undefined; if (b) { applyBuiltInTheme(cfg, b, resolveEffectiveTone(cfg.themeMode || 'auto', isDark()), false); commit(); } });

  const syncAll = () => {
    for (const fn of syncers) fn();
    const dark = isDark(), sampled = runtime?.getSampledBgRgb() ?? null;
    root!.classList.toggle('mcb-dark', dark);
    themes.sync(); timeline.sync(); codeBlock.sync();
    qa<HTMLButtonElement>('#mcb-width-chips .mcb-chip').forEach((c) => c.classList.toggle('mcb-chip-on', Number(c.dataset.w) === cfg.width));
    const bound = cfg.activeThemeId ? getBuiltInTheme(cfg.activeThemeId) : undefined;
    if (!bound || bound.id === 'default' || (!themePaletteMatches(cfg, bound.light) && !themePaletteMatches(cfg, bound.dark))) bubbleBanner.hidden = true;
    else {
      const base = resolveThemePatch(bound, resolveEffectiveTone(cfg.themeMode || 'auto', dark));
      const ch = cfg.msgPreset !== base.msgPreset || cfg.msgAiMode !== base.msgAiMode || cfg.msgBlur !== base.msgBlur || cfg.msgBorder !== base.msgBorder || cfg.msgShadow !== base.msgShadow;
      bubbleBanner.hidden = false;
      q('#mcb-v2-bubble-theme-text').textContent = ch ? `当前配色：${bound.label}（已叠加自定义气泡质感）` : `当前配色：${bound.label}（切换下方质感不清除主题配色）`;
      q<HTMLButtonElement>('#mcb-v2-bubble-theme-reset').hidden = !ch;
    }
    bgPresetWrap.hidden = cfg.bgMode !== 'preset'; bgColorWrap.hidden = cfg.bgMode !== 'color'; bgImageWrap.hidden = cfg.bgMode !== 'image'; bgCtrls.hidden = cfg.bgMode === 'off';
    const hex = normalizeHex(cfg.bgColor); bgPicker.value = hex; if (document.activeElement !== bgHex) bgHex.value = hex;
    if (document.activeElement !== bgUrl) bgUrl.value = cfg.bgImageUrl || '';
    qa<HTMLButtonElement>('#mcb-bg-grid .mcb-bg-tile').forEach((t) => t.classList.toggle('mcb-tile-on', t.dataset.bgPreset === cfg.bgPreset));
    qa<HTMLButtonElement>('#mcb-bg-swatches .mcb-swatch').forEach((s) => s.classList.toggle('mcb-swatch-on', s.dataset.swatch?.toLowerCase() === hex));
    q('#mcb-bg-clear-local').hidden = !cfg.bgHasLocal;
    const bgErr = runtime?.getBgLoadError() || '';
    bgStatus.classList.toggle('mcb-err', !!bgErr);
    bgStatus.textContent = bgErr || (cfg.bgHasLocal ? `当前使用本地图：${cfg.bgLocalMeta || '已缓存'}` : cfg.bgImageUrl ? '当前使用网络图片链接' : '支持 PNG / JPG / WebP / GIF；本地上传零外链依赖');

    const t = resolveMessageStyleTokens(cfg, dark, sampled), ctx = getEffectiveBgContext(cfg, dark, sampled);
    const scrim = cfg.bgMode === 'off' ? 'transparent' : resolveScrimColor(cfg, dark);
    const imgSrc = (cfg.bgHasLocal && runtime?.getLocalBgUrl()) || cfg.bgImageUrl;
    const bgCss = cfg.bgMode === 'preset' ? (BG_PRESETS.find((x) => x.id === cfg.bgPreset) || BG_PRESETS[0]).css : cfg.bgMode === 'color' ? hex
      : cfg.bgMode === 'image' && imgSrc ? `url("${imgSrc.replace(/["\\]/g, '\\$&')}") center / ${cfg.bgFit === 'contain' ? 'contain' : cfg.bgFit === 'tile' ? 'auto' : 'cover'} ${cfg.bgFit === 'tile' ? 'repeat' : 'no-repeat'}` : '';
    Object.assign(q('#mcb-bg-preview-media').style, { filter: cfg.bgBlur > 0 ? `blur(${Math.min(10, cfg.bgBlur * 0.5)}px)` : '', background: bgCss });
    q('#mcb-bg-preview-scrim').style.backgroundColor = scrim;
    const pvCard = q('#mcb-bg-preview-card'), pvGlass = cfg.bgMode !== 'off' && cfg.bgGlass && !t.aiTransparent;
    pvCard.textContent = cfg.bgMode === 'off' ? '当前：网站原生背景' : cfg.bgMode === 'preset' ? `渐变：${(BG_PRESETS.find((x) => x.id === cfg.bgPreset) || BG_PRESETS[0]).label}` : cfg.bgMode === 'color' ? `纯色：${hex}` : imgSrc ? '壁纸预览' : '请粘贴图片链接或上传本地图';
    Object.assign(pvCard.style, { backgroundColor: pvGlass ? 'var(--mcb-ai-bg)' : 'transparent', color: cfg.bgMode === 'off' ? '' : ((pvGlass ? t.aiSurfaceDark : ctx.bgDark) ? '#f3f4f6' : '#111827') });

    qa<HTMLButtonElement>('#mcb-msg-presets .mcb-msg-preset').forEach((b) => b.classList.toggle('mcb-msg-on', b.dataset.msgPreset === cfg.msgPreset));
    Object.assign(q('#mcb-msg-pv-bg').style, { filter: cfg.bgBlur > 0 ? `blur(${Math.min(8, cfg.bgBlur * 0.4)}px)` : '', background: bgCss || (dark ? 'linear-gradient(135deg,#111520,#191e2e)' : 'linear-gradient(135deg,#eef2ff,#f8fafc)') });
    q('#mcb-msg-pv-scrim').style.backgroundColor = scrim;
    const rad = `${Math.min(18, t.radiusPx)}px`;
    Object.assign(q('#mcb-msg-pv-ai').style, { background: t.aiOn ? t.aiBg : 'var(--mcb-panel)', border: `1px solid ${t.aiOn ? t.aiBorder : 'var(--mcb-border)'}`, borderRadius: rad, color: (t.aiOn && t.aiFg) ? t.aiFg : 'var(--mcb-fg)' });
    Object.assign(q('#mcb-msg-pv-user').style, { background: t.userOn ? t.userBg : 'var(--mcb-input-bg)', border: `1px solid ${t.userOn ? t.userBorder : 'var(--mcb-border)'}`, borderRadius: rad, color: (t.userOn && t.userFg) ? t.userFg : 'var(--mcb-fg)' });

    fontSel.value = cfg.fontPreset; q('#mcb-custom-font-wrap').hidden = cfg.fontPreset !== 'custom'; customFont.value = cfg.customFont;
    monoSel.value = cfg.monoPreset; q('#mcb-custom-mono-wrap').hidden = cfg.monoPreset !== 'custom'; customMono.value = cfg.customMono;
    fontUrl.value = cfg.customFontUrl || '';
    Object.assign(q('#mcb-preview-text').style, { fontFamily: resolveBodyFont(cfg) || '', fontSize: cfg.fontSize >= 13 ? `${cfg.fontSize}px` : '14px', lineHeight: cfg.lineHeight >= 1.4 ? String(cfg.lineHeight) : '1.6', letterSpacing: cfg.letterSpacing > 0 ? `${cfg.letterSpacing}em` : 'normal' });
    q('#mcb-preview-code').style.fontFamily = resolveMonoFont(cfg) || 'ui-monospace, monospace';
    phyCtrls.hidden = !cfg.phycat;
    qa<HTMLButtonElement>('#mcb-phy-themes .mcb-phy-chip').forEach((c) => c.classList.toggle('mcb-phy-on', c.dataset.phyTheme === cfg.phycatTheme));
  };

  // Navigation, Dual-host, IO & Shortcuts
  let activeTab: SettingsTabId = 'appearance', embedded = false;
  const contentEl = q('#mcb-v2-content'), subtitleEl = q('#mcb-v2-subtitle'), peekBtn = q<HTMLButtonElement>('#mcb-v2-peek-btn');
  const ioMsgEl = q('#mcb-v2-io-msg'), importBoxEl = q('#mcb-v2-import-box'), importTextEl = q<HTMLTextAreaElement>('#mcb-v2-import-text');
  const updatePeek = () => { const s = peekBtn.querySelector('span'); if (s) { const on = !embedded && root!.classList.contains('mcb-v2-peek'); s.textContent = on ? '居中窗口' : '贴边预览'; peekBtn.setAttribute('aria-pressed', String(on)); } };
  const setPeek = (peek: boolean) => { root!.classList.toggle('mcb-v2-peek', peek); updatePeek(); };
  const dockToRoot = () => { embedded = false; settingsEl!.classList.remove('mcb-v2-embedded'); if (settingsEl!.parentElement !== root) root!.appendChild(settingsEl!); updatePeek(); };
  const switchTab = (raw: string, anchor?: 'font' | 'phycat') => {
    activeTab = mapLegacyTab(raw);
    subtitleEl.textContent = (TABS.find((t) => t[0] === activeTab) || TABS[0])[2];
    qa<HTMLButtonElement>('.mcb-v2-tab-btn').forEach((b) => { const on = b.dataset.v2Tab === activeTab; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', String(on)); });
    qa('.mcb-v2-panel').forEach((p) => { (p as HTMLElement).hidden = (p as HTMLElement).dataset.v2Panel !== activeTab; });
    contentEl.scrollTop = 0;
    if (anchor) panelOf(activeTab).querySelector<HTMLElement>(`[data-v2-anchor="${anchor}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    syncAll();
  };

  const triggerCtrl = new EntryTriggerController({ root, getMode: () => cfg.entryMode, onToggle: () => { if (!embedded && !settingsEl!.hidden) close(); else open(); } });
  const nativeHost = new NativeSettingsHost({
    onSelectBeautify: (embed) => { embedded = true; backdrop.hidden = true; root!.classList.remove('mcb-v2-scrubbing'); settingsEl!.classList.add('mcb-v2-embedded'); if (settingsEl!.parentElement !== embed) embed.appendChild(settingsEl!); settingsEl!.hidden = false; syncAll(); updatePeek(); triggerCtrl.setOpenState(true); },
    onDeselectBeautify: () => { if (embedded) { dockToRoot(); settingsEl!.hidden = true; backdrop.hidden = true; triggerCtrl.setOpenState(false); } },
  });
  const openStandalone = (tab?: string, anchor?: 'font' | 'phycat', forcePeek?: boolean) => { dockToRoot(); setPeek(forcePeek ?? !!cfg.settingsPeek); settingsEl!.hidden = false; backdrop.hidden = false; if (tab) switchTab(tab, anchor); else syncAll(); triggerCtrl.setOpenState(true); };
  const open = (tab?: string, anchor?: 'font' | 'phycat') => { if (nativeHost.sync() && nativeHost.isDialogOpen()) { nativeHost.activateBeautify(); if (tab) switchTab(tab, anchor); return; } openStandalone(tab, anchor); };
  const close = () => { if (embedded) { nativeHost.closeNativeDialog(); return; } settingsEl!.hidden = true; backdrop.hidden = true; root!.classList.remove('mcb-v2-scrubbing'); triggerCtrl.setOpenState(false); };
  const toggle = (tab?: string) => { if (embedded && nativeHost.isBeautifyActive()) { if (!tab || mapLegacyTab(tab) === activeTab) close(); else switchTab(tab); return; } if (!settingsEl!.hidden && (!tab || mapLegacyTab(tab) === activeTab)) close(); else open(tab); };

  qa<HTMLButtonElement>('.mcb-v2-tab-btn').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.v2Tab || 'appearance')));
  peekBtn.addEventListener('click', () => {
    if (embedded) { const top = contentEl.scrollTop; nativeHost.closeNativeDialog(); openStandalone(undefined, undefined, true); contentEl.scrollTop = top; peekBtn.focus({ preventScroll: true }); }
    else setPeek(!root!.classList.contains('mcb-v2-peek'));
  });
  q('#mcb-v2-close').addEventListener('click', close); backdrop.addEventListener('click', close);
  settingsEl.addEventListener('pointerdown', (e) => { if (!embedded && e.target instanceof HTMLInputElement && e.target.type === 'range') root!.classList.add('mcb-v2-scrubbing'); });
  for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, () => root!.classList.remove('mcb-v2-scrubbing'), { passive: true });

  const setMsg = (el: HTMLElement, msg: string, st: 'ok' | 'err' | '' = '') => { el.textContent = msg; el.classList.toggle('is-ok', st === 'ok'); el.classList.toggle('is-err', st === 'err'); };
  const showIo = (msg: string, st: 'ok' | 'err' | '' = '') => setMsg(ioMsgEl, msg, st);
  const shareMsgEl = q('#mcb-v2-share-msg');
  const copyShareCode = async (target: HTMLElement) => {
    const includeCss = q<HTMLInputElement>('#mcb-v2-share-css').checked && !!cfg.customCss.trim();
    let code: string;
    try { code = await encodeThemeShareCode(cfg, { includeCss }); }
    catch (err) { const msg = err instanceof Error ? err.message : '生成分享码失败'; setMsg(shareMsgEl, msg, 'err'); showIo(msg, 'err'); return; }
    try { await navigator.clipboard.writeText(code); setMsg(target, `分享码已复制（${includeCss ? '含' : '不含'}自定义 CSS）`, 'ok'); }
    catch { importBoxEl.hidden = false; importTextEl.value = code; importTextEl.select(); switchTab('general'); showIo('无法写入剪贴板，分享码已填入导入框，可手动复制', 'err'); }
  };
  q('#mcb-v2-share-btn').addEventListener('click', () => copyShareCode(shareMsgEl));
  q('#mcb-v2-share-code-btn').addEventListener('click', () => copyShareCode(ioMsgEl));
  q('#mcb-v2-export-btn').addEventListener('click', async () => {
    const json = exportConfigToJson(cfg);
    try { await navigator.clipboard.writeText(json); showIo('配置 JSON 已复制到剪贴板 ✓', 'ok'); }
    catch { importBoxEl.hidden = false; importTextEl.value = json; importTextEl.select(); showIo('无法写入剪贴板，已展开 JSON 供手动复制'); }
  });
  q('#mcb-v2-import-toggle').addEventListener('click', () => { importBoxEl.hidden = !importBoxEl.hidden; if (!importBoxEl.hidden) importTextEl.focus(); });
  q('#mcb-v2-import-apply').addEventListener('click', async () => {
    const res = await parseConfigInput(importTextEl.value);
    if (!res.ok) { showIo(res.error, 'err'); return; }
    const count = Object.keys(res.patch).length;
    if (res.includesCss) { res.patch.customCssEnabled = false; res.patch.customCssLive = false; }
    pushThemeBackup(cfg, res.via === 'share' ? '导入分享码前' : '导入配置前', { includeCss: res.includesCss });
    // 分享码只编码与 DEFAULTS 的差量，应用前需先还原视觉键并清除本机壁纸/主题绑定，避免旧主题残留。
    if (res.via === 'share') {
      const dst = cfg as unknown as Record<keyof MuseConfig, unknown>;
      for (const k of SHARE_KEYS) dst[k] = DEFAULTS[k];
      cfg.bgHasLocal = false; cfg.bgLocalMeta = ''; cfg.activeThemeId = '';
    }
    Object.assign(cfg, res.patch);
    commit(); runtime?.refreshNow(); triggerCtrl.update();
    const src = res.via === 'share' ? '分享码' : '配置 JSON';
    const summary = res.via === 'share' && count === 0 ? `已从${src}还原默认外观并即时生效` : `已从${src}导入 ${count} 项配置并即时生效`;
    showIo(`${summary}${res.includesCss ? '；已导入自定义 CSS，但默认关闭；请检查代码后到高级自定义手动开启' : ''}`, 'ok');
  });
  q('#mcb-diag').addEventListener('click', async (e) => {
    const btn = e.currentTarget as HTMLButtonElement, txt = JSON.stringify(runtime?.getDiagnostics() ?? { version, cfg }, null, 2);
    console.log('[Muse 美化] 诊断信息\n', txt);
    try { await navigator.clipboard.writeText(txt); btn.textContent = '已复制 ✓'; } catch { btn.textContent = '见控制台'; }
    setTimeout(() => { btn.textContent = '复制诊断信息'; }, 1600);
  });
  q('#mcb-reset').addEventListener('click', async () => {
    await (runtime ? runtime.clearLocalBg() : deleteLocalBgRecord());
    cssBound = null; Object.assign(cfg, DEFAULTS); commit(); triggerCtrl.update(); runtime?.refreshNow();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !embedded && !settingsEl!.hidden) { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
    if (!e.altKey || e.metaKey || e.ctrlKey) return;
    if ((e.code === 'Comma' || e.key === ',') && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) toggle(); }
    else if (e.code === 'KeyW') { e.preventDefault(); if (runtime) runtime.cycleWidth(); else { cfg.width = WIDTH_PRESETS.find((w) => w > cfg.width + 10) ?? WIDTH_PRESETS[0]; commit(); } syncAll(); }
    else if (e.code === 'KeyT') { e.preventDefault(); cfg.timeline = !cfg.timeline; saveConfig(cfg); onAppearance?.(); syncAll(); }
    else if (e.code === 'KeyB') { e.preventDefault(); e.stopImmediatePropagation(); toggle('appearance'); }
    else if (e.code === 'KeyM') { e.preventDefault(); e.stopImmediatePropagation(); toggle('bubbles'); }
    else if (e.code === 'KeyF' || e.code === 'KeyP') { e.preventDefault(); e.stopImmediatePropagation(); if (!settingsEl!.hidden && activeTab === 'typography') close(); else open('typography', e.code === 'KeyF' ? 'font' : 'phycat'); }
  }, true);

  let syncRaf = 0;
  const schedHost = () => { if (!syncRaf) syncRaf = requestAnimationFrame(() => { syncRaf = 0; nativeHost.sync(); triggerCtrl.update(); }); };
  new MutationObserver((ms) => {
    if (ms.some((m) => {
      const t = m.target instanceof Element ? m.target : m.target.parentElement;
      if (!t || t.closest('#mcb-root,#mcb-native-embed,[data-mcb-gen],[role="log"],[data-message-item]')) return false;
      if (m.type === 'attributes') return t.matches('[role="dialog"],[aria-modal="true"],dialog') || !!t.querySelector('[role="dialog"],[aria-modal="true"],dialog') || t.parentElement === document.body || !!t.closest('[data-radix-portal],[data-floating-ui-portal],[data-portal]');
      return [...m.addedNodes, ...m.removedNodes].some((n) => n instanceof Element && (!n.matches('#mcb-root,#mcb-bg-layer,[data-message-item],[data-mcb-gen]') || (!n.isConnected && n.matches('#mcb-native-nav-btn,#mcb-native-embed'))));
    })) schedHost();
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-hidden', 'data-state', 'open'] });

  nativeHost.sync(); triggerCtrl.update();
  window.addEventListener('resize', schedHost, { passive: true });
  document.addEventListener('fullscreenchange', schedHost);
  syncAll();

  return {
    open, close, toggle, switchTab: (t) => switchTab(t), setPeek, sync: syncAll,
    refreshHost: () => { nativeHost.sync(); triggerCtrl.update(); syncAll(); },
    getActiveTab: () => activeTab, getTriggerTarget: () => triggerCtrl.getActiveTarget(),
    isEmbeddedInNative: () => embedded && nativeHost.isBeautifyActive(),
  };
}
