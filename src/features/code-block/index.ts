import { CODE_BLOCK_DEFAULTS } from '../../config/defaults';
import type { CodeBlockConfig, FeatureContext, FeaturePlugin } from '../../types/config';
import { CodeBlock } from './block';
import { ACTION } from './native-toolbar';
import css from './style.css?inline';

const MESSAGE_PRE = ':is([data-message-item], [data-message-role], [role="log"]) pre';
const EXCLUDE = '#mcb-root, #mcb-native-embed, [data-mcb-gen], [data-message-accessibility-surrogate], [contenteditable="true"], .katex, .MathJax, mjx-container';

function eligible(pre: HTMLPreElement): boolean {
  return pre.isConnected && pre.matches(MESSAGE_PRE) && !pre.closest(EXCLUDE) &&
    !pre.parentElement?.closest('pre') && !pre.querySelector('textarea, [contenteditable="true"]');
}

const blocks = new Map<HTMLPreElement, CodeBlock>();
const dirty = new Set<HTMLPreElement>();
const optionKeys = Object.keys(CODE_BLOCK_DEFAULTS) as (keyof CodeBlockConfig)[];
let config: CodeBlockConfig = CODE_BLOCK_DEFAULTS;
let style: HTMLStyleElement | undefined;
let observer: MutationObserver | undefined;
let resize: ResizeObserver | undefined;
let frame = 0;
let rescan = false;

function flush(): void {
  frame = 0;
  if (rescan) {
    rescan = false;
    for (const pre of blocks.keys()) dirty.add(pre);
    document.querySelectorAll<HTMLPreElement>(MESSAGE_PRE).forEach((pre) => dirty.add(pre));
  }
  for (const pre of dirty) {
    let block = blocks.get(pre);
    if (!eligible(pre)) {
      if (block) {
        resize?.unobserve(pre);
        block.dispose();
        blocks.delete(pre);
      }
      continue;
    }
    if (!block) {
      block = new CodeBlock(pre, config);
      blocks.set(pre, block);
      resize?.observe(pre);
    }
    block.update(config);
  }
  dirty.clear();
}

function schedule(): void {
  if (!frame) frame = requestAnimationFrame(flush);
}

function refreshMessage(el: Element): void {
  el.closest('[data-message-item], [data-message-role], [role="log"]')
    ?.querySelectorAll<HTMLPreElement>('pre').forEach((item) => dirty.add(item));
}

function changed(records: MutationRecord[]): void {
  for (const record of records) {
    const el = record.target instanceof Element ? record.target : record.target.parentElement;
    if (!el || el.closest(EXCLUDE)) continue;
    if (record.type === 'attributes' && !el.matches('pre, code')) {
      if (record.attributeName !== 'class' && el.matches(ACTION)) refreshMessage(el);
      continue;
    }
    const pre = el.closest('pre');
    if (pre) {
      dirty.add(pre);
    } else if (record.type === 'childList') {
      for (const node of [...record.addedNodes, ...record.removedNodes]) {
        if (!(node instanceof Element)) continue;
        if (node.matches('pre') || node.querySelector('pre') ||
            (!node.isConnected && node.classList.contains('mcb-code-bar'))) {
          rescan = true;
          break;
        }
        // 原生按钮可能晚于 pre 挂载，也可能在流式渲染时单独被替换。
        if (node.hasAttribute('data-mcb-gen')) continue;
        if (node.matches(ACTION) || node.querySelector(ACTION) || node.hasAttribute('data-mcb-code-toolbar')) {
          refreshMessage(el);
          break;
        }
      }
    }
    if (rescan) break;
  }
  if (dirty.size || rescan) schedule();
}

function apply(ctx: FeatureContext): void {
  config = ctx.getConfig();
  if (!config.codeBlocks) {
    dispose();
    return;
  }
  if (!style?.isConnected) {
    style = document.createElement('style');
    style.id = 'mcb-code-style';
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  }
  if (!observer) {
    observer = new MutationObserver(changed);
    observer.observe(document.documentElement, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ['class', 'data-language', 'data-lang', 'language', 'aria-label', 'title', 'download'],
    });
    if (typeof ResizeObserver !== 'undefined') {
      resize = new ResizeObserver((entries) => {
        for (const { target } of entries) {
          if (target instanceof HTMLPreElement && target.dataset.mcbWrap === 'true') blocks.get(target)?.updateGutter();
        }
      });
    }
  }
  rescan = true;
  schedule();
}

function dispose(): void {
  observer?.disconnect();
  observer = undefined;
  resize?.disconnect();
  resize = undefined;
  cancelAnimationFrame(frame);
  frame = 0;
  rescan = false;
  dirty.clear();
  for (const block of blocks.values()) block.dispose();
  blocks.clear();
  style?.remove();
  style = undefined;
}

export const codeBlockPlugin: FeaturePlugin = {
  id: 'code-block',
  name: '代码块美化',
  init: apply,
  onRefresh: apply,
  onAppearance(ctx) {
    // 背景、气泡等滑块也走此钩子，不为无关变更重扫整段会话。
    const next = ctx.getConfig();
    if (optionKeys.some((key) => next[key] !== config[key])) apply(ctx);
  },
  dispose,
};
