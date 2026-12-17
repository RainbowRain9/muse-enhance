// 导出窗口（EXPORT_DESIGN §12.4/§12.6）：自生节点、焦点陷阱、Esc 关闭恢复焦点；
// 图片链接每次单独确认（默认关、不持久化）；有降级警告时先展开摘要确认再下载。
import { mountStyle } from '../../core/dom';
import { exportCss } from '../../styles';
import type { ExportConfig } from '../../types/config';
import type { ExportWarning, ExportWarningCode } from '../../types/export';
import { el, trapTab } from '../../ui/controls';
import { renderJson } from './json';
import { renderMarkdown } from './markdown';
import { byteLength, downloadText } from './output';
import { defaultFilename, EXPORT_LIMITS, sanitizeFilename } from './policy';
import { ExportSession } from './session';

const ROLE_LABEL = { user: '用户', assistant: '助手', tool: '工具', unknown: '未知角色' } as const;
const WARN_LABEL: Partial<Record<ExportWarningCode, string>> = {
  HISTORY_PARTIAL: '存在未采集的历史消息', MESSAGE_CHANGED: '采集期间消息发生变化', MESSAGE_STREAMING: '包含仍在生成的内容',
  ROLE_UNKNOWN: '部分消息角色无法判定', TEXT_FALLBACK: '部分内容降级为纯文本', MATH_FALLBACK: '部分公式未能恢复 LaTeX 源',
  TABLE_FALLBACK: '部分表格降级呈现', IMAGE_OMITTED: '图片未嵌入（未保留地址）', FILE_METADATA_ONLY: '附件仅保留文件信息',
  TOOL_SUMMARY_ONLY: '工具调用仅保留摘要', UNSUPPORTED_BLOCK: '含无法识别的内容块', LIMIT_REACHED: '达到采集上限',
  ORDER_UNVERIFIED: '消息顺序无法确认', ID_CONFLICT: '消息标识冲突，已保留全部条目',
};
export function warningSummary(warnings: ExportWarning[]): string[] {
  const counts = new Map<ExportWarningCode, number>();
  for (const w of warnings) if (w.code !== 'HISTORY_UNVERIFIED') counts.set(w.code, (counts.get(w.code) ?? 0) + (w.count ?? 1));
  return [...counts].map(([code, n]) => `${WARN_LABEL[code] ?? code}${n > 1 ? `（${n} 处）` : ''}`);
}
const ensureStyle = (): void => { if (!document.getElementById('mcb-export-style')) mountStyle('mcb-export-style', exportCss); };
const host = (): HTMLElement | null => document.getElementById('mcb-root') ?? document.body;

let current: { root: HTMLElement; session: ExportSession; close: () => void } | null = null;
export const isExportDialogOpen = (): boolean => !!current?.root.isConnected;
/** 路由变化时由插件调用：任务 stale 并关闭窗口，不在新会话里下载旧内容。 */
export function checkExportRoute(): void {
  if (current && !current.session.checkRoute() && current.session.state === 'stale') current.close();
}
export function closeExportDialog(): void { current?.close(); }

/** 复制失败回退：只读文本框手动复制（单条复制与整段共用）。 */
export function showCopyFallback(text: string): void {
  ensureStyle();
  document.getElementById('mcb-export-copy')?.remove();
  const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const root = el(`<div id="mcb-export-copy" class="mcb-export-backdrop" data-mcb-gen="1"><section class="mcb-export-card" role="dialog" aria-modal="true" aria-label="手动复制">
    <div class="mcb-export-head"><h3>复制失败，请手动复制</h3><button type="button" class="mcb-export-x" aria-label="关闭">×</button></div>
    <textarea class="mcb-export-copy-text" readonly aria-label="待复制内容"></textarea>
    <p class="mcb-export-note">内容已选中，按 Ctrl/Cmd+C 复制。</p></section></div>`);
  const area = root.querySelector<HTMLTextAreaElement>('textarea')!;
  area.value = text;
  const close = (): void => { root.remove(); document.removeEventListener('keydown', onKey, true); prev?.focus({ preventScroll: true }); };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') trapTab(e, root);
  };
  root.querySelector('button')!.onclick = close;
  root.addEventListener('pointerdown', (e) => { if (e.target === root) close(); });
  document.addEventListener('keydown', onKey, true);
  host()?.appendChild(root);
  area.focus({ preventScroll: true });
  area.select();
}

