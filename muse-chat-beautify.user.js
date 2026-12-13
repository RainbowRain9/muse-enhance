// ==UserScript==
// @name         Muse Chat 美化：宽屏 + Timeline + 自定义字体
// @namespace    local.muse.beautify
// @version      0.9.0
// @description  美化 Muse Chat：自定义正文与代码字体（本机字体 + 在线 WebFont + 字号/行高/字间距 + 实时预览）、宽屏聊天列、阅读排版增强、DeepSeek 式右侧 Timeline。基于实测 DOM：[data-hatch-chat-column] / #hatch-chat-scroll / [data-message-role=user]。
// @author       Herberht (local)
// @match        *://muse.ai/*
// @match        *://*.muse.ai/*
// @run-at       document-idle
// @grant        GM_registerMenuCommand
// ==/UserScript==

(() => {
  'use strict';

  /* ------------------------------------------------------------------ *
   * v0.9 升级说明（基于实测 DOM：[data-hatch-chat-column] / #hatch-chat-scroll）
   *   1. 自定义字体：正文/代码双通道预设 + 自定义本机字体名 + 可选在线 WebFont +
   *      字号/行高/字间距 + 作用域切换 + 实时预览（严格排除 KaTeX/MathJax/SVG）。
   *   2. 阅读排版美化：优化引用块、行内/块级代码、表格、滚动条与字体抗锯齿（可开关）。
   *   3. 性能与细节：ResizeObserver 随侧栏折叠实时重算宽度；深色模式兼容 Tailwind v4
   *      oklch()；操作栏去重标记；Timeline 增加总数与回顶/到底快捷按钮；Alt+F 直达字体。
   * ------------------------------------------------------------------ */

  const STORE_KEY = 'muse-chat-beautify:v1';
  const MIN_W = 820;
  const MAX_W = 1680;
  const WIDTH_PRESETS = [960, 1100, 1180, 1320, 1480];

  const DEFAULTS = {
    width: 1180, timeline: true, bubbles: true, polish: true,
    fontPreset: 'default', customFont: '',
    monoPreset: 'default', customMono: '',
    fontScope: 'chat', // 'chat' | 'global'
    fontSize: 0,       // 0 = 默认, 13 ~ 20 (px)
    lineHeight: 0,     // 0 = 默认, 1.4 ~ 2.1
    letterSpacing: 0,  // 0 ~ 0.08 (em)
    loadWebFont: true,
    customFontUrl: '',
  };

  const FONT_PRESETS = [
    { id: 'default',     label: '网站默认（不覆盖）',     family: '', url: '' },
    { id: 'lxgw-wenkai', label: '霞鹜文楷（清雅阅读）',   family: '"LXGW WenKai", "LXGW WenKai GB", "LXGW WenKai Screen", "Kaiti SC", serif', url: 'https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.7.0/style.css' },
    { id: 'noto-sans',   label: '思源黑体（现代清晰）',   family: '"Source Han Sans SC", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif', url: 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;600;700&display=swap' },
    { id: 'noto-serif',  label: '思源宋体（书卷长文）',   family: '"Source Han Serif SC", "Noto Serif SC", "Songti SC", serif', url: 'https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400;500;600;700&display=swap' },
    { id: 'pingfang',    label: '苹方 / 系统无衬线',      family: '"PingFang SC", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', url: '' },
    { id: 'harmony',     label: 'HarmonyOS Sans（本地）', family: '"HarmonyOS Sans SC", "HarmonyOS Sans", "PingFang SC", sans-serif', url: '' },
    { id: 'misans',      label: 'MiSans（本地）',         family: '"MiSans", "PingFang SC", sans-serif', url: '' },
    { id: 'sarasa',      label: '更纱黑体（本地）',       family: '"Sarasa Gothic SC", "Sarasa UI SC", "PingFang SC", sans-serif', url: '' },
    { id: 'yahei',       label: '微软雅黑（本地）',       family: '"Microsoft YaHei UI", "Microsoft YaHei", sans-serif', url: '' },
    { id: 'custom',      label: '自定义字体名…',          family: '', url: '' },
  ];

  const MONO_PRESETS = [
    { id: 'default',   label: '网站默认（不覆盖）',      family: '', url: '' },
    { id: 'jetbrains', label: 'JetBrains Mono',         family: '"JetBrains Mono", "PingFang SC", monospace', url: 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&display=swap' },
    { id: 'fira',      label: 'Fira Code',              family: '"Fira Code", "PingFang SC", monospace', url: 'https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500;600&display=swap' },
    { id: 'maple',     label: 'Maple Mono（本地）',     family: '"Maple Mono NF CN", "Maple Mono CN", "Maple Mono", monospace', url: '' },
    { id: 'cascadia',  label: 'Cascadia Code（本地）',  family: '"Cascadia Code", "Cascadia Mono", Consolas, monospace', url: '' },
    { id: 'sfmono',    label: 'SF Mono / Menlo（本地）', family: '"SF Mono", Menlo, Monaco, Consolas, monospace', url: '' },
    { id: 'custom',    label: '自定义代码字体…',        family: '', url: '' },
  ];

  const GENERIC_FAMILIES = new Set([
    'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy',
    'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded',
    '-apple-system', 'blinkmacsystemfont', 'emoji', 'math', 'fangsong',
  ]);

  const loadCfg = () => {
    try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE_KEY) || '{}') }; }
    catch { return { ...DEFAULTS }; }
  };
  let cfg = loadCfg();
  const saveCfg = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(cfg)); } catch {} };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const cleanText = (el) => (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim();
  const isVisible = (el) => {
    if (!el || !(el instanceof Element)) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) !== 0;
  };
  const px = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : NaN; };

  function formatFontFamily(raw, fallback) {
    const parts = String(raw || '').split(/[,，\n]+/).map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return '';
    let hasGeneric = false;
    const list = parts.map((name) => {
      const clean = name.replace(/^['"]|['"]$/g, '').trim();
      if (!clean) return '';
      if (GENERIC_FAMILIES.has(clean.toLowerCase())) { hasGeneric = true; return clean; }
      const esc = clean.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      return /[\s\u0080-\uffff]/.test(clean) || /[^a-zA-Z0-9_-]/.test(clean) ? `"${esc}"` : esc;
    }).filter(Boolean);
    if (!list.length) return '';
    if (!hasGeneric && fallback) list.push(fallback);
    return list.join(', ');
  }
  const resolveBodyFont = () => cfg.fontPreset === 'custom'
    ? formatFontFamily(cfg.customFont, 'sans-serif')
    : (FONT_PRESETS.find((p) => p.id === cfg.fontPreset)?.family || '');
  const resolveMonoFont = () => cfg.monoPreset === 'custom'
    ? formatFontFamily(cfg.customMono, 'monospace')
    : (MONO_PRESETS.find((p) => p.id === cfg.monoPreset)?.family || '');

  /* ---------------- 样式 ---------------- */
  const FONT_EXCLUDE = [
    'pre', 'pre *', 'code', 'code *', 'kbd', 'samp',
    '.katex', '.katex *', '.MathJax', '.MathJax *', 'mjx-container', 'mjx-container *',
    'svg', 'svg *', '.material-icons', '.material-symbols-outlined',
    '#mcb-root', '#mcb-root *',
  ].join(', ');

  const style = document.createElement('style');
  style.id = 'mcb-style';
  style.textContent = `
    :root {
      --mcb-width: ${cfg.width}px; --mcb-accent: #4d6bfe;
      --mcb-surf-subtle: rgba(15,23,42,.035); --mcb-surf-code: rgba(15,23,42,.055);
      --mcb-line-soft: rgba(15,23,42,.10);
      --mcb-scroll-thumb: rgba(15,23,42,.18); --mcb-scroll-thumb-hover: rgba(15,23,42,.32);
    }
    html.mcb-dark {
      --mcb-accent: #8aa2ff;
      --mcb-surf-subtle: rgba(255,255,255,.045); --mcb-surf-code: rgba(255,255,255,.09);
      --mcb-line-soft: rgba(255,255,255,.12);
      --mcb-scroll-thumb: rgba(255,255,255,.20); --mcb-scroll-thumb-hover: rgba(255,255,255,.36);
    }

    /* 宽屏 */
    [data-hatch-chat-column], [data-mcb-wide="max"] {
      max-width: min(var(--mcb-width), var(--mcb-available, calc(100vw - 56px))) !important;
    }
    [data-mcb-wide="width"] {
      width: min(var(--mcb-width), var(--mcb-available, calc(100vw - 56px))) !important;
      max-width: min(var(--mcb-width), var(--mcb-available, calc(100vw - 56px))) !important;
      margin-left: auto !important; margin-right: auto !important;
    }
    @media (max-width: 900px) {
      [data-mcb-wide] { max-width: 100% !important; width: auto !important; }
    }

    /* 自定义字体：正文（排除代码 / 数学公式 / 图标 / SVG） */
    html.mcb-font-body-on.mcb-font-scope-chat #hatch-chat-scroll [data-message-item],
    html.mcb-font-body-on.mcb-font-scope-chat #hatch-chat-scroll [data-message-item] :not(${FONT_EXCLUDE}),
    html.mcb-font-body-on.mcb-font-scope-chat [data-hatch-chat-column] textarea,
    html.mcb-font-body-on.mcb-font-scope-chat [data-hatch-chat-column] [contenteditable="true"] {
      font-family: var(--mcb-font-body) !important;
    }
    html.mcb-font-body-on.mcb-font-scope-global body,
    html.mcb-font-body-on.mcb-font-scope-global body :not(${FONT_EXCLUDE}) {
      font-family: var(--mcb-font-body) !important;
    }
    /* 自定义字体：代码 / 等宽 */
    html.mcb-font-mono-on pre, html.mcb-font-mono-on pre *,
    html.mcb-font-mono-on code, html.mcb-font-mono-on code *,
    html.mcb-font-mono-on kbd, html.mcb-font-mono-on samp {
      font-family: var(--mcb-font-mono) !important;
    }
    /* 字号 / 行高 / 字间距（保留标题层级与按钮尺寸） */
    html.mcb-font-size-on #hatch-chat-scroll [data-message-item],
    html.mcb-font-size-on #hatch-chat-scroll [data-message-item] :is(p, li, blockquote, td, th, dd, dt, .whitespace-pre-wrap),
    html.mcb-font-size-on [data-hatch-chat-column] textarea,
    html.mcb-font-size-on [data-hatch-chat-column] [contenteditable="true"] {
      font-size: var(--mcb-font-size) !important;
    }
    html.mcb-font-size-on #hatch-chat-scroll [data-message-item] :is(pre, code) {
      font-size: calc(var(--mcb-font-size) * 0.9) !important;
    }
    html.mcb-line-height-on #hatch-chat-scroll [data-message-item] :is(p, li, blockquote, dd, dt, .whitespace-pre-wrap),
    html.mcb-line-height-on #hatch-chat-scroll [data-message-role="user"],
    html.mcb-line-height-on [data-hatch-chat-column] textarea {
      line-height: var(--mcb-line-height) !important;
    }
    html.mcb-letter-spacing-on #hatch-chat-scroll [data-message-item] :is(p, li, blockquote, h1, h2, h3, h4, td, th, .whitespace-pre-wrap),
    html.mcb-letter-spacing-on #hatch-chat-scroll [data-message-role="user"],
    html.mcb-letter-spacing-on [data-hatch-chat-column] textarea {
      letter-spacing: var(--mcb-letter-spacing) !important;
    }

    /* 阅读排版与视觉增强 */
    html.mcb-polish #hatch-chat-scroll {
      -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;
      text-rendering: optimizeLegibility; font-feature-settings: "kern" 1, "liga" 1;
      scrollbar-width: thin; scrollbar-color: var(--mcb-scroll-thumb) transparent;
    }
    html.mcb-polish #hatch-chat-scroll::-webkit-scrollbar { width: 7px; height: 7px; }
    html.mcb-polish #hatch-chat-scroll::-webkit-scrollbar-track { background: transparent; }
    html.mcb-polish #hatch-chat-scroll::-webkit-scrollbar-thumb { background: var(--mcb-scroll-thumb); border-radius: 999px; }
    html.mcb-polish #hatch-chat-scroll::-webkit-scrollbar-thumb:hover { background: var(--mcb-scroll-thumb-hover); }
    html.mcb-polish #hatch-chat-scroll [data-message-item] blockquote {
      border-left: 3px solid var(--mcb-accent); background: var(--mcb-surf-subtle);
      padding: 8px 14px; border-radius: 0 10px 10px 0; margin-block: 10px;
    }
    html.mcb-polish #hatch-chat-scroll [data-message-item] :not(pre) > code {
      background: var(--mcb-surf-code); border: 1px solid var(--mcb-line-soft);
      border-radius: 6px; padding: 1px 5px;
    }
    html.mcb-polish #hatch-chat-scroll [data-message-item] pre {
      border-radius: 12px; border: 1px solid var(--mcb-line-soft); line-height: 1.6;
    }
    html.mcb-polish #hatch-chat-scroll [data-message-item] table {
      border-collapse: collapse; border-radius: 10px; overflow: hidden; margin-block: 10px;
    }
    html.mcb-polish #hatch-chat-scroll [data-message-item] th,
    html.mcb-polish #hatch-chat-scroll [data-message-item] td {
      border: 1px solid var(--mcb-line-soft); padding: 7px 11px;
    }
    html.mcb-polish #hatch-chat-scroll [data-message-item] thead th { background: var(--mcb-surf-subtle); font-weight: 600; }
    html.mcb-polish #hatch-chat-scroll [data-message-item] hr { border-color: var(--mcb-line-soft); margin-block: 16px; }

    /* 脚本 UI */
    #mcb-root {
      --mcb-fg: #1f2328; --mcb-muted: #7c8490; --mcb-line: #c9ced6;
      --mcb-panel: rgba(255,255,255,.92); --mcb-border: rgba(20,24,32,.10);
      --mcb-hover: rgba(20,24,32,.06); --mcb-input-bg: rgba(15,23,42,.04);
      color-scheme: light; color: var(--mcb-fg);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    }
    #mcb-root.mcb-dark {
      --mcb-fg: #e8eaed; --mcb-muted: #9aa3af; --mcb-line: #4b5563;
      --mcb-panel: rgba(28,30,35,.94); --mcb-border: rgba(255,255,255,.12);
      --mcb-hover: rgba(255,255,255,.08); --mcb-input-bg: rgba(255,255,255,.06);
      color-scheme: dark;
    }
    #mcb-settings option { background: #ffffff; color: #1f2328; }
    #mcb-root.mcb-dark #mcb-settings option { background: #23262c; color: #e8eaed; }

    /* Timeline */
    #mcb-timeline { position: fixed; right: 10px; top: 50%; transform: translateY(-50%); z-index: 2147483000; display: flex; align-items: center; max-height: 72vh; }
    #mcb-timeline[hidden] { display: none !important; }
    #mcb-ticks::-webkit-scrollbar { display: none; }
    #mcb-ticks { display: flex; flex-direction: column; align-items: flex-end; gap: 7px; padding: 10px 4px; max-height: 72vh; overflow-y: auto; overflow-x: hidden; scrollbar-width: none; overscroll-behavior: contain; }
    .mcb-tick { appearance: none; border: 0; padding: 0; cursor: pointer; width: 14px; height: 2px; border-radius: 2px; background: var(--mcb-line); transition: width .16s ease, background .16s ease; flex: 0 0 auto; }
    .mcb-tick:hover, .mcb-tick:focus-visible { width: 22px; background: var(--mcb-muted); outline: none; }
    .mcb-tick.mcb-active { width: 24px; background: var(--mcb-accent); }
    #mcb-panel-list {
      position: absolute; right: 30px; top: 50%; transform: translateY(-50%) translateX(6px);
      width: 300px; max-height: min(68vh, 560px); display: flex; flex-direction: column; overflow: hidden;
      background: var(--mcb-panel); border: 1px solid var(--mcb-border); border-radius: 14px;
      box-shadow: 0 12px 40px rgba(0,0,0,.16); backdrop-filter: blur(16px) saturate(1.4); -webkit-backdrop-filter: blur(16px) saturate(1.4);
      opacity: 0; pointer-events: none; transition: opacity .16s ease, transform .16s ease;
    }
    #mcb-timeline:hover #mcb-panel-list, #mcb-timeline:focus-within #mcb-panel-list {
      opacity: 1; pointer-events: auto; transform: translateY(-50%) translateX(0);
    }
    .mcb-list-head { display: flex; align-items: center; justify-content: space-between; padding: 8px 10px 7px 12px; border-bottom: 1px solid var(--mcb-border); font-size: 11.5px; color: var(--mcb-muted); flex: 0 0 auto; }
    .mcb-list-nav { display: flex; gap: 4px; }
    .mcb-mini-btn { appearance: none; border: 1px solid var(--mcb-border); background: transparent; color: var(--mcb-muted); border-radius: 6px; padding: 2px 7px; font-size: 11px; cursor: pointer; line-height: 1.4; }
    .mcb-mini-btn:hover { background: var(--mcb-hover); color: var(--mcb-fg); }
    #mcb-list-body { overflow-y: auto; overscroll-behavior: contain; padding: 6px; scrollbar-width: thin; }
    .mcb-item { display: flex; gap: 8px; width: 100%; text-align: left; cursor: pointer; appearance: none; border: 0; background: transparent; color: var(--mcb-fg); padding: 7px 9px; border-radius: 9px; font-size: 13px; line-height: 1.45; }
    .mcb-item:hover, .mcb-item:focus-visible { background: var(--mcb-hover); outline: none; }
    .mcb-item.mcb-active { background: var(--mcb-hover); box-shadow: inset 2px 0 0 var(--mcb-accent); }
    .mcb-item .mcb-no { color: var(--mcb-muted); font-size: 11px; padding-top: 2px; min-width: 20px; font-variant-numeric: tabular-nums; }
    .mcb-item .mcb-txt { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; word-break: break-word; }
    @media (max-width: 900px) { #mcb-timeline { display: none !important; } }
    @media (prefers-reduced-motion: reduce) { .mcb-tick, #mcb-panel-list, #mcb-settings { transition: none; animation: none; } }

    /* 悬浮按钮与设置面板 */
    #mcb-fab {
      position: fixed; right: 18px; bottom: 118px; z-index: 2147483000;
      display: inline-flex; align-items: center; gap: 7px; height: 36px; padding: 0 14px 0 11px; border-radius: 999px; cursor: pointer;
      border: 1px solid var(--mcb-border); background: var(--mcb-panel); color: var(--mcb-muted);
      font-size: 12.5px; font-weight: 550; line-height: 1; font-variant-numeric: tabular-nums;
      box-shadow: 0 6px 24px rgba(15,20,35,.13), 0 1.5px 5px rgba(15,20,35,.08), inset 0 1px 0 rgba(255,255,255,.45);
      backdrop-filter: blur(16px) saturate(1.5); -webkit-backdrop-filter: blur(16px) saturate(1.5);
      opacity: .74; transition: opacity .18s ease, transform .18s ease, color .18s ease, box-shadow .18s ease;
    }
    #mcb-fab svg { width: 15px; height: 15px; flex: 0 0 auto; }
    #mcb-fab:hover, #mcb-fab:focus-visible { opacity: 1; color: var(--mcb-fg); transform: translateY(-1px); outline: none; }
    #mcb-fab:active { transform: translateY(0) scale(.97); }

    #mcb-settings {
      position: fixed; right: 18px; bottom: 164px; z-index: 2147483001;
      width: 306px; max-height: min(74vh, 620px); display: flex; flex-direction: column; overflow: hidden;
      border-radius: 18px; background: var(--mcb-panel); border: 1px solid var(--mcb-border);
      box-shadow: 0 18px 50px rgba(15,20,35,.22), 0 3px 12px rgba(15,20,35,.10), inset 0 1px 0 rgba(255,255,255,.42);
      backdrop-filter: blur(22px) saturate(1.6); -webkit-backdrop-filter: blur(22px) saturate(1.6);
      font-size: 13px; animation: mcb-pop .18s cubic-bezier(.2,.9,.3,1.2); transform-origin: bottom right;
    }
    @keyframes mcb-pop { from { opacity: 0; transform: translateY(6px) scale(.97); } to { opacity: 1; transform: none; } }
    #mcb-settings[hidden] { display: none !important; }
    #mcb-settings .mcb-head { display: flex; align-items: center; justify-content: space-between; padding: 12px 15px 10px; border-bottom: 1px solid var(--mcb-border); flex: 0 0 auto; }
    #mcb-settings .mcb-head-title { display: flex; align-items: baseline; gap: 7px; }
    #mcb-settings .mcb-head strong { font-size: 13.5px; font-weight: 650; }
    #mcb-settings .mcb-head span { color: var(--mcb-muted); font-size: 11px; }
    #mcb-close { appearance: none; border: 0; background: transparent; color: var(--mcb-muted); width: 24px; height: 24px; border-radius: 7px; cursor: pointer; font-size: 16px; line-height: 1; }
    #mcb-close:hover { background: var(--mcb-hover); color: var(--mcb-fg); }

    .mcb-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin: 10px 15px 4px; padding: 3px; border-radius: 11px; background: var(--mcb-input-bg); border: 1px solid var(--mcb-border); flex: 0 0 auto; }
    .mcb-tab { appearance: none; border: 0; background: transparent; color: var(--mcb-muted); padding: 5px 8px; border-radius: 8px; font-size: 12px; font-weight: 550; cursor: pointer; transition: background .15s ease, color .15s ease; }
    .mcb-tab.mcb-tab-active { background: var(--mcb-panel); color: var(--mcb-fg); box-shadow: 0 1px 4px rgba(15,20,35,.12); }

    .mcb-body { overflow-y: auto; overscroll-behavior: contain; padding: 8px 15px 14px; scrollbar-width: thin; }
    .mcb-pane[hidden] { display: none !important; }
    #mcb-settings .mcb-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 9px 0; }
    #mcb-settings .mcb-col { display: flex; flex-direction: column; gap: 5px; margin: 9px 0; }
    #mcb-settings .mcb-col-head { display: flex; align-items: center; justify-content: space-between; font-size: 12.5px; }
    #mcb-settings label { cursor: pointer; font-size: 12.5px; }
    .mcb-badge { color: var(--mcb-accent); font-weight: 650; font-size: 12px; font-variant-numeric: tabular-nums; background: color-mix(in srgb, var(--mcb-accent) 12%, transparent); padding: 2px 8px; border-radius: 999px; }
    .mcb-chips { display: flex; gap: 5px; flex-wrap: wrap; margin-top: 2px; }
    .mcb-chip { appearance: none; border: 1px solid var(--mcb-border); background: transparent; color: var(--mcb-muted); border-radius: 8px; padding: 3px 8px; font-size: 11.5px; cursor: pointer; font-variant-numeric: tabular-nums; }
    .mcb-chip:hover { background: var(--mcb-hover); color: var(--mcb-fg); }
    .mcb-chip.mcb-chip-on { border-color: var(--mcb-accent); color: var(--mcb-accent); background: color-mix(in srgb, var(--mcb-accent) 10%, transparent); }

    #mcb-settings select, #mcb-settings input[type="text"], #mcb-settings textarea {
      width: 100%; box-sizing: border-box; border: 1px solid var(--mcb-border); border-radius: 9px;
      background: var(--mcb-input-bg); color: var(--mcb-fg); padding: 6px 9px; font-size: 12.5px; font-family: inherit; outline: none;
    }
    #mcb-settings select:focus, #mcb-settings input[type="text"]:focus, #mcb-settings textarea:focus { border-color: var(--mcb-accent); }
    #mcb-settings textarea { resize: vertical; min-height: 50px; line-height: 1.45; font-size: 11.5px; }
    .mcb-seg { display: inline-flex; padding: 2px; border-radius: 9px; background: var(--mcb-input-bg); border: 1px solid var(--mcb-border); }
    .mcb-seg button { appearance: none; border: 0; background: transparent; color: var(--mcb-muted); padding: 3px 9px; border-radius: 7px; font-size: 11.5px; cursor: pointer; }
    .mcb-seg button.mcb-seg-on { background: var(--mcb-accent); color: #fff; font-weight: 550; }
    .mcb-preview { border: 1px solid var(--mcb-border); border-radius: 11px; background: var(--mcb-input-bg); padding: 9px 11px; margin: 6px 0 10px; }
    .mcb-preview-text { color: var(--mcb-fg); word-break: break-word; }
    .mcb-preview-code { margin-top: 6px; padding: 4px 7px; border-radius: 6px; background: color-mix(in srgb, currentColor 6%, transparent); font-size: 12px; color: var(--mcb-fg); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #mcb-settings details { margin-top: 8px; border-top: 1px solid var(--mcb-border); padding-top: 8px; }
    #mcb-settings summary { cursor: pointer; font-size: 12px; color: var(--mcb-muted); user-select: none; }
    #mcb-settings summary:hover { color: var(--mcb-fg); }

    #mcb-settings input[type="range"] { -webkit-appearance: none; appearance: none; width: 100%; height: 4px; border-radius: 999px; cursor: pointer; background: color-mix(in srgb, currentColor 16%, transparent); outline: none; }
    #mcb-settings input[type="range"]::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 16px; height: 16px; border-radius: 50%; background: #fff; border: 1px solid rgba(15,20,35,.16); box-shadow: 0 2px 6px rgba(15,20,35,.22); }
    #mcb-settings input[type="range"]::-moz-range-thumb { width: 16px; height: 16px; border-radius: 50%; background: #fff; border: 1px solid rgba(15,20,35,.16); box-shadow: 0 2px 6px rgba(15,20,35,.22); }
    #mcb-settings input[type="checkbox"] { -webkit-appearance: none; appearance: none; position: relative; width: 38px; height: 22px; flex: 0 0 auto; border-radius: 999px; cursor: pointer; outline: none; background: color-mix(in srgb, currentColor 18%, transparent); transition: background .18s ease; }
    #mcb-settings input[type="checkbox"]::after { content: ""; position: absolute; top: 2.5px; left: 2.5px; width: 17px; height: 17px; border-radius: 50%; background: #fff; box-shadow: 0 1.5px 5px rgba(15,20,35,.28); transition: transform .18s cubic-bezier(.2,.9,.3,1.15); }
    #mcb-settings input[type="checkbox"]:checked { background: var(--mcb-accent); }
    #mcb-settings input[type="checkbox"]:checked::after { transform: translateX(16px); }
    #mcb-settings button.mcb-btn { appearance: none; border: 1px solid var(--mcb-border); background: color-mix(in srgb, currentColor 4%, transparent); color: var(--mcb-fg); border-radius: 10px; padding: 6px 11px; cursor: pointer; font-size: 12px; font-weight: 550; }
    #mcb-settings button.mcb-btn:hover { background: var(--mcb-hover); }
    #mcb-settings button.mcb-btn:active { transform: scale(.96); }
    #mcb-settings .mcb-hint { color: var(--mcb-muted); font-size: 11px; line-height: 1.6; margin-top: 10px; padding-top: 9px; border-top: 1px solid var(--mcb-border); }
    #mcb-settings .mcb-hint kbd { font-family: inherit; font-size: 10.5px; padding: 1px 5px; border: 1px solid var(--mcb-border); border-bottom-width: 2px; border-radius: 5px; background: color-mix(in srgb, currentColor 5%, transparent); }

    .mcb-flash { outline: 2px solid var(--mcb-accent) !important; outline-offset: 4px; border-radius: 12px; }

    /* 两侧对话布局 */
    html.mcb-bubbles #hatch-chat-scroll [data-message-item] { box-sizing: border-box; overflow-wrap: anywhere; margin-block: 4px; }
    html.mcb-bubbles #hatch-chat-scroll [data-message-role="user"] { align-self: flex-end; max-width: min(80%, 900px); }
    html.mcb-bubbles #hatch-chat-scroll [data-message-role="assistant"] { align-self: flex-start; max-width: min(96%, 1080px); }
    html.mcb-bubbles #hatch-chat-scroll [data-message-grouped-with-previous] { margin-top: 1px; }
    html.mcb-bubbles #hatch-chat-scroll [data-message-grouped-with-next] { margin-bottom: 1px; }
    html.mcb-bubbles [data-mcb-actions],
    html.mcb-bubbles [data-message-item] [data-slot*="action" i],
    html.mcb-bubbles [data-message-item] [role="toolbar"] {
      position: static !important; transform: none !important; order: 999 !important;
      flex: 0 0 100% !important; display: flex !important; gap: 2px; margin-top: 6px !important; justify-content: flex-start;
    }
    html.mcb-bubbles [data-message-role="user"] [data-mcb-actions],
    html.mcb-bubbles [data-message-role="user"] [data-slot*="action" i],
    html.mcb-bubbles [data-message-role="user"] [role="toolbar"] { justify-content: flex-end; }
    html.mcb-bubbles [data-mcb-actions-parent] { flex-wrap: wrap !important; }
    html.mcb-bubbles [data-mcb-actions-mode="hover"] { opacity: 0; pointer-events: none; transition: opacity .15s ease; }
    html.mcb-bubbles [data-message-item]:hover [data-mcb-actions-mode="hover"],
    html.mcb-bubbles [data-message-item]:focus-within [data-mcb-actions-mode="hover"] { opacity: 1; pointer-events: auto; }
    @media (max-width: 900px) {
      html.mcb-bubbles #hatch-chat-scroll [data-message-role="user"] { max-width: 90%; }
      html.mcb-bubbles #hatch-chat-scroll [data-message-role="assistant"] { max-width: 100%; }
    }
  `;
  document.documentElement.appendChild(style);

  /* ---------------- 字体与外观应用 ---------------- */
  function syncWebFonts() {
    const urls = new Set();
    if (cfg.loadWebFont) {
      const b = FONT_PRESETS.find((p) => p.id === cfg.fontPreset);
      const m = MONO_PRESETS.find((p) => p.id === cfg.monoPreset);
      if (b?.url) urls.add(b.url);
      if (m?.url) urls.add(m.url);
    }
    for (const raw of String(cfg.customFontUrl || '').split(/[\n,]+/)) {
      const u = raw.trim();
      if (/^https?:\/\/\S+$/i.test(u)) urls.add(u);
    }
    const existing = new Map($$('link[data-mcb-font-link]', document.head).map((el) => [el.dataset.mcbFontLink, el]));
    for (const [u, el] of existing) if (!urls.has(u)) el.remove();
    for (const u of urls) {
      if (existing.has(u)) continue;
      const link = document.createElement('link');
      link.rel = 'stylesheet'; link.href = u; link.dataset.mcbFontLink = u;
      document.head.appendChild(link);
    }
  }

  function applyAppearance() {
    const doc = document.documentElement;
    doc.style.setProperty('--mcb-width', `${cfg.width}px`);
    doc.classList.toggle('mcb-bubbles', !!cfg.bubbles);
    doc.classList.toggle('mcb-polish', !!cfg.polish);

    const bf = resolveBodyFont(), mf = resolveMonoFont();
    doc.classList.toggle('mcb-font-body-on', !!bf);
    doc.classList.toggle('mcb-font-mono-on', !!mf);
    doc.classList.toggle('mcb-font-scope-chat', cfg.fontScope !== 'global');
    doc.classList.toggle('mcb-font-scope-global', cfg.fontScope === 'global');
    bf ? doc.style.setProperty('--mcb-font-body', bf) : doc.style.removeProperty('--mcb-font-body');
    mf ? doc.style.setProperty('--mcb-font-mono', mf) : doc.style.removeProperty('--mcb-font-mono');

    const hasSize = Number(cfg.fontSize) >= 13;
    doc.classList.toggle('mcb-font-size-on', hasSize);
    hasSize ? doc.style.setProperty('--mcb-font-size', `${cfg.fontSize}px`) : doc.style.removeProperty('--mcb-font-size');

    const hasLH = Number(cfg.lineHeight) >= 1.4;
    doc.classList.toggle('mcb-line-height-on', hasLH);
    hasLH ? doc.style.setProperty('--mcb-line-height', String(cfg.lineHeight)) : doc.style.removeProperty('--mcb-line-height');

    const hasLS = Number(cfg.letterSpacing) > 0;
    doc.classList.toggle('mcb-letter-spacing-on', hasLS);
    hasLS ? doc.style.setProperty('--mcb-letter-spacing', `${cfg.letterSpacing}em`) : doc.style.removeProperty('--mcb-letter-spacing');

    syncWebFonts();
  }
  applyAppearance();

  /* ---------------- DOM 发现 ---------------- */
  function findComposer() {
    const cands = $$('textarea, [contenteditable="true"], [role="textbox"]').filter(isVisible).filter((el) => !el.closest('#mcb-root'));
    if (!cands.length) return null;
    return cands.sort((a, b) => {
      const score = (r) => (r.top > innerHeight * 0.45 ? 10000 : 0) + r.width;
      return score(b.getBoundingClientRect()) - score(a.getBoundingClientRect());
    })[0];
  }

  function findScrollContainer() {
    const exact = document.getElementById('hatch-chat-scroll');
    if (exact) return exact;
    let best = null, bestArea = 0;
    for (const el of $$('main, section, div')) {
      if (el.closest('#mcb-root')) continue;
      if (!/(auto|scroll)/.test(getComputedStyle(el).overflowY)) continue;
      if (el.scrollHeight <= el.clientHeight + 40) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 420 || r.height < 300) continue;
      if (r.width * r.height > bestArea) { bestArea = r.width * r.height; best = el; }
    }
    return best;
  }

  const isCenteredColumn = (el) => {
    const r = el.getBoundingClientRect();
    return r.width >= 520 && r.width <= 1040 && Math.abs(r.left + r.width / 2 - innerWidth / 2) < innerWidth * 0.20;
  };
  const markWide = (el, kind) => {
    if (el && el !== document.body && el !== document.documentElement && !el.closest('#mcb-root') && !el.dataset.mcbWide) {
      el.dataset.mcbWide = kind;
    }
  };

  function widenFromAncestors(startEl) {
    for (let depth = 0, el = startEl; el && depth < 14; depth++, el = el.parentElement) {
      if (el === document.body || el === document.documentElement) break;
      const cs = getComputedStyle(el), maxW = px(cs.maxWidth), r = el.getBoundingClientRect();
      if (Number.isFinite(maxW) && maxW >= 520 && maxW <= 1040 && isCenteredColumn(el)) markWide(el, 'max');
      else if (depth >= 1 && r.width >= 560 && r.width <= 980 && isCenteredColumn(el) &&
               el.parentElement && el.parentElement.getBoundingClientRect().width > r.width + 120 && cs.position !== 'fixed') {
        markWide(el, 'width');
      }
    }
  }

  let observedScrollEl = null;
  const scrollRO = typeof ResizeObserver === 'function' ? new ResizeObserver(() => updateAvailableWidth(observedScrollEl)) : null;
  function updateAvailableWidth(scrollEl) {
    if (!scrollEl) return;
    const reserve = cfg.timeline && innerWidth > 900 ? 72 : 36;
    const avail = Math.max(560, Math.floor(scrollEl.getBoundingClientRect().width - reserve));
    document.documentElement.style.setProperty('--mcb-available', `${avail}px`);
  }

  function discoverAndWiden() {
    const scrollEl = findScrollContainer();
    if (scrollEl) {
      updateAvailableWidth(scrollEl);
      if (scrollRO && observedScrollEl !== scrollEl) {
        if (observedScrollEl) scrollRO.unobserve(observedScrollEl);
        observedScrollEl = scrollEl;
        scrollRO.observe(scrollEl);
      }
    }
    const columns = $$('[data-hatch-chat-column]');
    if (columns.length) { columns.forEach((el) => markWide(el, 'max')); return findComposer(); }
    const composer = findComposer();
    if (composer) widenFromAncestors(composer);
    for (const el of $$('div, section, article', $('main') || document.body)) {
      if (el.closest('#mcb-root, [role="dialog"], nav, aside, header, footer')) continue;
      const maxW = px(getComputedStyle(el).maxWidth);
      if (Number.isFinite(maxW) && maxW >= 520 && maxW <= 1040 && isVisible(el) && isCenteredColumn(el) && el.getBoundingClientRect().height >= 60) {
        markWide(el, 'max');
      }
    }
    return composer;
  }

  /* ---------------- 用户消息枚举 ---------------- */
  const EXPLICIT_USER_SELECTORS = [
    '[data-message-item][data-message-role="user"]', '[data-message-role="user"]',
    '[data-message-author-role="user"]', '[data-role="user"]', '[data-author="user"]',
    '[data-sender="user"]', '[data-testid*="user-message" i]', '[data-testid*="user_message" i]',
    '[class*="user-message" i]', '[class*="userMessage" i]',
    '[aria-label*="You said" i]', '[aria-label*="你的消息"]',
  ];

  const dedupeNested = (els) => {
    const sorted = [...new Set(els)].filter(Boolean);
    return sorted.filter((el) => !sorted.some((o) => o !== el && o.contains(el) && cleanText(o) === cleanText(el)));
  };

  function hasPaintedBackground(el) {
    const cs = getComputedStyle(el);
    if (cs.backgroundImage && cs.backgroundImage !== 'none') return true;
    const bg = (cs.backgroundColor || '').trim();
    if (!bg || bg === 'transparent') return false;
    const rgba = bg.match(/^rgba\(([^)]+)\)$/);
    if (rgba) { const p = rgba[1].split(',').map(parseFloat); return (p.length === 4 ? p[3] : 1) >= 0.04; }
    const slash = bg.match(/\/\s*([\d.]+)(%?)\s*\)$/);
    if (slash) return parseFloat(slash[1]) / (slash[2] === '%' ? 100 : 1) >= 0.04;
    return true;
  }

  function isUserBubble(el, rowRect) {
    if (el.closest('#mcb-root, nav, aside, header, [role="dialog"]') || el.matches('pre, code, table')) return false;
    if (el.querySelector('textarea, [contenteditable="true"], [role="textbox"]')) return false;
    const text = cleanText(el);
    if (!text || text.length > 8000) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 36 || r.height < 22 || r.height > 720 || r.width > rowRect.width * 0.94) return false;
    const radius = px(getComputedStyle(el).borderTopLeftRadius);
    if (!Number.isFinite(radius) || radius < 10 || !hasPaintedBackground(el)) return false;
    return (rowRect.right - r.right) <= 64 && ((r.left - rowRect.left) >= 32 || r.width <= rowRect.width * 0.72);
  }

  const findMessageLog = () => $('#hatch-chat-scroll [role="log"]') || $('[data-hatch-chat-column][role="log"]') || $('[role="log"]');
  function messagePreview(el) {
    const raw = cleanText(el.querySelector?.('[data-message-accessibility-surrogate]')) || cleanText(el);
    return raw.replace(/^(用户消息|助手消息|你|You)\s*[:：]\s*/i, '').trim();
  }

  function findUserMessages(scrollEl) {
    for (const sel of EXPLICIT_USER_SELECTORS) {
      const hits = $$(sel).filter((el) => !el.closest('#mcb-root') && (messagePreview(el) || el.dataset.messageId));
      if (hits.length) return { messages: dedupeNested(hits), via: sel };
    }
    const logEl = findMessageLog();
    if (logEl) {
      const bubbles = [];
      for (const row of logEl.children) {
        if (!(row instanceof Element) || row.closest('#mcb-root')) continue;
        const rowText = cleanText(row), rowRect = row.getBoundingClientRect();
        if (!rowText || rowRect.width < 200) continue;
        const cands = [row, ...$$('div, article, section, p', row)]
          .filter((el) => isUserBubble(el, rowRect))
          .filter((el) => cleanText(el).length >= Math.min(rowText.length * 0.55, rowText.length - 24));
        if (!cands.length) continue;
        const outer = cands.filter((el) => !cands.some((o) => o !== el && o.contains(el)));
        outer.sort((a, b) => cleanText(b).length - cleanText(a).length);
        bubbles.push(outer[0]);
      }
      if (bubbles.length) return { messages: bubbles, via: 'hatch-log-bubble' };
    }
    const scope = logEl || scrollEl || $('main') || document.body;
    const scopeRect = scope.getBoundingClientRect();
    const composer = findComposer();
    const composerTop = composer ? composer.getBoundingClientRect().top : Infinity;
    const cands = $$('div, p, article, section', scope).filter((el) => {
      const r = el.getBoundingClientRect();
      return !(r.bottom > composerTop + 4 && r.top > innerHeight * 0.6) && isUserBubble(el, scopeRect);
    });
    const outer = cands.filter((el) => !cands.some((o) => o !== el && o.contains(el)));
    outer.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1);
    return { messages: outer, via: 'heuristic-bubble' };
  }

  /* ---------------- UI 构建 ---------------- */
  const renderOptions = (list) => list.map((p) => `<option value="${p.id}">${p.label}</option>`).join('');
  const root = document.createElement('div');
  root.id = 'mcb-root';
  root.innerHTML = `
    <nav id="mcb-timeline" aria-label="对话 Timeline" hidden>
      <div id="mcb-panel-list">
        <div class="mcb-list-head">
          <span id="mcb-list-count">对话目录</span>
          <div class="mcb-list-nav">
            <button class="mcb-mini-btn" id="mcb-jump-top" type="button" title="回到顶部">↑ 顶</button>
            <button class="mcb-mini-btn" id="mcb-jump-bottom" type="button" title="直达底部">↓ 底</button>
          </div>
        </div>
        <div id="mcb-list-body" role="list"></div>
      </div>
      <div id="mcb-ticks"></div>
    </nav>

    <button id="mcb-fab" type="button" title="Muse 美化设置（Alt+W 宽度 · Alt+T 目录 · Alt+F 字体）" aria-label="Muse 美化设置">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
        <path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.4" fill="currentColor" stroke="none"/><circle cx="9" cy="17" r="2.4" fill="currentColor" stroke="none"/>
      </svg><span id="mcb-fab-label"></span>
    </button>

    <div id="mcb-settings" hidden>
      <div class="mcb-head">
        <div class="mcb-head-title"><strong>Muse 美化</strong><span>v0.9</span></div>
        <button id="mcb-close" type="button" aria-label="关闭设置">×</button>
      </div>
      <div class="mcb-tabs" role="tablist">
        <button class="mcb-tab mcb-tab-active" data-tab="layout" type="button" role="tab">布局与美化</button>
        <button class="mcb-tab" data-tab="font" type="button" role="tab">自定义字体</button>
      </div>
      <div class="mcb-body">
        <div class="mcb-pane" data-pane="layout">
          <div class="mcb-col">
            <div class="mcb-col-head"><span>聊天列宽度</span><span class="mcb-badge" id="mcb-width-val"></span></div>
            <input id="mcb-width-range" type="range" min="${MIN_W}" max="${MAX_W}" step="20">
            <div class="mcb-chips" id="mcb-width-chips">
              ${WIDTH_PRESETS.map((w) => `<button class="mcb-chip" type="button" data-w="${w}">${w}</button>`).join('')}
            </div>
          </div>
          <div class="mcb-row"><label for="mcb-timeline-toggle">右侧 Timeline 目录</label><input id="mcb-timeline-toggle" type="checkbox"></div>
          <div class="mcb-row"><label for="mcb-bubbles-toggle">两侧对话布局</label><input id="mcb-bubbles-toggle" type="checkbox"></div>
          <div class="mcb-row"><label for="mcb-polish-toggle">阅读排版与视觉增强</label><input id="mcb-polish-toggle" type="checkbox"></div>
          <div class="mcb-row">
            <button class="mcb-btn" id="mcb-diag" type="button">复制诊断信息</button>
            <button class="mcb-btn" id="mcb-reset" type="button">全部恢复默认</button>
          </div>
          <div class="mcb-hint"><kbd>Alt</kbd>+<kbd>W</kbd> 切宽度 · <kbd>Alt</kbd>+<kbd>T</kbd> 目录 · <kbd>Alt</kbd>+<kbd>F</kbd> 字体</div>
        </div>

        <div class="mcb-pane" data-pane="font" hidden>
          <div class="mcb-preview" aria-label="字体实时预览">
            <div class="mcb-preview-text" id="mcb-preview-text">落霞与孤鹜齐飞，Muse 排版预览 12345</div>
            <div class="mcb-preview-code" id="mcb-preview-code">const muse = () =&gt; "0O 1lI != ===";</div>
          </div>
          <div class="mcb-col">
            <label for="mcb-font-preset">正文字体</label>
            <select id="mcb-font-preset">${renderOptions(FONT_PRESETS)}</select>
          </div>
          <div class="mcb-col" id="mcb-custom-font-wrap" hidden>
            <label for="mcb-custom-font">自定义正文字体名（逗号分隔）</label>
            <input id="mcb-custom-font" type="text" placeholder="如：LXGW WenKai, 得意黑, PingFang SC">
          </div>
          <div class="mcb-col">
            <label for="mcb-mono-preset">代码 / 等宽字体</label>
            <select id="mcb-mono-preset">${renderOptions(MONO_PRESETS)}</select>
          </div>
          <div class="mcb-col" id="mcb-custom-mono-wrap" hidden>
            <label for="mcb-custom-mono">自定义代码字体名（逗号分隔）</label>
            <input id="mcb-custom-mono" type="text" placeholder="如：Maple Mono NF CN, JetBrains Mono">
          </div>
          <div class="mcb-row">
            <span>作用范围</span>
            <div class="mcb-seg" id="mcb-scope-seg">
              <button type="button" data-scope="chat">仅聊天区</button>
              <button type="button" data-scope="global">全局页面</button>
            </div>
          </div>
          <div class="mcb-col">
            <div class="mcb-col-head"><span>正文字号</span><span class="mcb-badge" id="mcb-fontsize-val">默认</span></div>
            <input id="mcb-fontsize-range" type="range" min="12.5" max="20" step="0.5">
          </div>
          <div class="mcb-col">
            <div class="mcb-col-head"><span>正文行高</span><span class="mcb-badge" id="mcb-lh-val">默认</span></div>
            <input id="mcb-lh-range" type="range" min="1.35" max="2.1" step="0.05">
          </div>
          <div class="mcb-col">
            <div class="mcb-col-head"><span>字间距</span><span class="mcb-badge" id="mcb-ls-val">默认</span></div>
            <input id="mcb-ls-range" type="range" min="0" max="0.08" step="0.01">
          </div>
          <div class="mcb-row"><label for="mcb-webfont-toggle">自动加载在线 WebFont</label><input id="mcb-webfont-toggle" type="checkbox"></div>
          <details>
            <summary>自定义在线字体 CSS 链接（可选）</summary>
            <div class="mcb-col">
              <textarea id="mcb-font-url" placeholder="粘贴 Google Fonts 或中文网字计划 CSS 链接，每行一个"></textarea>
            </div>
          </details>
          <div class="mcb-row" style="margin-top:11px;">
            <button class="mcb-btn" id="mcb-font-reset" type="button" style="width:100%;">重置字体设置</button>
          </div>
          <div class="mcb-hint">滑块拉至最左端恢复「网站默认」；本机已装字体零延迟生效。</div>
        </div>
      </div>
    </div>`;
  document.body.appendChild(root);

  const timelineEl = $('#mcb-timeline', root), ticksEl = $('#mcb-ticks', root);
  const listEl = $('#mcb-list-body', root), listCountEl = $('#mcb-list-count', root);
  const settingsEl = $('#mcb-settings', root);

  /* ---------------- Timeline 渲染与交互 ---------------- */
  let currentMessages = [], renderedSignature = '', currentVia = '', activeIndex = -1;

  function jumpTo(el, idx) {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    el.classList.add('mcb-flash');
    setTimeout(() => el.classList.remove('mcb-flash'), 1400);
    setActive(idx);
  }

  function setActive(idx) {
    if (idx === activeIndex) return;
    activeIndex = idx;
    const ticks = $$('.mcb-tick', ticksEl), items = $$('.mcb-item', listEl);
    ticks.forEach((t, i) => t.classList.toggle('mcb-active', i === idx));
    items.forEach((t, i) => t.classList.toggle('mcb-active', i === idx));
    const keepInView = (box, el) => {
      if (!box || !el) return;
      const top = el.offsetTop, bottom = top + el.offsetHeight;
      if (top < box.scrollTop) box.scrollTop = top - 8;
      else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight + 8;
    };
    keepInView(ticksEl, ticks[idx]);
    if (timelineEl.matches(':hover, :focus-within')) keepInView(listEl, items[idx]);
  }

  function updateActiveByScroll() {
    if (!currentMessages.length) return;
    const probe = innerHeight * 0.38;
    let idx = 0;
    currentMessages.forEach((el, i) => { if (el.getBoundingClientRect().top <= probe) idx = i; });
    setActive(idx);
  }

  function renderTimeline() {
    const { messages, via } = findUserMessages(findScrollContainer());
    const prev = currentMessages;
    currentMessages = messages; currentVia = via;
    const show = cfg.timeline && messages.length >= 2 && innerWidth > 900;
    timelineEl.hidden = !show;
    if (!show) { ticksEl.innerHTML = ''; listEl.innerHTML = ''; renderedSignature = ''; return; }

    const sig = messages.map((el) => el.dataset.messageId || messagePreview(el).slice(0, 40)).join('|');
    if (sig === renderedSignature && prev.length === messages.length && prev.every((el, i) => el === messages[i])) {
      updateActiveByScroll(); return;
    }
    renderedSignature = sig;
    listCountEl.textContent = `共 ${messages.length} 条提问`;
    ticksEl.style.gap = messages.length > 120 ? '2px' : messages.length > 60 ? '3px' : messages.length > 32 ? '5px' : '7px';
    ticksEl.innerHTML = ''; listEl.innerHTML = '';
    messages.forEach((el, i) => {
      const text = messagePreview(el) || '（图片 / 附件）';
      const tick = document.createElement('button');
      tick.type = 'button'; tick.className = 'mcb-tick'; tick.title = text.slice(0, 80);
      tick.setAttribute('aria-label', `跳转到第 ${i + 1} 条提问：${text.slice(0, 40)}`);
      tick.addEventListener('click', () => jumpTo(el, i));
      ticksEl.appendChild(tick);

      const item = document.createElement('button');
      item.type = 'button'; item.className = 'mcb-item'; item.setAttribute('role', 'listitem');
      item.innerHTML = `<span class="mcb-no">${i + 1}</span><span class="mcb-txt"></span>`;
      item.querySelector('.mcb-txt').textContent = text.slice(0, 140);
      item.addEventListener('click', () => jumpTo(el, i));
      listEl.appendChild(item);
    });
    activeIndex = -1;
    updateActiveByScroll();
  }

  const scrollEdge = (bottom) => {
    const s = findScrollContainer();
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (s) s.scrollTo({ top: bottom ? s.scrollHeight : 0, behavior });
    else window.scrollTo({ top: bottom ? document.documentElement.scrollHeight : 0, behavior });
  };
  $('#mcb-jump-top', root).addEventListener('click', () => scrollEdge(false));
  $('#mcb-jump-bottom', root).addEventListener('click', () => scrollEdge(true));

  /* ---------------- 深色模式适配（兼容 Tailwind v4 oklch） ---------------- */
  let colorProbeCtx = null;
  function colorLuminance(colorStr) {
    if (!colorStr || colorStr === 'transparent') return null;
    const m = colorStr.match(/^rgba?\(([^)]+)\)$/);
    if (m) {
      const [r, g, b, a = 1] = m[1].split(',').map(parseFloat);
      return a < 0.1 ? null : (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    }
    try {
      if (!colorProbeCtx) {
        const c = document.createElement('canvas'); c.width = c.height = 1;
        colorProbeCtx = c.getContext('2d', { willReadFrequently: true });
      }
      colorProbeCtx.clearRect(0, 0, 1, 1);
      colorProbeCtx.fillStyle = colorStr;
      colorProbeCtx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = colorProbeCtx.getImageData(0, 0, 1, 1).data;
      return a < 25 ? null : (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    } catch { return null; }
  }

  function syncTheme() {
    const doc = document.documentElement;
    const attr = (doc.dataset.theme || document.body?.dataset?.theme || '').toLowerCase();
    let dark;
    if (doc.classList.contains('dark') || attr === 'dark') dark = true;
    else if (doc.classList.contains('light') || attr === 'light') dark = false;
    else {
      const lum = colorLuminance(getComputedStyle(document.body).backgroundColor)
               ?? colorLuminance(getComputedStyle(doc).backgroundColor);
      dark = lum !== null ? lum < 0.42 : matchMedia('(prefers-color-scheme: dark)').matches;
    }
    root.classList.toggle('mcb-dark', dark);
    doc.classList.toggle('mcb-dark', dark);
  }

  /* ---------------- 诊断 ---------------- */
  const describe = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    return {
      tag: el.tagName.toLowerCase(), id: el.id || undefined,
      class: String(el.className || '').slice(0, 140) || undefined,
      rect: { w: Math.round(r.width), h: Math.round(r.height), left: Math.round(r.left), top: Math.round(r.top) },
      maxWidth: cs.maxWidth, fontFamily: cs.fontFamily, fontSize: cs.fontSize, lineHeight: cs.lineHeight,
    };
  };
  function diagnostics() {
    const scrollEl = findScrollContainer(), logEl = findMessageLog();
    return {
      version: '0.9.0', url: location.href, viewport: { w: innerWidth, h: innerHeight }, cfg,
      resolvedFonts: {
        body: resolveBodyFont() || '(default)', mono: resolveMonoFont() || '(default)',
        loadedLinks: $$('link[data-mcb-font-link]', document.head).map((l) => l.href),
      },
      composer: describe(findComposer()), scrollContainer: describe(scrollEl),
      chatColumns: $$('[data-hatch-chat-column]').length, timelineVisible: !timelineEl.hidden,
      userMessages: { count: currentMessages.length, via: currentVia, previews: currentMessages.slice(0, 5).map((e) => messagePreview(e).slice(0, 60)) },
      messageRowCount: logEl ? logEl.children.length : 0, actionBarsMarked: $$('[data-mcb-actions]').length,
    };
  }
  window.__MUSE_BEAUTIFY_DEBUG__ = diagnostics;

  /* ---------------- 设置面板交互 ---------------- */
  const el = {
    range: $('#mcb-width-range', root), widthVal: $('#mcb-width-val', root), fabLabel: $('#mcb-fab-label', root),
    timeline: $('#mcb-timeline-toggle', root), bubbles: $('#mcb-bubbles-toggle', root), polish: $('#mcb-polish-toggle', root),
    fontPreset: $('#mcb-font-preset', root), customFontWrap: $('#mcb-custom-font-wrap', root), customFont: $('#mcb-custom-font', root),
    monoPreset: $('#mcb-mono-preset', root), customMonoWrap: $('#mcb-custom-mono-wrap', root), customMono: $('#mcb-custom-mono', root),
    fsRange: $('#mcb-fontsize-range', root), fsVal: $('#mcb-fontsize-val', root),
    lhRange: $('#mcb-lh-range', root), lhVal: $('#mcb-lh-val', root),
    lsRange: $('#mcb-ls-range', root), lsVal: $('#mcb-ls-val', root),
    webFont: $('#mcb-webfont-toggle', root), fontUrl: $('#mcb-font-url', root),
    previewText: $('#mcb-preview-text', root), previewCode: $('#mcb-preview-code', root),
  };

  const switchTab = (name) => {
    $$('.mcb-tab', root).forEach((b) => b.classList.toggle('mcb-tab-active', b.dataset.tab === name));
    $$('.mcb-pane', root).forEach((p) => { p.hidden = p.dataset.pane !== name; });
  };
  $$('.mcb-tab', root).forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  const openSettings = (tab) => { settingsEl.hidden = false; if (tab) switchTab(tab); syncSettingsUI(); };

  function updatePreview() {
    el.previewText.style.fontFamily = resolveBodyFont() || '';
    el.previewText.style.fontSize = cfg.fontSize >= 13 ? `${cfg.fontSize}px` : '14px';
    el.previewText.style.lineHeight = cfg.lineHeight >= 1.4 ? String(cfg.lineHeight) : '1.6';
    el.previewText.style.letterSpacing = cfg.letterSpacing > 0 ? `${cfg.letterSpacing}em` : 'normal';
    el.previewCode.style.fontFamily = resolveMonoFont() || 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  }

  function syncSettingsUI() {
    el.range.value = String(cfg.width);
    el.widthVal.textContent = el.fabLabel.textContent = `${cfg.width}px`;
    $$('#mcb-width-chips .mcb-chip', root).forEach((c) => c.classList.toggle('mcb-chip-on', Number(c.dataset.w) === cfg.width));
    el.timeline.checked = !!cfg.timeline; el.bubbles.checked = !!cfg.bubbles; el.polish.checked = !!cfg.polish;
    el.fontPreset.value = cfg.fontPreset; el.customFontWrap.hidden = cfg.fontPreset !== 'custom'; el.customFont.value = cfg.customFont;
    el.monoPreset.value = cfg.monoPreset; el.customMonoWrap.hidden = cfg.monoPreset !== 'custom'; el.customMono.value = cfg.customMono;
    $$('#mcb-scope-seg button', root).forEach((b) => b.classList.toggle('mcb-seg-on', b.dataset.scope === cfg.fontScope));
    el.fsRange.value = cfg.fontSize >= 13 ? String(cfg.fontSize) : '12.5';
    el.fsVal.textContent = cfg.fontSize >= 13 ? `${cfg.fontSize}px` : '默认';
    el.lhRange.value = cfg.lineHeight >= 1.4 ? String(cfg.lineHeight) : '1.35';
    el.lhVal.textContent = cfg.lineHeight >= 1.4 ? Number(cfg.lineHeight).toFixed(2) : '默认';
    el.lsRange.value = String(cfg.letterSpacing || 0);
    el.lsVal.textContent = cfg.letterSpacing > 0 ? `${Number(cfg.letterSpacing).toFixed(2)}em` : '默认';
    el.webFont.checked = !!cfg.loadWebFont; el.fontUrl.value = cfg.customFontUrl || '';
    updatePreview();
  }

  const commit = () => { saveCfg(); applyAppearance(); syncSettingsUI(); };
  el.range.addEventListener('input', () => { cfg.width = clamp(Number(el.range.value), MIN_W, MAX_W); commit(); });
  $$('#mcb-width-chips .mcb-chip', root).forEach((c) => c.addEventListener('click', () => { cfg.width = clamp(Number(c.dataset.w), MIN_W, MAX_W); commit(); }));
  el.timeline.addEventListener('change', () => { cfg.timeline = el.timeline.checked; saveCfg(); updateAvailableWidth(findScrollContainer()); renderTimeline(); });
  el.bubbles.addEventListener('change', () => { cfg.bubbles = el.bubbles.checked; commit(); if (cfg.bubbles) markActionBars(); });
  el.polish.addEventListener('change', () => { cfg.polish = el.polish.checked; commit(); });

  el.fontPreset.addEventListener('change', () => { cfg.fontPreset = el.fontPreset.value; commit(); if (cfg.fontPreset === 'custom') el.customFont.focus(); });
  el.customFont.addEventListener('input', debounce(() => { cfg.customFont = el.customFont.value; saveCfg(); applyAppearance(); updatePreview(); }, 180));
  el.monoPreset.addEventListener('change', () => { cfg.monoPreset = el.monoPreset.value; commit(); if (cfg.monoPreset === 'custom') el.customMono.focus(); });
  el.customMono.addEventListener('input', debounce(() => { cfg.customMono = el.customMono.value; saveCfg(); applyAppearance(); updatePreview(); }, 180));
  $$('#mcb-scope-seg button', root).forEach((b) => b.addEventListener('click', () => { cfg.fontScope = b.dataset.scope; commit(); }));
  el.fsRange.addEventListener('input', () => { const v = Number(el.fsRange.value); cfg.fontSize = v < 13 ? 0 : v; commit(); });
  el.lhRange.addEventListener('input', () => { const v = Number(el.lhRange.value); cfg.lineHeight = v < 1.4 ? 0 : Number(v.toFixed(2)); commit(); });
  el.lsRange.addEventListener('input', () => { cfg.letterSpacing = Number(Number(el.lsRange.value).toFixed(2)); commit(); });
  el.webFont.addEventListener('change', () => { cfg.loadWebFont = el.webFont.checked; commit(); });
  el.fontUrl.addEventListener('input', debounce(() => { cfg.customFontUrl = el.fontUrl.value; saveCfg(); syncWebFonts(); }, 350));

  $('#mcb-font-reset', root).addEventListener('click', () => {
    Object.assign(cfg, {
      fontPreset: DEFAULTS.fontPreset, customFont: '', monoPreset: DEFAULTS.monoPreset, customMono: '',
      fontScope: DEFAULTS.fontScope, fontSize: 0, lineHeight: 0, letterSpacing: 0,
      loadWebFont: DEFAULTS.loadWebFont, customFontUrl: '',
    });
    commit();
  });
  $('#mcb-fab', root).addEventListener('click', () => { settingsEl.hidden = !settingsEl.hidden; if (!settingsEl.hidden) syncSettingsUI(); });
  $('#mcb-close', root).addEventListener('click', () => { settingsEl.hidden = true; });
  document.addEventListener('click', (e) => { if (!settingsEl.hidden && !root.contains(e.target)) settingsEl.hidden = true; });
  $('#mcb-reset', root).addEventListener('click', () => { cfg = { ...DEFAULTS }; commit(); refresh(); });
  $('#mcb-diag', root).addEventListener('click', async (e) => {
    const text = JSON.stringify(diagnostics(), null, 2);
    console.log('[Muse 美化] 诊断信息\n', text);
    try { await navigator.clipboard.writeText(text); e.target.textContent = '已复制 ✓'; }
    catch { e.target.textContent = '见控制台'; }
    setTimeout(() => { e.target.textContent = '复制诊断信息'; }, 1600);
  });

  /* ---------------- 快捷键 / 菜单 ---------------- */
  function cycleWidth() {
    cfg.width = WIDTH_PRESETS.find((w) => w > cfg.width + 10) ?? WIDTH_PRESETS[0];
    commit();
  }
  const toggleTimelineAction = () => {
    cfg.timeline = !cfg.timeline; saveCfg(); syncSettingsUI(); updateAvailableWidth(findScrollContainer()); renderTimeline();
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !settingsEl.hidden) { settingsEl.hidden = true; return; }
    if (!e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.code === 'KeyW') { e.preventDefault(); cycleWidth(); }
    if (e.code === 'KeyT') { e.preventDefault(); toggleTimelineAction(); }
    if (e.code === 'KeyF') {
      e.preventDefault();
      if (!settingsEl.hidden && $('.mcb-tab[data-tab="font"]', root).classList.contains('mcb-tab-active')) settingsEl.hidden = true;
      else openSettings('font');
    }
  });
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('字体与美化设置 (Alt+F)', () => openSettings('font'));
    GM_registerMenuCommand('切换聊天宽度 (Alt+W)', cycleWidth);
    GM_registerMenuCommand('开关 Timeline (Alt+T)', toggleTimelineAction);
  }

  /* ---------------- hover 操作栏定位 ---------------- */
  const ACTION_LABEL = /react|reaction|reply|more|表情|回复|更多/i;
  function markActionBars(targetRow = null) {
    if (!cfg.bubbles) return;
    const rows = targetRow ? [targetRow] : $$('#hatch-chat-scroll [data-message-item]');
    for (const row of rows) {
      if (!targetRow && row.dataset.mcbActionDone === '1') continue;
      const rowRect = row.getBoundingClientRect();
      const buttons = $$('button', row).filter((btn) => {
        if (btn.closest('[data-mcb-actions]')) return false;
        if (ACTION_LABEL.test(`${btn.getAttribute('aria-label') || ''} ${btn.title || ''}`)) return true;
        if (btn.querySelector('svg') && !cleanText(btn)) {
          const r = btn.getBoundingClientRect();
          return r.width > 0 && rowRect.right - r.right < 96;
        }
        return false;
      });
      const containers = new Set();
      for (const btn of buttons) {
        let cur = btn.parentElement, top = null;
        while (cur && cur !== row && cleanText(cur).length < 30) { top = cur; cur = cur.parentElement; }
        if (top) containers.add(top);
      }
      if (containers.size) row.dataset.mcbActionDone = '1';
      for (const c of containers) {
        c.dataset.mcbActions = 'true';
        if (getComputedStyle(c).display === 'none') c.dataset.mcbActionsMode = 'hover';
        if (c.parentElement && /flex/.test(getComputedStyle(c.parentElement).display)) {
          c.parentElement.dataset.mcbActionsParent = 'true';
        }
      }
    }
  }
  let lastActionScan = 0;
  document.addEventListener('mouseover', (e) => {
    if (!cfg.bubbles) return;
    const row = e.target instanceof Element && e.target.closest('[data-message-item]');
    if (!row || row.dataset.mcbActionDone === '1') return;
    const now = Date.now();
    if (now - lastActionScan < 180) return;
    lastActionScan = now;
    requestAnimationFrame(() => markActionBars(row));
  }, { passive: true });

  /* ---------------- 生命周期 ---------------- */
  function refresh() { syncTheme(); discoverAndWiden(); markActionBars(); renderTimeline(); }
  const refreshDebounced = debounce(refresh, 750);
  const refreshFast = debounce(refresh, 240);

  let lastHref = location.href;
  function checkRouteChange() {
    if (location.href !== lastHref) {
      lastHref = location.href; renderedSignature = ''; activeIndex = -1; refreshFast();
    }
  }

  new MutationObserver((mutations) => {
    checkRouteChange();
    const relevant = mutations.some((m) => {
      const t = m.target instanceof Element ? m.target : m.target.parentElement;
      if (!t || t.closest('#mcb-root')) return false;
      if (t.closest('[role="log"]')) return true;
      return [...m.addedNodes].some((n) => n instanceof Element && (n.matches?.('[data-message-item], [role="log"]') || n.querySelector?.('[data-message-item]')));
    });
    if (relevant) refreshDebounced();
  }).observe(document.body, { childList: true, subtree: true });

  new MutationObserver(() => syncTheme()).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });

  let scrollRaf = 0;
  document.addEventListener('scroll', () => {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; updateActiveByScroll(); });
  }, { capture: true, passive: true });
  addEventListener('resize', refreshDebounced);
  addEventListener('popstate', checkRouteChange);
  setInterval(checkRouteChange, 1000);

  syncSettingsUI();
  applyAppearance();
  refresh();
  [600, 1500, 3000].forEach((ms) => setTimeout(refresh, ms));
})();
