import { mountStyle } from '../../core/dom';
import { resolvePhycatPalette } from '../../config/phycat-palettes';
import { colors } from '../../config/presets';
import { parseRgb } from '../../core/utils';
import type { CodeThemeId, MuseConfig, PhycatFullPalette } from '../../types/config';
export type CodeToken = 'kw' | 'str' | 'num' | 'com' | 'fn' | 'type' | 'var' | 'const' | 'op' | 'punct';
export interface CodePalette {
  bg: string; head: string; edge: string; ink: string; muted: string; hover: string; active: string; success: string; error: string;
  important?: string; kw: string; str: string; num: string; com: string; fn: string; type: string; var: string; const: string; op: string; punct: string;
}
export interface CodeTheme { id: Exclude<CodeThemeId, 'auto'>; label: string; dark: boolean; palette: CodePalette }
export interface CodeThemeState { id: CodeThemeId; light: CodePalette; dark: CodePalette; linked: boolean }
export type CodeThemeConfig = { codeTheme?: CodeThemeId } & Partial<Pick<MuseConfig, 'phycat' | 'phycatTheme' | 'phycatCustomId' | 'msgAiColor' | 'bgColor' | 'activeThemeId' | 'bgMode'>>;
const PALETTE_KEYS = 'bg head edge ink muted hover active success error kw str num com fn type var const op punct'.split(' ');
const p = (raw: string) => colors(PALETTE_KEYS, raw) as unknown as CodePalette;
const t = (id: CodeTheme['id'], label: string, dark: boolean, v: string): CodeTheme => ({ id, label, dark, palette: p(v) });
export const CODE_THEMES: readonly CodeTheme[] = [
  t('one-dark', 'One Dark', true, '#282c34 #21252b #3e4451 #abb2bf #7f848e rgba(255,255,255,.07) #61afef #98c379 #e06c75 #c678dd #98c379 #d19a66 #787f8c #61afef #e5c07b #e06c75 #d19a66 #56b6c2 #abb2bf'),
  t('tokyo-night', 'Tokyo Night', true, '#1a1b26 #16161e #292e42 #a9b1d6 #565f89 rgba(255,255,255,.06) #7aa2f7 #9ece6a #f7768e #bb9af7 #9ece6a #ff9e64 #737ca4 #7aa2f7 #2ac3de #c0caf5 #ff9e64 #89ddff #a9b1d6'),
  t('tokyo-night-day', 'Tokyo Night Day', false, '#e1e2e7 #d4d6e4 #b8bccd #3760bf #848cb5 rgba(46,125,233,.1) #2e7de9 #587539 #f52a65 #9854f1 #587539 #b15c00 #697db9 #2e7de9 #007197 #3760bf #b15c00 #007197 #6172b0'),
  t('github-dark', 'GitHub Dark', true, '#0d1117 #161b22 #30363d #c9d1d9 #8b949e rgba(110,118,129,.15) #58a6ff #3fb950 #f85149 #ff7b72 #a5d6ff #79c0ff #8b949e #d2a8ff #ffa657 #ffa657 #79c0ff #ff7b72 #c9d1d9'),
  t('github-light', 'GitHub Light', false, '#ffffff #f6f8fa #d0d7de #1f2328 #656d76 rgba(208,215,222,.35) #0969da #1a7f37 #cf222e #cf222e #0a3069 #0550ae #6e7781 #8250df #953800 #953800 #0550ae #cf222e #1f2328'),
  t('catppuccin-mocha', 'Catppuccin Mocha', true, '#1e1e2e #181825 #313244 #cdd6f4 #6c7086 rgba(205,214,244,.08) #89b4fa #a6e3a1 #f38ba8 #cba6f7 #a6e3a1 #fab387 #6c7086 #89b4fa #f9e2af #f5e0dc #fab387 #89dceb #bac2de'),
  t('catppuccin-latte', 'Catppuccin Latte', false, '#eff1f5 #e6e9ef #ccd0da #4c4f69 #8c8fa1 rgba(76,79,105,.08) #1e66f5 #40a02b #d20f39 #8839ef #448441 #c05d2c #808497 #1e66f5 #ac7838 #aa7573 #c05d2c #1d87ba #5c5f77'),
  t('nord', 'Nord', true, '#2e3440 #272c36 #3b4252 #d8dee9 #7b88a1 rgba(216,222,233,.07) #88c0d0 #a3be8c #bf616a #81a1c1 #a3be8c #b48ead #8b95aa #88c0d0 #8fbcbb #d8dee9 #b48ead #81a1c1 #eceff4'),
];
const NEUTRAL_LIGHT = { ...CODE_THEMES[4].palette, bg: '#f8f9fb', head: '#f1f3f6', ink: '#475569', muted: '#64748b' };
const NEUTRAL_DARK = { ...CODE_THEMES[0].palette, bg: '#1a1d24', head: '#252933', ink: '#c0c8d4', muted: '#8b95a7', com: '#7f848e' };
const fromPhycat = (p: PhycatFullPalette): CodePalette => ({
  bg: p['code-block-bg'], head: p['code-block-header-bg'], edge: p['border-color'],
  ink: p['code-normal'], muted: p['code-comment'], hover: p['background-modifier-hover'], active: p['code-keyword'],
  success: p['code-string'], error: p['code-tag'], kw: p['code-keyword'], str: p['code-string'], num: p['code-value'],
  com: p['code-comment'], fn: p['code-function'], type: p['code-tag'], var: p['code-property'], const: p['code-value'],
  op: p['code-operator'], punct: p['code-punctuation'], important: p['code-important'],
});
export function resolveCodeTheme(cfg: CodeThemeConfig, dark: boolean): CodePalette {
  const fixed = CODE_THEMES.find(item => item.id === cfg.codeTheme);
  if (fixed) return fixed.palette;
  if (cfg.phycat) return fromPhycat(resolvePhycatPalette(cfg, dark));
  return dark ? NEUTRAL_DARK : NEUTRAL_LIGHT;
}
export function codeThemeState(cfg: CodeThemeConfig): CodeThemeState {
  const id = cfg.codeTheme ?? 'auto';
  return { id, light: resolveCodeTheme(cfg, false), dark: resolveCodeTheme(cfg, true), linked: id === 'auto' && !!cfg.phycat };
}
export const AUTO_LIGHT = 'auto-light', AUTO_DARK = 'auto-dark';
const HOST = ':is(pre[data-mcb-code],.mcb-code-bar,[data-mcb-code-toolbar])';
const tok = (h: string, pr: string) => [...h.split(' ').map((x) => `.hljs-${x}`), ...pr.split(' ').map((x) => `.token.${x}`)].join(',');
const TOKEN_CLASSES: Record<CodeToken, string> = {
  kw: tok('keyword selector-tag literal doctag', 'keyword atrule'),
  str: tok('string regexp addition attribute', 'string char regex url'),
  num: tok('number symbol bullet', 'number boolean'),
  com: tok('comment quote', 'comment prolog doctype cdata'),
  fn: tok('title.function_ section', 'function method'),
  type: tok('title.class_ type built_in tag name', 'class-name builtin tag'),
  var: tok('variable template-variable attr', 'variable parameter property attr-name'),
  const: tok('constant', 'constant symbol'),
  op: tok('operator', 'operator'),
  punct: tok('punctuation meta', 'punctuation'),
};
const cssVars = (palette: CodePalette): string => [
  ...Object.entries(palette).map(([key, value]) => `--mcb-code-${key}:${value}`),
  `--mcb-code-selection:color-mix(in srgb,var(--mcb-code-active) 28%,transparent)`,
  `--shiki-light:${palette.ink}`, `--shiki-dark:${palette.ink}`,
].join(';');
const rule = (selector: string, palette: CodePalette): string => `${selector}{${cssVars(palette)}}`;
export function buildCodeThemeCss(autoLight: CodePalette = NEUTRAL_LIGHT, autoDark: CodePalette = NEUTRAL_DARK): string {
  const rules = CODE_THEMES.map((item) => rule(`${HOST}[data-mcb-code-theme="${item.id}"]`, item.palette));
  rules.push(rule(`${HOST}[data-mcb-code-theme="auto"][data-mcb-code-auto-light="${AUTO_LIGHT}"]`, autoLight));
  rules.push(rule(`html.mcb-dark ${HOST}[data-mcb-code-theme="auto"][data-mcb-code-auto-dark="${AUTO_DARK}"]`, autoDark));
  for (const host of ['pre[data-mcb-code]:not([data-mcb-code-theme="auto"])', 'pre[data-mcb-code][data-mcb-code-linked]']) {
    for (const [token, selector] of Object.entries(TOKEN_CLASSES)) rules.push(`${host} :is(${selector},[data-mcb-tok="${token}"]){color:var(--mcb-code-${token})!important}`);
    rules.push(`${host} :is(.token.important,.hljs-strong){color:var(--mcb-code-important,var(--mcb-code-kw))!important}`);
  }
  return rules.join('\n');
}
let themeStyle: HTMLStyleElement | undefined, lastLight: CodePalette | undefined, lastDark: CodePalette | undefined;
const themeOwners = new Set<object>();
export function retainCodeThemeStyle(owner: object, light: CodePalette, dark: CodePalette): void {
  themeOwners.add(owner);
  if (themeStyle?.isConnected && light === lastLight && dark === lastDark) return;
  if (!themeStyle?.isConnected) themeStyle = mountStyle('mcb-code-theme');
  const css = buildCodeThemeCss(light, dark);
  if (css !== themeStyle.textContent) themeStyle.textContent = css;
  lastLight = light; lastDark = dark;
}
export function releaseCodeThemeStyle(owner: object): void {
  themeOwners.delete(owner);
  if (themeOwners.size) return;
  themeStyle?.remove(); themeStyle = lastLight = lastDark = undefined;
}
export function classifyTokenColor(color: string): CodeToken | null {
  const raw = color.trim();
  const rgb = parseRgb(/^#[0-9a-f]{8}$/i.test(raw) ? raw.slice(0, 7) : raw);
  if (!rgb) return null;
  // Normalize before subtracting: the rounding at hue boundaries affects token selection.
  const r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2, c = (Math.max(...rgb) - Math.min(...rgb)) / 255;
  const s = d ? d / (l > 0.5 ? 2 - max - min : max + min) : 0;
  if (s < 0.28 || c < 0.15 || ((l > 0.72 || l < 0.28) && c < 0.25)) return l > 0.36 && l < 0.66 ? 'com' : 'punct';
  const h = 60 * (max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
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
const seenTokens = new WeakMap<HTMLElement, boolean>();
export function applyShikiTokens(pre: HTMLElement, themeId: CodeThemeId, linked = false): number {
  if (themeId === 'auto' && !linked) { clearShikiTokens(pre); return 0; }
  const dark = linked ? document.documentElement.classList.contains('mcb-dark') : !!CODE_THEMES.find(t => t.id === themeId)?.dark;
  const primary = dark ? '--shiki-dark' : '--shiki-light', fallback = dark ? '--shiki-light' : '--shiki-dark';
  let written = 0;
  for (const span of pre.querySelectorAll<HTMLElement>('span')) {
    // 固定主题互切时必须按新主题重新读取 --shiki-light/--shiki-dark，不能永久跳过。
    if (seenTokens.get(span) === dark) continue;
    const style = span.style;
    const raw = style.getPropertyValue(primary) || style.color || style.getPropertyValue(fallback);
    if (raw) seenTokens.set(span, dark);
    const token = raw && classifyTokenColor(raw);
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