export function openExportDialog(cfg: ExportConfig): HTMLElement | null {
  if (current?.root.isConnected) { current.root.querySelector<HTMLElement>('.mcb-export-card')?.focus({ preventScroll: true }); return current.root; }
  const mount = host();
  if (!mount) return null;
  ensureStyle();
  const prevFocus = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  const session = new ExportSession();
  let scope: 'loaded' | 'selected' = 'loaded';
  let format: ExportConfig['exportFormat'] = cfg.exportFormat;
  let keepImages = false; // 每次单独确认：默认关、不持久化（§13.3）
  let reviewed = false;
  const root = el(`<div id="mcb-export" class="mcb-export-backdrop" data-mcb-gen="1"><section class="mcb-export-card" role="dialog" aria-modal="true" aria-label="导出对话" tabindex="-1">
    <div class="mcb-export-head"><h3>导出对话</h3><button type="button" class="mcb-export-x" data-act="close" aria-label="关闭导出窗口">×</button></div>
    <div class="mcb-export-status" role="status" aria-live="polite"></div>
    <div class="mcb-export-row"><span>导出范围</span><div class="mcb-export-seg" role="group" aria-label="导出范围">
      <button type="button" data-scope="loaded">全部已加载</button><button type="button" data-scope="selected">勾选消息</button></div>
      <button type="button" class="mcb-export-btn" data-act="reindex">重新采集</button></div>
    <div class="mcb-export-pick" hidden><div class="mcb-export-row"><span data-pick-count></span><span>
      <button type="button" class="mcb-export-btn" data-act="all">全选</button>
      <button type="button" class="mcb-export-btn" data-act="none">清空</button></span></div>
      <div class="mcb-export-list" role="group" aria-label="勾选要导出的消息"></div></div>
    <div class="mcb-export-row"><span>文件格式</span><div class="mcb-export-seg" role="group" aria-label="文件格式">
      <button type="button" data-format="markdown">Markdown</button><button type="button" data-format="json">JSON</button></div></div>
    <label class="mcb-export-field">标题<input type="text" data-field="title" value="Muse 对话导出"></label>
    <label class="mcb-export-field">文件名<span class="mcb-export-name"><input type="text" data-field="filename"><span data-ext></span></span></label>
    <div class="mcb-export-opts">
      <label><input type="checkbox" data-opt="frontmatter">包含 Obsidian 元数据</label>
      <label><input type="checkbox" data-opt="timestamps">包含消息时间</label>
      <label><input type="checkbox" data-opt="images">保留可用的外部图片链接</label>
      <p class="mcb-export-note" data-image-note hidden>开启后，打开导出文件时可能访问远程服务器加载图片，链接也可能过期或失效；本次确认不保存。</p>
    </div>
    <details class="mcb-export-warnings" hidden><summary></summary><ul></ul></details>
    <p class="mcb-export-note">导出内容可能包含隐私和凭据，请核对所选消息后再保存或分享。图片与来源链接每次导出时单独确认。</p>
    <div class="mcb-export-foot"><button type="button" class="mcb-export-btn" data-act="close">取消</button>
      <button type="button" class="mcb-export-primary" data-act="export"></button></div>
  </section></div>`);
  const q = <T extends HTMLElement = HTMLElement>(sel: string): T => root.querySelector<T>(sel)!;
  const statusEl = q('.mcb-export-status'), pickEl = q('.mcb-export-pick'), listEl = q('.mcb-export-list');
  const exportBtn = q<HTMLButtonElement>('[data-act="export"]');
  const filenameEl = q<HTMLInputElement>('[data-field="filename"]'), titleEl = q<HTMLInputElement>('[data-field="title"]');
  const opt = (name: string): HTMLInputElement => q<HTMLInputElement>(`[data-opt="${name}"]`);
  filenameEl.value = defaultFilename(format).replace(/\.(md|json)$/, '');
  opt('frontmatter').checked = cfg.exportFrontmatter;
  opt('timestamps').checked = cfg.exportTimestamps;

  const chosen = () => (scope === 'loaded' ? session.refs : session.refs.filter((r) => session.selected.has(r.key)));
  const invalidate = (): void => { reviewed = false; session.invalidate(); };
  const renderList = (): void => {
    listEl.replaceChildren(...session.refs.map((ref) => {
      const row = el('<label class="mcb-export-item"><input type="checkbox"><span></span></label>');
      const box = row.querySelector('input')!;
      box.checked = session.selected.has(ref.key);
      box.dataset.key = ref.key;
      box.onchange = () => { if (box.checked) session.selected.add(ref.key); else session.selected.delete(ref.key); invalidate(); render(); };
      row.querySelector('span')!.textContent = `${String(ref.order + 1).padStart(2, '0')} ${ROLE_LABEL[ref.role]} ${ref.preview || '（无预览）'}${ref.streaming ? '（生成中）' : ''}`;
      return row;
    }));
  };
  const render = (): void => {
    const n = session.refs.length, count = chosen().length;
    const stale = session.state === 'stale';
    statusEl.textContent = stale ? '会话已切换，本次导出已取消。'
      : !session.found ? '未找到可导出的对话：当前页面没有已加载的消息。'
      : `当前已加载 ${n} 条消息，无法确认是否包含全部历史。${session.streamingCount ? '最后一条回复仍在生成，导出的是当前内容。' : ''}${session.limit ? ` ${session.limit}` : ''}`;
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-scope]')) {
      const on = b.dataset.scope === scope;
      b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); b.disabled = !session.found || stale;
    }
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-format]')) {
      const on = b.dataset.format === format;
      b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on));
    }
    pickEl.hidden = scope !== 'selected' || !session.found;
    q('[data-pick-count]').textContent = `已选择 ${session.selected.size} / ${n}`;
    q('[data-ext]').textContent = format === 'json' ? '.json' : '.md';
    opt('frontmatter').disabled = format === 'json';
    opt('timestamps').disabled = format === 'json';
    q('[data-image-note]').hidden = !keepImages;
    const warnings = warningSummary(session.snapshot
      ? [...session.snapshot.warnings, ...session.snapshot.messages.flatMap((m) => m.warnings)] : session.warnings);
    const box = q<HTMLDetailsElement>('.mcb-export-warnings');
    box.hidden = !warnings.length;
    if (warnings.length) {
      box.querySelector('summary')!.textContent = `降级警告（${warnings.length} 项）`;
      box.querySelector('ul')!.replaceChildren(...warnings.map((w) => { const li = document.createElement('li'); li.textContent = w; return li; }));
    }
    const blocked = !session.found || stale || count === 0 || (scope === 'loaded' && session.truncated) || session.state === 'collecting';
    exportBtn.disabled = blocked;
    exportBtn.textContent = session.state === 'collecting' ? '正在采集…'
      : reviewed && session.snapshot ? `确认导出 ${count} 条` : `导出 ${count} 条`;
  };
  const close = (): void => {
    if (current?.root === root) current = null;
    session.close();
    document.removeEventListener('keydown', onKey, true);
    root.remove();
    prevFocus?.focus({ preventScroll: true });
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') trapTab(e, root);
  };
  const doExport = async (): Promise<void> => {
    if (reviewed && session.snapshot) return download();
    const snapshot = await session.collect(chosen(), {
      scope, title: titleEl.value.trim() || 'Muse 对话导出', imagePolicy: keepImages ? 'link' : 'placeholder',
    });
    if (!snapshot) { render(); return; }
    const warnings = warningSummary([...snapshot.warnings, ...snapshot.messages.flatMap((m) => m.warnings)]);
    if (warnings.length) { reviewed = true; render(); q<HTMLDetailsElement>('.mcb-export-warnings').open = true; return; }
    download();
  };
  const download = (): void => {
    const snapshot = session.snapshot;
    if (!snapshot || !session.checkRoute()) { render(); return; }
    const text = format === 'json' ? renderJson(snapshot)
      : renderMarkdown(snapshot, { frontmatter: opt('frontmatter').checked, timestamps: opt('timestamps').checked });
    if (byteLength(text) > EXPORT_LIMITS.totalBytes) {
      session.limit = `生成文件超过 ${EXPORT_LIMITS.totalBytes / 1024 / 1024} MiB 上限，未下载，请改选较小范围。`;
      invalidate(); render(); return;
    }
    downloadText(sanitizeFilename(filenameEl.value, format), text,
      format === 'json' ? 'application/json;charset=utf-8' : 'text/markdown;charset=utf-8');
    close();
  };
  root.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (t === root) return close();
    const scopeBtn = t?.closest<HTMLButtonElement>('[data-scope]');
    if (scopeBtn && !scopeBtn.disabled) {
      const next = scopeBtn.dataset.scope as typeof scope;
      if (next !== scope) { scope = next; if (scope === 'selected') session.selected.clear(); invalidate(); render(); }
      return;
    }
    const formatBtn = t?.closest<HTMLButtonElement>('[data-format]');
    if (formatBtn) { format = formatBtn.dataset.format as typeof format; invalidate(); render(); return; }
    const act = t?.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'close') close();
    else if (act === 'reindex') { session.reindex(); invalidate(); renderList(); render(); }
    else if (act === 'all') { session.selected = new Set(session.refs.map((r) => r.key)); invalidate(); renderList(); render(); }
    else if (act === 'none') { session.selected.clear(); invalidate(); renderList(); render(); }
    else if (act === 'export' && !exportBtn.disabled) { render(); void doExport(); }
  });
  for (const name of ['frontmatter', 'timestamps']) opt(name).onchange = () => { invalidate(); render(); };
  opt('images').onchange = () => { keepImages = opt('images').checked; invalidate(); render(); };
  titleEl.oninput = () => { invalidate(); render(); };
  document.addEventListener('keydown', onKey, true);
  session.index();
  mount.appendChild(root);
  current = { root, session, close };
  renderList();
  render();
  q('.mcb-export-card').focus({ preventScroll: true });
  return root;
}
