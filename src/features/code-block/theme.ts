import { DEFAULTS } from '../../config/defaults';
import { PHYCAT_THEMES } from '../../config/presets';
import { hexToRgb, mixRgb, normalizeHex, rgbaStr, rgbLuminance, wcagContrast, type RgbTuple } from '../../core/utils';
import type { CodeThemeId, MuseConfig } from '../../types/config';
export type CodeToken = 'kw' | 'str' | 'num' | 'com' | 'fn' | 'type' | 'var' | 'const' | 'op' | 'punct';
export interface CodePalette {
  bg: string; head: string; surface: string; edge: string; ink: string; muted: string; hover: string; active: string; success: string; error: string;
  kw: string; str: string; num: string; com: string; fn: string; type: string; var: string; const: string; op: string; punct: string;
}
export interface CodeTheme { id: Exclude<CodeThemeId, 'auto'>; label: string; dark: boolean; palette: CodePalette }
export interface CodeThemeState { id: CodeThemeId; light: CodePalette; dark: CodePalette }
export type CodeThemeConfig = { codeTheme?: CodeThemeId } & Partial<Pick<MuseConfig, 'phycatTheme' | 'msgAiColor' | 'bgColor' | 'activeThemeId' | 'bgMode'>>;
type PaletteValues = readonly [string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string];
const PALETTE_KEYS = ['bg', 'head', 'edge', 'ink', 'muted', 'hover', 'active', 'success', 'error', 'kw', 'str', 'num', 'com', 'fn', 'type', 'var', 'const', 'op', 'punct'] as const;
const p = (v: PaletteValues): CodePalette => {
  const out = {} as Record<keyof CodePalette, string>;
  for (let i = 0; i < PALETTE_KEYS.length; i++) out[PALETTE_KEYS[i]] = v[i];
  out.surface = out.bg;
  return out;
};
const t = (id: CodeTheme['id'], label: string, dark: boolean, v: PaletteValues): CodeTheme => ({ id, label, dark, palette: p(v) });
export const CODE_THEMES: readonly CodeTheme[] = [
  t('one-dark', 'One Dark', true, ['#282c34', '#21252b', '#3e4451', '#abb2bf', '#7f848e', 'rgba(255,255,255,.07)', '#61afef', '#98c379', '#e06c75', '#c678dd', '#98c379', '#d19a66', '#787f8c', '#61afef', '#e5c07b', '#e06c75', '#d19a66', '#56b6c2', '#abb2bf']),
  t('tokyo-night', 'Tokyo Night', true, ['#1a1b26', '#16161e', '#292e42', '#a9b1d6', '#565f89', 'rgba(255,255,255,.06)', '#7aa2f7', '#9ece6a', '#f7768e', '#bb9af7', '#9ece6a', '#ff9e64', '#737ca4', '#7aa2f7', '#2ac3de', '#c0caf5', '#ff9e64', '#89ddff', '#a9b1d6']),
  t('tokyo-night-day', 'Tokyo Night Day', false, ['#e1e2e7', '#d4d6e4', '#b8bccd', '#3760bf', '#848cb5', 'rgba(46,125,233,.1)', '#2e7de9', '#587539', '#f52a65', '#9854f1', '#587539', '#b15c00', '#697db9', '#2e7de9', '#007197', '#3760bf', '#b15c00', '#007197', '#6172b0']),
  t('github-dark', 'GitHub Dark', true, ['#0d1117', '#161b22', '#30363d', '#c9d1d9', '#8b949e', 'rgba(110,118,129,.15)', '#58a6ff', '#3fb950', '#f85149', '#ff7b72', '#a5d6ff', '#79c0ff', '#8b949e', '#d2a8ff', '#ffa657', '#ffa657', '#79c0ff', '#ff7b72', '#c9d1d9']),
  t('github-light', 'GitHub Light', false, ['#ffffff', '#f6f8fa', '#d0d7de', '#1f2328', '#656d76', 'rgba(208,215,222,.35)', '#0969da', '#1a7f37', '#cf222e', '#cf222e', '#0a3069', '#0550ae', '#6e7781', '#8250df', '#953800', '#953800', '#0550ae', '#cf222e', '#1f2328']),
  t('catppuccin-mocha', 'Catppuccin Mocha', true, ['#1e1e2e', '#181825', '#313244', '#cdd6f4', '#6c7086', 'rgba(205,214,244,.08)', '#89b4fa', '#a6e3a1', '#f38ba8', '#cba6f7', '#a6e3a1', '#fab387', '#6c7086', '#89b4fa', '#f9e2af', '#f5e0dc', '#fab387', '#89dceb', '#bac2de']),
  t('catppuccin-latte', 'Catppuccin Latte', false, ['#eff1f5', '#e6e9ef', '#ccd0da', '#4c4f69', '#8c8fa1', 'rgba(76,79,105,.08)', '#1e66f5', '#40a02b', '#d20f39', '#8839ef', '#448441', '#c05d2c', '#808497', '#1e66f5', '#ac7838', '#aa7573', '#c05d2c', '#1d87ba', '#5c5f77']),
  t('nord', 'Nord', true, ['#2e3440', '#272c36', '#3b4252', '#d8dee9', '#7b88a1', 'rgba(216,222,233,.07)', '#88c0d0', '#a3be8c', '#bf616a', '#81a1c1', '#a3be8c', '#b48ead', '#8b95aa', '#88c0d0', '#8fbcbb', '#d8dee9', '#b48ead', '#81a1c1', '#eceff4']),
];
const NEUTRAL_LIGHT = p(['#f8f9fb', '#f1f3f6', 'rgba(15,23,42,.12)', '#475569', '#64748b', 'rgba(15,23,42,.075)', '#1d4ed8', '#047857', '#b91c1c', '#cf222e', '#0a3069', '#0550ae', '#6e7781', '#8250df', '#953800', '#953800', '#0550ae', '#cf222e', '#1f2328']);
const NEUTRAL_DARK = p(['#1a1d24', '#252933', 'rgba(255,255,255,.13)', '#c0c8d4', '#8b95a7', 'rgba(255,255,255,.09)', '#93c5fd', '#6ee7b7', '#fca5a5', '#c678dd', '#98c379', '#d19a66', '#7f848e', '#61afef', '#e5c07b', '#e06c75', '#d19a66', '#56b6c2', '#abb2bf']);
const toHex = (rgb: RgbTuple): string => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
/** 正文色必须对实际生成的背景达到 WCAG AA 4.5:1；按背景亮度选择黑/白方向，保留主题色相。 */
const readableFg = (color: RgbTuple, bg: RgbTuple): string => {
  const target: RgbTuple = wcagContrast([255, 255, 255], bg) >= wcagContrast([0, 0, 0], bg) ? [255, 255, 255] : [0, 0, 0];
  let out = color;
  for (let i = 0; i < 8 && wcagContrast(out, bg) < 4.5; i++) out = mixRgb(out, target, 0.35);
  return toHex(out);
};
function deriveAuto(cfg: CodeThemeConfig, dark: boolean): CodePalette {
  const base = dark ? NEUTRAL_DARK : NEUTRAL_LIGHT;
  const phy = PHYCAT_THEMES.find((item) => item.id === cfg.phycatTheme) ?? PHYCAT_THEMES[0];
  const pal = dark ? phy.dark : phy.light;
  const pageRgb = hexToRgb(normalizeHex(cfg.bgColor, base.bg));
  const ai = normalizeHex(cfg.msgAiColor, base.surface), aiLum = rgbLuminance(hexToRgb(ai));
  const surface = dark ? (aiLum < 0.42 ? ai : base.surface) : (aiLum > 0.58 ? ai : base.surface);
  const bgRgb = mixRgb(hexToRgb(surface), pageRgb, dark ? 0.06 : 0.1);
  const ink = readableFg(hexToRgb(base.ink), bgRgb), inkRgb = hexToRgb(ink);
  const primary = hexToRgb(pal.primary), secondary = hexToRgb(pal.secondary), bold = hexToRgb(pal.bold);
  const readable = (color: RgbTuple): string => {
    let out = color;
    for (let i = 0; i < 4 && wcagContrast(out, bgRgb) < 3; i++) out = mixRgb(out, inkRgb, 0.35);
    return toHex(out);
  };
  const bg = toHex(bgRgb), muted = toHex(mixRgb(inkRgb, bgRgb, dark ? 0.35 : 0.4));
  return {
    bg, surface: bg, head: toHex(mixRgb(bgRgb, inkRgb, dark ? 0.1 : 0.04)),
    edge: toHex(mixRgb(bgRgb, inkRgb, 0.22)), ink, muted, hover: rgbaStr(inkRgb, dark ? 0.1 : 0.07),
    active: readable(primary), success: readable(hexToRgb('#3fb950')), error: readable(hexToRgb('#f85149')),
    kw: readable(primary), str: readable(secondary), num: readable(mixRgb(hexToRgb('#d19a66'), primary, 0.35)),
    com: muted, fn: readable(mixRgb(primary, secondary, 0.4)), type: readable(bold),
    var: readable(mixRgb(bold, primary, 0.45)), const: readable(mixRgb(primary, bold, 0.5)),
    op: readable(mixRgb(secondary, primary, 0.35)), punct: ink,
  };
}
export function resolveCodeTheme(cfg: CodeThemeConfig, dark: boolean): CodePalette {
  const fixed = CODE_THEMES.find((item) => item.id === cfg.codeTheme);
  if (fixed) return fixed.palette;
  if (cfg.activeThemeId === 'default' || (!cfg.activeThemeId && (cfg.phycatTheme ?? DEFAULTS.phycatTheme) === DEFAULTS.phycatTheme)) return dark ? NEUTRAL_DARK : NEUTRAL_LIGHT;
  return deriveAuto(cfg, dark);
}
export function codeThemeState(cfg: CodeThemeConfig): CodeThemeState {
  const id = cfg.codeTheme ?? 'auto', source = { ...cfg, codeTheme: id };
  return { id, light: resolveCodeTheme(source, false), dark: resolveCodeTheme(source, true) };
}
export const AUTO_LIGHT = 'auto-light', AUTO_DARK = 'auto-dark';
const HOST = ':is(pre[data-mcb-code],.mcb-code-bar,[data-mcb-code-toolbar])';
const tok = (h: string, pr: string) => [...h.split(' ').map((x) => `.hljs-${x}`), ...pr.split(' ').map((x) => `.token.${x}`)].join(',');
const TOKEN_CLASSES: Record<CodeToken, string> = {
  kw: tok('keyword selector-tag literal doctag', 'keyword atrule important'),
  str: tok('string regexp addition attribute', 'string char regex url'),
  num: tok('number symbol bullet', 'number boolean'),
  com: tok('comment quote', 'comment prolog doctype cdata'),
  fn: tok('title.function_ section', 'function method'),
  type: tok('title.class_ type built_in', 'class-name builtin'),
  var: tok('variable template-variable attr', 'variable parameter'),
  const: tok('constant', 'constant symbol'),
  op: tok('operator', 'operator'),
  punct: tok('punctuation meta', 'punctuation'),
};
const cssVars = (palette: CodePalette): string => [
  ...Object.entries(palette).map(([key, value]) => `--mcb-code-${key}:${value}`),
  `--mcb-code-selection:${rgbaStr(hexToRgb(palette.active), 0.28)}`,
  `--shiki-light:${palette.ink}`, `--shiki-dark:${palette.ink}`,
].join(';');
const rule = (selector: string, palette: CodePalette): string => `${selector}{${cssVars(palette)}}`;
export function buildCodeThemeCss(autoLight: CodePalette = NEUTRAL_LIGHT, autoDark: CodePalette = NEUTRAL_DARK): string {
  const rules = CODE_THEMES.map((item) => rule(`${HOST}[data-mcb-code-theme="${item.id}"]`, item.palette));
  rules.push(rule(`${HOST}[data-mcb-code-theme="auto"][data-mcb-code-auto-light="${AUTO_LIGHT}"]`, autoLight));
  rules.push(rule(`html.mcb-dark ${HOST}[data-mcb-code-theme="auto"][data-mcb-code-auto-dark="${AUTO_DARK}"]`, autoDark));
  for (const [token, selector] of Object.entries(TOKEN_CLASSES)) {
    rules.push(`pre[data-mcb-code]:not([data-mcb-code-theme="auto"]) :is(${selector},[data-mcb-tok="${token}"]){color:var(--mcb-code-${token})!important}`);
  }
  return rules.join('\n');
}
let themeStyle: HTMLStyleElement | undefined, themeCss = '', lastLight: CodePalette | undefined, lastDark: CodePalette | undefined;
const themeOwners = new Set<object>();
export function retainCodeThemeStyle(owner: object, light: CodePalette, dark: CodePalette): void {
  themeOwners.add(owner);
  if (themeStyle?.isConnected && themeCss && light === lastLight && dark === lastDark) return;
  if (!themeStyle?.isConnected) {
    themeStyle = document.createElement('style');
    themeStyle.id = 'mcb-code-theme';
    themeStyle.dataset.mcbGen = '1';
    (document.head || document.documentElement).appendChild(themeStyle);
    themeCss = '';
  }
  const css = buildCodeThemeCss(light, dark);
  if (css !== themeCss) { themeStyle.textContent = css; themeCss = css; }
  lastLight = light; lastDark = dark;
}
export function releaseCodeThemeStyle(owner: object): void {
  themeOwners.delete(owner);
  if (themeOwners.size) return;
  themeStyle?.remove(); themeStyle = undefined; themeCss = ''; lastLight = undefined; lastDark = undefined;
}
function parseColor(raw: string): RgbTuple | null {
  const v = raw.trim().toLowerCase();
  if (!v || v === 'transparent' || v === 'currentcolor' || v === 'inherit') return null;
  if (/^#[0-9a-f]{8}$/.test(v)) return hexToRgb(v.slice(0, 7));
  const hex = normalizeHex(v, '');
  if (hex) return hexToRgb(hex);
  const m = v.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?/);
  if (!m) return null;
  const a = m[4]?.endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4] || '1');
  return a <= 0.01 ? null : [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])];
}
function rgbToHsl([r, g, b]: RgbTuple): [number, number, number] {
  const rr = r / 255, gg = g / 255, bb = b / 255, max = Math.max(rr, gg, bb), min = Math.min(rr, gg, bb), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === rr ? ((gg - bb) / d + (gg < bb ? 6 : 0)) : max === gg ? ((bb - rr) / d + 2) : ((rr - gg) / d + 4);
  return [h * 60, s, l];
}
export function classifyTokenColor(color: string): CodeToken | null {
  const rgb = parseColor(color);
  if (!rgb) return null;
  const [h, s, l] = rgbToHsl(rgb), c = (Math.max(...rgb) - Math.min(...rgb)) / 255;
  if (s < 0.28 || c < 0.15 || ((l > 0.72 || l < 0.28) && c < 0.25)) return l > 0.36 && l < 0.66 ? 'com' : 'punct';
  if (h < 20 || h >= 340) return s > 0.85 || l < 0.55 ? 'kw' : 'var';
  if (h < 38) return l < 0.4 ? 'type' : 'num';
  if (h < 62) return 'type';
  if (h < 165) return 'str';
  if (h < 200) return 'op';
  if (h < 240) return l < 0.3 ? 'str' : l < 0.45 ? 'num' : l > 0.78 ? 'str' : 'fn';
  if (h < 250) return 'const';
  if (h < 265) return l > 0.72 ? 'kw' : 'fn';
  return h < 330 ? 'kw' : 'var';
}
const seenTokens = new WeakMap<HTMLElement, CodeThemeId>();
export function applyShikiTokens(pre: HTMLElement, themeId: CodeThemeId): number {
  if (themeId === 'auto') { clearShikiTokens(pre); return 0; }
  const dark = CODE_THEMES.find((item) => item.id === themeId)?.dark ?? false;
  let written = 0;
  for (const span of pre.querySelectorAll<HTMLElement>('span')) {
    // 固定主题互切时必须按新主题重新读取 --shiki-light/--shiki-dark，不能永久跳过。
    if (seenTokens.get(span) === themeId) continue;
    const style = span.style;
    const raw = (dark ? style.getPropertyValue('--shiki-dark') : style.getPropertyValue('--shiki-light')) ||
      style.color || style.getPropertyValue('--shiki-dark') || style.getPropertyValue('--shiki-light');
    if (!raw) {
      if (span.hasAttribute('data-mcb-tok')) delete span.dataset.mcbTok;
      continue;
    }
    seenTokens.set(span, themeId);
    const token = classifyTokenColor(raw);
    if (token) {
      if (span.dataset.mcbTok !== token) { span.dataset.mcbTok = token; written++; }
    } else if (span.hasAttribute('data-mcb-tok')) delete span.dataset.mcbTok;
  }
  return written;
}
export function clearShikiTokens(pre: HTMLElement): void {
  for (const span of pre.querySelectorAll<HTMLElement>('span')) {
    if (span.hasAttribute('data-mcb-tok')) delete span.dataset.mcbTok;
    seenTokens.delete(span);
  }
}
