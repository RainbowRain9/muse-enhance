// 对话导出插件（EXPORT_DESIGN §4.4）：init 只注册轻量入口，不读正文。
// 单条复制按钮注入策略：MutationObserver 只监听 data-mcb-actions 属性变化（浏览器侧过滤，
// 流式正文 characterData/childList 不触发回调）+ onRefresh/onAppearance 时对已有操作区
// 幂等补挂（只查 [data-mcb-actions] 容器，不解析正文；稳态零属性抖动）。
import { mountStyle } from '../../core/dom';
import { exportCss } from '../../styles';
import type { FeatureContext, FeaturePlugin } from '../../types/config';
import { collectMessage } from './collect';
import { checkExportRoute, closeExportDialog, openExportDialog, showCopyFallback } from './dialog';
import { messageRefFor } from './discover';
import { renderMessageMarkdown } from './markdown';
import { copyText } from './output';
import { EXPORT_LIMITS } from './policy';
import { cancelActivePrint } from './print';
import { checkSelectionRoute, enterInlineSelection, exitInlineSelection } from './selection';

export { openExportDialog };

let ctx: FeatureContext | null = null;
let observer: MutationObserver | null = null;
let abort: AbortController | null = null;
let style: HTMLStyleElement | null = null;
const timers = new Map<HTMLButtonElement, ReturnType<typeof setTimeout>>();

function addButton(actions: HTMLElement): void {
  if (actions.querySelector('[data-mcb-export-btn]')) return; // 幂等：稳态不写 DOM
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.dataset.mcbGen = '1';
  btn.dataset.mcbExportBtn = '1';
  btn.setAttribute('aria-label', '复制为 Markdown');
  btn.title = '复制为 Markdown';
  btn.textContent = 'MD';
  const pick = document.createElement('button');
  pick.type = 'button';
  pick.dataset.mcbGen = '1';
  pick.dataset.mcbExportPick = '1';
  pick.setAttribute('aria-label', '在对话中选择导出');
  pick.title = '在对话中选择导出';
  pick.textContent = '选';
  actions.append(btn, pick);
}
function removeButtons(): void {
  for (const btn of document.querySelectorAll('[data-mcb-export-btn],[data-mcb-export-pick]')) btn.remove();
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
}
function syncButtons(): void {
  if (!ctx?.getConfig().exportMessageActions) { removeButtons(); return; }
  if (!style?.isConnected) style = document.getElementById('mcb-export-style') as HTMLStyleElement | null
    ?? mountStyle('mcb-export-style', exportCss);
  for (const actions of document.querySelectorAll<HTMLElement>('[data-mcb-actions]')) addButton(actions);
}
function feedback(btn: HTMLButtonElement, text: string): void {
  btn.textContent = text;
  clearTimeout(timers.get(btn));
  timers.set(btn, setTimeout(() => { btn.textContent = 'MD'; timers.delete(btn); }, 1800));
}
async function copySingle(btn: HTMLButtonElement): Promise<void> {
  const root = btn.closest<HTMLElement>('[data-message-item],[data-message-role]');
  if (!root) return;
  const message = collectMessage(messageRefFor(root), 0, 'placeholder', { remaining: EXPORT_LIMITS.totalBytes });
  const text = renderMessageMarkdown(message);
  if (!text.trim()) { feedback(btn, '无内容'); return; }
  if (await copyText(text)) {
    const degraded = message.warnings.reduce((n, w) => n + (w.count ?? 1), 0);
    feedback(btn, degraded ? `已复制（${degraded} 处降级）` : '已复制 ✓');
  } else showCopyFallback(text);
}
function enable(): void {
  if (abort) { syncButtons(); return; }
  abort = new AbortController();
  document.addEventListener('click', (e) => {
    const btn = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('[data-mcb-export-btn]') : null;
    if (btn) { void copySingle(btn); return; }
    const pick = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('[data-mcb-export-pick]') : null;
    if (pick && ctx) {
      const root = pick.closest<HTMLElement>('[data-message-item],[data-message-role]');
      const config = ctx.getConfig();
      enterInlineSelection({ preselectElement: root ?? undefined, onExport: (keys) => openExportDialog(config, keys) });
    }
  }, { signal: abort.signal });
  observer = new MutationObserver((records) => {
    if (!ctx?.getConfig().exportMessageActions) return;
    for (const r of records) {
      const el = r.target instanceof HTMLElement ? r.target : null;
      if (!el) continue;
      if (el.hasAttribute('data-mcb-actions')) addButton(el);
      else for (const b of el.querySelectorAll('[data-mcb-export-btn],[data-mcb-export-pick]')) b.remove();
    }
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mcb-actions'], subtree: true });
  syncButtons();
}
function disableActions(): void {
  observer?.disconnect(); observer = null;
  abort?.abort(); abort = null;
  removeButtons();
}
function apply(next: FeatureContext): void {
  ctx = next;
  if (next.getConfig().exportMessageActions) enable();
  else disableActions();
}
function dispose(): void {
  disableActions();
  exitInlineSelection();
  cancelActivePrint();
  closeExportDialog();
  document.getElementById('mcb-export-copy')?.remove();
  style?.remove(); style = null;
  document.getElementById('mcb-export-style')?.remove();
  ctx = null;
}
export const exportPlugin: FeaturePlugin = {
  id: 'export', name: '对话导出',
  init: apply,
  onRefresh(next) { checkExportRoute(); checkSelectionRoute(); apply(next); },
  onAppearance: apply,
  dispose,
};
