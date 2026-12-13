import type { BgColorSwatch, BgPreset, CalloutMeta, FontPreset, PhycatTheme, PhycatThemeId } from '../types/config';

const phy = (id: PhycatThemeId, label: string, l: [string, string, string, string?], d: [string, string, string, string]): PhycatTheme => ({
  id, label,
  light: { primary: l[0], secondary: l[1], bold: l[2], grad: `linear-gradient(120deg,${l[3] ?? l[0]},${l[1]},${l[3] ?? l[0]})` },
  dark:  { primary: d[0], secondary: d[1], bold: d[2], grad: `linear-gradient(120deg,${d[3]},${d[1]},${d[0]})` },
});

export const PHYCAT_THEMES: readonly PhycatTheme[] = [
  phy('mint', '薄荷青', ['#2bb3ba', '#2acd9e', '#0f8a92', '#3db8bf'], ['#4dd9e0', '#50fa7b', '#5ce1e6', '#2bb3ba']),
  phy('sakura', '樱花粉', ['#ff7096', '#bd93f9', '#e91e63'], ['#ff6b8b', '#bd93f9', '#ff79c6', '#ff5555']),
  phy('sky', '晴空蓝', ['#3b82f6', '#06b6d4', '#1d4ed8'], ['#60a5fa', '#38bdf8', '#7dd3fc', '#2563eb']),
  phy('forest', '森语绿', ['#10b981', '#14b8a6', '#047857'], ['#34d399', '#5eead4', '#6ee7b7', '#059669']),
  phy('prune', '紫梅韵', ['#8b5cf6', '#ec4899', '#6d28d9'], ['#c084fc', '#f472b6', '#d8b4fe', '#7c3aed']),
  phy('amber', '暖橘秋', ['#f59e0b', '#fb7185', '#c25e00'], ['#fbbf24', '#fb923c', '#fcd34d', '#d97706']),
  phy('terracotta', '陶土橙', ['#c15f3c', '#d97757', '#9f4729'], ['#e08a6b', '#d97757', '#f0ab91', '#c15f3c']),
  phy('mono', '极简墨灰', ['#18181b', '#52525b', '#09090b'], ['#e4e4e7', '#a1a1aa', '#fafafa', '#d4d4d8']),
];

const CO_ROWS: readonly [string, string, string, string, string, string][] = [
  ['note', 'Note', '📝', '📝', '#6c5ce7', '#bd93f9'], ['abstract', 'Abstract', '📋', '📋', '#00a8a8', '#81ecec'],
  ['info', 'Info', 'ℹ️', 'ℹ️', '#0984e3', '#74c0fc'], ['todo', 'Todo', '☑️', '✅', '#0984e3', '#50fa7b'],
  ['tip', 'Tip', '💡', '💡', '#00b894', '#55efc4'], ['important', 'Important', '📌', '📌', '#e84393', '#ff79c6'],
  ['success', 'Success', '✅', '🎉', '#00a87e', '#50fa7b'], ['question', 'Question', '❓', '❓', '#d9820b', '#f1fa8c'],
  ['warning', 'Warning', '⚠️', '⚠️', '#e17055', '#ffb86c'], ['caution', 'Caution', '🔥', '🔥', '#d63031', '#ff6b6b'],
  ['failure', 'Failure', '❌', '❌', '#c0392b', '#ff6b6b'], ['danger', 'Danger', '⚡', '⚡', '#d63031', '#ff5555'],
  ['bug', 'Bug', '🐛', '🐛', '#d63031', '#ff5555'], ['example', 'Example', '🧩', '🧩', '#6c5ce7', '#bd93f9'],
  ['quote', 'Quote', '💬', '💬', '#636e72', '#b2bec3'],
];
export const CALLOUT_META: Record<string, CalloutMeta> = Object.fromEntries(
  CO_ROWS.map(([k, label, icon, wm, light, dark]) => [k, { label, icon, wm, light, dark }]),
);
export const CALLOUT_ALIAS: Record<string, string> = {
  summary: 'abstract', tldr: 'abstract', hint: 'tip', check: 'success', done: 'success',
  help: 'question', faq: 'question', attention: 'warning', fail: 'failure', missing: 'failure', error: 'danger', cite: 'quote',
};

