import type { BgColorSwatch, BgPreset, CalloutMeta, FontPreset, PhycatFullPalette, PhycatTheme, PhycatThemeId } from '../types/config';

// Each Callout row owns its icon and the light colors in coFields order, followed by dark and Everforest accents.
export const coFields = ['background','hover-background','border','title-color','watermark-color'] as const;
const CO_ROWS = [
  'note 📝 📝 #306bd61a #6c5ce726 #bd93f94d #6c5ce7 #6c5ce7 #bd93f9 #d699b6',
  'abstract 📋 📋 #81ecec33 #81ecec4d #81ecec4d #00cec9 #00cec9 #81ecec #7fbbb3',
  'info ℹ️ ℹ️ #74c0fc1a #74c0fc33 #74c0fc4d #74c0fc #6c5ce7 #74c0fc #7fbbb3',
  'todo ☑️ ✅ #50fa7b1a #50fa7b33 #50fa7b4d #50fa7b #6c5ce7 #50fa7b #a7c080',
  'tip 💡 💡 #00b8941a #00b89426 #8be9fd4d #00b894 #00b894 #8be9fd #7fbbb3',
  'important 📌 📌 #ff76751f #ff76752e #ff55554d #ff7675 #ff7675 #ff5555 #e67e80',
  'success ✅ 🎉 #55efc426 #55efc440 #55efc44d #00b894 #00b894 #55efc4 #83c092',
  'question ❓ ❓ #fdcb6e26 #fdcb6e40 #f1fa8c4d #f39c12 #f39c12 #f1fa8c #dbbc7f',
  'warning ⚠️ ⚠️ #fdcb6e26 #fdcb6e33 #ffb86c4d #e17055 #e17055 #ffb86c #dbbc7f',
  'caution 🔥 🔥 #d6303114 #d630311f #d630314d #d63031 #d63031 #d63031 #e67e80',
  'failure ❌ ❌ #2d34360d #2d34361a #b339394d #c0392b #c0392b #fab1a0 #e69875',
  'danger ⚡ ⚡ #d6303126 #d6303133 #ff555566 #d63031 #d63031 #ff5555 #e67e80',
  'bug 🐛 🐛 #ff55551a #ff555533 #ff555566 #ff5555 #d63031 #ff5555 #e67e80',
  'example 🧩 🧩 #a29bfe26 #a29bfe40 #ff79c64d #6c5ce7 #6c5ce7 #ff79c6 #d699b6',
  'quote 💬 💬 #b2bec326 #b2bec340 #dfe6e933 #636e72 #636e72 #dfe6e9 #9da9a0',
];
export const CALLOUT_META: Record<string, CalloutMeta> = Object.fromEntries(CO_ROWS.map(row => {
  const [k, icon, wm, ...colors] = row.split(' ');
  return [k, { icon, wm, colors }];
}));
export const CALLOUT_ALIAS: Record<string, string> = {
  summary: 'abstract', tldr: 'abstract', hint: 'tip', check: 'success', done: 'success',
  help: 'question', faq: 'question', attention: 'warning', fail: 'failure', missing: 'failure', error: 'danger', cite: 'quote',
};

