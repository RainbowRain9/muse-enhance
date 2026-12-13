// ==UserScript==
// @name         Muse Chat 美化：宽屏 + Timeline + 字体 + 背景 + Phycat 渲染
// @namespace    local.muse.beautify
// @version      0.11.1
// @description  美化 Muse Chat：Phycat 风格 Markdown 渲染（Callout 提示框解析与折叠水印、==高亮== 与强调色加粗、6 套主题配色、胶囊标题与菱形分割线）、自定义背景（渐变/纯色/图片/本地上传 + 毛玻璃）、自定义字体、宽屏聊天列、DeepSeek 式右侧 Timeline。
// @author       Herberht (local)
// @match        *://muse.ai/*
// @match        *://*.muse.ai/*
// @match        *://museai.com/*
// @match        *://*.museai.com/*
// @run-at       document-idle
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

(() => {
  'use strict';
  if (window.top !== window.self) return;

  const lastErrors = [];
  function safeRun(label, fn) {
    try { return fn(); }
    catch (err) {
      const msg = `${label}: ${err?.message || String(err)}`;
      lastErrors.push(msg);
      if (lastErrors.length > 20) lastErrors.shift();
      console.error('[Muse 美化]', label, err);
      return undefined;
    }
  }

  function boot() {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', boot, { once: true });
      return;
    }
    // 清理可能残留的旧版节点，防止重复安装冲突
    for (const id of ['mcb-style', 'mcb-root', 'mcb-bg-layer']) {
      document.getElementById(id)?.remove();
    }

  /* ------------------------------------------------------------------ *
   * v0.11 升级说明（基于实测 DOM：[data-hatch-chat-column] / #hatch-chat-scroll）
   *   1. Phycat Markdown 风格渲染（参考 obsidian-theme-phycat / typora-theme-phycat）：
   *      - Callout 提示框解析：自动识别 > [!note|tip|warning|important|caution|danger|
   *        bug|success|question|abstract|example|quote|info|todo|failure]（含 +/- 折叠），
   *        渲染为 Phycat 彩色卡片 + 标题栏 + 角落水印，保持 React DOM 安全可逆。
   *      - 加粗与高亮：强调色加粗悬停发光；自动解析 ==高亮文本== 与 ==**加粗高亮**==
   *        （排除代码与数学公式），还原 Phycat 荧光笔渐层涂抹效果；波浪下划线斜体。
   *      - 完整排版：6 套 Phycat 配色（薄荷青/樱花粉/晴空蓝/森语绿/紫梅韵/暖橘秋）、
   *        胶囊 H2 标题、渐变 H1 下划线、菱形分割线、主题色表格与悬停高亮，Alt+P 直达。
   *   2. 自定义背景（v0.10）：渐变预设 / 纯色 / 网络图片 / 本地上传（IndexedDB）+
   *      模糊遮罩 + 作用域 + 毛玻璃卡片保护，Alt+B 直达。
   *   3. 自定义字体（v0.9）：正文/代码双通道 + 在线 WebFont + 字号/行高/字间距，Alt+F 直达。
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
    // 自定义背景
    bgMode: 'off',          // 'off' | 'preset' | 'color' | 'image'
    bgPreset: 'aurora-mist',
    bgColor: '#f6f3ec',
    bgImageUrl: '',
    bgHasLocal: false,
    bgLocalMeta: '',
    bgScope: 'chat',        // 'chat' | 'global'
    bgOverlay: 55,          // 0 ~ 90 (%)
    bgOverlayTone: 'auto',  // 'auto' | 'light' | 'dark'
    bgBlur: 0,              // 0 ~ 24 (px)
    bgFit: 'cover',         // 'cover' | 'contain' | 'tile'
    bgPos: 'center',        // 'center' | 'top' | 'bottom'
    bgGlass: true,
    // Phycat Markdown 风格渲染
    phycat: true,
    phycatTheme: 'mint',    // 'mint' | 'sakura' | 'sky' | 'forest' | 'prune' | 'amber'
    phycatCallout: true,
    phycatMark: true,
    phycatHeading: true,
    phycatWatermark: true,
  };

  const PHYCAT_THEMES = [
    {
      id: 'mint', label: '薄荷青',
      light: { primary: '#2bb3ba', secondary: '#2acd9e', bold: '#0f8a92', grad: 'linear-gradient(120deg, #3db8bf, #2acd9e, #3db8bf)' },
      dark:  { primary: '#4dd9e0', secondary: '#50fa7b', bold: '#5ce1e6', grad: 'linear-gradient(120deg, #2bb3ba, #2acd9e, #4dd9e0)' },
    },
    {
      id: 'sakura', label: '樱花粉',
      light: { primary: '#ff7096', secondary: '#bd93f9', bold: '#e91e63', grad: 'linear-gradient(120deg, #ff7096, #bd93f9, #ff7096)' },
      dark:  { primary: '#ff6b8b', secondary: '#bd93f9', bold: '#ff79c6', grad: 'linear-gradient(120deg, #ff5555, #bd93f9, #ff79c6)' },
    },
    {
      id: 'sky', label: '晴空蓝',
      light: { primary: '#3b82f6', secondary: '#06b6d4', bold: '#1d4ed8', grad: 'linear-gradient(120deg, #3b82f6, #06b6d4, #3b82f6)' },
      dark:  { primary: '#60a5fa', secondary: '#38bdf8', bold: '#7dd3fc', grad: 'linear-gradient(120deg, #2563eb, #06b6d4, #60a5fa)' },
    },
    {
      id: 'forest', label: '森语绿',
      light: { primary: '#10b981', secondary: '#14b8a6', bold: '#047857', grad: 'linear-gradient(120deg, #10b981, #14b8a6, #10b981)' },
      dark:  { primary: '#34d399', secondary: '#5eead4', bold: '#6ee7b7', grad: 'linear-gradient(120deg, #059669, #14b8a6, #34d399)' },
    },
    {
      id: 'prune', label: '紫梅韵',
      light: { primary: '#8b5cf6', secondary: '#ec4899', bold: '#6d28d9', grad: 'linear-gradient(120deg, #8b5cf6, #ec4899, #8b5cf6)' },
      dark:  { primary: '#c084fc', secondary: '#f472b6', bold: '#d8b4fe', grad: 'linear-gradient(120deg, #7c3aed, #ec4899, #c084fc)' },
    },
    {
      id: 'amber', label: '暖橘秋',
      light: { primary: '#f59e0b', secondary: '#fb7185', bold: '#c25e00', grad: 'linear-gradient(120deg, #f59e0b, #fb7185, #f59e0b)' },
      dark:  { primary: '#fbbf24', secondary: '#fb923c', bold: '#fcd34d', grad: 'linear-gradient(120deg, #d97706, #fb7185, #fbbf24)' },
    },
  ];

  const CALLOUT_META = {
    note:      { label: 'Note',      icon: '📝', wm: '📝' },
    abstract:  { label: 'Abstract',  icon: '📋', wm: '📋' },
    info:      { label: 'Info',      icon: 'ℹ️', wm: 'ℹ️' },
    todo:      { label: 'Todo',      icon: '☑️', wm: '✅' },
    tip:       { label: 'Tip',       icon: '💡', wm: '💡' },
    important: { label: 'Important', icon: '📌', wm: '📌' },
    success:   { label: 'Success',   icon: '✅', wm: '🎉' },
    question:  { label: 'Question',  icon: '❓', wm: '❓' },
    warning:   { label: 'Warning',   icon: '⚠️', wm: '⚠️' },
    caution:   { label: 'Caution',   icon: '🔥', wm: '🔥' },
    failure:   { label: 'Failure',   icon: '❌', wm: '❌' },
    danger:    { label: 'Danger',    icon: '⚡', wm: '⚡' },
    bug:       { label: 'Bug',       icon: '🐛', wm: '🐛' },
    example:   { label: 'Example',   icon: '🧩', wm: '🧩' },
    quote:     { label: 'Quote',     icon: '💬', wm: '💬' },
  };
  const CALLOUT_ALIAS = {
    summary: 'abstract', tldr: 'abstract',
    hint: 'tip',
    check: 'success', done: 'success',
    help: 'question', faq: 'question',
    attention: 'warning',
    fail: 'failure', missing: 'failure',
    error: 'danger',
    cite: 'quote',
  };
  const resolveCalloutType = (raw) => {
    const k = String(raw || '').toLowerCase();
    if (CALLOUT_META[k]) return k;
    return CALLOUT_ALIAS[k] || 'note';
  };

  const BG_PRESETS = [
    {
      id: 'aurora-mist', label: '极光晨雾', tone: 'light',
      css: 'radial-gradient(120% 90% at 10% 10%, #e0ecff 0%, transparent 55%), radial-gradient(100% 85% at 90% 18%, #fce7f3 0%, transparent 52%), radial-gradient(90% 90% at 50% 100%, #e0f2fe 0%, transparent 58%), linear-gradient(135deg, #f8fafc 0%, #eef2ff 50%, #f5f3ff 100%)',
    },
    {
      id: 'warm-paper', label: '暖纸护眼', tone: 'light',
      css: 'radial-gradient(110% 80% at 15% 15%, rgba(254,243,199,.65) 0%, transparent 60%), radial-gradient(90% 90% at 88% 85%, rgba(253,230,138,.35) 0%, transparent 58%), linear-gradient(160deg, #faf6ee 0%, #f4ede0 55%, #efe6d5 100%)',
    },
    {
      id: 'celadon-breeze', label: '青瓷薄雾', tone: 'light',
      css: 'radial-gradient(100% 80% at 12% 15%, #d1fae5 0%, transparent 55%), radial-gradient(100% 80% at 88% 80%, #ccfbf1 0%, transparent 55%), linear-gradient(145deg, #f2fbf7 0%, #eaf6f3 50%, #eef4fb 100%)',
    },
    {
      id: 'sunset-silk', label: '晚霞微光', tone: 'light',
      css: 'radial-gradient(95% 85% at 15% 18%, #ffedd5 0%, transparent 55%), radial-gradient(95% 85% at 85% 20%, #f3e8ff 0%, transparent 55%), radial-gradient(100% 80% at 55% 95%, #ffe4e6 0%, transparent 60%), linear-gradient(140deg, #fff7ed 0%, #fdf2f8 50%, #f5f3ff 100%)',
    },
    {
      id: 'deep-ocean', label: '静谧深海', tone: 'dark',
      css: 'radial-gradient(105% 85% at 15% 15%, rgba(37,99,235,.32) 0%, transparent 58%), radial-gradient(95% 80% at 85% 82%, rgba(14,165,233,.24) 0%, transparent 56%), linear-gradient(145deg, #090e1a 0%, #0f172a 52%, #0b1324 100%)',
    },
    {
      id: 'midnight-nebula', label: '极夜星云', tone: 'dark',
      css: 'radial-gradient(100% 85% at 18% 18%, rgba(124,58,237,.30) 0%, transparent 56%), radial-gradient(95% 85% at 85% 78%, rgba(59,130,246,.24) 0%, transparent 56%), linear-gradient(150deg, #0b0a16 0%, #141226 52%, #0e1320 100%)',
    },
    {
      id: 'forest-ink', label: '森林墨绿', tone: 'dark',
      css: 'radial-gradient(100% 80% at 20% 16%, rgba(16,185,129,.24) 0%, transparent 56%), radial-gradient(90% 85% at 84% 85%, rgba(20,184,166,.18) 0%, transparent 55%), linear-gradient(150deg, #081210 0%, #0d1d19 52%, #0a1414 100%)',
    },
    {
      id: 'obsidian-glow', label: '曜石流光', tone: 'dark',
      css: 'radial-gradient(90% 70% at 50% 0%, rgba(148,163,184,.18) 0%, transparent 60%), radial-gradient(80% 75% at 85% 95%, rgba(99,102,241,.16) 0%, transparent 55%), linear-gradient(160deg, #0d0e12 0%, #15171e 55%, #101218 100%)',
    },
  ];

  const BG_COLOR_SWATCHES = [
    { hex: '#f6f3ec', label: '暖纸米' },
    { hex: '#edf4ec', label: '豆沙绿' },
    { hex: '#eef3fa', label: '云雾蓝' },
    { hex: '#f4f0fa', label: '淡紫纱' },
    { hex: '#0f172a', label: '深夜蓝' },
    { hex: '#14161a', label: '静谧炭' },
    { hex: '#101f1b', label: '墨林绿' },
    { hex: '#1a1523', label: '暮色紫' },
  ];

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

  /* ---------------- 本地背景图 IndexedDB 存储 ---------------- */
  const BG_DB_NAME = 'muse-chat-beautify-db';
  const BG_DB_STORE = 'assets';
  const BG_DB_KEY = 'local-bg';
  let localBgObjectUrl = '';
  let localBgBlob = null;
  let bgLoadError = '';

  function openBgDB() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open(BG_DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(BG_DB_STORE)) req.result.createObjectStore(BG_DB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function saveLocalBgRecord(record) {
    const db = await openBgDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(BG_DB_STORE, 'readwrite');
      tx.objectStore(BG_DB_STORE).put(record, BG_DB_KEY);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }
  async function loadLocalBgRecord() {
    const db = await openBgDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(BG_DB_STORE, 'readonly');
      const req = tx.objectStore(BG_DB_STORE).get(BG_DB_KEY);
      req.onsuccess = () => { db.close(); resolve(req.result || null); };
      req.onerror = () => { db.close(); reject(req.error); };
    });
  }
  async function deleteLocalBgRecord() {
    try {
      const db = await openBgDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(BG_DB_STORE, 'readwrite');
        tx.objectStore(BG_DB_STORE).delete(BG_DB_KEY);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      });
    } catch {}
  }
  const formatBytes = (n) => n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
  const readBlobAsDataUrl = (blob) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
  async function prepareImageBlob(file) {
    // GIF / SVG 保持原样以保留动效与矢量清晰度；静态超大图片按 2560px 等比压缩
    if (!file || /gif|svg/i.test(file.type) || file.size <= 1.8 * 1024 * 1024) return file;
    try {
      const bmp = await createImageBitmap(file);
      const maxDim = 2560;
      const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
      if (scale === 1 && file.size <= 3.5 * 1024 * 1024) { bmp.close(); return file; }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bmp.width * scale));
      canvas.height = Math.max(1, Math.round(bmp.height * scale));
      canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
      bmp.close();
      const out = await new Promise((res) => canvas.toBlob(res, 'image/webp', 0.88))
               || await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.88));
      return (out && out.size < file.size) ? out : file;
    } catch { return file; }
  }
  function setLocalBgBlob(blob) {
    if (localBgObjectUrl && localBgObjectUrl.startsWith('blob:')) {
      try { URL.revokeObjectURL(localBgObjectUrl); } catch {}
    }
    localBgBlob = blob || null;
    localBgObjectUrl = blob ? URL.createObjectURL(blob) : '';
  }
  const normalizeHex = (raw, fallback = '#f6f3ec') => {
    const s = String(raw || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(s)) return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase();
    return fallback;
  };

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
      --mcb-glass-msg: rgba(255,255,255,.72); --mcb-glass-card: rgba(255,255,255,.82);
      --mcb-glass-side: rgba(255,255,255,.68); --mcb-glass-header: rgba(255,255,255,.64);
      --mcb-glass-border: rgba(15,23,42,.08);
    }
    html.mcb-dark {
      --mcb-accent: #8aa2ff;
      --mcb-surf-subtle: rgba(255,255,255,.045); --mcb-surf-code: rgba(255,255,255,.09);
      --mcb-line-soft: rgba(255,255,255,.12);
      --mcb-scroll-thumb: rgba(255,255,255,.20); --mcb-scroll-thumb-hover: rgba(255,255,255,.36);
      --mcb-glass-msg: rgba(20,23,30,.66); --mcb-glass-card: rgba(24,27,35,.78);
      --mcb-glass-side: rgba(18,20,26,.68); --mcb-glass-header: rgba(18,20,26,.58);
      --mcb-glass-border: rgba(255,255,255,.10);
    }

    /* 自定义背景层与容器透明/毛玻璃适配 */
    #mcb-bg-layer {
      position: fixed; top: 0; bottom: 0; left: 0; width: 100vw;
      z-index: -1; pointer-events: none; overflow: hidden; display: none;
    }
    html.mcb-bg-on #mcb-bg-layer { display: block; }
    html.mcb-bg-on.mcb-bg-scope-chat #mcb-bg-layer {
      left: var(--mcb-bg-left, 0px); width: var(--mcb-bg-width, 100vw);
    }
    #mcb-bg-media {
      position: absolute; inset: 0;
      background-position: center; background-repeat: no-repeat; background-size: cover;
      transform: translateZ(0); transition: filter .2s ease;
    }
    #mcb-bg-media.mcb-bg-blurred { inset: -24px; }
    #mcb-bg-img {
      width: 100%; height: 100%; display: none; object-fit: cover; object-position: center;
      user-select: none; -webkit-user-drag: none;
    }
    #mcb-bg-scrim {
      position: absolute; inset: 0; transition: background-color .2s ease;
    }
    html.mcb-bg-on { background-color: transparent !important; }
    html.mcb-bg-on body {
      isolation: isolate; background-color: transparent !important; background-image: none !important;
    }
    html.mcb-bg-on [data-mcb-bg-clear="1"] {
      background-color: transparent !important; background-image: none !important;
    }
    html.mcb-bg-on [data-mcb-bg-header="1"] {
      background-color: transparent !important; background-image: none !important;
    }
    html.mcb-bg-on.mcb-bg-glass [data-mcb-bg-header="1"] {
      background-color: var(--mcb-glass-header) !important;
      backdrop-filter: blur(14px) saturate(1.3); -webkit-backdrop-filter: blur(14px) saturate(1.3);
    }
    html.mcb-bg-on.mcb-bg-scope-global [data-mcb-bg-side="1"] {
      background-color: var(--mcb-glass-side) !important; background-image: none !important;
      backdrop-filter: blur(16px) saturate(1.35); -webkit-backdrop-filter: blur(16px) saturate(1.35);
    }
    html.mcb-bg-on.mcb-bg-glass [data-mcb-bg-card="1"] {
      background-color: var(--mcb-glass-card) !important;
      backdrop-filter: blur(18px) saturate(1.4); -webkit-backdrop-filter: blur(18px) saturate(1.4);
      border-color: var(--mcb-glass-border) !important;
      box-shadow: 0 8px 28px rgba(15,23,42,.10) !important;
    }
    html.mcb-bg-on.mcb-bg-glass #hatch-chat-scroll [data-message-role="assistant"] {
      background-color: var(--mcb-glass-msg) !important;
      backdrop-filter: blur(12px) saturate(1.25); -webkit-backdrop-filter: blur(12px) saturate(1.25);
      border: 1px solid var(--mcb-glass-border); border-radius: 16px; padding: 14px 18px;
    }
    html.mcb-bg-on.mcb-bg-glass #hatch-chat-scroll [data-message-role="user"] {
      backdrop-filter: blur(10px) saturate(1.25); -webkit-backdrop-filter: blur(10px) saturate(1.25);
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

    /* ---------------- Phycat Markdown 风格渲染 ---------------- */
    :root {
      --phycat-primary: #2bb3ba;
      --phycat-secondary: #2acd9e;
      --phycat-bold: #0f8a92;
      --phycat-grad: linear-gradient(120deg, #3db8bf, #2acd9e, #3db8bf);
      --phycat-hl: var(--phycat-primary);
    }

    /* 强调色加粗（含悬停下划线发光，对齐 obsidian-theme-phycat） */
    html.mcb-phycat.mcb-phycat-mark-on #hatch-chat-scroll [data-message-item] strong {
      color: var(--phycat-bold) !important;
      font-weight: 700;
      border-bottom: 2px solid transparent;
      -webkit-box-decoration-break: clone; box-decoration-break: clone;
      transition: color .25s ease, border-color .25s ease, text-shadow .25s ease;
    }
    html.mcb-phycat.mcb-phycat-mark-on #hatch-chat-scroll [data-message-item] strong:hover {
      color: var(--phycat-primary) !important;
      border-bottom-color: color-mix(in srgb, var(--phycat-primary) 42%, transparent);
      text-shadow: 0 2px 10px color-mix(in srgb, var(--phycat-primary) 40%, transparent);
    }
    html.mcb-dark.mcb-phycat.mcb-phycat-mark-on #hatch-chat-scroll [data-message-item] strong:hover {
      border-bottom-color: var(--phycat-primary);
      text-shadow: 0 0 10px color-mix(in srgb, var(--phycat-primary) 80%, transparent);
    }

    /* 高亮 ==text== 与 <mark>（Phycat 荧光笔底部渐层涂抹 + 悬停发光） */
    html.mcb-phycat.mcb-phycat-mark-on #hatch-chat-scroll [data-message-item] :is(mark, .mcb-phycat-mark) {
      background-color: transparent !important;
      background-image: linear-gradient(to top, color-mix(in srgb, var(--phycat-hl) 46%, transparent) 44%, transparent 44%);
      color: inherit;
      padding: 0 3px; margin: 0 1px; border-radius: 4px;
      -webkit-box-decoration-break: clone; box-decoration-break: clone;
      transition: background-image .25s ease, color .25s ease, text-shadow .25s ease, box-shadow .25s ease;
    }
    html.mcb-phycat.mcb-phycat-mark-on #hatch-chat-scroll [data-message-item] :is(mark, .mcb-phycat-mark):hover {
      background-image: linear-gradient(to top, color-mix(in srgb, var(--phycat-hl) 75%, transparent), color-mix(in srgb, var(--phycat-hl) 26%, transparent));
      box-shadow: 0 0 12px color-mix(in srgb, var(--phycat-hl) 28%, transparent);
    }
    html.mcb-dark.mcb-phycat.mcb-phycat-mark-on #hatch-chat-scroll [data-message-item] :is(mark, .mcb-phycat-mark) {
      background-image: linear-gradient(to top, color-mix(in srgb, var(--phycat-hl) 48%, transparent), transparent);
      color: color-mix(in srgb, var(--phycat-hl), #ffffff 28%);
    }
    html.mcb-dark.mcb-phycat.mcb-phycat-mark-on #hatch-chat-scroll [data-message-item] :is(mark, .mcb-phycat-mark):hover {
      background-image: linear-gradient(to top, color-mix(in srgb, var(--phycat-hl) 80%, transparent), color-mix(in srgb, var(--phycat-hl) 22%, transparent));
      color: #ffffff;
      text-shadow: 0 0 10px var(--phycat-hl);
      box-shadow: 0 0 14px color-mix(in srgb, var(--phycat-hl) 32%, transparent);
    }
    [data-mcb-mark-delim="1"] { display: none !important; }

    /* 斜体波浪下划线 / 删除线 / 链接 */
    html.mcb-phycat #hatch-chat-scroll [data-message-item] em {
      color: var(--phycat-secondary);
      font-style: italic;
      text-decoration: underline wavy color-mix(in srgb, var(--phycat-secondary) 52%, transparent);
      text-underline-offset: 4px; text-decoration-thickness: 1.3px;
      padding-right: 2px;
      transition: color .25s ease, text-decoration-color .25s ease;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] em:hover {
      color: var(--phycat-primary);
      text-decoration-color: var(--phycat-primary);
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] :is(del, s) {
      opacity: .66; text-decoration-color: color-mix(in srgb, var(--phycat-primary) 70%, transparent);
      transition: opacity .2s ease;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] :is(del, s):hover { opacity: 1; }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] a:not([class*="button"]) {
      color: var(--phycat-primary); text-decoration: none; font-weight: 500;
      border-bottom: 1px dashed color-mix(in srgb, var(--phycat-primary) 55%, transparent);
      border-radius: 4px; padding: 0 2px;
      transition: background-color .2s ease, border-color .2s ease, color .2s ease;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] a:not([class*="button"]):hover {
      background-color: color-mix(in srgb, var(--phycat-primary) 14%, transparent);
      border-bottom-style: solid; border-bottom-color: var(--phycat-primary);
    }

    /* Phycat 标题（H1 渐变短横线 / H2 胶囊 / H3-H6 左饰条）与菱形分割线 */
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h1 {
      position: relative; display: inline-block; padding-bottom: 8px; margin-top: 1.15em; margin-bottom: .75em;
      font-weight: 750; letter-spacing: -.015em;
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h1::after {
      content: ""; position: absolute; left: 0; bottom: 0; width: 44px; height: 3.5px; border-radius: 999px;
      background: var(--phycat-grad); background-size: 200% auto;
      transition: width .32s cubic-bezier(.4, 0, .2, 1);
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h1:hover::after { width: 100%; }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h2 {
      display: inline-block; width: fit-content; max-width: 100%;
      padding: 4px 14px; margin-top: 1.1em; margin-bottom: .65em; border-radius: 9px;
      background-image: var(--phycat-grad) !important; background-size: 200% auto; background-position: 0% center;
      color: #ffffff !important; font-weight: 700;
      box-shadow: 0 3px 12px color-mix(in srgb, var(--phycat-primary) 26%, transparent);
      transition: background-position .35s ease, transform .2s ease, box-shadow .25s ease;
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h2:hover {
      background-position: 100% center; transform: translateY(-1px);
      box-shadow: 0 6px 18px color-mix(in srgb, var(--phycat-primary) 38%, transparent);
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h2 :is(strong, code) {
      color: #ffffff !important; border-color: rgba(255,255,255,.35) !important;
      background-color: rgba(255,255,255,.18) !important;
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h3 {
      position: relative; padding-left: 12px; margin-top: 1em; margin-bottom: .5em; font-weight: 700;
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h3::before {
      content: ""; position: absolute; left: 0; top: .22em; bottom: .22em; width: 4px; border-radius: 999px;
      background: var(--phycat-grad);
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h4 {
      position: relative; padding-left: 12px; font-weight: 680;
      color: color-mix(in srgb, var(--phycat-primary) 85%, currentColor);
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h4::before {
      content: ""; position: absolute; left: 1px; top: 50%; width: 6px; height: 6px; border-radius: 2px;
      transform: translateY(-50%) rotate(45deg); background: var(--phycat-primary);
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] hr {
      border: 0 !important; height: 1px !important; margin-block: 20px !important;
      background: linear-gradient(90deg, transparent, var(--phycat-primary), transparent) !important;
      position: relative; overflow: visible !important; opacity: .65;
      transition: opacity .25s ease;
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] hr::after {
      content: ""; position: absolute; left: 50%; top: 50%;
      width: 8px; height: 8px; box-sizing: border-box;
      border: 2px solid var(--phycat-primary); background: var(--mcb-panel, #fff);
      transform: translate(-50%, -50%) rotate(45deg);
      transition: transform .35s ease, background-color .25s ease, box-shadow .25s ease;
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] hr:hover { opacity: 1; }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] hr:hover::after {
      background: var(--phycat-primary);
      box-shadow: 0 0 10px var(--phycat-primary);
      transform: translate(-50%, -50%) rotate(225deg) scale(1.25);
    }

    /* Phycat 列表、行内代码、代码块、表格、普通引用 */
    html.mcb-phycat #hatch-chat-scroll [data-message-item] :is(ul, ol) > li::marker {
      color: var(--phycat-primary); font-weight: 600;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] :not(pre) > code {
      color: var(--phycat-bold);
      background: color-mix(in srgb, var(--phycat-primary) 11%, transparent) !important;
      border: 1px solid color-mix(in srgb, var(--phycat-primary) 26%, transparent) !important;
      border-radius: 6px; padding: 1px 6px; font-weight: 500;
      transition: background-color .2s ease, border-color .2s ease, color .2s ease;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] :not(pre) > code:hover {
      background: color-mix(in srgb, var(--phycat-primary) 20%, transparent) !important;
      border-color: var(--phycat-primary) !important;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] pre {
      border-radius: 12px !important;
      border: 1px solid color-mix(in srgb, var(--phycat-primary) 22%, var(--mcb-line-soft)) !important;
      box-shadow: 0 4px 16px rgba(15,23,42,.05);
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] table {
      border-collapse: separate !important; border-spacing: 0 !important;
      border: 1px solid color-mix(in srgb, var(--phycat-primary) 26%, transparent) !important;
      border-radius: 11px !important; overflow: hidden; margin-block: 12px;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] th {
      background: color-mix(in srgb, var(--phycat-primary) 11%, transparent) !important;
      color: var(--phycat-bold) !important; font-weight: 700 !important;
      border: 0 !important;
      border-right: 1px solid color-mix(in srgb, var(--phycat-primary) 18%, transparent) !important;
      border-bottom: 1px solid color-mix(in srgb, var(--phycat-primary) 24%, transparent) !important;
      padding: 8px 13px !important;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] td {
      border: 0 !important;
      border-right: 1px solid var(--mcb-line-soft) !important;
      border-bottom: 1px solid var(--mcb-line-soft) !important;
      padding: 8px 13px !important; transition: background-color .18s ease, box-shadow .18s ease;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] :is(th, td):last-child { border-right: 0 !important; }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] tbody tr:last-child td { border-bottom: 0 !important; }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] tbody tr:hover td {
      background: color-mix(in srgb, var(--phycat-primary) 5%, transparent);
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] tbody td:hover {
      background: color-mix(in srgb, var(--phycat-primary) 10%, transparent);
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--phycat-primary) 55%, transparent);
    }

    /* Phycat 普通引用块（非 Callout） */
    html.mcb-phycat #hatch-chat-scroll [data-message-item] blockquote:not(.mcb-callout) {
      position: relative; margin-block: 14px; padding: 14px 18px 14px 44px !important;
      background: color-mix(in srgb, var(--phycat-primary) 6%, transparent) !important;
      border: 1px solid color-mix(in srgb, var(--phycat-primary) 24%, transparent) !important;
      border-radius: 14px !important;
      transition: transform .25s cubic-bezier(.34,1.56,.64,1), border-color .25s ease, box-shadow .25s ease, background-color .25s ease;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] blockquote:not(.mcb-callout)::before {
      content: "✨"; position: absolute; left: 14px; top: 14px; font-size: 18px; line-height: 1;
      transform: rotate(24deg); transition: transform .25s cubic-bezier(.34,1.56,.64,1), filter .25s ease;
    }
    html.mcb-dark.mcb-phycat #hatch-chat-scroll [data-message-item] blockquote:not(.mcb-callout)::before {
      content: "💡"; filter: grayscale(.6);
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] blockquote:not(.mcb-callout):hover {
      border-color: var(--phycat-primary) !important;
      box-shadow: 0 6px 18px color-mix(in srgb, var(--phycat-primary) 16%, transparent);
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] blockquote:not(.mcb-callout):hover::before {
      transform: rotate(0deg) scale(1.08); filter: grayscale(0);
    }

    /* ---------------- Phycat Callout 提示框 ---------------- */
    html.mcb-phycat.mcb-phycat-callout #hatch-chat-scroll [data-message-item] blockquote.mcb-callout {
      --co-accent: #6c5ce7; --co-bg: rgba(108, 92, 231, .10); --co-hover: rgba(108, 92, 231, .15);
      --co-border: rgba(108, 92, 231, .28); --co-wm: "📝";
      position: relative !important; overflow: hidden !important;
      margin-block: 14px !important; padding: 0 !important;
      border: 1px solid var(--co-border) !important;
      border-left: 4px solid var(--co-accent) !important;
      border-radius: 12px !important;
      background: var(--co-bg) !important;
      transition: background-color .25s ease, border-color .25s ease, box-shadow .25s ease, transform .22s ease;
    }
    html.mcb-phycat.mcb-phycat-callout #hatch-chat-scroll [data-message-item] blockquote.mcb-callout:hover {
      background: var(--co-hover) !important;
      box-shadow: 0 6px 20px color-mix(in srgb, var(--co-accent) 16%, transparent);
    }
    html.mcb-phycat.mcb-phycat-callout #hatch-chat-scroll [data-message-item] blockquote.mcb-callout::before {
      content: none !important; display: none !important;
    }
    html.mcb-phycat.mcb-phycat-callout.mcb-phycat-wm #hatch-chat-scroll [data-message-item] blockquote.mcb-callout::after {
      content: var(--co-wm); position: absolute; right: -8px; bottom: -14px;
      font-size: 68px; line-height: 1; opacity: .11; transform: rotate(-15deg);
      filter: grayscale(100%); pointer-events: none; z-index: 0;
      transition: transform .35s cubic-bezier(.34,1.56,.64,1), opacity .3s ease, filter .3s ease;
    }
    html.mcb-phycat.mcb-phycat-callout.mcb-phycat-wm #hatch-chat-scroll [data-message-item] blockquote.mcb-callout:hover::after {
      opacity: .18; filter: grayscale(20%); transform: rotate(-6deg) scale(1.06);
    }
    html.mcb-phycat.mcb-phycat-callout blockquote.mcb-callout .mcb-callout-title {
      position: relative; z-index: 1;
      display: flex; align-items: center; gap: 8px; padding: 9px 14px;
      background: rgba(255, 255, 255, .52);
      border-bottom: 1px solid color-mix(in srgb, var(--co-accent) 16%, transparent);
      color: var(--co-accent); font-weight: 700; font-size: .96em; line-height: 1.4;
      cursor: pointer; user-select: none;
    }
    html.mcb-dark.mcb-phycat.mcb-phycat-callout blockquote.mcb-callout .mcb-callout-title {
      background: rgba(255, 255, 255, .06);
    }
    html.mcb-phycat.mcb-phycat-callout blockquote.mcb-callout[data-mcb-collapsed="1"] .mcb-callout-title {
      border-bottom-color: transparent;
    }
    .mcb-callout-icon { font-size: 1.05em; line-height: 1; flex: 0 0 auto; }
    .mcb-callout-title-text { flex: 1; min-width: 0; word-break: break-word; }
    .mcb-callout-fold {
      flex: 0 0 auto; font-size: 11px; opacity: .55; transition: transform .2s ease, opacity .2s ease;
    }
    blockquote.mcb-callout .mcb-callout-title:hover .mcb-callout-fold { opacity: 1; }
    blockquote.mcb-callout[data-mcb-collapsed="1"] .mcb-callout-fold { transform: rotate(-90deg); }
    html.mcb-phycat.mcb-phycat-callout blockquote.mcb-callout > :not(.mcb-callout-title):not([data-mcb-callout-src="1"]) {
      position: relative; z-index: 1; margin: 10px 15px !important;
    }
    html.mcb-phycat.mcb-phycat-callout blockquote.mcb-callout > :not(.mcb-callout-title):not([data-mcb-callout-src="1"]):last-child {
      margin-bottom: 12px !important;
    }
    html.mcb-phycat.mcb-phycat-callout blockquote.mcb-callout[data-mcb-collapsed="1"] > :not(.mcb-callout-title) {
      display: none !important;
    }
    [data-mcb-callout-src="1"] { display: none !important; }

    /* Callout 15 种语义配色（Light & Dark 对齐 Phycat） */
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="note"]      { --co-accent:#6c5ce7; --co-bg:rgba(48,107,214,.09);  --co-hover:rgba(108,92,231,.14); --co-border:rgba(108,92,231,.26); --co-wm:"📝"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="abstract"]  { --co-accent:#00a8a8; --co-bg:rgba(129,236,236,.18); --co-hover:rgba(129,236,236,.26);--co-border:rgba(0,180,180,.28);  --co-wm:"📋"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="info"]      { --co-accent:#0984e3; --co-bg:rgba(48,107,214,.09);  --co-hover:rgba(9,132,227,.15);  --co-border:rgba(9,132,227,.26);  --co-wm:"ℹ️"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="todo"]      { --co-accent:#0984e3; --co-bg:rgba(9,132,227,.09);   --co-hover:rgba(9,132,227,.15);  --co-border:rgba(9,132,227,.26);  --co-wm:"✅"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="tip"]       { --co-accent:#00b894; --co-bg:rgba(0,184,148,.10);   --co-hover:rgba(0,184,148,.16);  --co-border:rgba(0,184,148,.28);  --co-wm:"💡"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="important"] { --co-accent:#e84393; --co-bg:rgba(255,118,117,.11); --co-hover:rgba(255,118,117,.18);--co-border:rgba(232,67,147,.28); --co-wm:"📌"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="success"]   { --co-accent:#00a87e; --co-bg:rgba(85,239,196,.14);  --co-hover:rgba(85,239,196,.22); --co-border:rgba(0,184,148,.30);  --co-wm:"🎉"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="question"]  { --co-accent:#d9820b; --co-bg:rgba(253,203,110,.15); --co-hover:rgba(253,203,110,.23);--co-border:rgba(243,156,18,.30); --co-wm:"❓"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="warning"]   { --co-accent:#e17055; --co-bg:rgba(253,203,110,.16); --co-hover:rgba(253,203,110,.24);--co-border:rgba(225,112,85,.32); --co-wm:"⚠️"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="caution"]   { --co-accent:#d63031; --co-bg:rgba(214,48,49,.09);   --co-hover:rgba(214,48,49,.14);  --co-border:rgba(214,48,49,.28);  --co-wm:"🔥"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="failure"]   { --co-accent:#c0392b; --co-bg:rgba(214,48,49,.08);   --co-hover:rgba(214,48,49,.13);  --co-border:rgba(192,57,43,.28);  --co-wm:"❌"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="danger"]    { --co-accent:#d63031; --co-bg:rgba(214,48,49,.12);   --co-hover:rgba(214,48,49,.18);  --co-border:rgba(214,48,49,.36);  --co-wm:"⚡"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="bug"]       { --co-accent:#d63031; --co-bg:rgba(214,48,49,.10);   --co-hover:rgba(214,48,49,.15);  --co-border:rgba(214,48,49,.32);  --co-wm:"🐛"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="example"]   { --co-accent:#6c5ce7; --co-bg:rgba(162,155,254,.14); --co-hover:rgba(162,155,254,.22);--co-border:rgba(108,92,231,.30); --co-wm:"🧩"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="quote"]     { --co-accent:#636e72; --co-bg:rgba(178,190,195,.15); --co-hover:rgba(178,190,195,.23);--co-border:rgba(99,110,114,.28); --co-wm:"💬"; }

    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="note"]      { --co-accent:#bd93f9; --co-bg:rgba(189,147,249,.11); --co-hover:rgba(189,147,249,.17); --co-border:rgba(189,147,249,.32); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="abstract"]  { --co-accent:#81ecec; --co-bg:rgba(129,236,236,.10); --co-hover:rgba(129,236,236,.16); --co-border:rgba(129,236,236,.30); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="info"]      { --co-accent:#74c0fc; --co-bg:rgba(116,192,252,.11); --co-hover:rgba(116,192,252,.17); --co-border:rgba(116,192,252,.32); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="todo"]      { --co-accent:#50fa7b; --co-bg:rgba(80,250,123,.10);  --co-hover:rgba(80,250,123,.16);  --co-border:rgba(80,250,123,.30); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="tip"]       { --co-accent:#55efc4; --co-bg:rgba(85,239,196,.10);  --co-hover:rgba(85,239,196,.16);  --co-border:rgba(85,239,196,.30); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="important"] { --co-accent:#ff79c6; --co-bg:rgba(255,121,198,.11); --co-hover:rgba(255,121,198,.17); --co-border:rgba(255,121,198,.32); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="success"]   { --co-accent:#50fa7b; --co-bg:rgba(80,250,123,.11);  --co-hover:rgba(80,250,123,.17);  --co-border:rgba(80,250,123,.32); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="question"]  { --co-accent:#f1fa8c; --co-bg:rgba(241,250,140,.10); --co-hover:rgba(241,250,140,.16); --co-border:rgba(241,250,140,.30); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="warning"]   { --co-accent:#ffb86c; --co-bg:rgba(255,184,108,.11); --co-hover:rgba(255,184,108,.17); --co-border:rgba(255,184,108,.32); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="caution"]   { --co-accent:#ff6b6b; --co-bg:rgba(255,85,85,.12);   --co-hover:rgba(255,85,85,.18);   --co-border:rgba(255,85,85,.36); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="failure"]   { --co-accent:#ff6b6b; --co-bg:rgba(179,57,57,.15);   --co-hover:rgba(179,57,57,.22);   --co-border:rgba(255,85,85,.34); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="danger"]    { --co-accent:#ff5555; --co-bg:rgba(255,85,85,.14);   --co-hover:rgba(255,85,85,.21);   --co-border:rgba(255,85,85,.42); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="bug"]       { --co-accent:#ff5555; --co-bg:rgba(255,85,85,.12);   --co-hover:rgba(255,85,85,.19);   --co-border:rgba(255,85,85,.38); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="example"]   { --co-accent:#bd93f9; --co-bg:rgba(189,147,249,.12); --co-hover:rgba(189,147,249,.18); --co-border:rgba(189,147,249,.32); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="quote"]     { --co-accent:#b2bec3; --co-bg:rgba(223,230,233,.08); --co-hover:rgba(223,230,233,.13); --co-border:rgba(223,230,233,.24); }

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
      width: 320px; max-height: min(74vh, 640px); display: flex; flex-direction: column; overflow: hidden;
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

    .mcb-tabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; margin: 10px 15px 4px; padding: 3px; border-radius: 11px; background: var(--mcb-input-bg); border: 1px solid var(--mcb-border); flex: 0 0 auto; }
    .mcb-tab { appearance: none; border: 0; background: transparent; color: var(--mcb-muted); padding: 5px 4px; border-radius: 8px; font-size: 12px; font-weight: 550; cursor: pointer; transition: background .15s ease, color .15s ease; }
    .mcb-tab.mcb-tab-active { background: var(--mcb-panel); color: var(--mcb-fg); box-shadow: 0 1px 4px rgba(15,20,35,.12); }

    /* Phycat 面板控件 */
    .mcb-phy-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 2px; }
    .mcb-phy-chip {
      appearance: none; display: flex; align-items: center; gap: 6px; padding: 6px 8px;
      border-radius: 9px; border: 1.5px solid var(--mcb-border); background: var(--mcb-input-bg);
      color: var(--mcb-fg); font-size: 11.5px; font-weight: 550; cursor: pointer;
      transition: border-color .15s ease, transform .14s ease;
    }
    .mcb-phy-chip:hover { transform: translateY(-1px); }
    .mcb-phy-chip.mcb-phy-on { border-color: var(--phycat-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--phycat-primary) 24%, transparent); }
    .mcb-phy-dot { width: 13px; height: 13px; border-radius: 999px; flex: 0 0 auto; }
    .mcb-phy-preview {
      border: 1px solid var(--mcb-border); border-radius: 12px; background: var(--mcb-input-bg);
      padding: 10px 11px; margin: 4px 0 10px; font-size: 12px; line-height: 1.65;
    }
    .mcb-phy-pv-h2 {
      display: inline-block; padding: 2px 10px; border-radius: 7px; font-size: 12px; font-weight: 700;
      color: #fff; background-image: var(--phycat-grad); margin-bottom: 6px;
    }
    .mcb-phy-pv-line { color: var(--mcb-fg); margin: 2px 0 7px; }
    .mcb-phy-pv-bold { color: var(--phycat-bold); font-weight: 700; }
    .mcb-phy-pv-mark {
      padding: 0 3px; border-radius: 4px;
      background-image: linear-gradient(to top, color-mix(in srgb, var(--phycat-primary) 46%, transparent) 44%, transparent 44%);
    }
    .mcb-phy-pv-em { color: var(--phycat-secondary); font-style: italic; text-decoration: underline wavy color-mix(in srgb, var(--phycat-secondary) 55%, transparent); text-underline-offset: 3px; }
    .mcb-phy-pv-co {
      border-radius: 8px; padding: 5px 9px; font-size: 11.5px;
      background: rgba(0,184,148,.11); border: 1px solid rgba(0,184,148,.28); border-left: 3px solid #00b894;
    }
    .mcb-phy-pv-co b { color: #00b894; }

    /* 背景面板控件 */
    .mcb-bg-preview {
      position: relative; height: 74px; border-radius: 12px; overflow: hidden;
      border: 1px solid var(--mcb-border); margin: 4px 0 10px;
      display: flex; align-items: center; justify-content: center;
      background: repeating-conic-gradient(rgba(128,128,128,.12) 0% 25%, transparent 0% 50%) 50% / 14px 14px;
    }
    .mcb-bg-preview-media { position: absolute; inset: 0; background-position: center; background-size: cover; background-repeat: no-repeat; }
    .mcb-bg-preview-scrim { position: absolute; inset: 0; }
    .mcb-bg-preview-card {
      position: relative; z-index: 1; padding: 5px 11px; border-radius: 9px; font-size: 12px; font-weight: 550;
      color: var(--mcb-fg); border: 1px solid var(--mcb-glass-border);
    }
    .mcb-bg-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 2px; }
    .mcb-bg-tile {
      appearance: none; position: relative; height: 42px; border-radius: 10px; cursor: pointer;
      border: 1.5px solid var(--mcb-border); padding: 0; overflow: hidden;
      display: flex; align-items: flex-end; justify-content: center; transition: transform .14s ease, border-color .14s ease;
    }
    .mcb-bg-tile:hover { transform: translateY(-1px); }
    .mcb-bg-tile.mcb-tile-on { border-color: var(--mcb-accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--mcb-accent) 26%, transparent); }
    .mcb-bg-tile span {
      width: 100%; font-size: 10px; line-height: 1.45; text-align: center; padding: 1px 2px;
      background: rgba(0,0,0,.38); color: #fff; backdrop-filter: blur(4px);
    }
    .mcb-color-row { display: flex; align-items: center; gap: 8px; }
    #mcb-settings input[type="color"] {
      -webkit-appearance: none; appearance: none; width: 34px; height: 30px; flex: 0 0 auto;
      padding: 2px; border-radius: 8px; border: 1px solid var(--mcb-border); background: var(--mcb-input-bg); cursor: pointer;
    }
    #mcb-settings input[type="color"]::-webkit-color-swatch-wrapper { padding: 0; }
    #mcb-settings input[type="color"]::-webkit-color-swatch { border: 0; border-radius: 5px; }
    .mcb-swatches { display: grid; grid-template-columns: repeat(8, 1fr); gap: 5px; margin-top: 3px; }
    .mcb-swatch {
      appearance: none; height: 22px; border-radius: 7px; border: 1.5px solid var(--mcb-border); cursor: pointer; padding: 0;
    }
    .mcb-swatch.mcb-swatch-on { border-color: var(--mcb-accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--mcb-accent) 25%, transparent); }
    .mcb-file-row { display: flex; gap: 6px; align-items: center; }
    .mcb-file-row .mcb-btn { flex: 1; text-align: center; }
    .mcb-bg-status { font-size: 11px; color: var(--mcb-muted); line-height: 1.45; word-break: break-all; }
    .mcb-bg-status.mcb-err { color: #ef4444; }
    .mcb-seg-4 { display: grid; grid-template-columns: repeat(4, 1fr); width: 100%; box-sizing: border-box; }
    .mcb-seg-4 button { padding: 4px 4px; text-align: center; }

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

  /* ---------------- 背景层与外观应用 ---------------- */
  const bgLayer = document.createElement('div');
  bgLayer.id = 'mcb-bg-layer';
  bgLayer.setAttribute('aria-hidden', 'true');
  bgLayer.innerHTML = `<div id="mcb-bg-media"><img id="mcb-bg-img" alt="" decoding="async"></div><div id="mcb-bg-scrim"></div>`;
  const bgMediaEl = bgLayer.querySelector('#mcb-bg-media');
  const bgImgEl = bgLayer.querySelector('#mcb-bg-img');
  const bgScrimEl = bgLayer.querySelector('#mcb-bg-scrim');
  let bgImgReqSeq = 0;

  function ensureBgLayer() {
    if (cfg.bgMode === 'off') {
      if (bgLayer.isConnected) bgLayer.remove();
      return;
    }
    if (document.body && !bgLayer.isConnected) {
      document.body.appendChild(bgLayer);
    }
  }

  function resolveBgImageSrc() {
    if (cfg.bgHasLocal && localBgObjectUrl) return localBgObjectUrl;
    const raw = String(cfg.bgImageUrl || '').trim();
    return /^(https?:\/\/|data:image\/|blob:)/i.test(raw) ? raw : '';
  }

  function resolveScrimColor() {
    const pct = clamp(Number(cfg.bgOverlay) || 0, 0, 90);
    if (pct <= 0) return 'transparent';
    const isDark = cfg.bgOverlayTone === 'dark'
      || (cfg.bgOverlayTone !== 'light' && document.documentElement.classList.contains('mcb-dark'));
    const alpha = (pct / 100).toFixed(2);
    return isDark ? `rgba(11, 14, 21, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
  }

  function clearBgMarkers() {
    for (const attr of ['data-mcb-bg-clear', 'data-mcb-bg-side', 'data-mcb-bg-card', 'data-mcb-bg-header']) {
      for (const node of $$(`[${attr}]`)) node.removeAttribute(attr);
    }
  }

  function updateBgBounds(scrollEl) {
    const doc = document.documentElement;
    if (!scrollEl || cfg.bgScope === 'global') {
      doc.style.setProperty('--mcb-bg-left', '0px');
      doc.style.setProperty('--mcb-bg-width', '100vw');
      return;
    }
    const r = scrollEl.getBoundingClientRect();
    if (r.width >= 200) {
      doc.style.setProperty('--mcb-bg-left', `${Math.max(0, Math.round(r.left))}px`);
      doc.style.setProperty('--mcb-bg-width', `${Math.round(r.width)}px`);
    }
  }

  function markBgContainers() {
    if (cfg.bgMode === 'off') { clearBgMarkers(); return; }
    const scrollEl = findScrollContainer();
    if (scrollEl) {
      updateBgBounds(scrollEl);
      const scrollRect = scrollEl.getBoundingClientRect();
      scrollEl.dataset.mcbBgClear = '1';

      // 透明化 #hatch-chat-scroll 的所有祖先容器（止于 body，排除弹窗）
      for (let cur = scrollEl.parentElement, depth = 0; cur && cur !== document.body && cur !== document.documentElement && depth < 16; cur = cur.parentElement, depth++) {
        if (cur.closest('#mcb-root, [role="dialog"]')) break;
        cur.dataset.mcbBgClear = '1';
      }

      // 处理聊天主栏内与 #hatch-chat-scroll 同级的顶部栏与底部输入条外层
      const pane = scrollEl.parentElement;
      if (pane && pane !== document.body) {
        for (const sib of pane.children) {
          if (!(sib instanceof Element) || sib === scrollEl || sib.closest('#mcb-root, [role="dialog"], aside, nav')) continue;
          if (!isVisible(sib)) continue;
          const r = sib.getBoundingClientRect();
          if (Math.abs(r.left - scrollRect.left) < 36 && Math.abs(r.width - scrollRect.width) < 60) {
            if (r.bottom <= scrollRect.top + 96) sib.dataset.mcbBgHeader = '1';
            else if (r.top >= scrollRect.bottom - 160) sib.dataset.mcbBgClear = '1';
          }
        }
      }

      // 消息列容器保持透明，避免遮挡背景
      for (const col of $$('[data-hatch-chat-column]', scrollEl)) {
        if (!col.querySelector('textarea, [contenteditable="true"], [role="textbox"]')) {
          col.dataset.mcbBgClear = '1';
        }
      }

      // 识别底部输入框卡片（毛玻璃保护）及其全宽外层容器（透明）
      const composer = findComposer();
      if (composer) {
        let card = null;
        for (let cur = composer.parentElement, d = 0; cur && cur !== document.body && d < 8; cur = cur.parentElement, d++) {
          if (cur.closest('#mcb-root, [role="dialog"]')) break;
          const r = cur.getBoundingClientRect();
          const rad = px(getComputedStyle(cur).borderTopLeftRadius);
          if (Number.isFinite(rad) && rad >= 10 && r.width < scrollRect.width - 16 && r.height < 380) {
            card = cur; break;
          }
        }
        if (card) {
          card.dataset.mcbBgCard = '1';
          for (let cur = card.parentElement, d = 0; cur && cur !== document.body && d < 8; cur = cur.parentElement, d++) {
            if (cur.closest('#mcb-root, [role="dialog"]')) break;
            if (cur.getBoundingClientRect().width >= scrollRect.width - 60 || cur.hasAttribute('data-hatch-chat-column')) {
              cur.dataset.mcbBgClear = '1';
            }
          }
        }
      }
    }

    // 全局模式：侧边栏设为半透明毛玻璃
    if (cfg.bgScope === 'global') {
      for (const side of $$('aside, nav')) {
        if (side.closest('#mcb-root, [role="dialog"]') || !isVisible(side)) continue;
        const r = side.getBoundingClientRect();
        if (r.height >= 240 && r.width >= 120 && r.width <= 460) {
          side.dataset.mcbBgSide = '1';
        }
      }
    } else {
      for (const node of $$('[data-mcb-bg-side]')) node.removeAttribute('data-mcb-bg-side');
    }
  }

  function applyBackground() {
    ensureBgLayer();
    const doc = document.documentElement;
    const active = cfg.bgMode !== 'off';
    doc.classList.toggle('mcb-bg-on', active);
    doc.classList.toggle('mcb-bg-scope-chat', active && cfg.bgScope !== 'global');
    doc.classList.toggle('mcb-bg-scope-global', active && cfg.bgScope === 'global');
    doc.classList.toggle('mcb-bg-glass', active && !!cfg.bgGlass);

    if (!active) {
      bgMediaEl.style.background = '';
      bgMediaEl.style.filter = '';
      bgMediaEl.classList.remove('mcb-bg-blurred');
      bgImgEl.style.display = 'none';
      bgImgEl.removeAttribute('src');
      bgScrimEl.style.backgroundColor = 'transparent';
      bgLoadError = '';
      clearBgMarkers();
      return;
    }

    const blurPx = clamp(Number(cfg.bgBlur) || 0, 0, 24);
    bgMediaEl.style.filter = blurPx > 0 ? `blur(${blurPx}px)` : '';
    bgMediaEl.classList.toggle('mcb-bg-blurred', blurPx > 0);
    bgScrimEl.style.backgroundColor = resolveScrimColor();

    if (cfg.bgMode === 'preset') {
      bgLoadError = '';
      const p = BG_PRESETS.find((x) => x.id === cfg.bgPreset) || BG_PRESETS[0];
      bgImgEl.style.display = 'none';
      bgMediaEl.style.background = p.css;
      bgMediaEl.style.backgroundSize = 'cover';
      bgMediaEl.style.backgroundRepeat = 'no-repeat';
    } else if (cfg.bgMode === 'color') {
      bgLoadError = '';
      bgImgEl.style.display = 'none';
      bgMediaEl.style.background = normalizeHex(cfg.bgColor);
    } else if (cfg.bgMode === 'image') {
      const src = resolveBgImageSrc();
      const posMap = { center: 'center center', top: 'center top', bottom: 'center bottom' };
      const pos = posMap[cfg.bgPos] || 'center center';
      if (!src) {
        bgLoadError = '';
        bgImgEl.style.display = 'none';
        bgMediaEl.style.background = '';
      } else if (cfg.bgFit === 'tile') {
        bgImgEl.style.display = 'none';
        const safeUrl = src.replace(/["\\]/g, '\\$&');
        bgMediaEl.style.background = `url("${safeUrl}") ${pos} / auto repeat`;
        const reqId = ++bgImgReqSeq;
        const probe = new Image();
        probe.onload = () => { if (reqId === bgImgReqSeq) { bgLoadError = ''; updateBgStatusUI?.(); } };
        probe.onerror = () => { if (reqId === bgImgReqSeq) { bgLoadError = '图片加载失败，请检查链接或改用本地上传'; updateBgStatusUI?.(); } };
        probe.src = src;
      } else {
        bgMediaEl.style.background = '';
        bgImgEl.style.display = 'block';
        bgImgEl.style.objectFit = cfg.bgFit === 'contain' ? 'contain' : 'cover';
        bgImgEl.style.objectPosition = pos;
        const reqId = ++bgImgReqSeq;
        bgImgEl.onload = () => { if (reqId === bgImgReqSeq) { bgLoadError = ''; updateBgStatusUI?.(); } };
        bgImgEl.onerror = async () => {
          if (reqId !== bgImgReqSeq) return;
          // 若 blob: URL 受 CSP 限制，自动尝试回退 data: URL
          if (src.startsWith('blob:') && localBgBlob) {
            try {
              const dataUrl = await readBlobAsDataUrl(localBgBlob);
              if (reqId === bgImgReqSeq && dataUrl) {
                localBgObjectUrl = dataUrl;
                bgImgEl.src = dataUrl;
                return;
              }
            } catch {}
          }
          bgLoadError = '图片加载失败（可能链接无效或被防盗链/CSP 拦截），建议改用本地上传';
          updateBgStatusUI?.();
        };
        if (bgImgEl.getAttribute('src') !== src) bgImgEl.src = src;
      }
    }
    markBgContainers();
  }

  let updateBgStatusUI = null;

  /* ---------------- Phycat 主题色与 Callout / ==高亮== 增强 ---------------- */
  function applyPhycatTheme() {
    const doc = document.documentElement;
    const on = !!cfg.phycat;
    doc.classList.toggle('mcb-phycat', on);
    doc.classList.toggle('mcb-phycat-callout', on && !!cfg.phycatCallout);
    doc.classList.toggle('mcb-phycat-mark-on', on && !!cfg.phycatMark);
    doc.classList.toggle('mcb-phycat-heading', on && !!cfg.phycatHeading);
    doc.classList.toggle('mcb-phycat-wm', on && !!cfg.phycatWatermark);
    const theme = PHYCAT_THEMES.find((t) => t.id === cfg.phycatTheme) || PHYCAT_THEMES[0];
    const pal = doc.classList.contains('mcb-dark') ? theme.dark : theme.light;
    doc.style.setProperty('--phycat-primary', pal.primary);
    doc.style.setProperty('--phycat-secondary', pal.secondary);
    doc.style.setProperty('--phycat-bold', pal.bold);
    doc.style.setProperty('--phycat-grad', pal.grad);
    doc.style.setProperty('--phycat-hl', pal.primary);
  }

  const CALLOUT_HEAD_RE = /^\s*\[!([a-zA-Z0-9_-]+)\]([+-])?(?:[ \t]+([^\n]*))?/;
  const MARK_SKIP_SEL = 'pre, code, kbd, samp, .katex, .MathJax, mjx-container, svg, textarea, input, select, option, button, script, style, mark, #mcb-root, [data-mcb-callout-src="1"], [data-mcb-mark-delim="1"]';
  const HIGHLIGHT_RE = /==([^\s=](?:[^=\n]*?[^\s=])?)==/g;

  function revertCallouts() {
    for (const bq of $$('blockquote.mcb-callout')) {
      bq.classList.remove('mcb-callout');
      bq.removeAttribute('data-mcb-callout');
      bq.removeAttribute('data-mcb-collapsed');
      bq.querySelector(':scope > .mcb-callout-title')?.remove();
      for (const el of $$('[data-mcb-callout-src="1"]', bq)) {
        if (el.tagName === 'SPAN' && el.dataset.mcbCalloutWrap === '1') {
          el.replaceWith(...el.childNodes);
        } else {
          el.removeAttribute('data-mcb-callout-src');
        }
      }
      bq.normalize();
    }
  }

  function enhanceCallouts() {
    if (!cfg.phycat || !cfg.phycatCallout) { revertCallouts(); return; }
    for (const bq of $$('#hatch-chat-scroll [data-message-item] blockquote')) {
      if (bq.classList.contains('mcb-callout') || bq.closest('#mcb-root')) continue;
      const firstEl = bq.firstElementChild;
      if (!firstEl || !/^(P|DIV)$/.test(firstEl.tagName)) continue;

      // 找到首段第一个非空子节点（支持纯文本或文本+内联格式）
      let firstTextNode = null;
      for (const n of firstEl.childNodes) {
        if (n.nodeType === Node.TEXT_NODE && n.nodeValue.trim()) { firstTextNode = n; break; }
        if (n.nodeType === Node.ELEMENT_NODE) break;
      }
      if (!firstTextNode) continue;

      const rawStr = firstTextNode.nodeValue;
      const m = rawStr.match(CALLOUT_HEAD_RE);
      if (!m) continue;

      const rawType = m[1];
      const foldFlag = m[2] || '';
      const canonical = resolveCalloutType(rawType);
      const meta = CALLOUT_META[canonical] || CALLOUT_META.note;

      // 构造标题内容（支持标题行内含 **加粗** / `code` 等内联节点，直到 <br> 或换行符）
      const titleFrag = document.createDocumentFragment();
      const nlIdx = rawStr.indexOf('\n');
      let hasInlineBodyAfter = false;

      if (nlIdx !== -1) {
        // 首文本节点内含 \n：第一行是标题，其余留在段落中作为正文
        const firstLine = rawStr.slice(0, nlIdx);
        const titleTxt = firstLine.replace(CALLOUT_HEAD_RE, (_, _t, _f, t) => t || '').trim();
        if (titleTxt) titleFrag.appendChild(document.createTextNode(titleTxt));
        const restNode = firstTextNode.splitText(nlIdx + 1);
        const hiddenWrap = document.createElement('span');
        hiddenWrap.dataset.mcbCalloutSrc = '1';
        hiddenWrap.dataset.mcbCalloutWrap = '1';
        firstEl.insertBefore(hiddenWrap, firstTextNode);
        hiddenWrap.appendChild(firstTextNode);
        hasInlineBodyAfter = Boolean(restNode.nodeValue.trim() || restNode.nextSibling);
      } else {
        // 检查同段落里是否存在 <br> 分隔标题与正文
        const nodesBeforeBr = [];
        let brNode = null;
        for (const child of [...firstEl.childNodes]) {
          if (child.nodeType === Node.ELEMENT_NODE && child.tagName === 'BR') { brNode = child; break; }
          nodesBeforeBr.push(child);
        }
        for (const child of nodesBeforeBr) {
          if (child === firstTextNode) {
            const cleaned = child.nodeValue.replace(/^\s*\[![a-zA-Z0-9_-]+\][+-]?[ \t]*/, '');
            if (cleaned) titleFrag.appendChild(document.createTextNode(cleaned));
          } else {
            titleFrag.appendChild(child.cloneNode(true));
          }
        }
        if (brNode) {
          hasInlineBodyAfter = true;
          for (const child of nodesBeforeBr) {
            if (child.nodeType === Node.TEXT_NODE) {
              const wrap = document.createElement('span');
              wrap.dataset.mcbCalloutSrc = '1';
              wrap.dataset.mcbCalloutWrap = '1';
              firstEl.insertBefore(wrap, child);
              wrap.appendChild(child);
            } else if (child.nodeType === Node.ELEMENT_NODE) {
              child.dataset.mcbCalloutSrc = '1';
            }
          }
          brNode.dataset.mcbCalloutSrc = '1';
        } else {
          // 整段都是标题行：直接隐藏该段落（不删节点，保 React 安全）
          firstEl.dataset.mcbCalloutSrc = '1';
        }
      }

      if (!titleFrag.textContent.trim()) {
        const fallbackTitle = CALLOUT_META[rawType.toLowerCase()]
          ? meta.label
          : rawType.charAt(0).toUpperCase() + rawType.slice(1);
        titleFrag.appendChild(document.createTextNode(fallbackTitle));
      }

      const titleBar = document.createElement('div');
      titleBar.className = 'mcb-callout-title';
      titleBar.setAttribute('role', 'button');
      titleBar.tabIndex = 0;
      titleBar.title = '点击折叠 / 展开';
      titleBar.innerHTML = `<span class="mcb-callout-icon" aria-hidden="true">${meta.icon}</span><span class="mcb-callout-title-text"></span><span class="mcb-callout-fold" aria-hidden="true">▾</span>`;
      titleBar.querySelector('.mcb-callout-title-text').appendChild(titleFrag);

      const toggleFold = () => {
        const collapsed = bq.dataset.mcbCollapsed === '1';
        bq.dataset.mcbCollapsed = collapsed ? '0' : '1';
        titleBar.setAttribute('aria-expanded', collapsed ? 'true' : 'false');
      };
      titleBar.addEventListener('click', (e) => {
        if (e.target.closest('a, button')) return;
        toggleFold();
      });
      titleBar.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleFold(); }
      });

      bq.classList.add('mcb-callout');
      bq.dataset.mcbCallout = canonical;
      if (foldFlag === '-') {
        bq.dataset.mcbCollapsed = '1';
        titleBar.setAttribute('aria-expanded', 'false');
      } else {
        bq.dataset.mcbCollapsed = '0';
        titleBar.setAttribute('aria-expanded', 'true');
      }
      bq.prepend(titleBar);
      void hasInlineBodyAfter;
    }
  }

  function revertHighlights() {
    for (const m of $$('mark.mcb-phycat-mark[data-mcb-gen="1"]')) {
      const parent = m.parentNode;
      if (!parent) continue;
      m.replaceWith(document.createTextNode(`==${m.textContent}==`));
      parent.normalize();
    }
    for (const d of $$('[data-mcb-mark-delim="1"]')) {
      const parent = d.parentNode;
      if (!parent) continue;
      d.replaceWith(document.createTextNode(d.textContent));
      parent.normalize();
    }
    for (const el of $$('[data-mcb-mark-inline="1"]')) {
      el.classList.remove('mcb-phycat-mark');
      el.removeAttribute('data-mcb-mark-inline');
    }
  }

  function enhanceHighlights() {
    if (!cfg.phycat || !cfg.phycatMark) { revertHighlights(); return; }
    const msgs = $$('#hatch-chat-scroll [data-message-item]');
    for (const msg of msgs) {
      if (msg.closest('#mcb-root')) continue;
      // 1) 处理跨内联元素的 ==**加粗高亮**== / ==*斜体高亮*==
      for (const el of $$('strong, em, b, i', msg)) {
        if (el.dataset.mcbMarkInline === '1' || el.closest(MARK_SKIP_SEL)) continue;
        const prev = el.previousSibling, next = el.nextSibling;
        if (prev?.nodeType === Node.TEXT_NODE && next?.nodeType === Node.TEXT_NODE &&
            /(?:^|[^=])==$/.test(prev.nodeValue) && /^==(?:$|[^=])/.test(next.nodeValue)) {
          const prevDelim = prev.splitText(prev.nodeValue.length - 2);
          const wrapL = document.createElement('span');
          wrapL.dataset.mcbMarkDelim = '1';
          prev.parentNode.insertBefore(wrapL, prevDelim);
          wrapL.appendChild(prevDelim);

          next.splitText(2);
          const wrapR = document.createElement('span');
          wrapR.dataset.mcbMarkDelim = '1';
          next.parentNode.insertBefore(wrapR, next);
          wrapR.appendChild(next);

          el.classList.add('mcb-phycat-mark');
          el.dataset.mcbMarkInline = '1';
        }
      }

      // 2) 处理纯文本节点内的 ==高亮文字==（递归遍历，兼容油猴沙箱，排除代码/公式/等号比较）
      const textNodes = [];
      const walkText = (node) => {
        for (let cur = node.firstChild; cur; cur = cur.nextSibling) {
          if (cur.nodeType === 3) {
            if (cur.nodeValue && cur.nodeValue.includes('==')) textNodes.push(cur);
          } else if (cur.nodeType === 1) {
            if (!cur.matches?.(MARK_SKIP_SEL)) walkText(cur);
          }
        }
      };
      walkText(msg);
      for (const node of textNodes) {
        const text = node.nodeValue;
        HIGHLIGHT_RE.lastIndex = 0;
        if (!HIGHLIGHT_RE.test(text)) continue;
        HIGHLIGHT_RE.lastIndex = 0;
        const frag = document.createDocumentFragment();
        let last = 0, match;
        while ((match = HIGHLIGHT_RE.exec(text))) {
          if (match.index > last) frag.appendChild(document.createTextNode(text.slice(last, match.index)));
          const mark = document.createElement('mark');
          mark.className = 'mcb-phycat-mark';
          mark.dataset.mcbGen = '1';
          mark.textContent = match[1];
          frag.appendChild(mark);
          last = match.index + match[0].length;
        }
        if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
        node.parentNode?.replaceChild(frag, node);
      }
    }
  }

  function enhancePhycatContent() {
    enhanceCallouts();
    enhanceHighlights();
  }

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

    safeRun('syncWebFonts', syncWebFonts);
    safeRun('applyPhycatTheme', applyPhycatTheme);
    safeRun('applyBackground', applyBackground);
    safeRun('enhancePhycatContent', enhancePhycatContent);
  }
  // 首次开启自定义背景前先采样页面原生背景亮度，避免透明化后丢判
  let cachedNativeDark = null;
  safeRun('probeNativeDark', () => {
    const doc = document.documentElement;
    const rawBg = getComputedStyle(document.body || doc).backgroundColor;
    const rawDocBg = getComputedStyle(doc).backgroundColor;
    const m = (rawBg || '').match(/^rgba?\(([^)]+)\)$/) || (rawDocBg || '').match(/^rgba?\(([^)]+)\)$/);
    if (m) {
      const [r, g, b, a = 1] = m[1].split(',').map(parseFloat);
      if (a >= 0.1) cachedNativeDark = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.42;
    }
  });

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
    updateBgBounds(scrollEl);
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

    <button id="mcb-fab" type="button" title="Muse 美化设置（Alt+W 宽度 · Alt+T 目录 · Alt+F 字体 · Alt+B 背景 · Alt+P Phycat）" aria-label="Muse 美化设置">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
        <path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.4" fill="currentColor" stroke="none"/><circle cx="9" cy="17" r="2.4" fill="currentColor" stroke="none"/>
      </svg><span id="mcb-fab-label"></span>
    </button>

    <div id="mcb-settings" hidden>
      <div class="mcb-head">
        <div class="mcb-head-title"><strong>Muse 美化</strong><span>v0.11.1</span></div>
        <button id="mcb-close" type="button" aria-label="关闭设置">×</button>
      </div>
      <div class="mcb-tabs" role="tablist">
        <button class="mcb-tab mcb-tab-active" data-tab="layout" type="button" role="tab">布局</button>
        <button class="mcb-tab" data-tab="font" type="button" role="tab">字体</button>
        <button class="mcb-tab" data-tab="bg" type="button" role="tab">背景</button>
        <button class="mcb-tab" data-tab="phycat" type="button" role="tab">Phycat</button>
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
          <div class="mcb-hint"><kbd>Alt</kbd>+<kbd>W</kbd> 宽度 · <kbd>Alt</kbd>+<kbd>T</kbd> 目录 · <kbd>Alt</kbd>+<kbd>F</kbd> 字体 · <kbd>Alt</kbd>+<kbd>B</kbd> 背景 · <kbd>Alt</kbd>+<kbd>P</kbd> Phycat</div>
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

        <div class="mcb-pane" data-pane="bg" hidden>
          <div class="mcb-bg-preview" aria-label="背景实时预览">
            <div class="mcb-bg-preview-media" id="mcb-bg-preview-media"></div>
            <div class="mcb-bg-preview-scrim" id="mcb-bg-preview-scrim"></div>
            <div class="mcb-bg-preview-card" id="mcb-bg-preview-card">Muse 背景与文字对比预览</div>
          </div>
          <div class="mcb-col">
            <div class="mcb-seg mcb-seg-4" id="mcb-bg-mode-seg">
              <button type="button" data-bg-mode="off">关闭</button>
              <button type="button" data-bg-mode="preset">渐变</button>
              <button type="button" data-bg-mode="color">纯色</button>
              <button type="button" data-bg-mode="image">图片</button>
            </div>
          </div>

          <div id="mcb-bg-preset-wrap" class="mcb-col" hidden>
            <label>精选渐变预设</label>
            <div class="mcb-bg-grid" id="mcb-bg-grid">
              ${BG_PRESETS.map((p) => `<button class="mcb-bg-tile" type="button" data-bg-preset="${p.id}" title="${p.label}" style="background:${p.css}"><span>${p.label}</span></button>`).join('')}
            </div>
          </div>

          <div id="mcb-bg-color-wrap" class="mcb-col" hidden>
            <label for="mcb-bg-color-hex">自定义背景颜色</label>
            <div class="mcb-color-row">
              <input id="mcb-bg-color-picker" type="color" aria-label="选择背景色">
              <input id="mcb-bg-color-hex" type="text" placeholder="#f6f3ec" maxlength="9">
            </div>
            <div class="mcb-swatches" id="mcb-bg-swatches">
              ${BG_COLOR_SWATCHES.map((s) => `<button class="mcb-swatch" type="button" data-swatch="${s.hex}" title="${s.label} (${s.hex})" style="background:${s.hex}"></button>`).join('')}
            </div>
          </div>

          <div id="mcb-bg-image-wrap" class="mcb-col" hidden>
            <label for="mcb-bg-url">图片链接（HTTPS URL）</label>
            <input id="mcb-bg-url" type="text" placeholder="粘贴图片直链 https://... 或下方本地上传">
            <div class="mcb-file-row">
              <button class="mcb-btn" id="mcb-bg-upload-btn" type="button">上传本地图片</button>
              <button class="mcb-btn" id="mcb-bg-clear-local" type="button" hidden>清除本地图</button>
              <input id="mcb-bg-file" type="file" accept="image/*" hidden>
            </div>
            <div class="mcb-bg-status" id="mcb-bg-status"></div>
            <div class="mcb-row">
              <span>填充方式</span>
              <div class="mcb-seg" id="mcb-bg-fit-seg">
                <button type="button" data-fit="cover">铺满</button>
                <button type="button" data-fit="contain">完整</button>
                <button type="button" data-fit="tile">平铺</button>
              </div>
            </div>
            <div class="mcb-row">
              <span>图片对齐</span>
              <div class="mcb-seg" id="mcb-bg-pos-seg">
                <button type="button" data-pos="top">顶部</button>
                <button type="button" data-pos="center">居中</button>
                <button type="button" data-pos="bottom">底部</button>
              </div>
            </div>
          </div>

          <div id="mcb-bg-controls" hidden>
            <div class="mcb-row">
              <span>作用范围</span>
              <div class="mcb-seg" id="mcb-bg-scope-seg">
                <button type="button" data-bg-scope="chat">仅聊天区</button>
                <button type="button" data-bg-scope="global">全局页面</button>
              </div>
            </div>
            <div class="mcb-col">
              <div class="mcb-col-head"><span>阅读遮罩浓度</span><span class="mcb-badge" id="mcb-bg-overlay-val">55%</span></div>
              <input id="mcb-bg-overlay-range" type="range" min="0" max="90" step="5">
            </div>
            <div class="mcb-row">
              <span>遮罩色调</span>
              <div class="mcb-seg" id="mcb-bg-tone-seg">
                <button type="button" data-tone="auto">自动</button>
                <button type="button" data-tone="light">柔白</button>
                <button type="button" data-tone="dark">暗幕</button>
              </div>
            </div>
            <div class="mcb-col">
              <div class="mcb-col-head"><span>背景模糊</span><span class="mcb-badge" id="mcb-bg-blur-val">0px</span></div>
              <input id="mcb-bg-blur-range" type="range" min="0" max="24" step="1">
            </div>
            <div class="mcb-row"><label for="mcb-bg-glass-toggle">消息与输入区毛玻璃卡片</label><input id="mcb-bg-glass-toggle" type="checkbox"></div>
          </div>

          <div class="mcb-row" style="margin-top:11px;">
            <button class="mcb-btn" id="mcb-bg-reset" type="button" style="width:100%;">重置背景设置</button>
          </div>
          <div class="mcb-hint">本地图片存于浏览器 IndexedDB，不占 localStorage 配额；推荐调高遮罩或开启毛玻璃保证阅读清晰。</div>
        </div>

        <div class="mcb-pane" data-pane="phycat" hidden>
          <div class="mcb-phy-preview" aria-label="Phycat 渲染效果预览">
            <div class="mcb-phy-pv-h2">Phycat 二级胶囊标题</div>
            <div class="mcb-phy-pv-line">支持 <span class="mcb-phy-pv-bold">强调色加粗</span>、<span class="mcb-phy-pv-mark">==荧光高亮==</span> 与 <span class="mcb-phy-pv-em">波浪斜体</span></div>
            <div class="mcb-phy-pv-co"><b>💡 Tip 提示框</b>：自动解析 &gt; [!type] 与 +/- 折叠</div>
          </div>
          <div class="mcb-row"><label for="mcb-phy-toggle">启用 Phycat Markdown 风格</label><input id="mcb-phy-toggle" type="checkbox"></div>
          <div id="mcb-phy-controls">
            <div class="mcb-col">
              <label>主题配色方案</label>
              <div class="mcb-phy-grid" id="mcb-phy-themes">
                ${PHYCAT_THEMES.map((t) => `<button class="mcb-phy-chip" type="button" data-phy-theme="${t.id}"><span class="mcb-phy-dot" style="background:${t.light.grad}"></span><span>${t.label}</span></button>`).join('')}
              </div>
            </div>
            <div class="mcb-row"><label for="mcb-phy-callout">解析 Callout 提示框（&gt; [!type]）</label><input id="mcb-phy-callout" type="checkbox"></div>
            <div class="mcb-row"><label for="mcb-phy-mark">强调色加粗与 ==高亮== 解析</label><input id="mcb-phy-mark" type="checkbox"></div>
            <div class="mcb-row"><label for="mcb-phy-heading">胶囊标题与菱形分割线装饰</label><input id="mcb-phy-heading" type="checkbox"></div>
            <div class="mcb-row"><label for="mcb-phy-wm">Callout 角落水印图标</label><input id="mcb-phy-wm" type="checkbox"></div>
          </div>
          <div class="mcb-row" style="margin-top:11px;">
            <button class="mcb-btn" id="mcb-phy-reset" type="button" style="width:100%;">重置 Phycat 设置</button>
          </div>
          <div class="mcb-hint">参考 obsidian-theme-phycat / typora-theme-phycat；支持 note / tip / warning / important / caution / danger / bug / success / question / abstract / example / quote / info / todo / failure 及折叠语法。</div>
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
      let lum = null;
      if (!doc.classList.contains('mcb-bg-on')) {
        lum = colorLuminance(getComputedStyle(document.body).backgroundColor)
           ?? colorLuminance(getComputedStyle(doc).backgroundColor);
        if (lum !== null) cachedNativeDark = lum < 0.42;
      } else {
        const probeEl = $('aside, nav');
        if (probeEl && !probeEl.hasAttribute('data-mcb-bg-side')) {
          lum = colorLuminance(getComputedStyle(probeEl).backgroundColor);
        }
      }
      if (lum !== null) dark = lum < 0.42;
      else if (cachedNativeDark !== null) dark = cachedNativeDark;
      else dark = matchMedia('(prefers-color-scheme: dark)').matches;
    }
    const prev = doc.classList.contains('mcb-dark');
    root.classList.toggle('mcb-dark', dark);
    doc.classList.toggle('mcb-dark', dark);
    if (prev !== dark) {
      applyPhycatTheme();
      if (cfg.bgMode !== 'off') {
        bgScrimEl.style.backgroundColor = resolveScrimColor();
        updateBgPreview?.();
      }
    }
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
    const bgRect = bgLayer.getBoundingClientRect();
    return {
      version: '0.11.1', url: location.href, viewport: { w: innerWidth, h: innerHeight }, cfg: { ...cfg },
      mounted: { style: style.isConnected, root: root.isConnected, bgLayer: bgLayer.isConnected },
      lastErrors: [...lastErrors],
      resolvedFonts: {
        body: resolveBodyFont() || '(default)', mono: resolveMonoFont() || '(default)',
        loadedLinks: $$('link[data-mcb-font-link]', document.head).map((l) => l.href),
      },
      background: {
        mode: cfg.bgMode, scope: cfg.bgScope, glass: cfg.bgGlass,
        overlay: `${cfg.bgOverlay}% (${cfg.bgOverlayTone})`, blur: `${cfg.bgBlur}px`,
        hasLocal: cfg.bgHasLocal, localMeta: cfg.bgLocalMeta || undefined,
        loadError: bgLoadError || undefined,
        clearedContainers: $$('[data-mcb-bg-clear]').length,
        glassCards: $$('[data-mcb-bg-card]').length,
        layerRect: { left: Math.round(bgRect.left), w: Math.round(bgRect.width), h: Math.round(bgRect.height) },
      },
      phycat: {
        enabled: cfg.phycat, theme: cfg.phycatTheme,
        callout: cfg.phycatCallout, mark: cfg.phycatMark, heading: cfg.phycatHeading, watermark: cfg.phycatWatermark,
        calloutsEnhanced: $$('blockquote.mcb-callout').length,
        marksEnhanced: $$('.mcb-phycat-mark').length,
      },
      composer: describe(findComposer()), scrollContainer: describe(scrollEl),
      chatColumns: $$('[data-hatch-chat-column]').length, timelineVisible: !timelineEl.hidden,
      userMessages: { count: currentMessages.length, via: currentVia, previews: currentMessages.slice(0, 5).map((e) => messagePreview(e).slice(0, 60)) },
      messageRowCount: logEl ? logEl.children.length : 0, actionBarsMarked: $$('[data-mcb-actions]').length,
    };
  }
  window.__MUSE_BEAUTIFY_DEBUG__ = diagnostics;
  try { if (typeof unsafeWindow !== 'undefined' && unsafeWindow) unsafeWindow.__MUSE_BEAUTIFY_DEBUG__ = diagnostics; } catch {}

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
    // 背景控件
    bgPreviewMedia: $('#mcb-bg-preview-media', root),
    bgPreviewScrim: $('#mcb-bg-preview-scrim', root),
    bgPreviewCard: $('#mcb-bg-preview-card', root),
    bgPresetWrap: $('#mcb-bg-preset-wrap', root),
    bgColorWrap: $('#mcb-bg-color-wrap', root),
    bgImageWrap: $('#mcb-bg-image-wrap', root),
    bgControls: $('#mcb-bg-controls', root),
    bgColorPicker: $('#mcb-bg-color-picker', root),
    bgColorHex: $('#mcb-bg-color-hex', root),
    bgUrl: $('#mcb-bg-url', root),
    bgFile: $('#mcb-bg-file', root),
    bgUploadBtn: $('#mcb-bg-upload-btn', root),
    bgClearLocal: $('#mcb-bg-clear-local', root),
    bgStatus: $('#mcb-bg-status', root),
    bgOverlayRange: $('#mcb-bg-overlay-range', root),
    bgOverlayVal: $('#mcb-bg-overlay-val', root),
    bgBlurRange: $('#mcb-bg-blur-range', root),
    bgBlurVal: $('#mcb-bg-blur-val', root),
    bgGlass: $('#mcb-bg-glass-toggle', root),
    // Phycat 控件
    phyToggle: $('#mcb-phy-toggle', root),
    phyControls: $('#mcb-phy-controls', root),
    phyCallout: $('#mcb-phy-callout', root),
    phyMark: $('#mcb-phy-mark', root),
    phyHeading: $('#mcb-phy-heading', root),
    phyWm: $('#mcb-phy-wm', root),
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

  function updateBgPreview() {
    const blur = clamp(Number(cfg.bgBlur) || 0, 0, 24);
    el.bgPreviewMedia.style.filter = blur > 0 ? `blur(${Math.min(10, blur * 0.5)}px)` : '';
    el.bgPreviewScrim.style.backgroundColor = cfg.bgMode === 'off' ? 'transparent' : resolveScrimColor();
    if (cfg.bgMode === 'off') {
      el.bgPreviewMedia.style.background = '';
      el.bgPreviewCard.textContent = '当前：网站原生背景';
    } else if (cfg.bgMode === 'preset') {
      const p = BG_PRESETS.find((x) => x.id === cfg.bgPreset) || BG_PRESETS[0];
      el.bgPreviewMedia.style.background = p.css;
      el.bgPreviewCard.textContent = `渐变：${p.label}`;
    } else if (cfg.bgMode === 'color') {
      el.bgPreviewMedia.style.background = normalizeHex(cfg.bgColor);
      el.bgPreviewCard.textContent = `纯色：${normalizeHex(cfg.bgColor)}`;
    } else {
      const src = resolveBgImageSrc();
      if (src) {
        const safeUrl = src.replace(/["\\]/g, '\\$&');
        el.bgPreviewMedia.style.background = `url("${safeUrl}") center / ${cfg.bgFit === 'contain' ? 'contain' : cfg.bgFit === 'tile' ? 'auto' : 'cover'} ${cfg.bgFit === 'tile' ? 'repeat' : 'no-repeat'}`;
        el.bgPreviewCard.textContent = cfg.bgHasLocal ? '本地图片壁纸预览' : '网络图片壁纸预览';
      } else {
        el.bgPreviewMedia.style.background = '';
        el.bgPreviewCard.textContent = '请粘贴图片链接或上传本地图';
      }
    }
    el.bgPreviewCard.style.backgroundColor = (cfg.bgMode !== 'off' && cfg.bgGlass) ? 'var(--mcb-glass-msg)' : 'transparent';
    el.bgPreviewCard.style.backdropFilter = (cfg.bgMode !== 'off' && cfg.bgGlass) ? 'blur(10px)' : 'none';
  }

  updateBgStatusUI = () => {
    el.bgClearLocal.hidden = !cfg.bgHasLocal;
    if (bgLoadError) {
      el.bgStatus.textContent = bgLoadError;
      el.bgStatus.classList.add('mcb-err');
    } else if (cfg.bgHasLocal) {
      el.bgStatus.textContent = `当前使用本地图：${cfg.bgLocalMeta || '已缓存至浏览器'}（优先于链接）`;
      el.bgStatus.classList.remove('mcb-err');
    } else if (cfg.bgImageUrl) {
      el.bgStatus.textContent = '当前使用网络图片链接';
      el.bgStatus.classList.remove('mcb-err');
    } else {
      el.bgStatus.textContent = '支持 PNG / JPG / WebP / GIF；本地上传零外链依赖';
      el.bgStatus.classList.remove('mcb-err');
    }
  };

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

    // 同步背景面板
    $$('#mcb-bg-mode-seg button', root).forEach((b) => b.classList.toggle('mcb-seg-on', b.dataset.bgMode === cfg.bgMode));
    el.bgPresetWrap.hidden = cfg.bgMode !== 'preset';
    el.bgColorWrap.hidden = cfg.bgMode !== 'color';
    el.bgImageWrap.hidden = cfg.bgMode !== 'image';
    el.bgControls.hidden = cfg.bgMode === 'off';
    $$('#mcb-bg-grid .mcb-bg-tile', root).forEach((t) => t.classList.toggle('mcb-tile-on', t.dataset.bgPreset === cfg.bgPreset));
    const hex = normalizeHex(cfg.bgColor);
    el.bgColorPicker.value = hex;
    if (document.activeElement !== el.bgColorHex) el.bgColorHex.value = hex;
    $$('#mcb-bg-swatches .mcb-swatch', root).forEach((s) => s.classList.toggle('mcb-swatch-on', s.dataset.swatch.toLowerCase() === hex));
    if (document.activeElement !== el.bgUrl) el.bgUrl.value = cfg.bgImageUrl || '';
    $$('#mcb-bg-fit-seg button', root).forEach((b) => b.classList.toggle('mcb-seg-on', b.dataset.fit === cfg.bgFit));
    $$('#mcb-bg-pos-seg button', root).forEach((b) => b.classList.toggle('mcb-seg-on', b.dataset.pos === cfg.bgPos));
    $$('#mcb-bg-scope-seg button', root).forEach((b) => b.classList.toggle('mcb-seg-on', b.dataset.bgScope === cfg.bgScope));
    el.bgOverlayRange.value = String(clamp(Number(cfg.bgOverlay) || 0, 0, 90));
    el.bgOverlayVal.textContent = `${clamp(Number(cfg.bgOverlay) || 0, 0, 90)}%`;
    $$('#mcb-bg-tone-seg button', root).forEach((b) => b.classList.toggle('mcb-seg-on', b.dataset.tone === cfg.bgOverlayTone));
    el.bgBlurRange.value = String(clamp(Number(cfg.bgBlur) || 0, 0, 24));
    el.bgBlurVal.textContent = `${clamp(Number(cfg.bgBlur) || 0, 0, 24)}px`;
    el.bgGlass.checked = !!cfg.bgGlass;
    // 同步 Phycat 面板
    el.phyToggle.checked = !!cfg.phycat;
    el.phyControls.hidden = !cfg.phycat;
    $$('#mcb-phy-themes .mcb-phy-chip', root).forEach((c) => c.classList.toggle('mcb-phy-on', c.dataset.phyTheme === cfg.phycatTheme));
    el.phyCallout.checked = !!cfg.phycatCallout;
    el.phyMark.checked = !!cfg.phycatMark;
    el.phyHeading.checked = !!cfg.phycatHeading;
    el.phyWm.checked = !!cfg.phycatWatermark;
    updateBgStatusUI();
    updateBgPreview();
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

  // 背景面板交互
  $$('#mcb-bg-mode-seg button', root).forEach((b) => b.addEventListener('click', () => {
    cfg.bgMode = b.dataset.bgMode;
    bgLoadError = '';
    commit();
  }));
  $$('#mcb-bg-grid .mcb-bg-tile', root).forEach((t) => t.addEventListener('click', () => {
    cfg.bgMode = 'preset';
    cfg.bgPreset = t.dataset.bgPreset;
    commit();
  }));
  el.bgColorPicker.addEventListener('input', () => {
    cfg.bgMode = 'color';
    cfg.bgColor = el.bgColorPicker.value;
    el.bgColorHex.value = cfg.bgColor;
    commit();
  });
  el.bgColorHex.addEventListener('input', debounce(() => {
    const v = el.bgColorHex.value.trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
      cfg.bgMode = 'color';
      cfg.bgColor = normalizeHex(v);
      commit();
    }
  }, 150));
  $$('#mcb-bg-swatches .mcb-swatch', root).forEach((s) => s.addEventListener('click', () => {
    cfg.bgMode = 'color';
    cfg.bgColor = s.dataset.swatch;
    commit();
  }));
  el.bgUrl.addEventListener('input', debounce(() => {
    cfg.bgImageUrl = el.bgUrl.value.trim();
    bgLoadError = '';
    // 若用户主动粘贴新 URL 且当前正处于图片模式，自动取消本地图优先标记（但不删已存本地图）或优先展示输入
    if (cfg.bgImageUrl && cfg.bgHasLocal) {
      cfg.bgHasLocal = false;
    }
    saveCfg(); applyBackground(); updateBgStatusUI(); updateBgPreview();
  }, 300));
  el.bgUploadBtn.addEventListener('click', () => el.bgFile.click());
  el.bgFile.addEventListener('change', async () => {
    const file = el.bgFile.files?.[0];
    el.bgFile.value = '';
    if (!file) return;
    if (!/^image\//i.test(file.type)) {
      bgLoadError = '请选择图片文件（PNG / JPG / WebP / GIF）';
      updateBgStatusUI();
      return;
    }
    el.bgStatus.textContent = '正在处理并缓存图片…';
    el.bgStatus.classList.remove('mcb-err');
    try {
      const processed = await prepareImageBlob(file);
      const meta = `${file.name} · ${formatBytes(processed.size)}`;
      await saveLocalBgRecord({ blob: processed, name: file.name, size: processed.size });
      setLocalBgBlob(processed);
      cfg.bgMode = 'image';
      cfg.bgHasLocal = true;
      cfg.bgLocalMeta = meta;
      bgLoadError = '';
      commit();
    } catch {
      // IndexedDB 不可用（如隐私模式）时退化为内存会话内生效
      try {
        const processed = await prepareImageBlob(file);
        setLocalBgBlob(processed);
        cfg.bgMode = 'image';
        cfg.bgHasLocal = true;
        cfg.bgLocalMeta = `${file.name}（仅本次会话）`;
        bgLoadError = '';
        commit();
      } catch {
        bgLoadError = '图片读取失败，请更换文件重试';
        updateBgStatusUI();
      }
    }
  });
  el.bgClearLocal.addEventListener('click', async () => {
    await deleteLocalBgRecord();
    setLocalBgBlob(null);
    cfg.bgHasLocal = false;
    cfg.bgLocalMeta = '';
    bgLoadError = '';
    commit();
  });
  $$('#mcb-bg-fit-seg button', root).forEach((b) => b.addEventListener('click', () => { cfg.bgFit = b.dataset.fit; commit(); }));
  $$('#mcb-bg-pos-seg button', root).forEach((b) => b.addEventListener('click', () => { cfg.bgPos = b.dataset.pos; commit(); }));
  $$('#mcb-bg-scope-seg button', root).forEach((b) => b.addEventListener('click', () => { cfg.bgScope = b.dataset.bgScope; commit(); }));
  el.bgOverlayRange.addEventListener('input', () => { cfg.bgOverlay = clamp(Number(el.bgOverlayRange.value), 0, 90); commit(); });
  $$('#mcb-bg-tone-seg button', root).forEach((b) => b.addEventListener('click', () => { cfg.bgOverlayTone = b.dataset.tone; commit(); }));
  el.bgBlurRange.addEventListener('input', () => { cfg.bgBlur = clamp(Number(el.bgBlurRange.value), 0, 24); commit(); });
  el.bgGlass.addEventListener('change', () => { cfg.bgGlass = el.bgGlass.checked; commit(); });

  $('#mcb-bg-reset', root).addEventListener('click', async () => {
    await deleteLocalBgRecord();
    setLocalBgBlob(null);
    bgLoadError = '';
    Object.assign(cfg, {
      bgMode: DEFAULTS.bgMode, bgPreset: DEFAULTS.bgPreset, bgColor: DEFAULTS.bgColor,
      bgImageUrl: '', bgHasLocal: false, bgLocalMeta: '',
      bgScope: DEFAULTS.bgScope, bgOverlay: DEFAULTS.bgOverlay, bgOverlayTone: DEFAULTS.bgOverlayTone,
      bgBlur: DEFAULTS.bgBlur, bgFit: DEFAULTS.bgFit, bgPos: DEFAULTS.bgPos, bgGlass: DEFAULTS.bgGlass,
    });
    commit();
  });

  // Phycat 面板交互
  el.phyToggle.addEventListener('change', () => { cfg.phycat = el.phyToggle.checked; commit(); });
  $$('#mcb-phy-themes .mcb-phy-chip', root).forEach((c) => c.addEventListener('click', () => {
    cfg.phycat = true;
    cfg.phycatTheme = c.dataset.phyTheme;
    commit();
  }));
  el.phyCallout.addEventListener('change', () => { cfg.phycatCallout = el.phyCallout.checked; commit(); });
  el.phyMark.addEventListener('change', () => { cfg.phycatMark = el.phyMark.checked; commit(); });
  el.phyHeading.addEventListener('change', () => { cfg.phycatHeading = el.phyHeading.checked; commit(); });
  el.phyWm.addEventListener('change', () => { cfg.phycatWatermark = el.phyWm.checked; commit(); });
  $('#mcb-phy-reset', root).addEventListener('click', () => {
    Object.assign(cfg, {
      phycat: DEFAULTS.phycat, phycatTheme: DEFAULTS.phycatTheme,
      phycatCallout: DEFAULTS.phycatCallout, phycatMark: DEFAULTS.phycatMark,
      phycatHeading: DEFAULTS.phycatHeading, phycatWatermark: DEFAULTS.phycatWatermark,
    });
    commit();
  });

  $('#mcb-fab', root).addEventListener('click', () => { settingsEl.hidden = !settingsEl.hidden; if (!settingsEl.hidden) syncSettingsUI(); });
  $('#mcb-close', root).addEventListener('click', () => { settingsEl.hidden = true; });
  document.addEventListener('click', (e) => { if (!settingsEl.hidden && !root.contains(e.target)) settingsEl.hidden = true; });
  $('#mcb-reset', root).addEventListener('click', async () => {
    await deleteLocalBgRecord();
    setLocalBgBlob(null);
    bgLoadError = '';
    cfg = { ...DEFAULTS };
    commit();
    refresh();
  });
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
    if (e.code === 'KeyB') {
      e.preventDefault();
      if (!settingsEl.hidden && $('.mcb-tab[data-tab="bg"]', root).classList.contains('mcb-tab-active')) settingsEl.hidden = true;
      else openSettings('bg');
    }
    if (e.code === 'KeyP') {
      e.preventDefault();
      if (!settingsEl.hidden && $('.mcb-tab[data-tab="phycat"]', root).classList.contains('mcb-tab-active')) settingsEl.hidden = true;
      else openSettings('phycat');
    }
  });
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Phycat Markdown 风格 (Alt+P)', () => openSettings('phycat'));
    GM_registerMenuCommand('自定义字体设置 (Alt+F)', () => openSettings('font'));
    GM_registerMenuCommand('自定义背景设置 (Alt+B)', () => openSettings('bg'));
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

  /* ---------------- 生命周期与浮窗自愈守护 ---------------- */
  function ensureMounted() {
    const headOrDoc = document.head || document.documentElement;
    if (headOrDoc && !style.isConnected) headOrDoc.appendChild(style);
    const host = document.body || document.documentElement;
    if (host && !root.isConnected) host.appendChild(root);
    ensureBgLayer();
  }

  function refresh() {
    safeRun('ensureMounted', ensureMounted);
    safeRun('syncTheme', syncTheme);
    safeRun('discoverAndWiden', discoverAndWiden);
    safeRun('markBgContainers', markBgContainers);
    safeRun('enhancePhycatContent', enhancePhycatContent);
    safeRun('markActionBars', markActionBars);
    safeRun('renderTimeline', renderTimeline);
  }
  const refreshDebounced = debounce(refresh, 750);
  const refreshFast = debounce(refresh, 240);

  let lastHref = location.href;
  function checkRouteChange() {
    ensureMounted();
    if (location.href !== lastHref) {
      lastHref = location.href; renderedSignature = ''; activeIndex = -1; refreshFast();
    }
  }

  new MutationObserver((mutations) => {
    checkRouteChange();
    const relevant = mutations.some((m) => {
      const t = m.target instanceof Element ? m.target : m.target.parentElement;
      if (!t || t.closest('#mcb-root') || t.closest('#mcb-bg-layer')) return false;
      if (t.closest('[role="log"]')) {
        // 忽略脚本自身注入的 Callout 标题与高亮标记，避免多余重扫
        if (m.addedNodes.length && [...m.addedNodes].every((n) =>
          n instanceof Element && (n.classList.contains('mcb-callout-title') || n.dataset?.mcbGen === '1' || n.dataset?.mcbCalloutSrc === '1' || n.dataset?.mcbMarkDelim === '1')
        )) return false;
        return true;
      }
      return [...m.addedNodes].some((n) => n instanceof Element && (n.matches?.('[data-message-item], [role="log"]') || n.querySelector?.('[data-message-item]')));
    });
    if (relevant) refreshDebounced();
  }).observe(document.documentElement, { childList: true, subtree: true });

  new MutationObserver(() => safeRun('syncTheme', syncTheme)).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });

  let scrollRaf = 0;
  document.addEventListener('scroll', () => {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; safeRun('updateActiveByScroll', updateActiveByScroll); });
  }, { capture: true, passive: true });
  addEventListener('resize', refreshDebounced);
  addEventListener('popstate', checkRouteChange);
  setInterval(checkRouteChange, 1000);

  // 异步恢复 IndexedDB 中缓存的本地背景图
  if (cfg.bgHasLocal) {
    loadLocalBgRecord().then((rec) => {
      if (rec?.blob) {
        setLocalBgBlob(rec.blob);
        if (!cfg.bgLocalMeta && rec.name) cfg.bgLocalMeta = `${rec.name} · ${formatBytes(rec.size || rec.blob.size)}`;
        safeRun('applyBackground', applyBackground);
        safeRun('syncSettingsUI', syncSettingsUI);
      } else {
        cfg.bgHasLocal = false;
        cfg.bgLocalMeta = '';
        saveCfg();
        safeRun('syncSettingsUI', syncSettingsUI);
      }
    }).catch(() => {});
  }

  safeRun('syncSettingsUI', syncSettingsUI);
  safeRun('applyAppearance', applyAppearance);
  refresh();
  [600, 1500, 3000, 6000].forEach((ms) => setTimeout(refresh, ms));
  console.info('[Muse 美化] v0.11.1 已启动', location.href);
  }

  boot();
})();
