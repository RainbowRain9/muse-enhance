// 导出窗口（EXPORT_DESIGN §12.4/§12.6）：自生节点、焦点陷阱、Esc 关闭恢复焦点；
// 图片链接每次单独确认（默认关、不持久化）；有降级警告时先展开摘要确认再下载。
import { mountStyle } from '../../core/dom';
import { exportCss } from '../../styles';
import { loadCustomPhycatPalettes } from '../../config/phycat-palettes';
import type { MuseConfig } from '../../types/config';
import { EXPORT_TEMPLATES, resolveExportStyle, resolvePdfStyle } from './appearance';
import type { ExportWarning, ExportWarningCode } from '../../types/export';
import { el, trapTab } from '../../ui/controls';
import { renderJson } from './json';
import { ROLE_LABEL, renderMarkdown } from './markdown';
import type { PngTheme } from './layout';
import { byteLength, downloadBlob, downloadText } from './output';
import { generatePng, harvestImages, PngLimitError } from './png';
import { cancelActivePrint, printSnapshot } from './print';
import { applySelectionToggle, enterInlineSelection } from './selection';
import { defaultFilename, EXPORT_LIMITS, pngShardFilename, sanitizeFilename } from './policy';
import { ExportSession } from './session';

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

export function openExportDialog(cfg: MuseConfig, preselected?: ReadonlySet<string>): HTMLElement | null {
  if (current?.root.isConnected) { current.root.querySelector<HTMLElement>('.mcb-export-card')?.focus({ preventScroll: true }); return current.root; }
  const mount = host();
  if (!mount) return null;
  ensureStyle();
  const prevFocus = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  const session = new ExportSession();
  let scope: 'loaded' | 'selected' = preselected?.size ? 'selected' : 'loaded';
  let pickAnchor: number | null = null;
  let format: MuseConfig['exportFormat'] = cfg.exportFormat;
  let keepImages = false; // 每次单独确认：默认关、不持久化（§13.3）
  let reviewed = false;
  // PNG（§10）：明暗默认跟随样式偏好/当前明暗、宽度默认 1080，仅本次窗口内选择；
  // 模板/配色/字体/密度取持久化样式偏好（选择器 UI 在 v0.24 批次 3），生成时冻结快照。
  let pngTheme: PngTheme = cfg.exportTone === 'light' || cfg.exportTone === 'dark' ? cfg.exportTone
    : document.documentElement.classList.contains('mcb-dark') ? 'dark' : 'light';
  let pngWidth = 1080;
  let generating = false;
  let backfilling = false;
  let historyAbort: AbortController | null = null;
  let historyNote = '';
  let dialogClosed = false;
  let genAbort: AbortController | null = null;
  let shardBlobs: Blob[] = [];
  const root = el(`<div id="mcb-export" class="mcb-export-backdrop" data-mcb-gen="1"><section class="mcb-export-card" role="dialog" aria-modal="true" aria-label="导出对话" tabindex="-1">
    <div class="mcb-export-head"><h3>导出对话</h3><button type="button" class="mcb-export-x" data-act="close" aria-label="关闭导出窗口">×</button></div>
    <div class="mcb-export-status" role="status" aria-live="polite"></div>
    <div class="mcb-export-row"><span>导出范围</span><div class="mcb-export-seg" role="group" aria-label="导出范围">
      <button type="button" data-scope="loaded">全部已加载</button><button type="button" data-scope="selected">勾选消息</button></div>
      <span><button type="button" class="mcb-export-btn" data-act="inplace">在对话中选择</button>
      <button type="button" class="mcb-export-btn" data-act="reindex">重新采集</button></span></div>
    <div class="mcb-export-history"><label><input type="checkbox" data-opt="history">允许自动滚动加载更早消息（可能触发页面自身加载；有步数与时长上限，可取消，结束后恢复位置）</label>
      <button type="button" class="mcb-export-btn" data-act="history" disabled>尝试加载更早消息</button>
      <p class="mcb-export-note">未勾选时不会滚动或采集历史；无法可靠判定滚动容器或消息标识时不自动滚动，请手动上滚加载后点「重新采集」。补采后仍无法证明包含全部历史。</p></div>
    <div class="mcb-export-pick" hidden><div class="mcb-export-row"><span data-pick-count></span><span>
      <button type="button" class="mcb-export-btn" data-act="all">全选</button>
      <button type="button" class="mcb-export-btn" data-act="none">清空</button>
      <button type="button" class="mcb-export-btn" data-act="invert">反选</button></span></div>
      <p class="mcb-export-note">Shift 点击可范围选择。</p>
      <div class="mcb-export-list" role="group" aria-label="勾选要导出的消息"></div></div>
    <div class="mcb-export-row"><span>文件格式</span><div class="mcb-export-seg" role="group" aria-label="文件格式">
      <button type="button" data-format="markdown">Markdown</button><button type="button" data-format="json">JSON</button><button type="button" data-format="png">PNG 长图</button><button type="button" data-format="pdf">PDF 打印</button></div></div>
    <p class="mcb-export-note" data-pdf-note hidden>将打开浏览器打印窗口，在里面选择「另存为 PDF」保存；脚本无法确认你是否已经保存。</p>
    <div class="mcb-export-row" data-png-row hidden><span>视觉样式</span><div class="mcb-export-seg" role="group" aria-label="长图主题">
      <button type="button" data-png-theme="light">浅色</button><button type="button" data-png-theme="dark">深色</button></div>
      <div class="mcb-export-seg" role="group" aria-label="长图宽度" data-png-widths>
      <button type="button" data-png-width="720">720</button><button type="button" data-png-width="1080">1080</button><button type="button" data-png-width="1440">1440</button></div></div>
    <div class="mcb-export-shards" hidden></div>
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
  filenameEl.value = defaultFilename(format).replace(/\.(md|json|png|pdf)$/, '');
  opt('frontmatter').checked = cfg.exportFrontmatter;
  opt('timestamps').checked = cfg.exportTimestamps;

  const chosen = () => (scope === 'loaded' ? session.refs : session.refs.filter((r) => session.selected.has(r.key)));
  const clearShards = (): void => { shardBlobs = []; const box = q('.mcb-export-shards'); box.hidden = true; box.replaceChildren(); };
  const invalidate = (): void => { reviewed = false; genAbort?.abort(); clearShards(); session.invalidate(); };
  const renderList = (): void => {
    listEl.replaceChildren(...session.refs.map((ref, index) => {
      const row = el('<label class="mcb-export-item"><input type="checkbox"><span></span></label>');
      const box = row.querySelector('input')!;
      box.checked = session.selected.has(ref.key);
      box.dataset.key = ref.key;
      box.onclick = (e) => {
        // 点击后 checked 已翻转，先还原再走统一切换逻辑（与原位勾选同一口径，含 Shift 范围）。
        box.checked = session.selected.has(ref.key);
        pickAnchor = applySelectionToggle(session.selected, session.refs.map((r) => r.key), pickAnchor, index, e.shiftKey);
        for (const b of listEl.querySelectorAll<HTMLInputElement>('input')) b.checked = session.selected.has(b.dataset.key ?? '');
        invalidate(); render();
      };
      row.querySelector('span')!.textContent = `${String(ref.order + 1).padStart(2, '0')} ${ROLE_LABEL[ref.role]} ${ref.preview || '（无预览）'}${ref.streaming ? '（生成中）' : ''}`;
      return row;
    }));
  };
  const render = (): void => {
    const n = session.refs.length, count = chosen().length;
    const stale = session.state === 'stale';
    statusEl.textContent = stale ? '会话已切换，本次导出已取消。'
      : !session.found ? '未找到可导出的对话：当前页面没有已加载的消息。'
      : `${session.coverage === 'partial' ? `当前已采集 ${n} 条消息，存在未采集内容，未全部采集。` : `当前已加载 ${n} 条消息，无法确认是否包含全部历史。`}${session.streamingCount ? '最后一条回复仍在生成，导出的是当前内容。' : ''}${session.limit ? ` ${session.limit}` : ''}${historyNote ? ` ${historyNote}` : ''}`;
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-scope]')) {
      const on = b.dataset.scope === scope;
      b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); b.disabled = !session.found || stale || backfilling;
    }
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-format]')) {
      const on = b.dataset.format === format;
      b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); b.disabled = backfilling;
    }
    const historyBtn = q<HTMLButtonElement>('[data-act="history"]');
    historyBtn.disabled = backfilling ? false : (!session.found || stale || generating || !opt('history').checked);
    historyBtn.textContent = backfilling ? '取消补采' : '尝试加载更早消息';
    opt('history').disabled = backfilling || !session.found || stale;
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-act="inplace"],[data-act="reindex"]')) b.disabled = backfilling;
    pickEl.hidden = scope !== 'selected' || !session.found;
    q('[data-pick-count]').textContent = `已选择 ${session.selected.size} / ${n}`;
    q('[data-ext]').textContent = format === 'json' ? '.json' : format === 'png' ? '.png' : format === 'pdf' ? '.pdf' : '.md';
    q('[data-png-row]').hidden = format !== 'png' && format !== 'pdf';
    q('[data-png-widths]').hidden = format !== 'png';
    const pdfNote = q('[data-pdf-note]');
    pdfNote.hidden = format !== 'pdf';
    if (format === 'pdf') pdfNote.textContent = '将打开浏览器打印窗口，在里面选择「另存为 PDF」保存；脚本无法确认你是否已经保存。'
      + (EXPORT_TEMPLATES[cfg.exportLayout].pdf ? '' : `当前「${EXPORT_TEMPLATES[cfg.exportLayout].label}」风格不支持 PDF，将按阅读长图版式打印（配色保留）。`)
      + (pngTheme === 'dark' ? '深色打印请在打印窗口开启「背景图形」，否则底色可能不显示。' : '');
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-png-theme]')) {
      const on = b.dataset.pngTheme === pngTheme;
      b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on));
    }
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-png-width]')) {
      const on = Number(b.dataset.pngWidth) === pngWidth;
      b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on));
    }
    opt('frontmatter').disabled = format !== 'markdown';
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
    const blocked = backfilling || generating || shardBlobs.length > 0 || !session.found || stale || count === 0 || (scope === 'loaded' && session.truncated) || session.state === 'collecting';
    exportBtn.disabled = blocked;
    exportBtn.textContent = generating ? (format === 'pdf' ? '正在准备打印…' : '正在生成长图…')
      : session.state === 'collecting' ? '正在采集…'
      : format === 'pdf' ? `${reviewed && session.snapshot ? '确认打印' : '打印 / 保存 PDF'}（${count} 条）`
      : reviewed && session.snapshot ? `确认导出 ${count} 条` : `导出 ${count} 条`;
  };
  const close = (): void => {
    dialogClosed = true;
    if (current?.root === root) current = null;
    genAbort?.abort(); genAbort = null; historyAbort?.abort(); historyAbort = null; clearShards();
    session.close();
    document.removeEventListener('keydown', onKey, true);
    root.remove();
    prevFocus?.focus({ preventScroll: true });
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') trapTab(e, root);
  };
  const doHistory = async (): Promise<void> => {
    if (backfilling) { historyAbort?.abort(); return; } // 补采中按钮即取消
    if (!opt('history').checked) return; // 显式授权门禁：未勾选零滚动零采集
    invalidate(); session.limit = null;
    backfilling = true; historyAbort = new AbortController();
    historyNote = '正在补采更早消息…';
    render();
    try {
      const result = await session.backfill(true, keepImages ? 'link' : 'placeholder', historyAbort.signal,
        (p) => { historyNote = `正在补采…已发现 ${p.total} 条（新增 ${p.added} 条，第 ${p.steps} 步）。`; if (!dialogClosed) render(); });
      if (dialogClosed || !result) return;
      const tally = `新增 ${result.added} 条，共 ${result.refs.length} 条`;
      historyNote = result.outcome === 'unsupported'
        ? `未自动补采：${result.reason ?? '无法可靠判定'}。请手动上滚加载更早消息后点「重新采集」。`
        : result.outcome === 'exhausted'
          ? `补采结束：${tally}；已恢复滚动位置，仍无法确认是否包含全部历史。`
          : result.outcome === 'limit'
            ? `补采达到上限（${result.reason ?? '上限'}）：${tally}，存在未采集内容，未全部采集；已恢复滚动位置。`
            : result.outcome === 'identity-lost'
              ? `补采停止（${result.reason ?? '身份无法衔接'}）：${tally}，存在未采集内容，未全部采集。`
              : `补采已${result.outcome === 'interrupted' ? '因你的滚动操作停止' : '取消'}：${tally}，存在未采集内容，未全部采集；已恢复滚动位置。`;
      renderList();
    } finally {
      backfilling = false; historyAbort = null;
      opt('history').checked = false; // 授权只对本次补采有效，不保留、不持久化
      if (!dialogClosed) render();
    }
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
  const downloadPng = async (): Promise<void> => {
    const snapshot = session.snapshot;
    if (!snapshot || !session.checkRoute()) { render(); return; }
    generating = true; genAbort = new AbortController(); render();
    try {
      const { bitmaps, aspects } = harvestImages(chosen(), snapshot);
      const conservative = window.innerWidth < 720 || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
      const style = resolveExportStyle(cfg, { tone: pngTheme, dark: pngTheme === 'dark', customPalettes: loadCustomPhycatPalettes() });
      const { blobs, error } = await generatePng(snapshot,
        { width: pngWidth, theme: pngTheme, style, timestamps: opt('timestamps').checked, conservative, bitmaps, aspects },
        genAbort.signal);
      if (!session.checkRoute()) return;
      if (!blobs.length) { session.limit = error ?? '长图生成失败，请改用更窄宽度或减少选择范围。'; invalidate(); return; }
      if (blobs.length === 1 && !error) { downloadBlob(pngShardFilename(filenameEl.value, 0, 1), blobs[0]); close(); return; }
      shardBlobs = blobs;
      if (error) session.limit = error;
      const box = q('.mcb-export-shards');
      box.hidden = false;
      const note = document.createElement('p');
      note.className = 'mcb-export-note';
      note.textContent = `长图已生成 ${blobs.length} 张，逐张点击下载（避免浏览器拦截连续下载）。`;
      box.replaceChildren(note, ...blobs.map((blob, i) => {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'mcb-export-btn'; btn.dataset.shard = String(i);
        btn.textContent = `下载第 ${i + 1} / ${blobs.length} 张`;
        btn.onclick = () => downloadBlob(pngShardFilename(filenameEl.value, i, blobs.length), blob);
        return btn;
      }));
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return; // 取消/关闭/路由切换：零残留，不下载
      session.limit = e instanceof PngLimitError ? e.message : '长图生成失败，请改用更窄宽度、减少选择范围或导出 Markdown。';
      invalidate();
    } finally { generating = false; if (current?.root === root) render(); }
  };
  const download = (): void => {
    if (format === 'png') { void downloadPng(); return; }
    if (format === 'pdf') {
      const snapshot = session.snapshot;
      if (!snapshot || !session.checkRoute()) { render(); return; }
      generating = true; render();
      void printSnapshot(snapshot, {
        theme: pngTheme, timestamps: opt('timestamps').checked,
        style: resolvePdfStyle(cfg, { tone: pngTheme, dark: pngTheme === 'dark', customPalettes: loadCustomPhycatPalettes() }),
        title: titleEl.value.trim() || 'Muse 对话导出',
        docTitle: sanitizeFilename(filenameEl.value, 'pdf').replace(/\.pdf$/, ''),
      }).then(() => { if (dialogClosed) cancelActivePrint(); else close(); }) // 打印文档独立存活，afterprint/超时清理；不提示「已保存」（§11.2）
        .catch((e: unknown) => {
          session.limit = e instanceof Error ? e.message : '打印文档生成失败，请改用 Markdown。';
        })
        .finally(() => { generating = false; if (current?.root === root) render(); });
      return;
    }
    const snapshot = session.snapshot;
    if (!snapshot || !session.checkRoute()) { render(); return; }
    const text = format === 'json' ? renderJson(snapshot)
      : renderMarkdown(snapshot, { frontmatter: opt('frontmatter').checked, timestamps: opt('timestamps').checked, style: cfg.exportMdStyle });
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
      if (next !== scope) { scope = next; pickAnchor = null; if (scope === 'selected') session.selected.clear(); invalidate(); render(); }
      return;
    }
    const formatBtn = t?.closest<HTMLButtonElement>('[data-format]');
    if (formatBtn) { format = formatBtn.dataset.format as typeof format; invalidate(); render(); return; }
    const themeBtn = t?.closest<HTMLButtonElement>('[data-png-theme]');
    if (themeBtn) { pngTheme = themeBtn.dataset.pngTheme as PngTheme; invalidate(); render(); return; }
    const widthBtn = t?.closest<HTMLButtonElement>('[data-png-width]');
    if (widthBtn) { pngWidth = Number(widthBtn.dataset.pngWidth); invalidate(); render(); return; }
    const act = t?.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'close') close();
    else if (act === 'history') { void doHistory(); }
    else if (act === 'reindex') { session.reindex(); invalidate(); renderList(); render(); }
    else if (act === 'all') { session.selected = new Set(session.refs.map((r) => r.key)); pickAnchor = null; invalidate(); renderList(); render(); }
    else if (act === 'none') { session.selected.clear(); pickAnchor = null; invalidate(); renderList(); render(); }
    else if (act === 'invert') {
      session.selected = new Set(session.refs.map((r) => r.key).filter((k) => !session.selected.has(k)));
      pickAnchor = null; invalidate(); renderList(); render();
    } else if (act === 'inplace') {
      const pre = scope === 'selected' ? new Set(session.selected) : undefined;
      close();
      if (!enterInlineSelection({ preselected: pre, onExport: (keys) => openExportDialog(cfg, keys) })) openExportDialog(cfg, pre);
    }
    else if (act === 'export' && !exportBtn.disabled) { render(); void doExport(); }
  });
  for (const name of ['frontmatter', 'timestamps']) opt(name).onchange = () => { invalidate(); render(); };
  opt('history').onchange = () => { render(); };
  opt('images').onchange = () => { keepImages = opt('images').checked; invalidate(); render(); };
  titleEl.oninput = () => { invalidate(); render(); };
  document.addEventListener('keydown', onKey, true);
  session.index();
  if (preselected?.size) {
    const keys = new Set(session.refs.map((r) => r.key));
    session.selected = new Set([...preselected].filter((k) => keys.has(k)));
    if (!session.selected.size) scope = 'loaded';
  }
  mount.appendChild(root);
  current = { root, session, close };
  renderList();
  render();
  q('.mcb-export-card').focus({ preventScroll: true });
  return root;
}