// Phycat v0.3.10 presets (sumruler/obsidian-theme-phycat). Keep native names for Style Settings and CSS.
const fields = 'primary secondary bold bg-color text-color text-color-secondary border-color phycat-h2-gradient-start phycat-h2-gradient-middle phycat-h2-gradient-end phycat-h2-color code-block-bg code-block-header-bg code-normal code-keyword code-function code-string code-comment code-property code-value code-punctuation code-tag code-operator code-important'.split(' ');
export const colors = (keys: string[], row: string) => Object.fromEntries(row.split(' ').map((v, i) => [keys[i], v]));
const callouts = (tone: number) => Object.fromEntries(Object.entries(CALLOUT_META).flatMap(([kind, { colors }]) => {
  const c = colors[tone], values = tone ? [c+'1a', c+'33', c+'4d', c, c] : colors;
  return coFields.map((k, i) => [`phycat-callout-${kind}-${k}`, values[i]]);
}));
const lightCo = callouts(0), darkCo = callouts(5), forestCo = callouts(6);
export const phycatGradient = (p: PhycatFullPalette) => `linear-gradient(120deg,${p['phycat-h2-gradient-start']},${p['phycat-h2-gradient-middle']},${p['phycat-h2-gradient-end']})`;
function palette(row: string, dark = false, forest = false): PhycatFullPalette {
  const p = colors(fields, row), ink = forest ? '#d3c6aa' : '#ffffff', h = dark ? ink : '#000000';
  const shade = dark ? ink : h, key = forest ? '#1e2326' : '#222', accent = dark ? ink : p.primary;
  const full = { ...p, ...(forest ? forestCo : dark ? darkCo : lightCo), h1:h, h2:h, h3:h, h4:h, h5:h, h6:h,
    'h1-underline-color': p.primary, 'h2-shadow-color': dark ? '#0000' : p.primary+'26', 'h2-shadow-hover': dark ? '#0000' : p.primary+'59',
    'hover-background-color': p.primary, 'phycat-highlight-hover-color': ink, 'background-modifier-hover': shade+'0d',
    'checkmark-color': forest ? p['bg-color'] : ink, 'checkbox-bg-unchecked': accent+(dark?'0d':'1a'), 'checkbox-border-unchecked': accent+(dark?'4d':'80'), 'phycat-task-color-2': forest ? '#859289' : '#888',
    'table-bg': ink+(dark?'05':'66'), 'table-border-inner': shade+(dark?'0d':'0f'), 'table-row-hover-bg': shade+'08', 'table-cell-hover-text': accent,
    'phycat-keyboard-background': forest ? '#2e383c' : dark ? '#333' : ink, 'phycat-keyboard-border': forest ? '#414b50' : '#444',
    'phycat-keyboard-border-top': forest ? '#859289' : '#555', 'phycat-keyboard-border-bottom': key, 'phycat-keyboard-box-shadow': key, 'phycat-keyboard-hover-box-shadow': key,
  } as PhycatFullPalette;
  full.grad = phycatGradient(full);
  return full;
}
const sakura = palette('#ff7096 #bd93f9 #e91e63 #fff7fa #1c1719 #3f3a3b #ff709666 #ffb7cd #ff7096 #ffb7cd #000000 #fff4f8 #ff709614 #546e7a #d81b60 #8e24aa #2e7d32 #666d71 #00897b #f57c00 #78909c #d81b60 #8e24aa #d81b60');
const vampire = palette('#ff5555 #bd93f9 #ff5555 #282a36 #f8f8f2 #d0d0d0 #44475a #ff5555 #ff5555 #ff5555 #fff #282a36 #00000000 #f8f8f2 #ff79c6 #50fa7b #f1fa8c #919dbf #66d9ef #bd93f9 #f8f8f2 #ff79c6 #ff79c6 #ff79c6', true);
const abyss = palette('#00b7c0 #2e8bd6 #00b7c0 #0f111a #d6deeb #7e8c9f #1f2233 #00b7c0 #00b7c0 #00b7c0 #fff #0f111a #00000000 #d6deeb #c792ea #82aaff #ecc48d #788989 #80cbc4 #f78c6c #d6deeb #ff5370 #89ddff #c792ea', true);
const everforest = palette('#a7c080 #7fbbb3 #a7c080 #272e33 #d3c6aa #9da9a0 #414b50 #a7c080 #83c092 #7fbbb3 #d3c6aa #272e33 #2e383c #d3c6aa #e67e80 #a7c080 #a7c080 #95a198 #7fbbb3 #d699b6 #d3c6aa #e69875 #e69875 #dbbc7f', true, true);
const radiation = palette('#4cd964 #ffc107 #4cd964 #1b1d1b #e6e6e6 #99a699 #333933 #4cd964 #4cd964 #4cd964 #fff #1b1d1b #00000000 #e6e6e6 #ffcb6b #4cd964 #c3e88d #7e929b #4cd964 #f78c6c #e6e6e6 #ff5370 #89ddff #ffcb6b', true);
const golden = palette('#f59e0b #b45309 #b45309 #fffbeb #78350f #92400e #f59e0b40 #fcd34d #f59e0b #fcd34d #000000 #fff7ed #f59e0b0f #5d4037 #d84315 #f57f17 #689f38 #7d6963 #00bfbc #e65100 #8d6e63 #d84315 #f57f17 #d84315');
const cherry = palette('#aa1141 #810000 #9a0036 #fffbfb #333333 #870e0e #aa114140 #b41919 #ea68b6 #b41919 #000000 #b16c6c05 #aa11410f #4a0d18 #c2185b #d32f2f #2e7d32 #81655b #00bfbc #e65100 #870e0e #c2185b #d32f2f #c2185b');
const prussian = palette('#1d4e89 #003153 #003153 #f0f6fa #003153 #1d4e89 #1d4e8940 #6ba3cc #1d4e89 #6ba3cc #ffffff #ebf5fa #1d4e890f #37474f #0277bd #006064 #2e7d32 #5d6a71 #00bfbc #e65100 #455a64 #0277bd #006064 #0277bd');
const mauve = palette('#a06eb4 #6a3f7a #6a3f7a #fafafc #4a235a #6a3f7a #a06eb440 #d8b4e2 #a06eb4 #d8b4e2 #000000 #f2eff9 #a06eb40f #4a148c #ba68c8 #7b1fa2 #2e7d32 #626887 #00bfbc #f57c00 #6a1b9a #ba68c8 #7b1fa2 #ba68c8');
const mint = palette('#3db8bf #2acd9e #089ba3 #f4fdff #263238 #546e7a #3db8bf40 #80f7c4 #3db8d3 #80f7c4 #000000 #f0fcff #3db8bf0f #37474f #0097a7 #0277bd #00695c #626f77 #00695c #f57f17 #546e7a #0097a7 #0277bd #0097a7');
const forest = palette('#11aa63 #14ae9c #008145 #f2f9f5 #000000 #5c7066 #11aa6366 #43bd84 #68eaad #43bd84 #000000 #f9fffb #11aa630f #383a42 #a626a4 #4078f2 #50a14f #696b6e #4078f2 #986801 #383a42 #e45649 #0184bc #a626a4');
const sky = palette('#3498db #5296d5 #1a5276 #f4faff #080d12 #0a1112 #3498db66 #85c1e9 #3498db #85c1e9 #000000 #ebf5fb #3498db0f #24292e #d73a49 #6f42c1 #032f62 #646c76 #005cc5 #005cc5 #24292e #22863a #d73a49 #d73a49');
// Legacy accents retain the original two-tone gradients; fill missing syntax and semantic colors by tone.
const tint = (base: PhycatFullPalette, primary: string, secondary: string, bold: string, start = primary) => ({
  ...base, primary, secondary, bold, 'h1-underline-color': primary, 'hover-background-color': primary,
  'phycat-h2-gradient-start': start, 'phycat-h2-gradient-middle': secondary, 'phycat-h2-gradient-end': primary,
  grad: `linear-gradient(120deg,${start},${secondary},${primary})`,
});
const phy = (id: PhycatThemeId, label: string, light: PhycatFullPalette, dark: PhycatFullPalette): PhycatTheme => ({ id, label, light, dark });
export const PHYCAT_THEMES: readonly PhycatTheme[] = [
  phy('mint', '薄荷青', mint, tint(vampire, '#4dd9e0', '#50fa7b', '#5ce1e6', '#2bb3ba')),
  phy('sakura', '樱花粉', sakura, tint(vampire, '#ff6b8b', '#bd93f9', '#ff79c6', '#ff5555')),
  phy('sky', '晴空蓝', sky, tint(vampire, '#60a5fa', '#38bdf8', '#7dd3fc', '#2563eb')),
  phy('forest', '森语绿', forest, tint(vampire, '#34d399', '#5eead4', '#6ee7b7', '#059669')),
  phy('prune', '紫梅韵', tint(sakura, '#8b5cf6', '#ec4899', '#6d28d9'), tint(vampire, '#c084fc', '#f472b6', '#d8b4fe', '#7c3aed')),
  phy('amber', '暖橘秋', tint(sakura, '#f59e0b', '#fb7185', '#c25e00'), tint(vampire, '#fbbf24', '#fb923c', '#fcd34d', '#d97706')),
  phy('terracotta', '陶土橙', tint(sakura, '#c15f3c', '#d97757', '#9f4729'), tint(vampire, '#e08a6b', '#d97757', '#f0ab91', '#c15f3c')),
  phy('mono', '极简墨灰', tint(sakura, '#18181b', '#52525b', '#09090b'), tint(vampire, '#e4e4e7', '#a1a1aa', '#fafafa', '#d4d4d8')),
  phy('vampire', '吸血鬼', sakura, vampire), phy('abyss', '深渊', sky, abyss),
  phy('radiation', '辐射', golden, radiation), phy('everforest', '常青森林', forest, everforest),
  phy('golden', '午后黄昏', golden, vampire), phy('cherry', '樱桃红', cherry, vampire),
  phy('prussian', '普鲁士蓝', prussian, abyss), phy('mauve', '锦葵紫', mauve, vampire),
];

