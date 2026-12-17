// 原位勾选（EXPORT_DESIGN §12.5）：进入「在对话中选择」后才建覆盖控件，未启用零成本；
// 选择状态只活在内存，Esc/退出/路由切换/dispose 全部清理，不落盘、不自动带出相邻消息。
// Shift 点击或长按做范围选择；新消息默认未选；与导出窗口勾选经 preselected/onExport 互通。
import { mountStyle } from '../../core/dom';
import { exportCss } from '../../styles';
import type { MessageRef } from '../../types/export';
import { discoverMessages, MESSAGE_SELECTOR, messageRefFor } from './discover';
import { ROLE_LABEL } from './markdown';


/**
 * 勾选切换纯逻辑（窗口列表与原位勾选共用）：普通点击切换单条并设锚点；
 * 范围模式把目标条的新状态批量应用到锚点..目标区间，锚点不变（可连续扩选）。
 * 返回新锚点。只改 selected，不自动带出区间外相邻消息（I12）。
 */
export function applySelectionToggle(
  selected: Set<string>, keys: readonly string[], anchor: number | null, index: number, range: boolean,
): number | null {
  const key = keys[index];
  if (key === undefined) return anchor;
  const target = !selected.has(key);
  if (range && anchor !== null && keys[anchor] !== undefined) {
    const [lo, hi] = anchor < index ? [anchor, index] : [index, anchor];
    for (let i = lo; i <= hi; i++) { if (target) selected.add(keys[i]); else selected.delete(keys[i]); }
    return anchor;
  }
  if (target) selected.add(key); else selected.delete(key);
  return index;
}

export interface InlineSelectionOptions {
  preselected?: ReadonlySet<string>;
  preselectElement?: Element;
  onExport: (selected: Set<string>) => void;
}

interface Active {
  href: string;
  container: HTMLElement;
  keys: string[];
  selected: Set<string>;
  anchor: number | null;
  buttons: Map<string, HTMLButtonElement>;
  refs: Map<string, MessageRef>;
  bar: HTMLElement;
  countEl: HTMLElement;
  exportBtn: HTMLButtonElement;
  observer: MutationObserver;
  prevFocus: HTMLElement | null;
  onExport: (selected: Set<string>) => void;
}
let active: Active | null = null;
export const isInlineSelecting = (): boolean => !!active;

const ensureStyle = (): void => { if (!document.getElementById('mcb-export-style')) mountStyle('mcb-export-style', exportCss); };
// 恢复宿主消息根被我们改过的 position（仅当我们写过且现值仍是我们写的值）。
const touchedPosition = new WeakMap<HTMLElement, string>();

function syncOne(a: Active, key: string): void {
  const btn = a.buttons.get(key), ref = a.refs.get(key);
  if (!btn || !ref) return;
  const on = a.selected.has(key);
  btn.classList.toggle('is-on', on);
  btn.setAttribute('aria-checked', String(on));
  btn.textContent = on ? '✓' : '';
  if (on) ref.element.dataset.mcbExportSelected = '1';
  else delete ref.element.dataset.mcbExportSelected;
}
function syncBar(a: Active): void {
  // 虚拟列表卸载的本地身份消息不可靠，剪掉其选择；宿主 ID 消息保留（重挂后仍认）。
  for (const key of [...a.selected]) {
    const ref = a.refs.get(key);
    if (key.startsWith('local-') && ref && !ref.element.isConnected) a.selected.delete(key);
  }
  a.countEl.textContent = `已选 ${a.selected.size} 条`;
  a.exportBtn.disabled = a.selected.size === 0;
  a.exportBtn.textContent = `导出所选 ${a.selected.size} 条`;
}
function syncAll(a: Active): void { for (const key of a.keys) syncOne(a, key); syncBar(a); }

function decorate(a: Active, ref: MessageRef): void {
  if (a.buttons.has(ref.key)) return;
  if (ref.element.querySelector(':scope > [data-mcb-export-check]')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.dataset.mcbGen = '1';
  btn.dataset.mcbExportCheck = ref.key;
  btn.className = 'mcb-export-check';
  btn.setAttribute('role', 'checkbox');
  btn.setAttribute('aria-label', `选择第 ${ref.order + 1} 条消息（${ROLE_LABEL[ref.role]}）`);
  let downAt = 0;
  btn.addEventListener('pointerdown', () => { downAt = Date.now(); });
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const range = e.shiftKey || (downAt > 0 && Date.now() - downAt > 450); // 长按 = 范围选择（手机无 Shift）
    downAt = 0;
    const index = a.keys.indexOf(ref.key);
    a.anchor = applySelectionToggle(a.selected, a.keys, a.anchor, index, range);
    syncAll(a);
  });
  if (!touchedPosition.has(ref.element)) {
    const pos = typeof getComputedStyle === 'function' ? getComputedStyle(ref.element).position : '';
    if (!pos || pos === 'static') { touchedPosition.set(ref.element, ref.element.style.position); ref.element.style.position = 'relative'; }
  }
  ref.element.appendChild(btn);
  a.buttons.set(ref.key, btn);
  a.refs.set(ref.key, ref);
  syncOne(a, ref.key);
}