export const BG_PRESETS: readonly BgPreset[] = [
  { id: 'aurora-mist', label: '极光晨雾', tone: 'light', baseRgb: [232, 238, 255], accent: '#6366f1',
    css: 'radial-gradient(115% 88% at 10% 10%,#a5c9ff 0%,transparent 56%),radial-gradient(100% 82% at 90% 14%,#f9c6e8 0%,transparent 54%),radial-gradient(95% 88% at 52% 100%,#9ee7ff 0%,transparent 58%),linear-gradient(135deg,#e7eeff 0%,#f0e8ff 52%,#dff2ff 100%)' },
  { id: 'warm-paper', label: '暖纸护眼', tone: 'light', baseRgb: [241, 226, 200], accent: '#d97706',
    css: 'radial-gradient(110% 82% at 14% 14%,rgba(247,204,132,.62) 0%,transparent 60%),radial-gradient(92% 88% at 88% 86%,rgba(238,184,116,.44) 0%,transparent 58%),linear-gradient(155deg,#f6ead4 0%,#efe0c4 54%,#e7d4b3 100%)' },
  { id: 'celadon-breeze', label: '青瓷薄雾', tone: 'light', baseRgb: [219, 241, 236], accent: '#0d9488',
    css: 'radial-gradient(102% 82% at 12% 14%,#95eccd 0%,transparent 56%),radial-gradient(98% 82% at 88% 82%,#9be9e2 0%,transparent 56%),radial-gradient(85% 75% at 72% 16%,#b8dcff 0%,transparent 52%),linear-gradient(145deg,#d7f3e8 0%,#ddf1ee 50%,#dbe9fa 100%)' },
  { id: 'sunset-silk', label: '晚霞微光', tone: 'light', baseRgb: [252, 224, 232], accent: '#ec4899',
    css: 'radial-gradient(98% 85% at 14% 16%,#ffc196 0%,transparent 56%),radial-gradient(96% 85% at 86% 18%,#d7b8ff 0%,transparent 56%),radial-gradient(102% 82% at 54% 96%,#ffb8c9 0%,transparent 60%),linear-gradient(140deg,#ffe7d1 0%,#ffdfec 50%,#eae0ff 100%)' },
  { id: 'deep-ocean', label: '静谧深海', tone: 'dark', baseRgb: [15, 31, 61], accent: '#38bdf8',
    css: 'radial-gradient(108% 88% at 14% 14%,rgba(56,130,246,.42) 0%,transparent 58%),radial-gradient(96% 82% at 86% 82%,rgba(14,165,233,.34) 0%,transparent 56%),linear-gradient(145deg,#071022 0%,#0f1f3d 52%,#0a162e 100%)' },
  { id: 'midnight-nebula', label: '极夜星云', tone: 'dark', baseRgb: [23, 19, 51], accent: '#a78bfa',
    css: 'radial-gradient(104% 86% at 16% 16%,rgba(139,92,246,.42) 0%,transparent 56%),radial-gradient(96% 84% at 86% 78%,rgba(59,130,246,.32) 0%,transparent 56%),radial-gradient(80% 70% at 62% 20%,rgba(236,72,153,.22) 0%,transparent 54%),linear-gradient(150deg,#0b091b 0%,#171333 52%,#0e1428 100%)' },
  { id: 'forest-ink', label: '森林墨绿', tone: 'dark', baseRgb: [13, 37, 32], accent: '#34d399',
    css: 'radial-gradient(102% 82% at 18% 16%,rgba(16,185,129,.36) 0%,transparent 56%),radial-gradient(92% 85% at 84% 85%,rgba(20,184,166,.28) 0%,transparent 55%),linear-gradient(150deg,#061411 0%,#0d2520 52%,#091818 100%)' },
  { id: 'obsidian-glow', label: '曜石流光', tone: 'dark', baseRgb: [22, 25, 38], accent: '#818cf8',
    css: 'radial-gradient(94% 72% at 50% 0%,rgba(148,163,184,.26) 0%,transparent 60%),radial-gradient(84% 76% at 85% 95%,rgba(99,102,241,.28) 0%,transparent 56%),linear-gradient(160deg,#0b0d14 0%,#161926 55%,#10121c 100%)' },
];