const glow = (w: number, h: number, x: number, y: number, color: string, end: number) =>
  `radial-gradient(${w}% ${h}% at ${x}% ${y}%,${color} 0%,transparent ${end}%)`;
const canvas = (id: string, label: string, tone: BgPreset['tone'], baseRgb: BgPreset['baseRgb'], accent: string, gradient: string, ...layers: string[]): BgPreset =>
  ({ id, label, tone, baseRgb, accent, css: [...layers, gradient].join(',') });
export const BG_PRESETS: readonly BgPreset[] = [
  canvas('aurora-mist', '极光晨雾', 'light', [232, 238, 255], '#6366f1', 'linear-gradient(135deg,#e7eeff 0%,#f0e8ff 52%,#dff2ff 100%)',
    glow(115, 88, 10, 10, '#a5c9ff', 56), glow(100, 82, 90, 14, '#f9c6e8', 54), glow(95, 88, 52, 100, '#9ee7ff', 58)),
  canvas('warm-paper', '暖纸护眼', 'light', [241, 226, 200], '#d97706', 'linear-gradient(155deg,#f6ead4 0%,#efe0c4 54%,#e7d4b3 100%)',
    glow(110, 82, 14, 14, 'rgba(247,204,132,.62)', 60), glow(92, 88, 88, 86, 'rgba(238,184,116,.44)', 58)),
  canvas('celadon-breeze', '青瓷薄雾', 'light', [219, 241, 236], '#0d9488', 'linear-gradient(145deg,#d7f3e8 0%,#ddf1ee 50%,#dbe9fa 100%)',
    glow(102, 82, 12, 14, '#95eccd', 56), glow(98, 82, 88, 82, '#9be9e2', 56), glow(85, 75, 72, 16, '#b8dcff', 52)),
  canvas('sunset-silk', '晚霞微光', 'light', [252, 224, 232], '#ec4899', 'linear-gradient(140deg,#ffe7d1 0%,#ffdfec 50%,#eae0ff 100%)',
    glow(98, 85, 14, 16, '#ffc196', 56), glow(96, 85, 86, 18, '#d7b8ff', 56), glow(102, 82, 54, 96, '#ffb8c9', 60)),
  canvas('deep-ocean', '静谧深海', 'dark', [15, 31, 61], '#38bdf8', 'linear-gradient(145deg,#071022 0%,#0f1f3d 52%,#0a162e 100%)',
    glow(108, 88, 14, 14, 'rgba(56,130,246,.42)', 58), glow(96, 82, 86, 82, 'rgba(14,165,233,.34)', 56)),
  canvas('midnight-nebula', '极夜星云', 'dark', [23, 19, 51], '#a78bfa', 'linear-gradient(150deg,#0b091b 0%,#171333 52%,#0e1428 100%)',
    glow(104, 86, 16, 16, 'rgba(139,92,246,.42)', 56), glow(96, 84, 86, 78, 'rgba(59,130,246,.32)', 56), glow(80, 70, 62, 20, 'rgba(236,72,153,.22)', 54)),
  canvas('forest-ink', '森林墨绿', 'dark', [13, 37, 32], '#34d399', 'linear-gradient(150deg,#061411 0%,#0d2520 52%,#091818 100%)',
    glow(102, 82, 18, 16, 'rgba(16,185,129,.36)', 56), glow(92, 85, 84, 85, 'rgba(20,184,166,.28)', 55)),
  canvas('obsidian-glow', '曜石流光', 'dark', [22, 25, 38], '#818cf8', 'linear-gradient(160deg,#0b0d14 0%,#161926 55%,#10121c 100%)',
    glow(94, 72, 50, 0, 'rgba(148,163,184,.26)', 60), glow(84, 76, 85, 95, 'rgba(99,102,241,.28)', 56)),
];