/** 进入原位勾选；找不到对话或已在勾选中返回 false（不建任何节点）。 */
export function enterInlineSelection(opts: InlineSelectionOptions): boolean {
  if (active) return false;
  const found = discoverMessages();
  if (!found?.refs.length) return false;
  ensureStyle();
  const bar = document.createElement('div');
  bar.id = 'mcb-export-select';
  bar.dataset.mcbGen = '1';
  bar.setAttribute('role', 'toolbar');
  bar.tabIndex = -1;
  bar.setAttribute('aria-label', '在对话中选择要导出的消息');
  const countEl = document.createElement('span');
  countEl.className = 'mcb-export-select-count';
  const hint = document.createElement('span');
  hint.className = 'mcb-export-select-hint';
  hint.textContent = 'Shift 点击或长按可范围选择';
  const mkBtn = (label: string, act: string): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'mcb-export-btn'; b.dataset.act = act; b.textContent = label;
    return b;
  };
  const exportBtn = mkBtn('导出所选 0 条', 'export');
  exportBtn.className = 'mcb-export-primary';
  bar.append(countEl, hint, mkBtn('全选', 'all'), mkBtn('清空', 'none'), mkBtn('反选', 'invert'), exportBtn, mkBtn('退出', 'exit'));
  const keys = found.refs.map((r) => r.key);
  const selected = new Set([...(opts.preselected ?? [])].filter((k) => keys.includes(k)));
  if (opts.preselectElement) {
    const hit = found.refs.find((r) => r.element === opts.preselectElement || r.element.contains(opts.preselectElement!));
    if (hit) selected.add(hit.key);
  }
  const a: Active = {
    href: location.href, container: found.container, keys, selected, anchor: null,
    buttons: new Map(), refs: new Map(), bar, countEl, exportBtn,
    observer: null as unknown as MutationObserver,
    prevFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null,
    onExport: opts.onExport,
  };
  active = a;
  for (const ref of found.refs) decorate(a, ref);
  bar.addEventListener('click', (e) => {
    const act = (e.target instanceof Element ? e.target.closest<HTMLElement>('[data-act]') : null)?.dataset.act;
    if (act === 'all') { for (const k of a.keys) if (a.refs.get(k)?.element.isConnected) a.selected.add(k); }
    else if (act === 'none') a.selected.clear();
    else if (act === 'invert') {
      for (const k of a.keys) {
        if (!a.refs.get(k)?.element.isConnected) continue;
        if (a.selected.has(k)) a.selected.delete(k); else a.selected.add(k);
      }
    } else if (act === 'exit') { exitInlineSelection(); return; }
    else if (act === 'export') {
      if (!a.selected.size) return;
      const chosen = new Set(a.selected);
      const done = a.onExport;
      exitInlineSelection();
      done(chosen);
      return;
    } else return;
    a.anchor = null;
    syncAll(a);
  });
  // 新消息默认未选：仅勾选模式期间观察容器，新增消息根补挂复选框（流式 token 只做廉价过滤）。
  a.observer = new MutationObserver((records) => {
    if (active !== a) return;
    let changed = false;
    for (const r of records) {
      for (const node of r.addedNodes) {
        if (!(node instanceof HTMLElement) || node.dataset.mcbGen) continue;
        const cands = node.matches(MESSAGE_SELECTOR) ? [node] : [...node.querySelectorAll<HTMLElement>(MESSAGE_SELECTOR)];
        for (const el of cands) {
          if (el.closest('[data-mcb-export-check]') || [...a.refs.values()].some((ref) => ref.element === el || ref.element.contains(el))) continue;
          const ref = messageRefFor(el);
          ref.order = a.keys.length;
          if (a.refs.has(ref.key)) ref.key = `${ref.key}#${a.keys.length}`;
          a.keys.push(ref.key);
          decorate(a, ref);
          changed = true;
        }
      }
    }
    if (changed) syncBar(a);
  });
  a.observer.observe(found.container, { childList: true, subtree: true });
  document.addEventListener('keydown', onKey, true);
  (document.getElementById('mcb-root') ?? document.body)?.appendChild(bar);
  syncBar(a);
  (exportBtn.disabled ? bar : exportBtn).focus({ preventScroll: true });
  return true;
}

function onKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || !active || document.getElementById('mcb-export')) return; // 导出窗口在上层时 Esc 先关窗口
  e.preventDefault();
  e.stopPropagation();
  exitInlineSelection();
}

/** 退出并 100% 清理：复选框、操作条、选中标记、宿主 position、观察器与监听。 */
export function exitInlineSelection(): void {
  const a = active;
  if (!a) return;
  active = null;
  a.observer.disconnect();
  document.removeEventListener('keydown', onKey, true);
  for (const [key, btn] of a.buttons) {
    btn.remove();
    const ref = a.refs.get(key);
    if (ref) {
      delete ref.element.dataset.mcbExportSelected;
      const prev = touchedPosition.get(ref.element);
      if (prev !== undefined && ref.element.style.position === 'relative') ref.element.style.position = prev;
      touchedPosition.delete(ref.element);
    }
  }
  a.bar.remove();
  a.selected.clear();
  a.prevFocus?.focus({ preventScroll: true });
}

/** 路由切换/聊天根卸载即退出（插件 onRefresh 调用；未启用时仅一次空判，零成本）。 */
export function checkSelectionRoute(): void {
  if (active && (location.href !== active.href || !active.container.isConnected)) exitInlineSelection();
}
