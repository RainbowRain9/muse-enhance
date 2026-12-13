import type { CodeBlockConfig } from '../../types/config';
import { findNativeToolbar } from './native-toolbar';
import { languageLabel, lineCount, numberGutter, readSource } from './source';

const icons = {
  wrap: '<path d="M3 5h18M3 12h13a4 4 0 0 1 0 8h-5m3-3-3 3 3 3M3 19h3"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1"/>',
  done: '<path d="m4 12 5 5L20 6"/>',
  fold: '<path d="m6 15 6-6 6 6"/>',
};

function control(icon: keyof typeof icons, title: string, label = ''): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `mcb-code-${icon}`;
  button.title = title;
  button.setAttribute('aria-label', title);
  button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" aria-hidden="true">${icons[icon]}</svg>`;
  if (label) {
    const caption = document.createElement('span');
    caption.textContent = label;
    button.appendChild(caption);
  }
  return button;
}

/** 顶栏与行号均在源码节点之外，不改写 Muse 的高亮和操作按钮。 */
export class CodeBlock {
  private readonly pre: HTMLPreElement;
  private toolbar: HTMLElement | null = null;
  private readonly bar = document.createElement('div');
  private readonly dots = document.createElement('span');
  private readonly language = document.createElement('span');
  private readonly count = document.createElement('span');
  private readonly wrap = control('wrap', '自动换行');
  private readonly copy = control('copy', '复制代码', '复制');
  private readonly fold = control('fold', '折叠代码', '折叠');
  private config: CodeBlockConfig;
  private folded?: boolean;
  private wrapped?: boolean;
  private feedbackTimer?: ReturnType<typeof setTimeout>;
  private lines = 0;

  constructor(pre: HTMLPreElement, config: CodeBlockConfig) {
    this.pre = pre;
    this.config = config;
    this.bar.className = 'mcb-code-bar';
    this.bar.dataset.mcbGen = '1';
    this.bar.setAttribute('role', 'group');
    this.bar.setAttribute('aria-label', '代码块操作');
    this.dots.className = 'mcb-code-dots';
    this.dots.setAttribute('aria-hidden', 'true');
    this.language.className = 'mcb-code-language';
    this.count.className = 'mcb-code-count';
    this.copy.lastElementChild!.setAttribute('aria-live', 'polite');
    this.bar.append(this.dots, this.language, this.count, this.wrap, this.copy, this.fold);
    this.bar.addEventListener('click', (event) => event.stopPropagation());
    this.wrap.addEventListener('click', () => {
      this.wrapped = !(this.wrapped ?? this.config.codeWrap);
      this.render();
    });
    this.fold.addEventListener('click', () => {
      this.folded = this.pre.dataset.mcbFolded !== 'true';
      this.render();
    });
    this.copy.addEventListener('click', () => void this.copySource());
  }

  private get source(): HTMLElement {
    return this.pre.querySelector('code') ?? this.pre;
  }

  private mountToolbar(): void {
    const toolbar = findNativeToolbar(this.pre, this.bar);
    if (toolbar !== this.toolbar) {
      this.toolbar?.removeAttribute('data-mcb-code-toolbar');
      this.toolbar = toolbar;
    }
    if (toolbar) {
      // 只移动脚本自己的节点，Muse 持有的复制、下载按钮及其事件保持原位。
      if (!toolbar.hasAttribute('data-mcb-code-toolbar')) toolbar.dataset.mcbCodeToolbar = '1';
      if (this.copy.parentElement) this.copy.remove();
      if (this.bar.parentElement !== toolbar) toolbar.insertBefore(this.bar, toolbar.firstChild);
    } else {
      if (!this.copy.parentElement) this.fold.before(this.copy);
      if (this.pre.previousElementSibling !== this.bar) this.pre.before(this.bar);
    }
  }

  update(config: CodeBlockConfig): void {
    // 流式更新保留手动选择，只有对应的全局设置改变时才重置。
    if (config.codeWrap !== this.config.codeWrap) this.wrapped = undefined;
    if (config.codeFoldAfter !== this.config.codeFoldAfter) this.folded = undefined;
    this.config = config;
    this.mountToolbar();
    const lang = languageLabel(this.pre);
    if (this.language.textContent !== lang) this.language.textContent = lang;
    this.dots.hidden = !config.codeMacDots;
    const lines = lineCount(readSource(this.source));
    if (this.lines !== lines || !this.count.textContent) this.count.textContent = `${lines} 行`;
    this.lines = lines;
    this.render();
  }

  private render(): void {
    const { codeFoldAfter, codeWrap, codeLineNumbers } = this.config;
    const folded = this.folded ?? (codeFoldAfter > 0 && this.lines > codeFoldAfter);
    const wrap = this.wrapped ?? codeWrap;
    this.pre.dataset.mcbCode = this.toolbar ? 'native' : '1';
    this.pre.dataset.mcbFolded = String(folded);
    this.pre.dataset.mcbWrap = String(wrap);
    this.bar.dataset.folded = String(folded);
    this.wrap.setAttribute('aria-pressed', String(wrap));
    this.fold.setAttribute('aria-expanded', String(!folded));
    const action = folded ? '展开' : '折叠';
    this.fold.title = `${action}代码`;
    this.fold.setAttribute('aria-label', this.fold.title);
    if (this.fold.lastElementChild!.textContent !== action) this.fold.lastElementChild!.textContent = action;
    this.pre.toggleAttribute('data-mcb-wide-numbers', this.lines > 999);
    if (codeLineNumbers && !folded && this.lines) {
      // 先为行号留出宽度，再按实际可用宽度测量软换行。
      if (!this.pre.hasAttribute('data-mcb-numbers')) this.pre.dataset.mcbNumbers = '';
      this.updateGutter();
    } else {
      delete this.pre.dataset.mcbNumbers;
    }
  }

  updateGutter(): void {
    if (!this.pre.hasAttribute('data-mcb-numbers')) return;
    const numbers = numberGutter(this.source, this.lines, this.pre.dataset.mcbWrap === 'true');
    if (this.pre.dataset.mcbNumbers !== numbers) this.pre.dataset.mcbNumbers = numbers;
  }

  private async copySource(): Promise<void> {
    clearTimeout(this.feedbackTimer);
    const caption = this.copy.lastElementChild!;
    const icon = this.copy.firstElementChild!;
    this.copy.disabled = true;
    try {
      await navigator.clipboard.writeText(readSource(this.source));
      this.copy.dataset.result = 'ok';
      icon.innerHTML = icons.done;
      caption.textContent = '已复制';
    } catch {
      this.copy.dataset.result = 'error';
      caption.textContent = '复制失败';
      this.copy.title = '无法访问剪贴板，请手动选择代码复制';
    } finally {
      this.copy.disabled = false;
    }
    if (!this.bar.isConnected) return;
    this.feedbackTimer = setTimeout(() => {
      delete this.copy.dataset.result;
      icon.innerHTML = icons.copy;
      caption.textContent = '复制';
      this.copy.title = '复制代码';
    }, 1600);
  }

  dispose(): void {
    clearTimeout(this.feedbackTimer);
    this.toolbar?.removeAttribute('data-mcb-code-toolbar');
    this.bar.remove();
    delete this.pre.dataset.mcbCode;
    delete this.pre.dataset.mcbFolded;
    delete this.pre.dataset.mcbWrap;
    delete this.pre.dataset.mcbNumbers;
    delete this.pre.dataset.mcbWideNumbers;
  }
}
