import { mountStyle, OWN } from '../../core/dom';
import { CODE_BLOCK_DEFAULTS, DEFAULTS } from '../../config/defaults';
import type { FeatureContext, FeaturePlugin, MuseConfig } from '../../types/config';
import { CodeBlock } from './block';
import { ACTION } from './native-toolbar';
import { applyShikiTokens, codeThemeState } from './theme';
import { codeCss as css } from '../../styles';

const MESSAGE = '[data-message-item],[data-message-role],[role="log"],[data-mcb-md="1"]', MESSAGE_PRE = `:is(${MESSAGE}) pre`;
const EXCL = `${OWN},[data-mcb-gen],[data-message-accessibility-surrogate],[contenteditable="true"],.katex,.MathJax,mjx-container`;
const eligible = (pre: HTMLPreElement) => pre.isConnected && pre.matches(MESSAGE_PRE) && !pre.closest(EXCL) && !pre.parentElement?.closest('pre') && !pre.querySelector('textarea,[contenteditable="true"]');

const blocks = new Map<HTMLPreElement, CodeBlock>(), dirty = new Set<HTMLPreElement>();
const watchKeys = [...Object.keys(CODE_BLOCK_DEFAULTS), 'phycat', 'phycatTheme', 'phycatCustomId'] as (keyof MuseConfig)[];
let config: MuseConfig = DEFAULTS, theme = codeThemeState(DEFAULTS), dark = false;
let style: HTMLStyleElement | undefined, obs: MutationObserver | undefined, ro: ResizeObserver | undefined, frame = 0, rescan = false, lastHref = '';

function syncTone(next: boolean) {
  if (!theme.linked || next === dark) return;
  dark = next;
  for (const pre of blocks.keys()) applyShikiTokens(pre, theme.id, true);
}

function flush(): void {
  if (frame) { cancelAnimationFrame(frame); frame = 0; }
  if (rescan) { rescan = false; for (const p of blocks.keys()) dirty.add(p); document.querySelectorAll<HTMLPreElement>(MESSAGE_PRE).forEach((p) => { dirty.add(p); }); }
  for (const pre of dirty) {
    let b = blocks.get(pre);
    if (!eligible(pre)) { if (b) { ro?.unobserve(pre); b.dispose(); blocks.delete(pre); } continue; }
    if (!b) { b = new CodeBlock(pre, config); blocks.set(pre, b); ro?.observe(pre); }
    b.update(config, theme);
  }
  dirty.clear();
}
const schedule = () => { if (!frame) frame = requestAnimationFrame(flush); };
const refreshMsg = (el: Element) => { el.closest(MESSAGE)?.querySelectorAll<HTMLPreElement>('pre').forEach((p) => { dirty.add(p); }); };

function changed(rs: MutationRecord[]): void {
  // A pure page tone change need not trigger onAppearance. Check once per batch before any rescan exits early.
  syncTone(document.documentElement.classList.contains('mcb-dark'));
  for (const r of rs) {
    const el = r.target instanceof Element ? r.target : r.target.parentElement;
    if (!el || el.closest(EXCL)) continue;
    if (r.type === 'attributes' && !el.matches('pre,code')) {
      if (r.attributeName === 'data-mcb-md') { rescan = true; break; }
      if (r.attributeName !== 'class' && el.matches(`${ACTION}, .hatch-md-code`)) refreshMsg(el);
      continue;
    }
    const pre = el.closest('pre');
    if (pre) dirty.add(pre);
    else if (r.type === 'childList') {
      for (const n of [...r.addedNodes, ...r.removedNodes]) {
        if (!(n instanceof Element)) continue;
        if (n.matches('pre') || n.querySelector('pre') || (!n.isConnected && n.classList.contains('mcb-code-bar'))) { rescan = true; break; }
        if (!n.hasAttribute('data-mcb-gen') && (n.matches(ACTION) || n.querySelector(ACTION) || n.hasAttribute('data-mcb-code-toolbar'))) { refreshMsg(el); break; }
      }
    }
    if (rescan) break;
  }
  if (dirty.size || rescan) schedule();
}

function apply(ctx: FeatureContext): void {
  config = ctx.getConfig();
  if (!config.codeBlocks) { dispose(); return; }
  theme = codeThemeState(config); dark = ctx.isDark();
  if (!style?.isConnected) style = mountStyle('mcb-code-style', css);
  if (!obs) {
    obs = new MutationObserver(changed);
    obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'data-language', 'data-lang', 'language', 'aria-label', 'title', 'download', 'data-mcb-md'] });
    if (typeof ResizeObserver !== 'undefined') ro = new ResizeObserver((es) => { for (const { target } of es) if (target instanceof HTMLPreElement && target.dataset.mcbWrap === 'true') blocks.get(target)?.updateGutter(); });
  }
  rescan = true; lastHref = location.href;
  if (document.body) flush(); else schedule();
}

function dispose(): void {
  obs?.disconnect(); obs = undefined; ro?.disconnect(); ro = undefined;
  cancelAnimationFrame(frame); frame = 0; rescan = false; lastHref = ''; dirty.clear();
  for (const b of blocks.values()) b.dispose(); blocks.clear(); style?.remove(); style = undefined;
}

export const codeBlockPlugin: FeaturePlugin = {
  id: 'code-block', name: '代码块美化', init: apply,
  // Own observer already tracks code blocks incrementally; a full rescan is only for route/config.
  onRefresh(ctx) {
    const next = ctx.getConfig();
    if (!obs || !style?.isConnected || location.href !== lastHref || watchKeys.some(k => next[k] !== config[k])) return apply(ctx);
    syncTone(ctx.isDark());
    if (dirty.size || rescan) schedule();
  },
  onAppearance(ctx) {
    const next = ctx.getConfig();
    if ((next.phycatCustomId && next.codeTheme === 'auto') || watchKeys.some(k => next[k] !== config[k])) apply(ctx);
    else syncTone(ctx.isDark());
  },
  dispose,
};
