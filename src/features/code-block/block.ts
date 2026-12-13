import type { CodeBlockConfig, CodeThemeId } from '../../types/config';
import { findNativeToolbar } from './native-toolbar';
import { languageLabel, lineCount, numberGutter, readSource } from './source';
import { applyShikiTokens, AUTO_DARK, AUTO_LIGHT, clearShikiTokens, codeThemeState, releaseCodeThemeStyle, retainCodeThemeStyle, type CodeThemeState } from './theme';

type BlockConfig = Omit<CodeBlockConfig, 'codeTheme'> & { codeTheme?: CodeThemeId };
const THEME_ATTRS = ['data-mcb-code-theme', 'data-mcb-code-auto-light', 'data-mcb-code-auto-dark'] as const;

const IC = {
  wrap: '<path d="M3 5h18M3 12h13a4 4 0 0 1 0 8h-5m3-3-3 3 3 3M3 19h3"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1"/>',
  done: '<path d="m4 12 5 5L20 6"/>',
  fold: '<path d="m6 15 6-6 6 6"/>',
};
function ctrl(icon: keyof typeof IC, title: string, label = ''): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button'; b.className = `mcb-code-${icon}`; b.title = title; b.setAttribute('aria-label', title);
  b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" aria-hidden="true">${IC[icon]}</svg>${label ? `<span>${label}</span>` : ''}`;
  return b;
}

export class CodeBlock {
  private toolbar: HTMLElement | null = null;
  private readonly bar = document.createElement('div');
  private readonly dots = document.createElement('span');
  private readonly language = document.createElement('span');
  private readonly count = document.createElement('span');
  private readonly wrap = ctrl('wrap', '自动换行');
  private readonly copy = ctrl('copy', '复制代码', '复制');
  private readonly fold = ctrl('fold', '折叠代码', '折叠');
  private folded?: boolean; private wrapped?: boolean;
  private feedbackTimer?: ReturnType<typeof setTimeout>;
  private lines = 0;
  private theme?: CodeThemeState;

  constructor(private readonly pre: HTMLPreElement, private config: BlockConfig) {
    this.bar.className = 'mcb-code-bar'; this.bar.dataset.mcbGen = '1'; this.bar.setAttribute('role', 'group'); this.bar.setAttribute('aria-label', '代码块操作');
    this.dots.className = 'mcb-code-dots'; this.dots.setAttribute('aria-hidden', 'true');
    this.language.className = 'mcb-code-language'; this.count.className = 'mcb-code-count';
    this.copy.lastElementChild!.setAttribute('aria-live', 'polite');
    this.bar.append(this.dots, this.language, this.count, this.wrap, this.copy, this.fold);
    this.bar.addEventListener('click', (e) => e.stopPropagation());
    this.wrap.addEventListener('click', () => { this.wrapped = !(this.wrapped ?? this.config.codeWrap); this.render(); });
    this.fold.addEventListener('click', () => { this.folded = this.pre.dataset.mcbFolded !== 'true'; this.render(); });
    this.copy.addEventListener('click', () => void this.copySource());
  }

  private get source(): HTMLElement { return this.pre.querySelector('code') ?? this.pre; }

  private mountToolbar(): void {
    const tb = findNativeToolbar(this.pre, this.bar);
    if (tb !== this.toolbar) { this.clearThemeAttrs(this.toolbar); this.toolbar?.removeAttribute('data-mcb-code-toolbar'); this.toolbar = tb; }
    if (tb) {
      if (!tb.hasAttribute('data-mcb-code-toolbar')) tb.dataset.mcbCodeToolbar = '1';
      if (this.copy.parentElement) this.copy.remove();
      if (this.bar.parentElement !== tb) tb.insertBefore(this.bar, tb.firstChild);
    } else {
      if (!this.copy.parentElement) this.fold.before(this.copy);
      if (this.pre.previousElementSibling !== this.bar) this.pre.before(this.bar);
    }
  }

  update(config: BlockConfig, theme?: CodeThemeState): void {
    if (config.codeWrap !== this.config.codeWrap) this.wrapped = undefined;
    if (config.codeFoldAfter !== this.config.codeFoldAfter) this.folded = undefined;
    this.config = config; this.theme = theme ?? codeThemeState(config); this.mountToolbar();
    const lang = languageLabel(this.pre); if (this.language.textContent !== lang) this.language.textContent = lang;
    this.dots.hidden = !config.codeMacDots;
    const lines = lineCount(readSource(this.source));
    if (this.lines !== lines || !this.count.textContent) this.count.textContent = `${lines} 行`;
    this.lines = lines; this.render(); this.applyTheme();
  }

