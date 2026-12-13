import type {
  BgColorSwatch,
  BgPreset,
  CalloutMeta,
  FontPreset,
  PhycatTheme,
} from '../types/config';

export const PHYCAT_THEMES: readonly PhycatTheme[] = [
  {
    id: 'mint',
    label: '薄荷青',
    light: { primary: '#2bb3ba', secondary: '#2acd9e', bold: '#0f8a92', grad: 'linear-gradient(120deg, #3db8bf, #2acd9e, #3db8bf)' },
    dark: { primary: '#4dd9e0', secondary: '#50fa7b', bold: '#5ce1e6', grad: 'linear-gradient(120deg, #2bb3ba, #2acd9e, #4dd9e0)' },
  },
  {
    id: 'sakura',
    label: '樱花粉',
    light: { primary: '#ff7096', secondary: '#bd93f9', bold: '#e91e63', grad: 'linear-gradient(120deg, #ff7096, #bd93f9, #ff7096)' },
    dark: { primary: '#ff6b8b', secondary: '#bd93f9', bold: '#ff79c6', grad: 'linear-gradient(120deg, #ff5555, #bd93f9, #ff79c6)' },
  },
  {
    id: 'sky',
    label: '晴空蓝',
    light: { primary: '#3b82f6', secondary: '#06b6d4', bold: '#1d4ed8', grad: 'linear-gradient(120deg, #3b82f6, #06b6d4, #3b82f6)' },
    dark: { primary: '#60a5fa', secondary: '#38bdf8', bold: '#7dd3fc', grad: 'linear-gradient(120deg, #2563eb, #06b6d4, #60a5fa)' },
  },
  {
    id: 'forest',
    label: '森语绿',
    light: { primary: '#10b981', secondary: '#14b8a6', bold: '#047857', grad: 'linear-gradient(120deg, #10b981, #14b8a6, #10b981)' },
    dark: { primary: '#34d399', secondary: '#5eead4', bold: '#6ee7b7', grad: 'linear-gradient(120deg, #059669, #14b8a6, #34d399)' },
  },
  {
    id: 'prune',
    label: '紫梅韵',
    light: { primary: '#8b5cf6', secondary: '#ec4899', bold: '#6d28d9', grad: 'linear-gradient(120deg, #8b5cf6, #ec4899, #8b5cf6)' },
    dark: { primary: '#c084fc', secondary: '#f472b6', bold: '#d8b4fe', grad: 'linear-gradient(120deg, #7c3aed, #ec4899, #c084fc)' },
  },
  {
    id: 'amber',
    label: '暖橘秋',
    light: { primary: '#f59e0b', secondary: '#fb7185', bold: '#c25e00', grad: 'linear-gradient(120deg, #f59e0b, #fb7185, #f59e0b)' },
    dark: { primary: '#fbbf24', secondary: '#fb923c', bold: '#fcd34d', grad: 'linear-gradient(120deg, #d97706, #fb7185, #fbbf24)' },
  },
  {
    id: 'terracotta',
    label: '陶土橙',
    light: { primary: '#c15f3c', secondary: '#d97757', bold: '#9f4729', grad: 'linear-gradient(120deg, #c15f3c, #d97757, #c15f3c)' },
    dark: { primary: '#e08a6b', secondary: '#d97757', bold: '#f0ab91', grad: 'linear-gradient(120deg, #c15f3c, #d97757, #e08a6b)' },
  },
  {
    id: 'mono',
    label: '极简墨灰',
    light: { primary: '#18181b', secondary: '#52525b', bold: '#09090b', grad: 'linear-gradient(120deg, #18181b, #52525b, #18181b)' },
    dark: { primary: '#e4e4e7', secondary: '#a1a1aa', bold: '#fafafa', grad: 'linear-gradient(120deg, #d4d4d8, #71717a, #e4e4e7)' },
  },
];