const sw = (rows: readonly [string, string][]): readonly BgColorSwatch[] => rows.map(([hex, label]) => ({ hex, label }));
export const BG_COLOR_SWATCHES = sw([['#f6f3ec', '暖纸米'], ['#edf4ec', '豆沙绿'], ['#eef3fa', '云雾蓝'], ['#f4f0fa', '淡紫纱'], ['#0f172a', '深夜蓝'], ['#14161a', '静谧炭'], ['#101f1b', '墨林绿'], ['#1a1523', '暮色紫']]);
export const MSG_AI_SWATCHES = sw([['#ffffff', '霜雪白'], ['#fbf7ef', '暖米纸'], ['#f0f6ff', '冰川蓝'], ['#eefaf5', '薄荷雾'], ['#f7f1ff', '星云紫'], ['#141824', '深空灰'], ['#0f1c2e', '午夜蓝'], ['#12211d', '松墨绿']]);
export const MSG_USER_SWATCHES = sw([['#4d6bfe', '晴空靛'], ['#0ea5e9', '海风蓝'], ['#10b981', '青翠绿'], ['#8b5cf6', '紫罗兰'], ['#ec4899', '樱桃粉'], ['#f59e0b', '暖琥珀'], ['#334155', '石墨青'], ['#1e293b', '曜石黑']]);

const fp = (rows: readonly [string, string, string?, string?][]): readonly FontPreset[] => rows.map(([id, label, family = '', url = '']) => ({ id, label, family, url }));
const GF = 'https://fonts.googleapis.com/css2?family=';
export const FONT_PRESETS = fp([
  ['default', '网站默认（不覆盖）'],
  ['lxgw-wenkai', '霞鹜文楷（清雅阅读）', '"LXGW WenKai","LXGW WenKai GB","LXGW WenKai Screen","Kaiti SC",serif', 'https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.7.0/style.css'],
  ['noto-sans', '思源黑体（现代清晰）', '"Source Han Sans SC","Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif', `${GF}Noto+Sans+SC:wght@400;500;600;700&display=swap`],
  ['noto-serif', '思源宋体（书卷长文）', '"Source Han Serif SC","Noto Serif SC","Songti SC",serif', `${GF}Noto+Serif+SC:wght@400;500;600;700&display=swap`],
  ['pingfang', '苹方 / 系统无衬线', '"PingFang SC",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'],
  ['harmony', 'HarmonyOS Sans（本地）', '"HarmonyOS Sans SC","HarmonyOS Sans","PingFang SC",sans-serif'],
  ['misans', 'MiSans（本地）', '"MiSans","PingFang SC",sans-serif'],
  ['sarasa', '更纱黑体（本地）', '"Sarasa Gothic SC","Sarasa UI SC","PingFang SC",sans-serif'],
  ['yahei', '微软雅黑（本地）', '"Microsoft YaHei UI","Microsoft YaHei",sans-serif'],
  ['custom', '自定义字体名…'],
]);
export const MONO_PRESETS = fp([
  ['default', '网站默认（不覆盖）'],
  ['jetbrains', 'JetBrains Mono', '"JetBrains Mono","PingFang SC",monospace', `${GF}JetBrains+Mono:wght@400;500;600&display=swap`],
  ['fira', 'Fira Code', '"Fira Code","PingFang SC",monospace', `${GF}Fira+Code:wght@400;500;600&display=swap`],
  ['maple', 'Maple Mono（本地）', '"Maple Mono NF CN","Maple Mono CN","Maple Mono",monospace'],
  ['cascadia', 'Cascadia Code（本地）', '"Cascadia Code","Cascadia Mono",Consolas,monospace'],
  ['sfmono', 'SF Mono / Menlo（本地）', '"SF Mono",Menlo,Monaco,Consolas,monospace'],
  ['custom', '自定义代码字体…'],
]);

export const GENERIC_FAMILIES = new Set([
  'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', '-apple-system', 'blinkmacsystemfont', 'emoji', 'math', 'fangsong',
]);
