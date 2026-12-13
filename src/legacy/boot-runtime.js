// 兼容运行时由 v0.12.1 导入，现与设置面板共享配置；根目录脚本为构建产物。
/* eslint-disable */
import { version as APP_VERSION } from '../../package.json';
import { DEFAULTS, MIN_WIDTH as MIN_W, MAX_WIDTH as MAX_W, WIDTH_PRESETS } from '../config/defaults';
import { SURFACE_MATERIALS, applyMaterialOverlay } from '../config/theme-bundles';
import { loadConfig, saveConfig } from '../core/storage';

export function bootLegacyRuntime(hooks = {}) {
  const __mcbRegisterMenu = hooks.registerMenuCommand;
  const GM_registerMenuCommand = typeof __mcbRegisterMenu === 'function'
    ? __mcbRegisterMenu
    : (typeof globalThis.GM_registerMenuCommand === 'function' ? globalThis.GM_registerMenuCommand : undefined);
  // 设置面板 v2 需要主动触发旧版外观重算（主题预设包、备份恢复等）。
  let runtimeApplyAppearance = () => {};
  let runtimeSyncSettingsUI = () => {};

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
    {
      id: 'terracotta', label: '陶土橙',
      light: { primary: '#c15f3c', secondary: '#d97757', bold: '#9f4729', grad: 'linear-gradient(120deg, #c15f3c, #d97757, #c15f3c)' },
      dark:  { primary: '#e08a6b', secondary: '#d97757', bold: '#f0ab91', grad: 'linear-gradient(120deg, #c15f3c, #d97757, #e08a6b)' },
    },
    {
      id: 'mono', label: '极简墨灰',
      light: { primary: '#18181b', secondary: '#52525b', bold: '#09090b', grad: 'linear-gradient(120deg, #18181b, #52525b, #18181b)' },
      dark:  { primary: '#e4e4e7', secondary: '#a1a1aa', bold: '#fafafa', grad: 'linear-gradient(120deg, #d4d4d8, #71717a, #e4e4e7)' },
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
      id: 'aurora-mist', label: '极光晨雾', tone: 'light', baseRgb: [232, 238, 255], accent: '#6366f1',
      css: 'radial-gradient(115% 88% at 10% 10%, #a5c9ff 0%, transparent 56%), radial-gradient(100% 82% at 90% 14%, #f9c6e8 0%, transparent 54%), radial-gradient(95% 88% at 52% 100%, #9ee7ff 0%, transparent 58%), linear-gradient(135deg, #e7eeff 0%, #f0e8ff 52%, #dff2ff 100%)',
    },
    {
      id: 'warm-paper', label: '暖纸护眼', tone: 'light', baseRgb: [241, 226, 200], accent: '#d97706',
      css: 'radial-gradient(110% 82% at 14% 14%, rgba(247,204,132,.62) 0%, transparent 60%), radial-gradient(92% 88% at 88% 86%, rgba(238,184,116,.44) 0%, transparent 58%), linear-gradient(155deg, #f6ead4 0%, #efe0c4 54%, #e7d4b3 100%)',
    },
    {
      id: 'celadon-breeze', label: '青瓷薄雾', tone: 'light', baseRgb: [219, 241, 236], accent: '#0d9488',
      css: 'radial-gradient(102% 82% at 12% 14%, #95eccd 0%, transparent 56%), radial-gradient(98% 82% at 88% 82%, #9be9e2 0%, transparent 56%), radial-gradient(85% 75% at 72% 16%, #b8dcff 0%, transparent 52%), linear-gradient(145deg, #d7f3e8 0%, #ddf1ee 50%, #dbe9fa 100%)',
    },
    {
      id: 'sunset-silk', label: '晚霞微光', tone: 'light', baseRgb: [252, 224, 232], accent: '#ec4899',
      css: 'radial-gradient(98% 85% at 14% 16%, #ffc196 0%, transparent 56%), radial-gradient(96% 85% at 86% 18%, #d7b8ff 0%, transparent 56%), radial-gradient(102% 82% at 54% 96%, #ffb8c9 0%, transparent 60%), linear-gradient(140deg, #ffe7d1 0%, #ffdfec 50%, #eae0ff 100%)',
    },
    {
      id: 'deep-ocean', label: '静谧深海', tone: 'dark', baseRgb: [15, 31, 61], accent: '#38bdf8',
      css: 'radial-gradient(108% 88% at 14% 14%, rgba(56,130,246,.42) 0%, transparent 58%), radial-gradient(96% 82% at 86% 82%, rgba(14,165,233,.34) 0%, transparent 56%), linear-gradient(145deg, #071022 0%, #0f1f3d 52%, #0a162e 100%)',
    },
    {
      id: 'midnight-nebula', label: '极夜星云', tone: 'dark', baseRgb: [23, 19, 51], accent: '#a78bfa',
      css: 'radial-gradient(104% 86% at 16% 16%, rgba(139,92,246,.42) 0%, transparent 56%), radial-gradient(96% 84% at 86% 78%, rgba(59,130,246,.32) 0%, transparent 56%), radial-gradient(80% 70% at 62% 20%, rgba(236,72,153,.22) 0%, transparent 54%), linear-gradient(150deg, #0b091b 0%, #171333 52%, #0e1428 100%)',
    },
    {
      id: 'forest-ink', label: '森林墨绿', tone: 'dark', baseRgb: [13, 37, 32], accent: '#34d399',
      css: 'radial-gradient(102% 82% at 18% 16%, rgba(16,185,129,.36) 0%, transparent 56%), radial-gradient(92% 85% at 84% 85%, rgba(20,184,166,.28) 0%, transparent 55%), linear-gradient(150deg, #061411 0%, #0d2520 52%, #091818 100%)',
    },
    {
      id: 'obsidian-glow', label: '曜石流光', tone: 'dark', baseRgb: [22, 25, 38], accent: '#818cf8',
      css: 'radial-gradient(94% 72% at 50% 0%, rgba(148,163,184,.26) 0%, transparent 60%), radial-gradient(84% 76% at 85% 95%, rgba(99,102,241,.28) 0%, transparent 56%), linear-gradient(160deg, #0b0d14 0%, #161926 55%, #10121c 100%)',
    },
  ];

  const MSG_PRESETS = SURFACE_MATERIALS;

  const MSG_AI_SWATCHES = [
    { hex: '#ffffff', label: '霜雪白' },
    { hex: '#fbf7ef', label: '暖米纸' },
    { hex: '#f0f6ff', label: '冰川蓝' },
    { hex: '#eefaf5', label: '薄荷雾' },
    { hex: '#f7f1ff', label: '星云紫' },
    { hex: '#141824', label: '深空灰' },
    { hex: '#0f1c2e', label: '午夜蓝' },
    { hex: '#12211d', label: '松墨绿' },
  ];

  const MSG_USER_SWATCHES = [
    { hex: '#4d6bfe', label: '晴空靛' },
    { hex: '#0ea5e9', label: '海风蓝' },
    { hex: '#10b981', label: '青翠绿' },
    { hex: '#8b5cf6', label: '紫罗兰' },
    { hex: '#ec4899', label: '樱桃粉' },
    { hex: '#f59e0b', label: '暖琥珀' },
    { hex: '#334155', label: '石墨青' },
    { hex: '#1e293b', label: '曜石黑' },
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

  const cfg = hooks.config ?? loadConfig();
  const saveCfg = () => saveConfig(cfg);

  const $ = (s, r = document) => {
    const hit = r.querySelector(s);
    if (hit) return hit;
    if (r && r.id === 'mcb-root') {
      const emb = document.getElementById('mcb-native-embed');
      if (emb && !r.contains(emb)) return emb.querySelector(s);
    }
    return null;
  };
  const $$ = (s, r = document) => {
    const res = [...r.querySelectorAll(s)];
    if (r && r.id === 'mcb-root') {
      const emb = document.getElementById('mcb-native-embed');
      if (emb && !r.contains(emb)) res.push(...emb.querySelectorAll(s));
    }
    return res;
  };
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
  const hexToRgb = (hex, fallback = '#ffffff') => {
    const h = normalizeHex(hex, fallback);
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  };
  const rgbaStr = ([r, g, b], alpha) => `rgba(${Math.round(clamp(r, 0, 255))}, ${Math.round(clamp(g, 0, 255))}, ${Math.round(clamp(b, 0, 255))}, ${clamp(alpha, 0, 1).toFixed(2)})`;
  const mixRgb = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const rgbLuminance = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

  /* ---------------- 样式 ---------------- */
  const FONT_EXCLUDE = [
    'pre', 'pre *', 'code', 'code *', 'kbd', 'samp',
    '.katex', '.katex *', '.MathJax', '.MathJax *', 'mjx-container', 'mjx-container *',
    'svg', 'svg *', '.material-icons', '.material-symbols-outlined',
    '#mcb-root', '#mcb-root *', '.mcb-code-bar', '.mcb-code-bar *',
    '#mcb-native-embed', '#mcb-native-embed *',
  ].join(', ');

  const style = document.createElement('style');
  style.id = 'mcb-style';
  style.textContent = `
    :root {
      --mcb-width: ${cfg.width}px; --mcb-accent: #4d6bfe;
      --mcb-surf-subtle: rgba(15,23,42,.035); --mcb-surf-code: rgba(15,23,42,.055);
      --mcb-line-soft: rgba(15,23,42,.10);
      --mcb-scroll-thumb: rgba(15,23,42,.18); --mcb-scroll-thumb-hover: rgba(15,23,42,.32);
      --mcb-glass-msg: rgba(255,255,255,.64); --mcb-glass-card: rgba(255,255,255,.78);
      --mcb-glass-side: rgba(255,255,255,.64); --mcb-glass-header: rgba(255,255,255,.52);
      --mcb-glass-border: rgba(15,23,42,.09);
    }
    html.mcb-dark {
      --mcb-accent: #8aa2ff;
      --mcb-surf-subtle: rgba(255,255,255,.045); --mcb-surf-code: rgba(255,255,255,.09);
      --mcb-line-soft: rgba(255,255,255,.12);
      --mcb-scroll-thumb: rgba(255,255,255,.20); --mcb-scroll-thumb-hover: rgba(255,255,255,.36);
      --mcb-glass-msg: rgba(18,22,32,.60); --mcb-glass-card: rgba(22,26,36,.76);
      --mcb-glass-side: rgba(16,19,26,.64); --mcb-glass-header: rgba(16,19,26,.52);
      --mcb-glass-border: rgba(255,255,255,.11);
    }

    /* 自定义背景层与容器透明/毛玻璃适配 */
    #mcb-bg-layer {
      position: fixed; top: 0; bottom: 0; left: 0; width: 100vw; height: 100vh; height: 100dvh;
      z-index: -1; pointer-events: none; overflow: hidden; display: none;
    }
    html.mcb-bg-on #mcb-bg-layer { display: block !important; }
    html.mcb-bg-on.mcb-bg-scope-chat #mcb-bg-layer {
      left: var(--mcb-bg-left, 0px); width: var(--mcb-bg-width, 100vw);
    }
    #mcb-bg-media {
      position: absolute; inset: 0; width: 100%; height: 100%;
      background-position: center; background-repeat: no-repeat; background-size: cover;
      transform: translateZ(0); transition: filter .2s ease;
    }
    #mcb-bg-media.mcb-bg-blurred { inset: -24px; width: auto; height: auto; }
    #mcb-bg-img {
      width: 100%; height: 100%; display: none; object-fit: cover; object-position: center;
      user-select: none; -webkit-user-drag: none;
    }
    #mcb-bg-scrim {
      position: absolute; inset: 0; transition: background-color .2s ease;
    }
    html.mcb-bg-on {
      background-color: transparent !important; background-image: none !important;
    }
    html.mcb-bg-on body {
      isolation: isolate !important; background-color: transparent !important; background-image: none !important;
    }
    html.mcb-bg-on [data-mcb-bg-clear="1"] {
      background-color: transparent !important; background-image: none !important;
    }
    html.mcb-bg-on [data-mcb-bg-clear-pseudo="1"]::before,
    html.mcb-bg-on [data-mcb-bg-clear-pseudo="1"]::after {
      background-color: transparent !important; background-image: none !important;
    }
    html.mcb-bg-on [data-mcb-bg-header="1"] {
      background-color: transparent !important; background-image: none !important;
    }
    html.mcb-bg-on.mcb-bg-glass [data-mcb-bg-header="1"],
    html.mcb-msg-sync-composer [data-mcb-bg-header="1"] {
      background-color: var(--mcb-header-bg, var(--mcb-glass-header)) !important;
      backdrop-filter: var(--mcb-msg-backdrop, blur(14px) saturate(1.3)) !important;
      -webkit-backdrop-filter: var(--mcb-msg-backdrop, blur(14px) saturate(1.3)) !important;
    }
    html.mcb-bg-on.mcb-header-fg [data-mcb-bg-header="1"],
    html.mcb-msg-sync-composer.mcb-header-fg [data-mcb-bg-header="1"] {
      color: var(--mcb-header-fg) !important;
    }
    /* 输入胶囊外围的停靠壳层/装饰渐变蒙版：整体透明，避免矩形底与边框残留 */
    html.mcb-bg-on [data-mcb-composer-dock="1"] {
      background-color: transparent !important; background-image: none !important;
      border-color: transparent !important; box-shadow: none !important;
      backdrop-filter: none !important; -webkit-backdrop-filter: none !important;
    }
    html.mcb-bg-on [data-mcb-composer-dock="1"]::before,
    html.mcb-bg-on [data-mcb-composer-dock="1"]::after {
      background-color: transparent !important; background-image: none !important; box-shadow: none !important;
    }
    /* 「回到底部/查看更多」悬浮胶囊：沿用输入框毛玻璃材质 */
    html.mcb-bg-on.mcb-bg-glass [data-mcb-scroll-bottom="1"],
    html.mcb-msg-sync-composer [data-mcb-scroll-bottom="1"] {
      background: var(--mcb-composer-bg, var(--mcb-glass-card)) !important;
      backdrop-filter: var(--mcb-msg-backdrop, blur(14px) saturate(1.3)) !important;
      -webkit-backdrop-filter: var(--mcb-msg-backdrop, blur(14px) saturate(1.3)) !important;
      border: 1px solid var(--mcb-composer-border, var(--mcb-glass-border)) !important;
      box-shadow: var(--mcb-composer-shadow, 0 8px 28px rgba(15,23,42,.10)) !important;
      color: var(--mcb-comp-fg, inherit) !important;
    }
    html.mcb-bg-on.mcb-bg-glass [data-mcb-scroll-bottom="1"]:hover,
    html.mcb-msg-sync-composer [data-mcb-scroll-bottom="1"]:hover {
      background: color-mix(in srgb, var(--mcb-accent) 16%, var(--mcb-composer-bg, var(--mcb-glass-card))) !important;
      border-color: color-mix(in srgb, var(--mcb-accent) 42%, var(--mcb-composer-border, var(--mcb-glass-border))) !important;
      color: var(--mcb-accent) !important;
    }
    html.mcb-bg-on.mcb-bg-scope-global [data-mcb-bg-side="1"] {
      background-color: var(--mcb-side-bg, var(--mcb-glass-side)) !important; background-image: none !important;
      border-color: var(--mcb-side-border, var(--mcb-glass-border)) !important;
      backdrop-filter: var(--mcb-msg-backdrop, blur(16px) saturate(1.35)) !important;
      -webkit-backdrop-filter: var(--mcb-msg-backdrop, blur(16px) saturate(1.35)) !important;
    }
    html.mcb-bg-on.mcb-bg-scope-global.mcb-side-fg [data-mcb-bg-side="1"] {
      color: var(--mcb-side-fg) !important;
    }
    html.mcb-bg-on.mcb-bg-scope-global.mcb-side-fg [data-mcb-bg-side="1"] :is(p, span, div, a, li, h1, h2, h3, h4, label, small, strong, svg):not(#mcb-root, #mcb-root *, [role="dialog"], [role="dialog"] *) {
      color: inherit;
    }
    html.mcb-bg-on.mcb-bg-glass [data-mcb-bg-card="1"],
    html.mcb-msg-sync-composer [data-mcb-bg-card="1"] {
      background: var(--mcb-composer-bg, var(--mcb-glass-card)) !important;
      backdrop-filter: var(--mcb-msg-backdrop, blur(18px) saturate(1.4)) !important;
      -webkit-backdrop-filter: var(--mcb-msg-backdrop, blur(18px) saturate(1.4)) !important;
      border: 1px solid var(--mcb-composer-border, var(--mcb-glass-border)) !important;
      box-shadow: var(--mcb-composer-shadow, 0 8px 28px rgba(15,23,42,.10)) !important;
    }
    html.mcb-bg-on.mcb-comp-fg [data-mcb-bg-card="1"],
    html.mcb-msg-sync-composer.mcb-comp-fg [data-mcb-bg-card="1"] {
      color: var(--mcb-comp-fg) !important;
    }
    html.mcb-bg-on.mcb-comp-fg [data-mcb-bg-card="1"] :is(textarea, input, [contenteditable="true"]),
    html.mcb-msg-sync-composer.mcb-comp-fg [data-mcb-bg-card="1"] :is(textarea, input, [contenteditable="true"]) {
      color: var(--mcb-comp-fg) !important;
      caret-color: var(--mcb-comp-fg) !important;
    }
    html.mcb-bg-on.mcb-comp-fg [data-mcb-bg-card="1"] :is(textarea, input)::placeholder,
    html.mcb-msg-sync-composer.mcb-comp-fg [data-mcb-bg-card="1"] :is(textarea, input)::placeholder {
      color: var(--mcb-comp-fg) !important;
      opacity: 0.58;
    }

    /* 自定义消息框与毛玻璃材质（AI 回复框 / 用户提问气泡） */
    html.mcb-msg-ai-on [data-mcb-msg-surface="assistant"] {
      background: var(--mcb-ai-bg) !important;
      backdrop-filter: var(--mcb-ai-backdrop) !important;
      -webkit-backdrop-filter: var(--mcb-ai-backdrop) !important;
      border: 1px solid var(--mcb-ai-border) !important;
      border-radius: var(--mcb-msg-radius, 16px) !important;
      box-shadow: var(--mcb-ai-shadow) !important;
      transition: background .2s ease, border-color .2s ease, box-shadow .2s ease;
    }
    html.mcb-msg-ai-on [data-mcb-msg-surface="assistant"][data-mcb-msg-pad="1"] {
      padding: var(--mcb-ai-pad, 14px 18px) !important;
    }
    html.mcb-msg-ai-on [data-mcb-msg-surface="assistant"] [data-mcb-msg-inner-clear="1"] {
      background-color: transparent !important; background-image: none !important;
    }
    html.mcb-msg-ai-fg [data-mcb-msg-surface="assistant"] {
      color: var(--mcb-ai-fg) !important;
    }
    html.mcb-msg-ai-fg [data-mcb-msg-surface="assistant"] :is(p, li, td, th, dd, dt, h1, h2, h3, h4, h5, h6, span, div):not(pre, code, pre *, code *, mark, .mcb-phycat-mark, strong, em, a, .mcb-callout, .mcb-callout *, button, button *) {
      color: inherit;
    }
    /* AI 生成中的 ••• 加载胶囊：与 AI 消息表面共用材质 */
    html.mcb-msg-ai-on [data-mcb-loading-bubble="1"] {
      background: var(--mcb-ai-bg) !important;
      backdrop-filter: var(--mcb-ai-backdrop) !important;
      -webkit-backdrop-filter: var(--mcb-ai-backdrop) !important;
      border: 1px solid var(--mcb-ai-border) !important;
      border-radius: var(--mcb-msg-radius, 16px) !important;
      box-shadow: var(--mcb-ai-shadow) !important;
      transition: background .2s ease, border-color .2s ease, box-shadow .2s ease;
    }
    html.mcb-msg-ai-fg [data-mcb-loading-bubble="1"],
    html.mcb-msg-ai-fg [data-mcb-loading-bubble="1"] * {
      color: var(--mcb-ai-fg) !important;
    }
    /* AI 无框模式：给三点一层柔和半透胶囊，深浅主题都保持可读 */
    html.mcb-msg-ai-on.mcb-msg-ai-transparent [data-mcb-loading-bubble="1"] {
      background: rgba(255, 255, 255, .58) !important;
      border-color: rgba(15, 23, 42, .08) !important;
      box-shadow: 0 6px 22px rgba(15, 23, 42, .08) !important;
      backdrop-filter: blur(14px) saturate(1.25) !important;
      -webkit-backdrop-filter: blur(14px) saturate(1.25) !important;
      color: var(--mcb-ai-fg, #0f172a) !important;
    }
    html.mcb-dark.mcb-msg-ai-on.mcb-msg-ai-transparent [data-mcb-loading-bubble="1"] {
      background: rgba(34, 36, 44, .60) !important;
      border-color: rgba(255, 255, 255, .12) !important;
      box-shadow: 0 8px 26px rgba(0, 0, 0, .28) !important;
      color: var(--mcb-ai-fg, #f8fafc) !important;
    }
    html.mcb-msg-user-on [data-mcb-msg-surface="user"] {
      background: var(--mcb-user-bg) !important;
      backdrop-filter: var(--mcb-user-backdrop) !important;
      -webkit-backdrop-filter: var(--mcb-user-backdrop) !important;
      border: 1px solid var(--mcb-user-border) !important;
      border-radius: var(--mcb-msg-radius, 16px) !important;
      box-shadow: var(--mcb-user-shadow) !important;
      transition: background .2s ease, border-color .2s ease, box-shadow .2s ease;
    }
    html.mcb-msg-user-on [data-mcb-msg-surface="user"][data-mcb-msg-pad="1"] {
      padding: 10px 15px !important;
    }
    html.mcb-msg-user-fg [data-mcb-msg-surface="user"],
    html.mcb-msg-user-fg [data-mcb-msg-surface="user"] :not(button, button *, svg, svg *) {
      color: var(--mcb-user-fg) !important;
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
      #hatch-chat-scroll [data-mcb-wide="max"] { max-width: min(100%, var(--mcb-available, 100%)) !important; }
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
    html.mcb-polish #hatch-chat-scroll [data-message-item] pre:not([data-mcb-code]) {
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
    html.mcb-phycat #hatch-chat-scroll [data-message-item] pre:not([data-mcb-code]) {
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
      font-family: var(--mcb-font-body, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif);
    }
    #mcb-root :is(button, input, select, textarea),
    #mcb-native-embed :is(button, input, select, textarea) { font-family: inherit; }
    #mcb-root.mcb-dark {
      --mcb-fg: #e8eaed; --mcb-muted: #9aa3af; --mcb-line: #4b5563;
      --mcb-panel: rgba(28,30,35,.94); --mcb-border: rgba(255,255,255,.12);
      --mcb-hover: rgba(255,255,255,.08); --mcb-input-bg: rgba(255,255,255,.06);
      color-scheme: dark;
    }
    #mcb-settings option { background: #ffffff; color: #1f2328; }
    #mcb-root.mcb-dark #mcb-settings option { background: #23262c; color: #e8eaed; }

    @media (prefers-reduced-motion: reduce) { #mcb-settings { transition: none; animation: none; } }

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
      width: 336px; max-height: min(76vh, 660px); display: flex; flex-direction: column; overflow: hidden;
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

    .mcb-tabs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)) 1.22fr; gap: 3px; margin: 10px 14px 4px; padding: 3px; border-radius: 11px; background: var(--mcb-input-bg); border: 1px solid var(--mcb-border); flex: 0 0 auto; }
    .mcb-tab { appearance: none; border: 0; background: transparent; color: var(--mcb-muted); padding: 5px 3px; border-radius: 8px; font-size: 11.5px; font-weight: 550; cursor: pointer; white-space: nowrap; transition: background .15s ease, color .15s ease; }
    .mcb-tab.mcb-tab-active { background: var(--mcb-panel); color: var(--mcb-fg); box-shadow: 0 1px 4px rgba(15,20,35,.12); }

    /* 消息框面板控件 */
    .mcb-msg-preview {
      position: relative; min-height: 98px; border-radius: 13px; overflow: hidden;
      border: 1px solid var(--mcb-border); margin: 4px 0 10px; padding: 10px;
      display: flex; flex-direction: column; gap: 7px; justify-content: center;
      background: linear-gradient(135deg, #e7eeff, #f0e8ff 52%, #dff2ff);
    }
    .mcb-msg-pv-bg, .mcb-msg-pv-scrim { position: absolute; inset: 0; background-position: center; background-size: cover; background-repeat: no-repeat; }
    .mcb-msg-pv-row { position: relative; z-index: 1; display: flex; width: 100%; }
    .mcb-msg-pv-row.is-user { justify-content: flex-end; }
    .mcb-msg-pv-row.is-ai { justify-content: flex-start; }
    .mcb-msg-pv-bubble {
      max-width: 82%; padding: 6px 11px; font-size: 11.5px; line-height: 1.45;
      color: var(--mcb-fg); transition: background .18s ease, border-color .18s ease, box-shadow .18s ease, border-radius .18s ease;
    }
    .mcb-msg-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; margin-top: 2px; }
    .mcb-msg-preset {
      appearance: none; display: flex; flex-direction: column; align-items: flex-start; gap: 3px;
      padding: 8px 10px; border-radius: 10px; border: 1.5px solid var(--mcb-border);
      background: var(--mcb-input-bg); color: var(--mcb-fg); cursor: pointer; text-align: left;
      transition: border-color .15s ease, transform .14s ease, background .15s ease;
    }
    .mcb-msg-preset:hover { transform: translateY(-1px); background: var(--mcb-hover); }
    .mcb-msg-preset.mcb-msg-on { border-color: var(--mcb-accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--mcb-accent) 22%, transparent); }
    .mcb-msg-preset b { font-size: 12px; font-weight: 600; line-height: 1.3; }
    .mcb-msg-preset small { font-size: 10.5px; color: var(--mcb-muted); line-height: 1.35; }
    .mcb-msg-sec {
      border: 1px solid var(--mcb-border); border-radius: 11px; padding: 8px 10px; margin: 8px 0;
      background: color-mix(in srgb, var(--mcb-input-bg) 72%, transparent);
    }
    .mcb-msg-sec-title { display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 600; margin-bottom: 6px; }
    .mcb-msg-sec .mcb-col { margin: 6px 0 2px; }
    .mcb-msg-sec .mcb-row { margin: 6px 0 2px; }
    .mcb-color-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .mcb-color-mini { display: flex; align-items: center; gap: 5px; }
    .mcb-color-mini input[type="text"] { font-size: 11px !important; padding: 4px 6px !important; }
    .mcb-link-btn {
      appearance: none; border: 0; background: transparent; color: var(--mcb-accent);
      font-size: 11.5px; font-weight: 550; cursor: pointer; padding: 2px 0; text-align: left;
    }
    .mcb-link-btn:hover { text-decoration: underline; }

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
    #mcb-settings .mcb-row:not([hidden]) { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 9px 0; }
    #mcb-settings .mcb-col:not([hidden]) { display: flex; flex-direction: column; gap: 5px; margin: 9px 0; }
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
    /* 外层行作为消息表面时按内容收缩，短消息不再被拉成通栏；宽表格/代码仍受 max-width 约束。 */
    html.mcb-bubbles [data-message-role][data-mcb-msg-surface] { width: fit-content !important; max-width: 100% !important; }
    html.mcb-bubbles [data-message-role="user"][data-mcb-msg-surface] { max-width: min(80%, 900px) !important; }
    html.mcb-bubbles :is([data-mcb-actions], [data-message-item] [data-slot*="action" i], [data-message-item] [role="toolbar"]):not([data-mcb-code-toolbar], [data-mcb-code-toolbar] *) {
      position: static !important; transform: none !important; order: 999 !important;
      flex: 0 0 100% !important; display: flex !important; gap: 2px; margin-top: 6px !important; justify-content: flex-start;
    }
    html.mcb-bubbles [data-message-role="user"] :is([data-mcb-actions], [data-slot*="action" i], [role="toolbar"]):not([data-mcb-code-toolbar], [data-mcb-code-toolbar] *) { justify-content: flex-end; }
    html.mcb-bubbles [data-mcb-actions-parent]:not([data-mcb-code-toolbar], [data-mcb-code-toolbar] *) { flex-wrap: wrap !important; }
    html.mcb-bubbles [data-mcb-actions-mode="hover"]:not([data-mcb-code-toolbar], [data-mcb-code-toolbar] *) { opacity: 0; pointer-events: none; transition: opacity .15s ease; }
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

  const getActiveOverlay = () => clamp(Number(cfg.bgMode === 'image' ? cfg.bgOverlay : cfg.bgToneOverlay) || 0, 0, 90);
  const setActiveOverlay = (v) => {
    const pct = clamp(Number(v) || 0, 0, 90);
    if (cfg.bgMode === 'image') cfg.bgOverlay = pct;
    else cfg.bgToneOverlay = pct;
  };

  function resolveScrimColor() {
    const pct = getActiveOverlay();
    if (pct <= 0) return 'transparent';
    let isDark;
    if (cfg.bgOverlayTone === 'dark') isDark = true;
    else if (cfg.bgOverlayTone === 'light') isDark = false;
    else if (cfg.bgMode === 'preset') {
      const p = BG_PRESETS.find((x) => x.id === cfg.bgPreset) || BG_PRESETS[0];
      isDark = p.tone === 'dark';
    } else if (cfg.bgMode === 'color') {
      const hex = normalizeHex(cfg.bgColor);
      const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
      isDark = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.42;
    } else {
      isDark = document.documentElement.classList.contains('mcb-dark');
    }
    const alpha = (pct / 100).toFixed(2);
    return isDark ? `rgba(11, 14, 21, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
  }

  function hasPaintedBgFromStyle(cs) {
    if (!cs) return false;
    if (cs.backgroundImage && cs.backgroundImage !== 'none') return true;
    const bg = (cs.backgroundColor || '').trim();
    if (!bg || bg === 'transparent') return false;
    const rgba = bg.match(/^rgba\(([^)]+)\)$/);
    if (rgba) { const p = rgba[1].split(',').map(parseFloat); return (p.length === 4 ? p[3] : 1) >= 0.04; }
    const slash = bg.match(/\/\s*([\d.]+)(%?)\s*\)$/);
    if (slash) return parseFloat(slash[1]) / (slash[2] === '%' ? 100 : 1) >= 0.04;
    return true;
  }

  function hasPaintedPseudoBg(el, pseudo) {
    try {
      const cs = getComputedStyle(el, pseudo);
      if (!cs || cs.content === 'none' || cs.display === 'none') return false;
      return hasPaintedBgFromStyle(cs);
    } catch { return false; }
  }

  const BG_PROTECT_SEL = [
    '#mcb-root', '#mcb-bg-layer',
    '[role="dialog"]', '[role="alertdialog"]', '[role="menu"]', '[role="listbox"]', '[role="tooltip"]', '[aria-modal="true"]',
    '[data-radix-popper-content-wrapper]', '[data-radix-menu-content]', '[data-floating-ui-portal]',
    '[data-message-item]', '[data-message-role]', '[data-mcb-bg-card="1"]', '[data-mcb-bg-side="1"]',
    'pre', 'code', 'table', 'blockquote', 'button', 'a', 'input', 'textarea', 'select',
    'img', 'video', 'canvas', 'svg', 'iframe', '[role="button"]', '[role="switch"]', '[role="tab"]',
  ].join(', ');

  function clearBgMarkers() {
    for (const attr of ['data-mcb-bg-clear', 'data-mcb-bg-clear-pseudo', 'data-mcb-bg-side', 'data-mcb-bg-card', 'data-mcb-bg-header', 'data-mcb-composer-dock']) {
      for (const node of $$(`[${attr}]`)) node.removeAttribute(attr);
    }
  }

  function clearTransientUiMarkers() {
    for (const attr of ['data-mcb-loading-bubble', 'data-mcb-scroll-bottom']) {
      for (const node of $$(`[${attr}]`)) node.removeAttribute(attr);
    }
  }

  function detectLeftSidebarRight() {
    let maxRight = 0;
    for (const side of $$('aside, nav')) {
      if (side.closest('#mcb-root, [role="dialog"]') || !isVisible(side)) continue;
      const r = side.getBoundingClientRect();
      if (r.left <= 24 && r.width >= 100 && r.width <= 460 && r.height >= innerHeight * 0.5) {
        maxRight = Math.max(maxRight, Math.round(r.right));
      }
    }
    return maxRight;
  }

  function findChatPane(scrollEl) {
    let el = scrollEl && isVisible(scrollEl) ? scrollEl : null;
    const mainEl = $('main');
    if (mainEl && isVisible(mainEl) && !mainEl.closest('#mcb-root, [role="dialog"]') && !mainEl.querySelector('aside')) {
      const mr = mainEl.getBoundingClientRect();
      if (mr.width >= 300 && mr.height >= 240) {
        if (!el || mr.width > el.getBoundingClientRect().width + 8) el = mainEl;
      }
    }
    if (!el) {
      const anchor = $('[data-hatch-chat-column]') || findMessageLog() || findComposer();
      if (anchor) {
        for (let cur = anchor.parentElement, d = 0; cur && cur !== document.body && cur !== document.documentElement && d < 12; cur = cur.parentElement, d++) {
          if (cur.closest('#mcb-root, [role="dialog"]')) break;
          const r = cur.getBoundingClientRect();
          if (r.width >= 360 && r.height >= 260 && !cur.querySelector('aside')) { el = cur; }
        }
      }
    }
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width >= 200 && r.height >= 160) {
        return { el, rect: { left: Math.max(0, r.left), top: Math.max(0, r.top), width: r.width, height: r.height, right: r.right, bottom: r.bottom } };
      }
    }
    const left = detectLeftSidebarRight();
    return {
      el: null,
      rect: { left, top: 0, width: Math.max(200, innerWidth - left), height: innerHeight, right: innerWidth, bottom: innerHeight },
    };
  }

  function updateBgBounds(scrollEl, knownPaneRect = null) {
    const doc = document.documentElement;
    if (cfg.bgScope === 'global') {
      doc.style.setProperty('--mcb-bg-left', '0px');
      doc.style.setProperty('--mcb-bg-width', '100vw');
      return;
    }
    const r = knownPaneRect || findChatPane(scrollEl).rect;
    if (r && r.width >= 200) {
      doc.style.setProperty('--mcb-bg-left', `${Math.max(0, Math.round(r.left))}px`);
      doc.style.setProperty('--mcb-bg-width', `${Math.round(r.width)}px`);
    }
  }

  function markClear(el) {
    if (!el || el === document.body || el === document.documentElement || el.id === 'mcb-bg-layer') return;
    if (el.hasAttribute('data-mcb-bg-card') || el.hasAttribute('data-mcb-bg-side') || el.hasAttribute('data-mcb-bg-header')) return;
    if (el.closest('#mcb-root, [role="dialog"], [role="alertdialog"], [aria-modal="true"]')) return;
    el.dataset.mcbBgClear = '1';
  }

  function findComposerCard(composer, paneRect) {
    const scan = (opts) => {
      for (let cur = composer.parentElement, d = 0; cur && cur !== document.body && d < 10; cur = cur.parentElement, d++) {
        if (cur.closest('#mcb-root, [role="dialog"]')) break;
        const r = cur.getBoundingClientRect();
        const cs = getComputedStyle(cur);
        const rad = px(cs.borderTopLeftRadius);
        const hasFrame = Number.isFinite(rad) && rad >= opts.minRadius
          && (hasPaintedBgFromStyle(cs) || px(cs.borderTopWidth) > 0);
        const heightOk = opts.inclusiveMax ? r.height <= opts.maxHeight : r.height < opts.maxHeight;
        const widthOk = !opts.maxWidth || r.width <= opts.maxWidth;
        if (hasFrame && r.height > 0 && heightOk && widthOk) return cur;
      }
      return null;
    };
    // 优先紧贴输入控件的圆角胶囊（圆角 >=12、高 <=220），再回退到旧的宽泛启发式
    return scan({ minRadius: 12, maxHeight: 220, inclusiveMax: true })
      || scan({ minRadius: 8, maxHeight: 420, maxWidth: paneRect.width + 4 });
  }

  function markComposerDock(composerCard, paneEl, paneRect) {
    if (!composerCard) return;
    composerCard.dataset.mcbBgCard = '1';
    const spansBottom = (r) => r.width >= paneRect.width * 0.6 || r.bottom >= innerHeight - 120;
    const isStop = (el) => el === document.body || el === document.documentElement || el === paneEl || el.hasAttribute('data-hatch-chat-content');
    // 从胶囊父层逐层向上标记停靠壳层；anchor 本身要标记，content/pane/body 端点不标记
    for (let cur = composerCard.parentElement, d = 0; cur && d < 16; cur = cur.parentElement, d++) {
      if (cur.closest('#mcb-root, [role="dialog"]')) break;
      const isAnchor = cur.hasAttribute('data-hatch-chat-composer-anchor');
      if (!isAnchor && isStop(cur)) break;
      const cr = cur.getBoundingClientRect();
      if (spansBottom(cr)) {
        cur.dataset.mcbComposerDock = '1';
        markClear(cur);
      }
      if (isAnchor) break;
    }
    // 与胶囊同级、不承载交互的装饰层（渐变蒙版/光晕）也一并透明化
    const parent = composerCard.parentElement;
    if (!parent) return;
    for (const sib of parent.children) {
      if (!(sib instanceof Element) || sib === composerCard || sib.tagName !== 'DIV') continue;
      if (sib.closest('#mcb-root, [role="dialog"]')) continue;
      if (sib.hasAttribute('data-mcb-bg-card') || sib.hasAttribute('data-mcb-bg-side') || sib.hasAttribute('data-mcb-bg-header')) continue;
      const cs = getComputedStyle(sib);
      const hasContent = !!sib.querySelector('button, input, textarea, select, a, img, video, canvas, iframe, [contenteditable="true"], [role="textbox"], [role="button"], [role="img"]');
      if (cs.pointerEvents === 'none' || (!hasContent && !cleanText(sib))) {
        sib.dataset.mcbComposerDock = '1';
      }
    }
  }

  function markBgContainers() {
    if (cfg.bgMode === 'off') { clearBgMarkers(); clearTransientUiMarkers(); return; }
    const scrollEl = findScrollContainer();
    const pane = findChatPane(scrollEl);
    const paneRect = pane.rect;
    updateBgBounds(scrollEl, paneRect);
    clearBgMarkers();

    // 1) 全局模式优先识别侧边栏（含窄图标轨，保留毛玻璃与文字对比度，不被透明清掉）
    if (cfg.bgScope === 'global') {
      for (const side of $$('aside, nav')) {
        if (side.closest('#mcb-root, [role="dialog"]') || !isVisible(side)) continue;
        const r = side.getBoundingClientRect();
        if (r.height >= 240 && r.width >= 48 && r.width <= 460) {
          side.dataset.mcbBgSide = '1';
        }
      }
    }

    // 2) 优先识别底部输入框卡片（毛玻璃保护）及其外层透明化
    const composer = findComposer();
    let composerCard = composer ? findComposerCard(composer, paneRect) : null;
    if (!composerCard) {
      const footerHost = pane.el?.parentElement || scrollEl?.parentElement || document;
      for (const footer of $$('footer', footerHost)) {
        if (footer.closest('#mcb-root, [role="dialog"]') || !isVisible(footer)) continue;
        const r = footer.getBoundingClientRect();
        if (r.height > 0 && r.height <= 180 && r.left >= paneRect.left - 24 && r.right <= paneRect.right + 24 && r.bottom >= innerHeight - 80) {
          composerCard = footer; break;
        }
      }
    }
    if (composerCard) markComposerDock(composerCard, pane.el, paneRect);

    // 3) 结构化透明：聊天滚动容器、主栏及其所有祖先与内部列包装层
    const roots = [...new Set([scrollEl, pane.el].filter(Boolean))];
    for (const startEl of roots) {
      markClear(startEl);
      for (let cur = startEl.parentElement, depth = 0; cur && cur !== document.body && cur !== document.documentElement && depth < 18; cur = cur.parentElement, depth++) {
        if (cur.closest('#mcb-root, [role="dialog"]')) break;
        markClear(cur);
      }
      // 处理同级顶部栏与底部输入区外层
      for (const container of [startEl.parentElement, startEl.parentElement?.parentElement]) {
        if (!container || container === document.body || container === document.documentElement) continue;
        for (const sib of container.children) {
          if (!(sib instanceof Element) || sib === startEl || sib.contains(startEl) || sib.closest('#mcb-root, [role="dialog"], aside, nav')) continue;
          if (!isVisible(sib)) continue;
          const r = sib.getBoundingClientRect();
          if (Math.abs(r.left - paneRect.left) < 48 && Math.abs(r.width - paneRect.width) < 80) {
            if (r.top <= paneRect.top + 20 && r.height <= 96) sib.dataset.mcbBgHeader = '1';
            else if (r.bottom >= paneRect.bottom - 180) markClear(sib);
          }
        }
      }
    }

    // 透明化通往消息列与 [data-hatch-chat-column] 的所有中间包装容器
    const chatScope = scrollEl || pane.el || document;
    for (const target of [...$$('[data-hatch-chat-column], [role="log"]', chatScope)]) {
      if (target === composerCard) continue;
      markClear(target);
      for (let cur = target.parentElement, d = 0; cur && cur !== scrollEl && cur !== pane.el && cur !== document.body && d < 10; cur = cur.parentElement, d++) {
        if (cur === composerCard) break;
        markClear(cur);
      }
    }

    // 4) 多点视觉射线扫描（elementsFromPoint）：自动捕获并透明化任何遗漏的白色/不透明遮挡层
    const scanRect = cfg.bgScope === 'global'
      ? { left: 0, top: 0, width: innerWidth, height: innerHeight }
      : paneRect;
    if (typeof document.elementsFromPoint === 'function' && scanRect.width >= 120 && scanRect.height >= 120) {
      const seen = new Set();
      const xRatios = [0.06, 0.25, 0.5, 0.75, 0.94];
      const yRatios = [0.06, 0.30, 0.58, 0.86, 0.93, 0.98];
      for (const xr of xRatios) {
        const x = clamp(Math.round(scanRect.left + scanRect.width * xr), 4, Math.max(4, innerWidth - 5));
        for (const yr of yRatios) {
          const y = clamp(Math.round(scanRect.top + scanRect.height * yr), 4, Math.max(4, innerHeight - 5));
          for (const el of document.elementsFromPoint(x, y)) {
            if (el instanceof Element) seen.add(el);
          }
        }
      }
      for (const el of seen) {
        if (el === document.body || el === document.documentElement || el.id === 'mcb-bg-layer') continue;
        if (el.closest(BG_PROTECT_SEL)) continue;
        const r = el.getBoundingClientRect();
        if (cfg.bgScope !== 'global') {
          if (el.closest('aside, nav')) continue;
          if (r.right <= paneRect.left + 16) continue;
        }
        const isWide = r.width >= Math.min(scanRect.width * 0.5, 380) && r.height >= 36;
        const isTall = r.height >= scanRect.height * 0.45 && r.width >= 240;
        if (!isWide && !isTall) continue;
        // 保护非全宽小卡片（如新对话欢迎页的快捷提示卡片）
        if (r.width < scanRect.width * 0.65 && r.height < 180) continue;

        const cs = getComputedStyle(el);
        if (hasPaintedBgFromStyle(cs)) {
          if (cfg.bgScope === 'global' && r.left <= 16 && r.width >= 140 && r.width <= 400 && r.height >= innerHeight * 0.65) {
            el.dataset.mcbBgSide = '1';
          } else if (r.top <= scanRect.top + 16 && r.height <= 96 && r.width >= scanRect.width * 0.6 && !el.hasAttribute('data-mcb-bg-clear')) {
            el.dataset.mcbBgHeader = '1';
          } else {
            markClear(el);
          }
        }
        if (hasPaintedPseudoBg(el, '::before') || hasPaintedPseudoBg(el, '::after')) {
          el.dataset.mcbBgClearPseudo = '1';
        }
      }
    }
  }

  function probeOpaqueBlockers() {
    if (typeof document.elementsFromPoint !== 'function') return [];
    const paneRect = cfg.bgScope === 'global'
      ? { left: 0, top: 0, width: innerWidth, height: innerHeight }
      : findChatPane(findScrollContainer()).rect;
    const x = clamp(Math.round(paneRect.left + paneRect.width * 0.5), 4, Math.max(4, innerWidth - 5));
    const y = clamp(Math.round(paneRect.top + paneRect.height * 0.45), 4, Math.max(4, innerHeight - 5));
    const out = [];
    for (const el of document.elementsFromPoint(x, y)) {
      if (!(el instanceof Element) || el === document.documentElement || el === document.body || el.id === 'mcb-bg-layer' || el.closest('#mcb-root')) continue;
      const cs = getComputedStyle(el);
      if (hasPaintedBgFromStyle(cs)) {
        const r = el.getBoundingClientRect();
        out.push({
          tag: el.tagName.toLowerCase(), id: el.id || undefined,
          class: String(el.className || '').slice(0, 80) || undefined,
          bg: cs.backgroundColor, bgImg: cs.backgroundImage !== 'none' ? cs.backgroundImage.slice(0, 60) : undefined,
          rect: { w: Math.round(r.width), h: Math.round(r.height), left: Math.round(r.left), top: Math.round(r.top) },
        });
      }
    }
    return out;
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
      sampledBgImageRgb = null;
      clearBgMarkers();
      clearTransientUiMarkers();
      applyMessageStyle();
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
        probe.onload = () => {
          if (reqId === bgImgReqSeq) {
            bgLoadError = '';
            if (sampleImageAmbientColor(probe)) { applyMessageStyle(); updateMsgPreview?.(); }
            updateBgStatusUI?.();
          }
        };
        probe.onerror = () => { if (reqId === bgImgReqSeq) { bgLoadError = '图片加载失败，请检查链接或改用本地上传'; updateBgStatusUI?.(); } };
        probe.src = src;
      } else {
        bgMediaEl.style.background = '';
        bgImgEl.style.display = 'block';
        bgImgEl.style.objectFit = cfg.bgFit === 'contain' ? 'contain' : 'cover';
        bgImgEl.style.objectPosition = pos;
        const reqId = ++bgImgReqSeq;
        bgImgEl.onload = () => {
          if (reqId === bgImgReqSeq) {
            bgLoadError = '';
            if (sampleImageAmbientColor(bgImgEl)) { applyMessageStyle(); updateMsgPreview?.(); }
            updateBgStatusUI?.();
          }
        };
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
    applyMessageStyle();
  }

  let updateBgStatusUI = null;
  let updateMsgPreview = null;

  /* ---------------- 自定义消息框与背景联动毛玻璃引擎 ---------------- */
  let sampledBgImageRgb = null;
  function sampleImageAmbientColor(imgSource) {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 12;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(imgSource, 0, 0, 12, 12);
      const data = ctx.getImageData(0, 0, 12, 12).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 40) continue;
        r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
      }
      if (n > 0) {
        sampledBgImageRgb = [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
        return true;
      }
    } catch {}
    return false;
  }

  function getEffectiveBgContext() {
    const pageDark = document.documentElement.classList.contains('mcb-dark');
    const phyTheme = PHYCAT_THEMES.find((t) => t.id === cfg.phycatTheme) || PHYCAT_THEMES[0];
    const phyAccentRgb = hexToRgb((pageDark ? phyTheme.dark : phyTheme.light).primary, '#4d6bfe');
    let bgRgb = pageDark ? [18, 20, 28] : [248, 250, 252];
    let accentRgb = phyAccentRgb;

    if (cfg.bgMode === 'preset') {
      const p = BG_PRESETS.find((x) => x.id === cfg.bgPreset) || BG_PRESETS[0];
      bgRgb = p.baseRgb || (p.tone === 'dark' ? [16, 22, 38] : [235, 240, 252]);
      accentRgb = hexToRgb(p.accent, '#4d6bfe');
    } else if (cfg.bgMode === 'color') {
      bgRgb = hexToRgb(cfg.bgColor, '#f6f3ec');
      accentRgb = rgbLuminance(bgRgb) < 0.45 ? mixRgb(bgRgb, [180, 210, 255], 0.45) : mixRgb(bgRgb, [60, 90, 160], 0.45);
    } else if (cfg.bgMode === 'image') {
      if (sampledBgImageRgb) {
        bgRgb = sampledBgImageRgb;
        accentRgb = sampledBgImageRgb;
      } else {
        bgRgb = pageDark ? [24, 28, 40] : [228, 234, 244];
      }
    }

    const overlayPct = cfg.bgMode === 'off' ? 0 : getActiveOverlay();
    if (overlayPct > 0) {
      const scrimDark = cfg.bgOverlayTone === 'dark' || (cfg.bgOverlayTone !== 'light' && rgbLuminance(bgRgb) < 0.45);
      bgRgb = mixRgb(bgRgb, scrimDark ? [11, 14, 21] : [255, 255, 255], overlayPct / 100);
    }
    return { bgRgb, accentRgb, bgDark: rgbLuminance(bgRgb) < 0.45, pageDark };
  }

  function computeReadableFg(fillRgb, fillAlpha, bgRgb, pageDark) {
    const eff = mixRgb(bgRgb, fillRgb, clamp(fillAlpha, 0, 1));
    const lum = rgbLuminance(eff);
    if (!pageDark && lum < 0.44) return '#f8fafc';
    if (pageDark && lum > 0.62) return '#0f172a';
    return '';
  }

  function buildSurfaceDecoration(borderStyle, shadowStyle, surfaceDark) {
    let border = 'transparent';
    if (borderStyle === 'subtle') {
      border = surfaceDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.10)';
    } else if (borderStyle === 'luminous') {
      border = surfaceDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.62)';
    }
    const shadows = [];
    if (shadowStyle === 'soft') {
      shadows.push(surfaceDark ? '0 8px 26px rgba(0, 0, 0, 0.28)' : '0 6px 22px rgba(15, 23, 42, 0.08)');
    } else if (shadowStyle === 'float') {
      shadows.push(surfaceDark ? '0 14px 38px rgba(0, 0, 0, 0.42), 0 2px 8px rgba(0, 0, 0, 0.22)' : '0 14px 36px rgba(15, 23, 42, 0.13), 0 2px 8px rgba(15, 23, 42, 0.06)');
    }
    if (borderStyle === 'luminous') {
      shadows.push(surfaceDark
        ? 'inset 0 1px 0 rgba(255, 255, 255, 0.18), inset 0 0 0 0.5px rgba(255, 255, 255, 0.06)'
        : 'inset 0 1px 0 rgba(255, 255, 255, 0.72), inset 0 0 0 0.5px rgba(15, 23, 42, 0.05)');
    }
    return { border, shadow: shadows.length ? shadows.join(', ') : 'none' };
  }

  function resolveMessageStyleTokens() {
    const ctx = getEffectiveBgContext();
    const isAutoPreset = cfg.msgPreset === 'auto';
    const bgActiveGlass = cfg.bgMode !== 'off' && !!cfg.bgGlass;
    const isTinted = cfg.msgPreset === 'tinted';

    const blurPx = clamp(Number(cfg.msgBlur) || 0, 0, 32);
    const satPct = clamp(Number(cfg.msgSaturate) || 100, 100, 200);
    const radiusPx = clamp(Number(cfg.msgRadius) || 16, 6, 26);
    const backdropVal = blurPx > 0 ? `blur(${blurPx}px) saturate(${(satPct / 100).toFixed(2)})` : 'none';

    const aiOn = !isAutoPreset || bgActiveGlass;
    const userOn = !isAutoPreset ? (cfg.msgUserMode !== 'native') : bgActiveGlass;

    // 1) AI 消息框颜色与材质
    const aiAlpha = clamp(Number(cfg.msgAiOpacity) || 0, 0, 100) / 100;
    let aiBg = 'transparent', aiFillRgb = ctx.pageDark ? [20, 24, 34] : [255, 255, 255], aiEffectiveAlpha = aiAlpha;
    let aiTransparent = false;
    if (cfg.msgAiMode === 'transparent') {
      aiTransparent = true;
      aiBg = 'transparent';
      aiEffectiveAlpha = 0;
    } else if (cfg.msgAiMode === 'color') {
      aiFillRgb = hexToRgb(cfg.msgAiColor, '#ffffff');
      aiBg = rgbaStr(aiFillRgb, aiAlpha);
    } else if (cfg.msgAiMode === 'gradient') {
      const c1 = hexToRgb(cfg.msgAiColor, '#ffffff');
      const c2 = hexToRgb(cfg.msgAiColor2, '#eef2ff');
      aiFillRgb = mixRgb(c1, c2, 0.5);
      aiBg = `linear-gradient(135deg, ${rgbaStr(c1, aiAlpha)}, ${rgbaStr(c2, aiAlpha)})`;
    } else {
      // 'auto'：随背景明暗或随背景取色自动生成和谐毛玻璃基底
      const neutralBase = ctx.pageDark ? [18, 22, 32] : [255, 255, 255];
      aiFillRgb = isTinted
        ? mixRgb(neutralBase, ctx.bgRgb, ctx.pageDark ? 0.42 : 0.36)
        : neutralBase;
      aiBg = rgbaStr(aiFillRgb, aiAlpha);
    }
    const aiSurfaceDark = rgbLuminance(mixRgb(ctx.bgRgb, aiFillRgb, aiEffectiveAlpha)) < 0.45;
    const aiDeco = aiTransparent
      ? { border: 'transparent', shadow: 'none' }
      : buildSurfaceDecoration(cfg.msgBorder, cfg.msgShadow, aiSurfaceDark);
    const aiFg = aiOn ? computeReadableFg(aiFillRgb, aiEffectiveAlpha, ctx.bgRgb, ctx.pageDark) : '';

    // 2) 用户提问气泡颜色与材质
    const userAlpha = clamp(Number(cfg.msgUserOpacity) || 20, 10, 100) / 100;
    let userBg = 'transparent', userFillRgb = ctx.accentRgb;
    if (cfg.msgUserMode === 'color') {
      userFillRgb = hexToRgb(cfg.msgUserColor, '#4d6bfe');
      userBg = rgbaStr(userFillRgb, userAlpha);
    } else if (cfg.msgUserMode === 'gradient') {
      const c1 = hexToRgb(cfg.msgUserColor, '#4d6bfe');
      const c2 = hexToRgb(cfg.msgUserColor2, '#8b5cf6');
      userFillRgb = mixRgb(c1, c2, 0.5);
      userBg = `linear-gradient(135deg, ${rgbaStr(c1, userAlpha)}, ${rgbaStr(c2, userAlpha)})`;
    } else {
      // 'auto'：主题/背景强调色柔和毛玻璃胶囊
      const base = isTinted ? ctx.accentRgb : mixRgb(ctx.accentRgb, ctx.pageDark ? [40, 52, 82] : [255, 255, 255], 0.25);
      userFillRgb = base;
      userBg = rgbaStr(userFillRgb, userAlpha);
    }
    const userSurfaceDark = rgbLuminance(mixRgb(ctx.bgRgb, userFillRgb, userAlpha)) < 0.45;
    const userDeco = buildSurfaceDecoration(cfg.msgBorder, cfg.msgShadow === 'none' ? 'none' : 'soft', userSurfaceDark);
    const userFg = userOn ? computeReadableFg(userFillRgb, userAlpha, ctx.bgRgb, ctx.pageDark) : '';

    // 3) 底部输入框 / 顶部栏 / 侧边栏同步毛玻璃材质（无框模式下按实际画布明暗取基底，并保护跨明暗文字可读性）
    const compAlpha = clamp((aiTransparent ? 0.78 : Math.max(aiAlpha + 0.14, 0.58)), 0.45, 0.94);
    const compBase = aiTransparent ? (ctx.bgDark ? [42, 42, 46] : [255, 255, 255]) : aiFillRgb;
    const compDark = rgbLuminance(mixRgb(ctx.bgRgb, compBase, compAlpha)) < 0.45;
    const composerBg = rgbaStr(compBase, compAlpha);
    const compDeco = buildSurfaceDecoration(cfg.msgBorder === 'none' ? 'subtle' : cfg.msgBorder, cfg.msgShadow === 'none' ? 'soft' : cfg.msgShadow, compDark);
    const headerAlpha = clamp(compAlpha - 0.18, 0.32, 0.78);
    const sideAlpha = clamp(compAlpha - 0.08, 0.42, 0.82);
    const headerBg = rgbaStr(compBase, headerAlpha);
    const sideBg = rgbaStr(compBase, sideAlpha);
    const compFg = computeReadableFg(compBase, compAlpha, ctx.bgRgb, ctx.pageDark);
    const sideFg = computeReadableFg(compBase, sideAlpha, ctx.bgRgb, ctx.pageDark);
    const headerFg = computeReadableFg(compBase, headerAlpha, ctx.bgRgb, ctx.pageDark);
    const sideBorder = compDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.09)';

    return {
      aiOn, userOn, aiTransparent, aiSurfaceDark,
      syncComposer: !!cfg.msgSyncComposer && (aiOn || userOn),
      radiusPx, backdropVal,
      aiBg, aiBackdrop: aiTransparent ? 'none' : backdropVal, aiBorder: aiDeco.border, aiShadow: aiDeco.shadow, aiPad: aiTransparent ? '6px 2px' : '14px 18px', aiFg,
      userBg, userBackdrop: backdropVal, userBorder: userDeco.border, userShadow: userDeco.shadow, userFg,
      composerBg, composerBorder: compDeco.border, composerShadow: compDeco.shadow, headerBg, sideBg,
      compFg, sideFg, headerFg, sideBorder,
    };
  }

  function applyMessageStyle() {
    const doc = document.documentElement;
    const t = resolveMessageStyleTokens();
    doc.classList.toggle('mcb-msg-ai-on', t.aiOn);
    doc.classList.toggle('mcb-msg-ai-transparent', t.aiTransparent);
    doc.classList.toggle('mcb-msg-ai-fg', t.aiOn && !!t.aiFg);
    doc.classList.toggle('mcb-msg-user-on', t.userOn);
    doc.classList.toggle('mcb-msg-user-fg', t.userOn && !!t.userFg);
    doc.classList.toggle('mcb-msg-sync-composer', t.syncComposer);
    doc.classList.toggle('mcb-comp-fg', (t.syncComposer || (cfg.bgMode !== 'off' && !!cfg.bgGlass)) && !!t.compFg);
    doc.classList.toggle('mcb-side-fg', cfg.bgMode !== 'off' && cfg.bgScope === 'global' && !!t.sideFg);
    doc.classList.toggle('mcb-header-fg', (t.syncComposer || (cfg.bgMode !== 'off' && !!cfg.bgGlass)) && !!t.headerFg);

    doc.style.setProperty('--mcb-msg-radius', `${t.radiusPx}px`);
    doc.style.setProperty('--mcb-msg-backdrop', t.backdropVal);
    doc.style.setProperty('--mcb-ai-bg', t.aiBg);
    doc.style.setProperty('--mcb-ai-backdrop', t.aiBackdrop);
    doc.style.setProperty('--mcb-ai-border', t.aiBorder);
    doc.style.setProperty('--mcb-ai-shadow', t.aiShadow);
    doc.style.setProperty('--mcb-ai-pad', t.aiPad);
    t.aiFg ? doc.style.setProperty('--mcb-ai-fg', t.aiFg) : doc.style.removeProperty('--mcb-ai-fg');

    doc.style.setProperty('--mcb-user-bg', t.userBg);
    doc.style.setProperty('--mcb-user-backdrop', t.userBackdrop);
    doc.style.setProperty('--mcb-user-border', t.userBorder);
    doc.style.setProperty('--mcb-user-shadow', t.userShadow);
    t.userFg ? doc.style.setProperty('--mcb-user-fg', t.userFg) : doc.style.removeProperty('--mcb-user-fg');

    doc.style.setProperty('--mcb-composer-bg', t.composerBg);
    doc.style.setProperty('--mcb-composer-border', t.composerBorder);
    doc.style.setProperty('--mcb-composer-shadow', t.composerShadow);
    doc.style.setProperty('--mcb-header-bg', t.headerBg);
    doc.style.setProperty('--mcb-side-bg', t.sideBg);
    doc.style.setProperty('--mcb-side-border', t.sideBorder);
    t.compFg ? doc.style.setProperty('--mcb-comp-fg', t.compFg) : doc.style.removeProperty('--mcb-comp-fg');
    t.sideFg ? doc.style.setProperty('--mcb-side-fg', t.sideFg) : doc.style.removeProperty('--mcb-side-fg');
    t.headerFg ? doc.style.setProperty('--mcb-header-fg', t.headerFg) : doc.style.removeProperty('--mcb-header-fg');
  }

  function isActionToolbarLike(el) {
    if (el.matches('[data-mcb-actions], [role="toolbar"], [data-slot*="action" i]')) return true;
    if (!cleanText(el) && el.querySelector('button')) {
      const r = el.getBoundingClientRect();
      if (r.height <= 46 && r.width <= 220) return true;
    }
    return false;
  }

  function findInnerMessageBubbles(row, role) {
    const rowRect = row.getBoundingClientRect();
    if (rowRect.width < 40 || rowRect.height < 18) return [];
    const rowTextLen = cleanText(row).length;

    const candidates = $$('div, section, article, button', row).filter((el) => {
      if (el.closest('#mcb-root, [data-mcb-gen], [data-mcb-actions], [role="toolbar"], [data-slot*="action" i]')) return false;
      if (el.closest('pre, code, table, blockquote, .katex, .MathJax, mjx-container')) return false;
      if (isActionToolbarLike(el)) return false;
      // 不选中同时包裹消息内容与外部操作栏的布局父容器
      if (el.querySelector('[data-mcb-actions], [role="toolbar"], [data-slot*="action" i]')) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 40 || r.height < 24) return false;
      // 仅允许较宽的独立工具调用卡片按钮（排除普通图标/小按钮）
      if (el.tagName === 'BUTTON' && (r.width < 140 || r.height < 36)) return false;

      const remembered = el.dataset.mcbNativeBubble === role;
      const cs = getComputedStyle(el);
      const rad = px(cs.borderTopLeftRadius);
      const hasRadius = remembered || (Number.isFinite(rad) && rad >= 8);
      // 纯媒体气泡：AI 图片消息没有底色，只有带圆角的媒体容器，也应识别为内层气泡
      const mediaBubble = !!el.querySelector('img, video, canvas')
        && r.width < rowRect.width * 0.9
        && hasRadius;
      const painted = remembered || hasPaintedBgFromStyle(cs) || mediaBubble;
      if (!painted) return false;

      if (!hasRadius && r.width > rowRect.width * 0.96) return false;
      if (!remembered && role === 'assistant' && rowTextLen > 24 && cleanText(el).length < 4 && !el.querySelector('img, svg, canvas, video')) return false;
      return true;
    });

    if (!candidates.length) return [];
    // 只保留最外层的独立气泡节点（自动排除气泡内部的引用块、代码块、标签等子盒）
    return candidates.filter((el) => !candidates.some((o) => o !== el && o.contains(el)));
  }

  // 关闭「两侧对话布局」后，表面标记必须同步失效，避免残留的框体/内边距材质继续生效。
  function clearMessageSurfaceMarkers() {
    for (const el of $$('[data-mcb-msg-surface], [data-mcb-msg-pad], [data-mcb-msg-inner-clear]')) {
      el.removeAttribute('data-mcb-msg-surface');
      el.removeAttribute('data-mcb-msg-pad');
      el.removeAttribute('data-mcb-msg-inner-clear');
    }
  }

  function markMessageSurfaces() {
    if (!cfg.bubbles) { clearMessageSurfaceMarkers(); return; }
    // 只处理最外层角色节点：嵌套的 [data-message-role] 由外层统一计算，避免父子重复标记。
    const rows = $$('[data-message-role]').filter((row) => {
      if (row.closest('#mcb-root')) return false;
      const role = row.dataset.messageRole;
      if (role !== 'assistant' && role !== 'user') return false;
      return !row.parentElement?.closest('[data-message-role]');
    });

    for (const row of rows) {
      const role = row.dataset.messageRole;
      const rowRect = row.getBoundingClientRect();
      // 未布局/不可见的行不写任何标记；旧实现回退到整行会把短消息拉成通栏大框。
      if (rowRect.width < 40 || rowRect.height < 18) continue;
      const rowCs = getComputedStyle(row);
      if (rowCs.display === 'none' || rowCs.visibility === 'hidden' || rowCs.opacity === '0') continue;

      const innerBubbles = findInnerMessageBubbles(row, role);
      // 「气泡 + 操作栏」布局壳不是气泡：找不到内层气泡时不要回退标记整行。
      const targets = innerBubbles.length
        ? innerBubbles
        : (row.querySelector('[data-mcb-actions]') ? [] : [row]);
      const targetSet = new Set(targets);

      // 清理本行及后代上不属于当前 targets 的表面标记，避免父子同时套框。
      for (const el of [row, ...row.querySelectorAll('[data-mcb-msg-surface], [data-mcb-msg-pad], [data-mcb-msg-inner-clear]')]) {
        if (targetSet.has(el)) continue;
        el.removeAttribute('data-mcb-msg-surface');
        el.removeAttribute('data-mcb-msg-pad');
        el.removeAttribute('data-mcb-msg-inner-clear');
      }
      if (!targets.length) continue;

      for (const target of targets) {
        // 目标自身及其后代的内层透明标记每轮重算，避免残留。
        target.removeAttribute('data-mcb-msg-inner-clear');
        for (const el of target.querySelectorAll('[data-mcb-msg-inner-clear]')) el.removeAttribute('data-mcb-msg-inner-clear');
        target.removeAttribute('data-mcb-msg-pad');
        if (target !== row) target.dataset.mcbNativeBubble = role;
        target.dataset.mcbMsgSurface = role;
        const cs = getComputedStyle(target);
        if (px(cs.paddingLeft) < 4 && px(cs.paddingTop) < 4) {
          target.dataset.mcbMsgPad = '1';
        }
        // 若气泡内部仍存在无边框全覆盖不透明内层包装，透明化以防遮挡毛玻璃
        if (role === 'assistant') {
          const tRect = target.getBoundingClientRect();
          if (tRect.width >= 120 && tRect.height >= 36) {
            for (const child of target.children) {
              if (!(child instanceof Element) || child.matches('pre, code, table, blockquote, button, [role="toolbar"], [data-mcb-actions]')) continue;
              const r = child.getBoundingClientRect();
              const ccs = getComputedStyle(child);
              if (r.width >= tRect.width * 0.9 && r.height >= tRect.height * 0.85 && px(ccs.borderTopWidth) === 0 && hasPaintedBgFromStyle(ccs)) {
                child.dataset.mcbMsgInnerClear = '1';
              }
            }
          }
        }
      }
    }
  }

  /* ---------------- AI 加载气泡与「回到底部」悬浮按钮 ---------------- */
  const LOADING_SEMANTIC_SEL = '[role="status"], [aria-busy="true"], [data-typing], [data-loading], [data-streaming]';
  const LOADING_EXCLUDE_SEL = '#mcb-root, #mcb-bg-layer, #mcb-native-embed, pre, code, table, blockquote, button, textarea, input, select, [contenteditable="true"], [role="button"], [role="textbox"], [data-mcb-code-toolbar], [data-mcb-actions]';
  const LOADING_TEXT_RE = /^[\s.·•…,，、。!?！？:：;；\-–—]*$/;
  const LOADING_PHRASE_RE = /^(?:loading|generating|thinking|working|please\s*wait|正在生成|正在思考|加载中|生成中|请稍候)[\s.…·•]*$/i;

  function isAnimatedDot(el) {
    const cls = typeof el.className === 'string' ? el.className : '';
    return /(?:^|\s)animate-(?:bounce|pulse)(?:\s|$)/.test(cls);
  }

  function isDotCluster(el) {
    const kids = [...el.children];
    if (kids.length < 2 || kids.length > 4) return false;
    const small = kids.filter((k) => {
      const r = k.getBoundingClientRect();
      return r.width > 0 && r.width <= 12 && r.height > 0 && r.height <= 12;
    });
    if (small.length < 2) return false;
    return small.length === kids.length || isAnimatedDot(el) || kids.some(isAnimatedDot);
  }

  function findDotCluster(root) {
    for (const el of [root, ...$$('span, div, i, b, em', root)]) {
      if (isDotCluster(el)) return el;
    }
    return null;
  }

  function hasLoadingFrame(el) {
    const cs = getComputedStyle(el);
    const rad = px(cs.borderTopLeftRadius);
    return hasPaintedBgFromStyle(cs) || px(cs.borderTopWidth) > 0 || (Number.isFinite(rad) && rad >= 8);
  }

  function pickLoadingCapsule(seed, boundary) {
    // 从圆点/文字节点向上取最近的已绘制或圆角包装；无包装时退回 seed 本身
    for (let cur = seed; cur && cur !== boundary; cur = cur.parentElement) {
      const r = cur.getBoundingClientRect();
      if (r.width < 8 || r.width > 220 || r.height < 8 || r.height > 64) break;
      if (hasLoadingFrame(cur)) return cur;
    }
    const r = seed.getBoundingClientRect();
    if (r.width >= 8 && r.width <= 220 && r.height >= 8 && r.height <= 64) return seed;
    return null;
  }

  function findLoadingCapsule(root) {
    const cluster = findDotCluster(root);
    if (cluster) return pickLoadingCapsule(cluster, root.parentElement);
    // 语义状态节点没有圆点时，取内部最内层的小尺寸元素，再向上找胶囊
    const fitting = [root, ...$$('div, span, section, article', root)].filter((el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.width > 220 || r.height < 8 || r.height > 64) return false;
      if (!isVisible(el)) return false;
      if (el.querySelector('p, img, video, canvas, pre, table, blockquote, button, input, textarea, select, [contenteditable="true"], [role="button"], [role="textbox"]')) return false;
      return true;
    });
    if (!fitting.length) return null;
    const innermost = fitting.filter((el) => !fitting.some((o) => o !== el && el.contains(o)));
    const seed = innermost[innermost.length - 1];
    return seed ? pickLoadingCapsule(seed, root.parentElement) : null;
  }

  function markLoadingBubbles() {
    for (const el of $$('[data-mcb-loading-bubble]')) el.removeAttribute('data-mcb-loading-bubble');
    const scope = $('#hatch-chat-scroll') || $('[role="log"]');
    if (!scope) return;
    const roots = new Set();

    // 1) 语义优先：role=status / aria-busy / data-typing|loading|streaming
    for (const el of $$(LOADING_SEMANTIC_SEL, scope)) {
      if (el === scope) continue;
      if (el.closest(LOADING_EXCLUDE_SEL)) continue;
      if (!isVisible(el)) continue;
      const text = cleanText(el);
      if (text && !LOADING_TEXT_RE.test(text) && !LOADING_PHRASE_RE.test(text)) continue;
      roots.add(el);
    }

    // 2) 几何/结构兜底：只扫描最近几行，避免历史消息全量开销
    const log = scope.matches('[role="log"]') ? scope : ($('[role="log"]', scope) || scope);
    const rowPool = $$('[data-message-item]', scope);
    const directRows = [...log.children].filter((el) => el instanceof Element && !el.querySelector('[data-message-item]'));
    const rows = [...new Set([...rowPool.slice(-4), ...directRows.slice(-4)])];
    for (const row of rows) {
      const rowRect = row.getBoundingClientRect();
      for (const el of $$('div, span', row)) {
        if (el.closest(LOADING_EXCLUDE_SEL)) continue;
        if (el.childElementCount < 2 || el.childElementCount > 4) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 8 || r.width > 220 || r.height < 8 || r.height > 64) continue;
        if (r.left > rowRect.left + Math.min(160, rowRect.width * 0.35)) continue;
        const text = cleanText(el);
        if (text && !LOADING_TEXT_RE.test(text) && !LOADING_PHRASE_RE.test(text)) continue;
        if (!isDotCluster(el)) continue;
        roots.add(el);
      }
    }

    for (const root of roots) {
      const capsule = findLoadingCapsule(root);
      if (!capsule || capsule === document.body || capsule === document.documentElement) continue;
      if (capsule.closest('[data-mcb-msg-surface]')) continue;
      if (capsule.querySelector('p, img, video, canvas, pre, table, blockquote, [data-mcb-msg-surface], [data-message-role], button, input, textarea, select, [contenteditable="true"], [role="button"], [role="textbox"]')) continue;
      capsule.dataset.mcbLoadingBubble = '1';
    }
  }

  function hasDownwardIcon(el) {
    const svg = el.querySelector('svg');
    if (!svg) return false;
    const hint = [
      el.getAttribute('aria-label'), el.title, el.className,
      svg.getAttribute('class'), svg.getAttribute('aria-label'),
      svg.querySelector('title')?.textContent,
      ...[...svg.querySelectorAll('path, polyline, line')].map((n) => `${n.getAttribute('class') || ''} ${n.getAttribute('d') || ''} ${n.getAttribute('points') || ''}`),
    ].filter(Boolean).join(' ');
    return /down|arrow|chevron|bottom|向下|底部/i.test(hint);
  }

  function markFloatingChatControls() {
    for (const el of $$('[data-mcb-scroll-bottom]')) el.removeAttribute('data-mcb-scroll-bottom');
    const scope = $('#hatch-chat-scroll') || $('[role="log"]');
    const composer = findComposer();
    if (!scope || !composer) return;
    const pane = findChatPane(scope);
    const composerCard = findComposerCard(composer, pane.rect);
    const anchorRect = (composerCard || composer).getBoundingClientRect();
    if (anchorRect.width < 40 || anchorRect.height < 10) return;
    const labelRe = /查看更多|跳到底部|回到底部|新消息|scroll\s*to\s*bottom|jump\s*to\s*bottom/i;
    for (const el of $$('button, [role="button"], a', document)) {
      if (el.closest('#mcb-root, #mcb-bg-layer, #mcb-native-embed, [role="dialog"], [role="alertdialog"], [aria-modal="true"], aside, nav, header')) continue;
      if (el.closest('[data-mcb-bg-card], [data-mcb-code-toolbar], [data-mcb-actions], [data-message-item], pre, code')) continue;
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 18 || r.height < 18 || r.width > 220 || r.height > 72) continue;
      const label = `${cleanText(el)} ${el.getAttribute('aria-label') || ''} ${el.title || ''} ${el.querySelector('[aria-label]')?.getAttribute('aria-label') || ''}`.trim();
      const semantic = labelRe.test(label);
      const gap = anchorRect.top - r.bottom;
      const centerX = (r.left + r.right) / 2;
      const centered = Math.abs(centerX - (pane.rect.left + pane.rect.width / 2)) <= pane.rect.width * 0.22;
      const rightAligned = pane.rect.right - r.right <= 140 && r.left >= pane.rect.left + pane.rect.width * 0.45;
      const rad = px(getComputedStyle(el).borderTopLeftRadius);
      const capsule = Number.isFinite(rad) && rad >= 8;
      const geometric = gap >= 8 && gap <= 160 && (centered || rightAligned) && capsule && hasDownwardIcon(el);
      if (!semantic && !geometric) continue;
      el.dataset.mcbScrollBottom = '1';
    }
  }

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
    try { hooks.onAppearance?.(); } catch {}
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
    safeRun('applyMessageStyle', applyMessageStyle);
    safeRun('markMessageSurfaces', markMessageSurfaces);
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
    // 站点改名时，优先沿消息列向上找滚动层，而非误选更大的侧面板。
    const log = findMessageLog();
    for (let cur = log; cur && cur !== document.body; cur = cur.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(cur).overflowY) && isVisible(cur)) return cur;
    }
    let best = null, bestArea = 0;
    for (const el of $$('main, section, div')) {
      if (el.closest('#mcb-root')) continue;
      if (!/(auto|scroll)/.test(getComputedStyle(el).overflowY)) continue;
      if (el.scrollHeight <= el.clientHeight + 40) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 420 || r.height < 300) continue;
      if (r.width * r.height > bestArea) { bestArea = r.width * r.height; best = el; }
    }
    if (best) return best;
    const anchor = $('[data-hatch-chat-column]') || $('[role="log"]');
    if (anchor) {
      for (let cur = anchor.parentElement, d = 0; cur && cur !== document.body && d < 8; cur = cur.parentElement, d++) {
        if (cur.closest('#mcb-root')) break;
        const r = cur.getBoundingClientRect();
        if (r.width >= 420 && r.height >= 300 && /(auto|scroll)/.test(getComputedStyle(cur).overflowY)) return cur;
      }
    }
    return null;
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
    const width = scrollEl.clientWidth || Math.floor(scrollEl.getBoundingClientRect().width);
    if (width > 0) document.documentElement.style.setProperty('--mcb-available', `max(0px, calc(${width}px - var(--mcb-timeline-reserve, 36px)))`);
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
    if (el.closest('#mcb-root, [data-mcb-gen], nav, aside, header, [role="dialog"]') || el.matches('pre, code, table')) return false;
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
    let raw = cleanText(el.querySelector?.('[data-message-accessibility-surrogate]'));
    if (!raw && el.querySelector('.mcb-code-bar')) {
      // 目录只展示消息，不混入语言、行数和复制按钮等脚本控件。
      const copy = el.cloneNode(true);
      for (const bar of copy.querySelectorAll('.mcb-code-bar')) bar.remove();
      raw = cleanText(copy);
    } else if (!raw) raw = cleanText(el);
    return raw.replace(/^(用户消息|助手消息|你|You)\s*[:：]\s*/i, '').trim();
  }

  function findUserMessages(scrollEl) {
    const chat = scrollEl || findMessageLog() || document;
    for (const sel of EXPLICIT_USER_SELECTORS) {
      const hits = $$(sel, chat).filter((el) => !el.closest('#mcb-root, #mcb-native-embed, [data-hatch-status-panel-surface]') && (messagePreview(el) || el.dataset.messageId));
      if (hits.length) return { messages: dedupeNested(hits), via: sel };
    }
    const logEl = scrollEl?.querySelector('[role="log"]') || (!scrollEl ? findMessageLog() : null);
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
    <button id="mcb-fab" type="button" title="Muse 美化设置（Alt+W 宽度 · Alt+T 目录 · Alt+F 字体 · Alt+B 背景 · Alt+M 消息 · Alt+P Phycat）" aria-label="Muse 美化设置">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
        <path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.4" fill="currentColor" stroke="none"/><circle cx="9" cy="17" r="2.4" fill="currentColor" stroke="none"/>
      </svg><span id="mcb-fab-label"></span>
    </button>

    <div id="mcb-settings" hidden>
      <div class="mcb-head">
        <div class="mcb-head-title"><strong>Muse 美化</strong><span>v${APP_VERSION}</span></div>
        <button id="mcb-close" type="button" aria-label="关闭设置">×</button>
      </div>
      <div class="mcb-tabs" role="tablist">
        <button class="mcb-tab mcb-tab-active" data-tab="layout" type="button" role="tab">布局</button>
        <button class="mcb-tab" data-tab="font" type="button" role="tab">字体</button>
        <button class="mcb-tab" data-tab="bg" type="button" role="tab">背景</button>
        <button class="mcb-tab" data-tab="msg" type="button" role="tab">消息</button>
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
          <div class="mcb-row"><label for="mcb-timeline-toggle">显示提问目录</label><input id="mcb-timeline-toggle" type="checkbox"></div>
          <div class="mcb-row"><label for="mcb-bubbles-toggle">两侧对话布局</label><input id="mcb-bubbles-toggle" type="checkbox"></div>
          <div class="mcb-row"><label for="mcb-polish-toggle">阅读排版与视觉增强</label><input id="mcb-polish-toggle" type="checkbox"></div>
          <div class="mcb-row">
            <button class="mcb-btn" id="mcb-diag" type="button">复制诊断信息</button>
            <button class="mcb-btn" id="mcb-reset" type="button">全部恢复默认</button>
          </div>
          <div class="mcb-hint"><kbd>Alt</kbd>+<kbd>W</kbd> 宽度 · <kbd>Alt</kbd>+<kbd>T</kbd> 目录 · <kbd>Alt</kbd>+<kbd>F</kbd> 字体 · <kbd>Alt</kbd>+<kbd>B</kbd> 背景 · <kbd>Alt</kbd>+<kbd>M</kbd> 消息 · <kbd>Alt</kbd>+<kbd>P</kbd> Phycat</div>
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
              <div class="mcb-col-head"><span>阅读遮罩浓度</span><span class="mcb-badge" id="mcb-bg-overlay-val">0%</span></div>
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
            <button class="mcb-link-btn" id="mcb-goto-msg" type="button">自定义消息框颜色、透明度与毛玻璃质感 →</button>
          </div>

          <div class="mcb-row" style="margin-top:11px;">
            <button class="mcb-btn" id="mcb-bg-reset" type="button" style="width:100%;">重置背景设置</button>
          </div>
          <div class="mcb-hint">本地图片存于浏览器 IndexedDB，不占 localStorage 配额；推荐调高遮罩或开启毛玻璃保证阅读清晰。</div>
        </div>

        <div class="mcb-pane" data-pane="msg" hidden>
          <div class="mcb-msg-preview" aria-label="消息框与背景联动实时预览">
            <div class="mcb-msg-pv-bg" id="mcb-msg-pv-bg"></div>
            <div class="mcb-msg-pv-scrim" id="mcb-msg-pv-scrim"></div>
            <div class="mcb-msg-pv-row is-user"><div class="mcb-msg-pv-bubble" id="mcb-msg-pv-user">帮我调一个通透的毛玻璃消息框 ✨</div></div>
            <div class="mcb-msg-pv-row is-ai"><div class="mcb-msg-pv-bubble" id="mcb-msg-pv-ai">已联动当前背景：支持独立配色、渐变、透明度与高光边框。</div></div>
          </div>

          <div class="mcb-col">
            <label>气泡质感（保留当前主题配色）</label>
            <div class="mcb-msg-grid" id="mcb-msg-presets">
              ${MSG_PRESETS.map((p) => `<button class="mcb-msg-preset" type="button" data-msg-preset="${p.id}" title="${p.desc}"><b>${p.label}</b><small>${p.desc}</small></button>`).join('')}
            </div>
          </div>

          <div class="mcb-msg-sec">
            <div class="mcb-msg-sec-title"><span>AI 回复消息框</span></div>
            <div class="mcb-seg mcb-seg-4" id="mcb-msg-ai-mode">
              <button type="button" data-ai-mode="auto">随背景</button>
              <button type="button" data-ai-mode="color">纯色</button>
              <button type="button" data-ai-mode="gradient">渐变</button>
              <button type="button" data-ai-mode="transparent">无框</button>
            </div>
            <div id="mcb-msg-ai-color-wrap" class="mcb-col" hidden>
              <div class="mcb-color-pair">
                <div class="mcb-color-mini">
                  <input id="mcb-msg-ai-picker" type="color" aria-label="AI 消息框主色">
                  <input id="mcb-msg-ai-hex" type="text" placeholder="#ffffff" maxlength="9">
                </div>
                <div class="mcb-color-mini" id="mcb-msg-ai-color2-wrap" hidden>
                  <input id="mcb-msg-ai-picker2" type="color" aria-label="AI 消息框渐变尾色">
                  <input id="mcb-msg-ai-hex2" type="text" placeholder="#eef2ff" maxlength="9">
                </div>
              </div>
              <div class="mcb-swatches" id="mcb-msg-ai-swatches">
                ${MSG_AI_SWATCHES.map((s) => `<button class="mcb-swatch" type="button" data-ai-swatch="${s.hex}" title="${s.label} (${s.hex})" style="background:${s.hex}"></button>`).join('')}
              </div>
            </div>
            <div id="mcb-msg-ai-op-wrap" class="mcb-col">
              <div class="mcb-col-head"><span>AI 框不透明度</span><span class="mcb-badge" id="mcb-msg-ai-op-val">64%</span></div>
              <input id="mcb-msg-ai-op" type="range" min="0" max="100" step="2">
            </div>
          </div>

          <div class="mcb-msg-sec">
            <div class="mcb-msg-sec-title"><span>我的提问气泡</span></div>
            <div class="mcb-seg mcb-seg-4" id="mcb-msg-user-mode">
              <button type="button" data-user-mode="auto">随主题</button>
              <button type="button" data-user-mode="color">纯色</button>
              <button type="button" data-user-mode="gradient">渐变</button>
              <button type="button" data-user-mode="native">原生</button>
            </div>
            <div id="mcb-msg-user-color-wrap" class="mcb-col" hidden>
              <div class="mcb-color-pair">
                <div class="mcb-color-mini">
                  <input id="mcb-msg-user-picker" type="color" aria-label="用户气泡主色">
                  <input id="mcb-msg-user-hex" type="text" placeholder="#4d6bfe" maxlength="9">
                </div>
                <div class="mcb-color-mini" id="mcb-msg-user-color2-wrap" hidden>
                  <input id="mcb-msg-user-picker2" type="color" aria-label="用户气泡渐变尾色">
                  <input id="mcb-msg-user-hex2" type="text" placeholder="#8b5cf6" maxlength="9">
                </div>
              </div>
              <div class="mcb-swatches" id="mcb-msg-user-swatches">
                ${MSG_USER_SWATCHES.map((s) => `<button class="mcb-swatch" type="button" data-user-swatch="${s.hex}" title="${s.label} (${s.hex})" style="background:${s.hex}"></button>`).join('')}
              </div>
            </div>
            <div id="mcb-msg-user-op-wrap" class="mcb-col">
              <div class="mcb-col-head"><span>提问气泡不透明度</span><span class="mcb-badge" id="mcb-msg-user-op-val">22%</span></div>
              <input id="mcb-msg-user-op" type="range" min="10" max="100" step="2">
            </div>
          </div>

          <div class="mcb-msg-sec">
            <div class="mcb-msg-sec-title"><span>毛玻璃材质与立体感</span></div>
            <div class="mcb-col">
              <div class="mcb-col-head"><span>毛玻璃模糊度</span><span class="mcb-badge" id="mcb-msg-blur-val">16px</span></div>
              <input id="mcb-msg-blur" type="range" min="0" max="32" step="1">
            </div>
            <div class="mcb-col">
              <div class="mcb-col-head"><span>背景透色饱和度</span><span class="mcb-badge" id="mcb-msg-sat-val">145%</span></div>
              <input id="mcb-msg-sat" type="range" min="100" max="200" step="5">
            </div>
            <div class="mcb-col">
              <div class="mcb-col-head"><span>消息框圆角</span><span class="mcb-badge" id="mcb-msg-rad-val">16px</span></div>
              <input id="mcb-msg-rad" type="range" min="6" max="26" step="1">
            </div>
            <div class="mcb-row">
              <span>玻璃边框</span>
              <div class="mcb-seg" id="mcb-msg-border-seg">
                <button type="button" data-border="none">无</button>
                <button type="button" data-border="subtle">细边</button>
                <button type="button" data-border="luminous">高光</button>
              </div>
            </div>
            <div class="mcb-row">
              <span>悬浮阴影</span>
              <div class="mcb-seg" id="mcb-msg-shadow-seg">
                <button type="button" data-shadow="none">无</button>
                <button type="button" data-shadow="soft">柔和</button>
                <button type="button" data-shadow="float">立体</button>
              </div>
            </div>
            <div class="mcb-row"><label for="mcb-msg-sync-composer">输入框与顶栏同步毛玻璃</label><input id="mcb-msg-sync-composer" type="checkbox"></div>
          </div>

          <div class="mcb-row" style="margin-top:11px;">
            <button class="mcb-btn" id="mcb-msg-reset" type="button" style="width:100%;">重置消息框设置</button>
          </div>
          <div class="mcb-hint">文字颜色会随背景与气泡亮度自动保持高对比度；「随背景色」可自动提取渐变/纯色/上传壁纸的主色调。</div>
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

  const settingsEl = $('#mcb-settings', root);

  // 只向 Timeline 提供当前聊天区的数据；定位、交互与样式由插件管理。
  function getChat() {
    const scroll = findScrollContainer();
    const { messages, via } = findUserMessages(scroll);
    return { scroll, via, questions: messages.map((element) => ({ element, text: messagePreview(element) || '图片或附件' })) };
  }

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

  let syncingTheme = false;
  function syncTheme() {
    if (syncingTheme) return;
    syncingTheme = true;
    try {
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
    if (root.classList.contains('mcb-dark') !== dark) root.classList.toggle('mcb-dark', dark);
    // 宿主切换明暗时若整段覆写 html.className，会顺带清掉 mcb-* 类，需要立即自愈补回。
    const classesWiped = (cfg.bgMode !== 'off' && !doc.classList.contains('mcb-bg-on'))
      || (cfg.bubbles && !doc.classList.contains('mcb-bubbles'))
      || (cfg.polish && !doc.classList.contains('mcb-polish'))
      || (cfg.phycat && !doc.classList.contains('mcb-phycat'));
    if (classesWiped) {
      doc.classList.toggle('mcb-dark', dark);
      hooks.onThemeToneChange?.(dark);
      applyAppearance();
      updateBgPreview?.();
      updateMsgPreview?.();
      return;
    }
    if (prev !== dark) {
      // 页面主题观察器也监听 class，避免对相同状态反复写回。
      doc.classList.toggle('mcb-dark', dark);
      hooks.onThemeToneChange?.(dark);
      applyPhycatTheme();
      if (cfg.bgMode !== 'off') {
        bgScrimEl.style.backgroundColor = resolveScrimColor();
        updateBgPreview?.();
      }
      applyMessageStyle();
      updateMsgPreview?.();
    }
    } finally {
      syncingTheme = false;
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
    const { scroll: scrollEl, questions, via } = getChat();
    const logEl = findMessageLog();
    const bgRect = bgLayer.getBoundingClientRect();
    const paneRect = findChatPane(scrollEl).rect;
    return {
      version: APP_VERSION, url: location.href, viewport: { w: innerWidth, h: innerHeight }, cfg: { ...cfg },
      mounted: { style: style.isConnected, root: root.isConnected, bgLayer: bgLayer.isConnected },
      lastErrors: [...lastErrors],
      resolvedFonts: {
        body: resolveBodyFont() || '(default)', mono: resolveMonoFont() || '(default)',
        loadedLinks: $$('link[data-mcb-font-link]', document.head).map((l) => l.href),
      },
      background: {
        mode: cfg.bgMode, scope: cfg.bgScope, glass: cfg.bgGlass,
        activeOverlay: `${getActiveOverlay()}% (${cfg.bgOverlayTone})`, blur: `${cfg.bgBlur}px`,
        hasLocal: cfg.bgHasLocal, localMeta: cfg.bgLocalMeta || undefined,
        loadError: bgLoadError || undefined,
        clearedContainers: $$('[data-mcb-bg-clear]').length,
        clearedPseudos: $$('[data-mcb-bg-clear-pseudo]').length,
        glassCards: $$('[data-mcb-bg-card]').length,
        composerDock: $$('[data-mcb-composer-dock]').length,
        layerRect: { left: Math.round(bgRect.left), w: Math.round(bgRect.width), h: Math.round(bgRect.height) },
        paneRect: { left: Math.round(paneRect.left), w: Math.round(paneRect.width), h: Math.round(paneRect.height) },
        opaqueBlockers: cfg.bgMode !== 'off' ? probeOpaqueBlockers() : [],
      },
      messages: {
        preset: cfg.msgPreset,
        ai: { mode: cfg.msgAiMode, color: cfg.msgAiColor, color2: cfg.msgAiColor2, opacity: cfg.msgAiOpacity },
        user: { mode: cfg.msgUserMode, color: cfg.msgUserColor, color2: cfg.msgUserColor2, opacity: cfg.msgUserOpacity },
        glass: { blur: cfg.msgBlur, saturate: cfg.msgSaturate, radius: cfg.msgRadius, border: cfg.msgBorder, shadow: cfg.msgShadow, syncComposer: cfg.msgSyncComposer },
        surfaces: {
          assistant: $$('[data-mcb-msg-surface="assistant"]').length,
          user: $$('[data-mcb-msg-surface="user"]').length,
        },
      },
      phycat: {
        enabled: cfg.phycat, theme: cfg.phycatTheme,
        callout: cfg.phycatCallout, mark: cfg.phycatMark, heading: cfg.phycatHeading, watermark: cfg.phycatWatermark,
        calloutsEnhanced: $$('blockquote.mcb-callout').length,
        marksEnhanced: $$('.mcb-phycat-mark').length,
      },
      composer: describe(findComposer()), scrollContainer: describe(scrollEl),
      chatColumns: $$('[data-hatch-chat-column]').length, timelineVisible: !!$('#mcb-timeline:not([hidden])', root),
      userMessages: { count: questions.length, via, previews: questions.slice(0, 5).map((q) => q.text.slice(0, 60)) },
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
    // 消息框控件
    msgPvBg: $('#mcb-msg-pv-bg', root),
    msgPvScrim: $('#mcb-msg-pv-scrim', root),
    msgPvUser: $('#mcb-msg-pv-user', root),
    msgPvAi: $('#mcb-msg-pv-ai', root),
    msgAiColorWrap: $('#mcb-msg-ai-color-wrap', root),
    msgAiColor2Wrap: $('#mcb-msg-ai-color2-wrap', root),
    msgAiPicker: $('#mcb-msg-ai-picker', root),
    msgAiHex: $('#mcb-msg-ai-hex', root),
    msgAiPicker2: $('#mcb-msg-ai-picker2', root),
    msgAiHex2: $('#mcb-msg-ai-hex2', root),
    msgAiOpWrap: $('#mcb-msg-ai-op-wrap', root),
    msgAiOp: $('#mcb-msg-ai-op', root),
    msgAiOpVal: $('#mcb-msg-ai-op-val', root),
    msgUserColorWrap: $('#mcb-msg-user-color-wrap', root),
    msgUserColor2Wrap: $('#mcb-msg-user-color2-wrap', root),
    msgUserPicker: $('#mcb-msg-user-picker', root),
    msgUserHex: $('#mcb-msg-user-hex', root),
    msgUserPicker2: $('#mcb-msg-user-picker2', root),
    msgUserHex2: $('#mcb-msg-user-hex2', root),
    msgUserOpWrap: $('#mcb-msg-user-op-wrap', root),
    msgUserOp: $('#mcb-msg-user-op', root),
    msgUserOpVal: $('#mcb-msg-user-op-val', root),
    msgBlur: $('#mcb-msg-blur', root),
    msgBlurVal: $('#mcb-msg-blur-val', root),
    msgSat: $('#mcb-msg-sat', root),
    msgSatVal: $('#mcb-msg-sat-val', root),
    msgRad: $('#mcb-msg-rad', root),
    msgRadVal: $('#mcb-msg-rad-val', root),
    msgSyncComposer: $('#mcb-msg-sync-composer', root),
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
    const t = resolveMessageStyleTokens();
    const ctx = getEffectiveBgContext();
    const previewGlass = cfg.bgMode !== 'off' && cfg.bgGlass && !t.aiTransparent;
    el.bgPreviewCard.style.backgroundColor = previewGlass ? 'var(--mcb-ai-bg, var(--mcb-glass-msg))' : 'transparent';
    el.bgPreviewCard.style.backdropFilter = previewGlass ? 'var(--mcb-msg-backdrop, blur(10px))' : 'none';
    if (cfg.bgMode === 'off') {
      el.bgPreviewCard.style.color = '';
      el.bgPreviewCard.style.borderColor = '';
    } else {
      const cardDark = previewGlass ? t.aiSurfaceDark : ctx.bgDark;
      el.bgPreviewCard.style.color = cardDark ? '#f3f4f6' : '#111827';
      el.bgPreviewCard.style.borderColor = cardDark ? 'rgba(255, 255, 255, 0.2)' : 'rgba(15, 23, 42, 0.14)';
    }
  }

  updateMsgPreview = () => {
    const t = resolveMessageStyleTokens();
    const bgBlur = clamp(Number(cfg.bgBlur) || 0, 0, 24);
    el.msgPvBg.style.filter = bgBlur > 0 ? `blur(${Math.min(8, bgBlur * 0.4)}px)` : '';
    el.msgPvScrim.style.backgroundColor = cfg.bgMode === 'off' ? 'transparent' : resolveScrimColor();
    if (cfg.bgMode === 'preset') {
      const p = BG_PRESETS.find((x) => x.id === cfg.bgPreset) || BG_PRESETS[0];
      el.msgPvBg.style.background = p.css;
    } else if (cfg.bgMode === 'color') {
      el.msgPvBg.style.background = normalizeHex(cfg.bgColor);
    } else if (cfg.bgMode === 'image') {
      const src = resolveBgImageSrc();
      el.msgPvBg.style.background = src ? `url("${src.replace(/["\\]/g, '\\$&')}") center / cover no-repeat` : '';
    } else {
      el.msgPvBg.style.background = document.documentElement.classList.contains('mcb-dark')
        ? 'linear-gradient(135deg, #111520, #191e2e)'
        : 'linear-gradient(135deg, #eef2ff, #f8fafc)';
    }
    const pvRad = `${Math.min(18, t.radiusPx)}px`;
    el.msgPvAi.style.background = t.aiOn ? t.aiBg : 'var(--mcb-panel)';
    el.msgPvAi.style.backdropFilter = t.aiOn ? t.aiBackdrop : 'none';
    el.msgPvAi.style.border = `1px solid ${t.aiOn ? t.aiBorder : 'var(--mcb-border)'}`;
    el.msgPvAi.style.boxShadow = t.aiOn ? t.aiShadow : 'none';
    el.msgPvAi.style.borderRadius = pvRad;
    el.msgPvAi.style.color = (t.aiOn && t.aiFg) ? t.aiFg : 'var(--mcb-fg)';

    el.msgPvUser.style.background = t.userOn ? t.userBg : 'var(--mcb-input-bg)';
    el.msgPvUser.style.backdropFilter = t.userOn ? t.userBackdrop : 'none';
    el.msgPvUser.style.border = `1px solid ${t.userOn ? t.userBorder : 'var(--mcb-border)'}`;
    el.msgPvUser.style.boxShadow = t.userOn ? t.userShadow : 'none';
    el.msgPvUser.style.borderRadius = pvRad;
    el.msgPvUser.style.color = (t.userOn && t.userFg) ? t.userFg : 'var(--mcb-fg)';
  };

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
    const activeOverlay = getActiveOverlay();
    el.bgOverlayRange.value = String(activeOverlay);
    el.bgOverlayVal.textContent = `${activeOverlay}%`;
    $$('#mcb-bg-tone-seg button', root).forEach((b) => b.classList.toggle('mcb-seg-on', b.dataset.tone === cfg.bgOverlayTone));
    el.bgBlurRange.value = String(clamp(Number(cfg.bgBlur) || 0, 0, 24));
    el.bgBlurVal.textContent = `${clamp(Number(cfg.bgBlur) || 0, 0, 24)}px`;
    el.bgGlass.checked = !!cfg.bgGlass;
    // 同步消息框面板
    $$('#mcb-msg-presets .mcb-msg-preset', root).forEach((b) => b.classList.toggle('mcb-msg-on', b.dataset.msgPreset === cfg.msgPreset));
    $$('#mcb-msg-ai-mode button', root).forEach((b) => b.classList.toggle('mcb-seg-on', b.dataset.aiMode === cfg.msgAiMode));
    el.msgAiColorWrap.hidden = cfg.msgAiMode !== 'color' && cfg.msgAiMode !== 'gradient';
    el.msgAiColor2Wrap.hidden = cfg.msgAiMode !== 'gradient';
    el.msgAiOpWrap.hidden = cfg.msgAiMode === 'transparent';
    const aiHex = normalizeHex(cfg.msgAiColor, '#ffffff');
    const aiHex2 = normalizeHex(cfg.msgAiColor2, '#eef2ff');
    el.msgAiPicker.value = aiHex;
    if (document.activeElement !== el.msgAiHex) el.msgAiHex.value = aiHex;
    el.msgAiPicker2.value = aiHex2;
    if (document.activeElement !== el.msgAiHex2) el.msgAiHex2.value = aiHex2;
    $$('#mcb-msg-ai-swatches .mcb-swatch', root).forEach((s) => s.classList.toggle('mcb-swatch-on', s.dataset.aiSwatch.toLowerCase() === aiHex));
    const aiOp = clamp(Number(cfg.msgAiOpacity) || 0, 0, 100);
    el.msgAiOp.value = String(aiOp); el.msgAiOpVal.textContent = `${aiOp}%`;

    $$('#mcb-msg-user-mode button', root).forEach((b) => b.classList.toggle('mcb-seg-on', b.dataset.userMode === cfg.msgUserMode));
    el.msgUserColorWrap.hidden = cfg.msgUserMode !== 'color' && cfg.msgUserMode !== 'gradient';
    el.msgUserColor2Wrap.hidden = cfg.msgUserMode !== 'gradient';
    el.msgUserOpWrap.hidden = cfg.msgUserMode === 'native';
    const uHex = normalizeHex(cfg.msgUserColor, '#4d6bfe');
    const uHex2 = normalizeHex(cfg.msgUserColor2, '#8b5cf6');
    el.msgUserPicker.value = uHex;
    if (document.activeElement !== el.msgUserHex) el.msgUserHex.value = uHex;
    el.msgUserPicker2.value = uHex2;
    if (document.activeElement !== el.msgUserHex2) el.msgUserHex2.value = uHex2;
    $$('#mcb-msg-user-swatches .mcb-swatch', root).forEach((s) => s.classList.toggle('mcb-swatch-on', s.dataset.userSwatch.toLowerCase() === uHex));
    const uOp = clamp(Number(cfg.msgUserOpacity) || 20, 10, 100);
    el.msgUserOp.value = String(uOp); el.msgUserOpVal.textContent = `${uOp}%`;

    const mBlur = clamp(Number(cfg.msgBlur) || 0, 0, 32);
    el.msgBlur.value = String(mBlur); el.msgBlurVal.textContent = `${mBlur}px`;
    const mSat = clamp(Number(cfg.msgSaturate) || 100, 100, 200);
    el.msgSat.value = String(mSat); el.msgSatVal.textContent = `${mSat}%`;
    const mRad = clamp(Number(cfg.msgRadius) || 16, 6, 26);
    el.msgRad.value = String(mRad); el.msgRadVal.textContent = `${mRad}px`;
    $$('#mcb-msg-border-seg button', root).forEach((b) => b.classList.toggle('mcb-seg-on', b.dataset.border === cfg.msgBorder));
    $$('#mcb-msg-shadow-seg button', root).forEach((b) => b.classList.toggle('mcb-seg-on', b.dataset.shadow === cfg.msgShadow));
    el.msgSyncComposer.checked = !!cfg.msgSyncComposer;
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
    updateMsgPreview?.();
    updatePreview();
  }

  runtimeApplyAppearance = applyAppearance;
  runtimeSyncSettingsUI = syncSettingsUI;

  const commit = () => { saveCfg(); applyAppearance(); syncSettingsUI(); };
  el.range.addEventListener('input', () => { cfg.width = clamp(Number(el.range.value), MIN_W, MAX_W); commit(); });
  $$('#mcb-width-chips .mcb-chip', root).forEach((c) => c.addEventListener('click', () => { cfg.width = clamp(Number(c.dataset.w), MIN_W, MAX_W); commit(); }));
  el.timeline.addEventListener('change', () => {
    cfg.timeline = el.timeline.checked;
    saveCfg();
    hooks.onAppearance?.();
  });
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
  el.bgOverlayRange.addEventListener('input', () => { setActiveOverlay(el.bgOverlayRange.value); commit(); });
  $$('#mcb-bg-tone-seg button', root).forEach((b) => b.addEventListener('click', () => { cfg.bgOverlayTone = b.dataset.tone; commit(); }));
  el.bgBlurRange.addEventListener('input', () => { cfg.bgBlur = clamp(Number(el.bgBlurRange.value), 0, 24); commit(); });
  el.bgGlass.addEventListener('change', () => { cfg.bgGlass = el.bgGlass.checked; commit(); });
  $('#mcb-goto-msg', root).addEventListener('click', () => switchTab('msg'));

  $('#mcb-bg-reset', root).addEventListener('click', async () => {
    await deleteLocalBgRecord();
    setLocalBgBlob(null);
    bgLoadError = '';
    Object.assign(cfg, {
      bgMode: DEFAULTS.bgMode, bgPreset: DEFAULTS.bgPreset, bgColor: DEFAULTS.bgColor,
      bgImageUrl: '', bgHasLocal: false, bgLocalMeta: '',
      bgScope: DEFAULTS.bgScope, bgOverlay: DEFAULTS.bgOverlay, bgToneOverlay: DEFAULTS.bgToneOverlay,
      bgOverlayTone: DEFAULTS.bgOverlayTone,
      bgBlur: DEFAULTS.bgBlur, bgFit: DEFAULTS.bgFit, bgPos: DEFAULTS.bgPos, bgGlass: DEFAULTS.bgGlass,
    });
    commit();
  });

  // 消息框面板交互
  const markCustomMsg = () => { if (cfg.msgPreset === 'auto' || cfg.msgPreset !== 'custom') cfg.msgPreset = 'custom'; };
  $$('#mcb-msg-presets .mcb-msg-preset', root).forEach((b) => b.addEventListener('click', () => {
    const p = MSG_PRESETS.find((x) => x.id === b.dataset.msgPreset);
    if (!p) return;
    applyMaterialOverlay(cfg, p.id);
    commit();
  }));
  $$('#mcb-msg-ai-mode button', root).forEach((b) => b.addEventListener('click', () => {
    cfg.msgAiMode = b.dataset.aiMode;
    markCustomMsg();
    commit();
  }));
  el.msgAiPicker.addEventListener('input', () => {
    cfg.msgAiColor = el.msgAiPicker.value; el.msgAiHex.value = cfg.msgAiColor;
    if (cfg.msgAiMode !== 'gradient') cfg.msgAiMode = 'color';
    markCustomMsg(); commit();
  });
  el.msgAiHex.addEventListener('input', debounce(() => {
    const v = el.msgAiHex.value.trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
      cfg.msgAiColor = normalizeHex(v, '#ffffff');
      if (cfg.msgAiMode !== 'gradient') cfg.msgAiMode = 'color';
      markCustomMsg(); commit();
    }
  }, 150));
  el.msgAiPicker2.addEventListener('input', () => {
    cfg.msgAiColor2 = el.msgAiPicker2.value; el.msgAiHex2.value = cfg.msgAiColor2;
    cfg.msgAiMode = 'gradient'; markCustomMsg(); commit();
  });
  el.msgAiHex2.addEventListener('input', debounce(() => {
    const v = el.msgAiHex2.value.trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
      cfg.msgAiColor2 = normalizeHex(v, '#eef2ff');
      cfg.msgAiMode = 'gradient'; markCustomMsg(); commit();
    }
  }, 150));
  $$('#mcb-msg-ai-swatches .mcb-swatch', root).forEach((s) => s.addEventListener('click', () => {
    cfg.msgAiColor = s.dataset.aiSwatch;
    if (cfg.msgAiMode !== 'gradient') cfg.msgAiMode = 'color';
    markCustomMsg(); commit();
  }));
  el.msgAiOp.addEventListener('input', () => {
    cfg.msgAiOpacity = clamp(Number(el.msgAiOp.value), 0, 100);
    markCustomMsg(); commit();
  });

  $$('#mcb-msg-user-mode button', root).forEach((b) => b.addEventListener('click', () => {
    cfg.msgUserMode = b.dataset.userMode;
    markCustomMsg();
    commit();
  }));
  el.msgUserPicker.addEventListener('input', () => {
    cfg.msgUserColor = el.msgUserPicker.value; el.msgUserHex.value = cfg.msgUserColor;
    if (cfg.msgUserMode !== 'gradient') cfg.msgUserMode = 'color';
    markCustomMsg(); commit();
  });
  el.msgUserHex.addEventListener('input', debounce(() => {
    const v = el.msgUserHex.value.trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
      cfg.msgUserColor = normalizeHex(v, '#4d6bfe');
      if (cfg.msgUserMode !== 'gradient') cfg.msgUserMode = 'color';
      markCustomMsg(); commit();
    }
  }, 150));
  el.msgUserPicker2.addEventListener('input', () => {
    cfg.msgUserColor2 = el.msgUserPicker2.value; el.msgUserHex2.value = cfg.msgUserColor2;
    cfg.msgUserMode = 'gradient'; markCustomMsg(); commit();
  });
  el.msgUserHex2.addEventListener('input', debounce(() => {
    const v = el.msgUserHex2.value.trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
      cfg.msgUserColor2 = normalizeHex(v, '#8b5cf6');
      cfg.msgUserMode = 'gradient'; markCustomMsg(); commit();
    }
  }, 150));
  $$('#mcb-msg-user-swatches .mcb-swatch', root).forEach((s) => s.addEventListener('click', () => {
    cfg.msgUserColor = s.dataset.userSwatch;
    if (cfg.msgUserMode !== 'gradient') cfg.msgUserMode = 'color';
    markCustomMsg(); commit();
  }));
  el.msgUserOp.addEventListener('input', () => {
    cfg.msgUserOpacity = clamp(Number(el.msgUserOp.value), 10, 100);
    markCustomMsg(); commit();
  });

  el.msgBlur.addEventListener('input', () => { cfg.msgBlur = clamp(Number(el.msgBlur.value), 0, 32); markCustomMsg(); commit(); });
  el.msgSat.addEventListener('input', () => { cfg.msgSaturate = clamp(Number(el.msgSat.value), 100, 200); markCustomMsg(); commit(); });
  el.msgRad.addEventListener('input', () => { cfg.msgRadius = clamp(Number(el.msgRad.value), 6, 26); markCustomMsg(); commit(); });
  $$('#mcb-msg-border-seg button', root).forEach((b) => b.addEventListener('click', () => { cfg.msgBorder = b.dataset.border; markCustomMsg(); commit(); }));
  $$('#mcb-msg-shadow-seg button', root).forEach((b) => b.addEventListener('click', () => { cfg.msgShadow = b.dataset.shadow; markCustomMsg(); commit(); }));
  el.msgSyncComposer.addEventListener('change', () => { cfg.msgSyncComposer = el.msgSyncComposer.checked; commit(); });

  $('#mcb-msg-reset', root).addEventListener('click', () => {
    Object.assign(cfg, {
      msgPreset: DEFAULTS.msgPreset, msgAiMode: DEFAULTS.msgAiMode,
      msgAiColor: DEFAULTS.msgAiColor, msgAiColor2: DEFAULTS.msgAiColor2, msgAiOpacity: DEFAULTS.msgAiOpacity,
      msgUserMode: DEFAULTS.msgUserMode, msgUserColor: DEFAULTS.msgUserColor, msgUserColor2: DEFAULTS.msgUserColor2, msgUserOpacity: DEFAULTS.msgUserOpacity,
      msgBlur: DEFAULTS.msgBlur, msgSaturate: DEFAULTS.msgSaturate, msgRadius: DEFAULTS.msgRadius,
      msgBorder: DEFAULTS.msgBorder, msgShadow: DEFAULTS.msgShadow, msgSyncComposer: DEFAULTS.msgSyncComposer,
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
  document.addEventListener('click', (e) => { if (!settingsEl.hidden && !settingsEl.classList.contains('mcb-v2-embedded') && !root.classList.contains('mcb-v2-peek') && !root.contains(e.target) && !settingsEl.contains(e.target)) settingsEl.hidden = true; });
  $('#mcb-reset', root).addEventListener('click', async () => {
    await deleteLocalBgRecord();
    setLocalBgBlob(null);
    bgLoadError = '';
    Object.assign(cfg, DEFAULTS);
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
    el.timeline.checked = !cfg.timeline;
    el.timeline.dispatchEvent(new Event('change'));
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !settingsEl.hidden && !root.classList.contains('mcb-v2')) { settingsEl.hidden = true; return; }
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
    if (e.code === 'KeyM') {
      e.preventDefault();
      if (!settingsEl.hidden && $('.mcb-tab[data-tab="msg"]', root).classList.contains('mcb-tab-active')) settingsEl.hidden = true;
      else openSettings('msg');
    }
    if (e.code === 'KeyP') {
      e.preventDefault();
      if (!settingsEl.hidden && $('.mcb-tab[data-tab="phycat"]', root).classList.contains('mcb-tab-active')) settingsEl.hidden = true;
      else openSettings('phycat');
    }
  });
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('自定义消息框与毛玻璃 (Alt+M)', () => openSettings('msg'));
    GM_registerMenuCommand('自定义背景设置 (Alt+B)', () => openSettings('bg'));
    GM_registerMenuCommand('Phycat Markdown 风格 (Alt+P)', () => openSettings('phycat'));
    GM_registerMenuCommand('自定义字体设置 (Alt+F)', () => openSettings('font'));
    GM_registerMenuCommand('切换聊天宽度 (Alt+W)', cycleWidth);
    GM_registerMenuCommand('开关 Timeline (Alt+T)', toggleTimelineAction);
  }

  /* ---------------- hover 操作栏定位 ---------------- */
  const ACTION_LABEL = /react|reaction|reply|more|表情|回复|更多/i;
  // 操作栏容器只允许包裹按钮；出现任一消息内容节点即说明已越过操作栏。
  const ACTION_CONTENT_SEL = 'p, img, video, canvas, pre, table, blockquote, [data-message-role], [data-mcb-msg-surface], [data-mcb-native-bubble]';

  function clearActionBarMarkers(scope = document) {
    for (const el of $$('[data-mcb-actions]', scope)) el.removeAttribute('data-mcb-actions');
    for (const el of $$('[data-mcb-actions-mode]', scope)) el.removeAttribute('data-mcb-actions-mode');
    for (const el of $$('[data-mcb-actions-parent]', scope)) el.removeAttribute('data-mcb-actions-parent');
    for (const el of $$('[data-mcb-action-done]', scope)) el.removeAttribute('data-mcb-action-done');
  }

  function isPureActionWrapper(el, row) {
    if (!el || el === row) return false;
    if (el.matches(ACTION_CONTENT_SEL) || el.querySelector(ACTION_CONTENT_SEL)) return false;
    // 文本长度只作次要条件：结构上已无正文节点时，长文本同样说明这层是消息内容而非包装。
    if (cleanText(el).length >= 30) return false;
    // 几何兜底只对已布局元素生效，避免 happy-dom / display:none 下 rect 全 0 时误判。
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.width > 360 || r.height > 72)) return false;
    return true;
  }

  function markActionBars(targetRow = null) {
    if (!cfg.bubbles) { clearActionBarMarkers(); return; }
    // 历史版本会把短消息/纯图消息的整行误标为操作栏，全量扫描时先消毒并让对应行重算。
    if (!targetRow) {
      for (const el of $$('[data-mcb-actions]')) {
        if (!el.querySelector('p, img, video, pre, table, blockquote')) continue;
        el.removeAttribute('data-mcb-actions');
        el.removeAttribute('data-mcb-actions-mode');
        el.removeAttribute('data-mcb-actions-parent');
        el.closest('[data-message-item]')?.removeAttribute('data-mcb-action-done');
      }
    }
    const rows = targetRow ? [targetRow] : $$('#hatch-chat-scroll [data-message-item]');
    for (const row of rows) {
      if (!targetRow && row.dataset.mcbActionDone === '1') continue;
      const rowRect = row.getBoundingClientRect();
      const buttons = $$('button', row).filter((btn) => {
        if (btn.closest('[data-mcb-actions], [data-mcb-gen], [data-mcb-code-toolbar]')) return false;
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
        // 逐层向上收敛：一旦出现消息内容或到达行根节点就停止，最外层纯包装才是操作栏。
        while (cur && cur !== row) {
          if (!isPureActionWrapper(cur, row)) break;
          top = cur;
          cur = cur.parentElement;
        }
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
    safeRun('markActionBars', markActionBars);
    safeRun('markMessageSurfaces', markMessageSurfaces);
    safeRun('markLoadingBubbles', markLoadingBubbles);
    safeRun('markFloatingChatControls', markFloatingChatControls);
    safeRun('enhancePhycatContent', enhancePhycatContent);
    safeRun('featureRefresh', () => hooks.onRefresh?.(getChat));
  }
  const refreshDebounced = debounce(refresh, 750);
  const refreshFast = debounce(refresh, 240);
  const bgRescanDebounced = debounce(() => { if (cfg.bgMode !== 'off') safeRun('markBgContainers', markBgContainers); }, 280);
  // 流式输出期间只做轻量状态扫描，避免每个 token 都触发全量 refresh
  const uiScanDebounced = debounce(() => {
    safeRun('markLoadingBubbles', markLoadingBubbles);
    safeRun('markFloatingChatControls', markFloatingChatControls);
  }, 80);

  let lastHref = location.href;
  function checkRouteChange() {
    ensureMounted();
    if (location.href !== lastHref) {
      lastHref = location.href; refreshFast();
    } else if (cfg.bgMode !== 'off' && $$('[data-mcb-bg-clear="1"]').length === 0) {
      safeRun('markBgContainers', markBgContainers);
    }
  }

  new MutationObserver((mutations) => {
    checkRouteChange();
    let layoutChanged = false;
    const relevant = mutations.some((m) => {
      const t = m.target instanceof Element ? m.target : m.target.parentElement;
      if (!t || t.closest('#mcb-root, #mcb-bg-layer, #mcb-native-embed, [data-mcb-gen]')) return false;
      if ([...m.addedNodes, ...m.removedNodes].every((n) => n instanceof Element && n.dataset?.mcbGen === '1')) return false;
      if (t.closest('[role="log"]')) {
        // 忽略脚本自身注入的 Callout 标题与高亮标记，避免多余重扫
        if (m.addedNodes.length && [...m.addedNodes].every((n) =>
          n instanceof Element && (n.classList.contains('mcb-callout-title') || n.dataset?.mcbGen === '1' || n.dataset?.mcbCalloutSrc === '1' || n.dataset?.mcbMarkDelim === '1')
        )) return false;
        const mayHaveLoading = (m.addedNodes.length && [...m.addedNodes].some((n) =>
          n instanceof Element && (
            n.matches?.(LOADING_SEMANTIC_SEL) || n.matches?.('[data-message-item], [role="log"]')
            || n.querySelector?.(`${LOADING_SEMANTIC_SEL}, [data-message-item]`)
          )
        )) || !!t.closest('[role="status"], [aria-busy="true"], [data-typing], [data-loading]');
        if (mayHaveLoading) uiScanDebounced();
        return true;
      }
      if (cfg.bgMode !== 'off' && m.addedNodes.length && !t.closest('[data-message-item]')) {
        if ([...m.addedNodes].some((n) => n instanceof Element && n.tagName !== 'SCRIPT' && n.tagName !== 'STYLE')) {
          layoutChanged = true;
        }
      }
      return [...m.addedNodes].some((n) => n instanceof Element && (n.matches?.('[data-message-item], [role="log"]') || n.querySelector?.('[data-message-item]')));
    });
    if (relevant) refreshDebounced();
    else if (layoutChanged) bgRescanDebounced();
  }).observe(document.documentElement, { childList: true, subtree: true });

  new MutationObserver(() => safeRun('syncTheme', syncTheme)).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => safeRun('syncTheme', syncTheme));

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
  console.info(`[Muse 美化] v${APP_VERSION} 已启动`, location.href);
  }

  boot();
})();

  return {
    applyAppearance: () => runtimeApplyAppearance(),
    syncSettingsUI: () => runtimeSyncSettingsUI(),
  };
}