export const CALLOUT_META: Record<string, CalloutMeta> = {
  note: { label: 'Note', icon: '📝', wm: '📝' },
  abstract: { label: 'Abstract', icon: '📋', wm: '📋' },
  info: { label: 'Info', icon: 'ℹ️', wm: 'ℹ️' },
  todo: { label: 'Todo', icon: '☑️', wm: '✅' },
  tip: { label: 'Tip', icon: '💡', wm: '💡' },
  important: { label: 'Important', icon: '📌', wm: '📌' },
  success: { label: 'Success', icon: '✅', wm: '🎉' },
  question: { label: 'Question', icon: '❓', wm: '❓' },
  warning: { label: 'Warning', icon: '⚠️', wm: '⚠️' },
  caution: { label: 'Caution', icon: '🔥', wm: '🔥' },
  failure: { label: 'Failure', icon: '❌', wm: '❌' },
  danger: { label: 'Danger', icon: '⚡', wm: '⚡' },
  bug: { label: 'Bug', icon: '🐛', wm: '🐛' },
  example: { label: 'Example', icon: '🧩', wm: '🧩' },
  quote: { label: 'Quote', icon: '💬', wm: '💬' },
};

export const CALLOUT_ALIAS: Record<string, string> = {
  summary: 'abstract',
  tldr: 'abstract',
  hint: 'tip',
  check: 'success',
  done: 'success',
  help: 'question',
  faq: 'question',
  attention: 'warning',
  fail: 'failure',
  missing: 'failure',
  error: 'danger',
  cite: 'quote',
};

export const BG_PRESETS: readonly BgPreset[] = [
  {
    id: 'aurora-mist',
    label: '极光晨雾',
    tone: 'light',
    css: 'radial-gradient(115% 88% at 10% 10%, #a5c9ff 0%, transparent 56%), radial-gradient(100% 82% at 90% 14%, #f9c6e8 0%, transparent 54%), radial-gradient(95% 88% at 52% 100%, #9ee7ff 0%, transparent 58%), linear-gradient(135deg, #e7eeff 0%, #f0e8ff 52%, #dff2ff 100%)',
  },
  {
    id: 'warm-paper',
    label: '暖纸护眼',
    tone: 'light',
    css: 'radial-gradient(110% 82% at 14% 14%, rgba(247,204,132,.62) 0%, transparent 60%), radial-gradient(92% 88% at 88% 86%, rgba(238,184,116,.44) 0%, transparent 58%), linear-gradient(155deg, #f6ead4 0%, #efe0c4 54%, #e7d4b3 100%)',
  },
  {
    id: 'celadon-breeze',
    label: '青瓷薄雾',
    tone: 'light',
    css: 'radial-gradient(102% 82% at 12% 14%, #95eccd 0%, transparent 56%), radial-gradient(98% 82% at 88% 82%, #9be9e2 0%, transparent 56%), radial-gradient(85% 75% at 72% 16%, #b8dcff 0%, transparent 52%), linear-gradient(145deg, #d7f3e8 0%, #ddf1ee 50%, #dbe9fa 100%)',
  },
  {
    id: 'sunset-silk',
    label: '晚霞微光',
    tone: 'light',
    css: 'radial-gradient(98% 85% at 14% 16%, #ffc196 0%, transparent 56%), radial-gradient(96% 85% at 86% 18%, #d7b8ff 0%, transparent 56%), radial-gradient(102% 82% at 54% 96%, #ffb8c9 0%, transparent 60%), linear-gradient(140deg, #ffe7d1 0%, #ffdfec 50%, #eae0ff 100%)',
  },
  {
    id: 'deep-ocean',
    label: '静谧深海',
    tone: 'dark',
    css: 'radial-gradient(108% 88% at 14% 14%, rgba(56,130,246,.42) 0%, transparent 58%), radial-gradient(96% 82% at 86% 82%, rgba(14,165,233,.34) 0%, transparent 56%), linear-gradient(145deg, #071022 0%, #0f1f3d 52%, #0a162e 100%)',
  },
  {
    id: 'midnight-nebula',
    label: '极夜星云',
    tone: 'dark',
    css: 'radial-gradient(104% 86% at 16% 16%, rgba(139,92,246,.42) 0%, transparent 56%), radial-gradient(96% 84% at 86% 78%, rgba(59,130,246,.32) 0%, transparent 56%), radial-gradient(80% 70% at 62% 20%, rgba(236,72,153,.22) 0%, transparent 54%), linear-gradient(150deg, #0b091b 0%, #171333 52%, #0e1428 100%)',
  },
  {
    id: 'forest-ink',
    label: '森林墨绿',
    tone: 'dark',
    css: 'radial-gradient(102% 82% at 18% 16%, rgba(16,185,129,.36) 0%, transparent 56%), radial-gradient(92% 85% at 84% 85%, rgba(20,184,166,.28) 0%, transparent 55%), linear-gradient(150deg, #061411 0%, #0d2520 52%, #091818 100%)',
  },
  {
    id: 'obsidian-glow',
    label: '曜石流光',
    tone: 'dark',
    css: 'radial-gradient(94% 72% at 50% 0%, rgba(148,163,184,.26) 0%, transparent 60%), radial-gradient(84% 76% at 85% 95%, rgba(99,102,241,.28) 0%, transparent 56%), linear-gradient(160deg, #0b0d14 0%, #161926 55%, #10121c 100%)',
  },
];