const sw = (row: string): readonly BgColorSwatch[] => row.split(' ').map(s => ({ hex: s.slice(0,7), label: s.slice(7) }));
export const BG_COLOR_SWATCHES = sw('#f6f3ec暖纸米 #edf4ec豆沙绿 #eef3fa云雾蓝 #f4f0fa淡紫纱 #0f172a深夜蓝 #14161a静谧炭 #101f1b墨林绿 #1a1523暮色紫');
export const MSG_AI_SWATCHES = sw('#ffffff霜雪白 #fbf7ef暖米纸 #f0f6ff冰川蓝 #eefaf5薄荷雾 #f7f1ff星云紫 #141824深空灰 #0f1c2e午夜蓝 #12211d松墨绿');
export const MSG_USER_SWATCHES = sw('#4d6bfe晴空靛 #0ea5e9海风蓝 #10b981青翠绿 #8b5cf6紫罗兰 #ec4899樱桃粉 #f59e0b暖琥珀 #334155石墨青 #1e293b曜石黑');

const fp = (id: string, label: string, family = '', url = ''): FontPreset => ({ id, label, family, url });
/** 在线字体统一走 jsDelivr（国内可达）；一个预设可含多份样式表（按字重拆分），运行时逐个挂载。 */
const JD = 'https://cdn.jsdelivr.net/npm/';
const web = (pkg: string, ...files: string[]) => files.map((f) => `${JD}${pkg}/${f}`).join('\n');
// 在线字体在前；族名栈里本机同名家族排在 "X Variable" 之前，装过的用户不必下载。
// 没有公开 WebFont 的系统字体沉底，并写明适用设备。
// 取舍：更纱黑体没有 Gothic 的可用包，用的是同源的 UI 版；Maple Mono CN 只有 400 / 500 两个字重。
// HarmonyOS Sans 与 MiSans 的字体许可要求在使用处注明版权方，字体排版栏的说明即为此保留。
export const FONT_PRESETS = [
  fp('default', '网站默认'),
  fp('lxgw-wenkai', '霞鹜文楷', '"LXGW WenKai","LXGW WenKai GB","LXGW WenKai Screen","Kaiti SC",serif', web('lxgw-wenkai-screen-webfont@1.7.0', 'style.css')),
  fp('noto-sans', '思源黑体', '"Source Han Sans SC","Noto Sans SC","Noto Sans SC Variable","PingFang SC","Microsoft YaHei",sans-serif', web('@fontsource-variable/noto-sans-sc@5.3.2', 'wght.css')),
  fp('noto-serif', '思源宋体', '"Source Han Serif SC","Noto Serif SC","Noto Serif SC Variable","Songti SC",serif', web('@fontsource-variable/noto-serif-sc@5.3.2', 'wght.css')),
  fp('harmony', 'HarmonyOS Sans', '"HarmonyOS Sans SC","HarmonyOS Sans","PingFang SC",sans-serif', web('harmonyos-sans-sc-webfont-splitted@1.1.0/dist', 'Regular.css', 'Medium.css', 'Semibold.css', 'Bold.css')),
  fp('misans', 'MiSans', '"MiSans","MiSans VF","PingFang SC",sans-serif', web('misans@5.0.0/lib/Normal', 'MiSansVF.min.css')),
  fp('sarasa', '更纱黑体', '"Sarasa Gothic SC","Sarasa UI SC","PingFang SC",sans-serif', web('@ordchaos/sarasa-ui-sc@1.0.44/dist', '400/result.css', '600/result.css', '700/result.css')),
  fp('custom', '自定义字体名…'),
  fp('pingfang', '苹方 / 系统无衬线（系统自带，无需下载）', '"PingFang SC",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'),
  fp('yahei', '微软雅黑（Windows 自带）', '"Microsoft YaHei UI","Microsoft YaHei",sans-serif'),
];
export const MONO_PRESETS = [
  fp('default', '网站默认'),
  fp('jetbrains', 'JetBrains Mono', '"JetBrains Mono","JetBrains Mono Variable","PingFang SC",monospace', web('@fontsource-variable/jetbrains-mono@5.3.1', 'index.css')),
  fp('fira', 'Fira Code', '"Fira Code","Fira Code Variable","PingFang SC",monospace', web('@fontsource-variable/fira-code@5.3.1', 'index.css')),
  fp('maple', 'Maple Mono', '"Maple Mono NF CN","Maple Mono CN","Maple Mono",monospace', web('@automann/maple-mono-cn@7.9.2/dist', 'regular.css', 'medium.css')),
  fp('cascadia', 'Cascadia Code', '"Cascadia Code","Cascadia Code Variable","Cascadia Mono",Consolas,monospace', web('@fontsource-variable/cascadia-code@5.3.1', 'index.css')),
  fp('custom', '自定义代码字体…'),
  fp('sfmono', 'SF Mono / Menlo（Mac 自带）', '"SF Mono",Menlo,Monaco,Consolas,monospace'),
];

export const GENERIC_FAMILIES = new Set('serif sans-serif monospace cursive fantasy system-ui ui-serif ui-sans-serif ui-monospace ui-rounded -apple-system blinkmacsystemfont emoji math fangsong'.split(' '));

export const getBgPreset = (id: string) => BG_PRESETS.find(p => p.id === id) ?? BG_PRESETS[0];
export const getPhycatTheme = (id?: string) => PHYCAT_THEMES.find(p => p.id === id) ?? PHYCAT_THEMES[0];