  private setThemeAttr(el: HTMLElement | null, name: string, value: string | null): void {
    if (!el) return;
    if (value === null) { if (el.hasAttribute(name)) el.removeAttribute(name); }
    else if (el.getAttribute(name) !== value) el.setAttribute(name, value);
  }
  private clearThemeAttrs(el: HTMLElement | null): void { if (el) for (const name of THEME_ATTRS) el.removeAttribute(name); }

  private applyTheme(): void {
    const state = this.theme;
    if (!state) return;
    const auto = state.id === 'auto';
    for (const el of [this.pre, this.bar, this.toolbar]) {
      this.setThemeAttr(el, 'data-mcb-code-theme', state.id);
      this.setThemeAttr(el, 'data-mcb-code-auto-light', auto ? AUTO_LIGHT : null);
      this.setThemeAttr(el, 'data-mcb-code-auto-dark', auto ? AUTO_DARK : null);
    }
    retainCodeThemeStyle(this, state.light, state.dark);
    applyShikiTokens(this.pre, state.id);
  }

  private render(): void {
    const { codeFoldAfter, codeWrap, codeLineNumbers } = this.config;
    const folded = this.folded ?? (codeFoldAfter > 0 && this.lines > codeFoldAfter), wrap = this.wrapped ?? codeWrap;
    this.pre.dataset.mcbCode = this.toolbar ? 'native' : '1';
    this.pre.dataset.mcbFolded = this.bar.dataset.folded = String(folded);
    this.pre.dataset.mcbWrap = String(wrap);
    this.wrap.setAttribute('aria-pressed', String(wrap));
    this.fold.setAttribute('aria-expanded', String(!folded));
    const act = folded ? '展开' : '折叠';
    this.fold.title = `${act}代码`; this.fold.setAttribute('aria-label', this.fold.title);
    if (this.fold.lastElementChild!.textContent !== act) this.fold.lastElementChild!.textContent = act;
    this.pre.toggleAttribute('data-mcb-wide-numbers', this.lines > 999);
    if (codeLineNumbers && !folded && this.lines) { if (!this.pre.hasAttribute('data-mcb-numbers')) this.pre.dataset.mcbNumbers = ''; this.updateGutter(); }
    else delete this.pre.dataset.mcbNumbers;
  }

  updateGutter(): void {
    if (!this.pre.hasAttribute('data-mcb-numbers')) return;
    const nums = numberGutter(this.source, this.lines, this.pre.dataset.mcbWrap === 'true');
    if (this.pre.dataset.mcbNumbers !== nums) this.pre.dataset.mcbNumbers = nums;
  }

  private async copySource(): Promise<void> {
    clearTimeout(this.feedbackTimer);
    const cap = this.copy.lastElementChild!, ico = this.copy.firstElementChild!;
    this.copy.disabled = true;
    try {
      await navigator.clipboard.writeText(readSource(this.source));
      this.copy.dataset.result = 'ok'; ico.innerHTML = IC.done; cap.textContent = '已复制';
    } catch { this.copy.dataset.result = 'error'; cap.textContent = '复制失败'; this.copy.title = '无法访问剪贴板，请手动选择代码复制'; }
    finally { this.copy.disabled = false; }
    if (this.bar.isConnected) this.feedbackTimer = setTimeout(() => { delete this.copy.dataset.result; ico.innerHTML = IC.copy; cap.textContent = '复制'; this.copy.title = '复制代码'; }, 1600);
  }

  dispose(): void {
    clearTimeout(this.feedbackTimer); this.toolbar?.removeAttribute('data-mcb-code-toolbar'); this.bar.remove();
    clearShikiTokens(this.pre);
    this.clearThemeAttrs(this.pre); this.clearThemeAttrs(this.bar); this.clearThemeAttrs(this.toolbar);
    releaseCodeThemeStyle(this);
    for (const k of ['mcbCode', 'mcbFolded', 'mcbWrap', 'mcbNumbers', 'mcbWideNumbers'] as const) delete this.pre.dataset[k];
  }
}