export const BG_COLOR_SWATCHES: readonly BgColorSwatch[] = [
  { hex: '#f6f3ec', label: '暖纸米' },
  { hex: '#edf4ec', label: '豆沙绿' },
  { hex: '#eef3fa', label: '云雾蓝' },
  { hex: '#f4f0fa', label: '淡紫纱' },
  { hex: '#0f172a', label: '深夜蓝' },
  { hex: '#14161a', label: '静谧炭' },
  { hex: '#101f1b', label: '墨林绿' },
  { hex: '#1a1523', label: '暮色紫' },
];

export const FONT_PRESETS: readonly FontPreset[] = [
  { id: 'default', label: '网站默认（不覆盖）', family: '', url: '' },
  {
    id: 'lxgw-wenkai',
    label: '霞鹜文楷（清雅阅读）',
    family: '"LXGW WenKai", "LXGW WenKai GB", "LXGW WenKai Screen", "Kaiti SC", serif',
    url: 'https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.7.0/style.css',
  },
  {
    id: 'noto-sans',
    label: '思源黑体（现代清晰）',
    family: '"Source Han Sans SC", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif',
    url: 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;600;700&display=swap',
  },
  {
    id: 'noto-serif',
    label: '思源宋体（书卷长文）',
    family: '"Source Han Serif SC", "Noto Serif SC", "Songti SC", serif',
    url: 'https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400;500;600;700&display=swap',
    },
  {
    id: 'pingfang',
    label: '苹方 / 系统无衬线',
    family: '"PingFang SC", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    url: '',
  },
  {
    id: 'harmony',
    label: 'HarmonyOS Sans（本地）',
    family: '"HarmonyOS Sans SC", "HarmonyOS Sans", "PingFang SC", sans-serif',
    url: '',
  },
  {
    id: 'misans',
    label: 'MiSans（本地）',
    family: '"MiSans", "PingFang SC", sans-serif',
    url: '',
  },
  {
    id: 'sarasa',
    label: '更纱黑体（本地）',
    family: '"Sarasa Gothic SC", "Sarasa UI SC", "PingFang SC", sans-serif',
    url: '',
  },
  {
    id: 'yahei',
    label: '微软雅黑（本地）',
    family: '"Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
    url: '',
  },
  { id: 'custom', label: '自定义字体名…', family: '', url: '' },
];

export const MONO_PRESETS: readonly FontPreset[] = [
  { id: 'default', label: '网站默认（不覆盖）', family: '', url: '' },
  {
    id: 'jetbrains',
    label: 'JetBrains Mono',
    family: '"JetBrains Mono", "PingFang SC", monospace',
    url: 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&display=swap',
  },
  {
    id: 'fira',
    label: 'Fira Code',
    family: '"Fira Code", "PingFang SC", monospace',
    url: 'https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500;600&display=swap',
  },
  {
    id: 'maple',
    label: 'Maple Mono（本地）',
    family: '"Maple Mono NF CN", "Maple Mono CN", "Maple Mono", monospace',
    url: '',
  },
  {
    id: 'cascadia',
    label: 'Cascadia Code（本地）',
    family: '"Cascadia Code", "Cascadia Mono", Consolas, monospace',
    url: '',
  },
  {
    id: 'sfmono',
    label: 'SF Mono / Menlo（本地）',
    family: '"SF Mono", Menlo, Monaco, Consolas, monospace',
    url: '',
  },
  { id: 'custom', label: '自定义代码字体…', family: '', url: '' },
];

export const GENERIC_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  '-apple-system',
  'blinkmacsystemfont',
  'emoji',
  'math',
  'fangsong',
]);
