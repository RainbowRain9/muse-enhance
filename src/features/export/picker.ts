// 导出样式选择器（v0.24 批次 3，调研设计 §八）：六风格 CSS 模拟缩略图只用解析器
// style.colors 变量着色，不读正文、不建 Canvas/Blob/图片，切换零重采集；配色复用
// Phycat 16 套与自定义库，不另建颜色编辑器。选择先落本地 sel，记住开关开时才写 cfg。
import { loadCustomPhycatPalettes } from '../../config/phycat-palettes';
import { PHYCAT_THEMES } from '../../config/presets';
import { saveConfig } from '../../core/storage';
import type {
  CustomPhycatPalette, ExportDensity, ExportFontPref, ExportLayoutId, ExportMdStyle,
  ExportPaletteSource, ExportPdfPaper, ExportTonePref, MuseConfig,
} from '../../types/config';
import { el } from '../../ui/controls';
import {
  clampExportFontSize, clampExportLineHeight, clampPngWidth, EXPORT_FONT_OPTIONS,
  EXPORT_LAYOUT_IDS, EXPORT_TEMPLATES, resolveExportStyle, resolvePdfStyle,
  type ExportStyleOptions, type ResolvedExportStyle,
} from './appearance';

export interface ExportStyleSel {
  layout: ExportLayoutId; palette: ExportPaletteSource; paletteId: string;
  tone: ExportTonePref; font: ExportFontPref; density: ExportDensity;
  /** 字号/行高 0 = 自动；宽度 px；纸张/边距 mm。均是非敏感样式偏好。 */
  fontSize: number; lineHeight: number; pngWidth: number;
  pdfPaper: ExportPdfPaper; pdfMargin: number;
  mdStyle: ExportMdStyle; remember: boolean;
}
export const selFromConfig = (cfg: MuseConfig): ExportStyleSel => ({
  layout: cfg.exportLayout, palette: cfg.exportPalette, paletteId: cfg.exportPaletteId,
  tone: cfg.exportTone, font: cfg.exportFont, density: cfg.exportDensity,
  fontSize: clampExportFontSize(cfg.exportFontSize), lineHeight: clampExportLineHeight(cfg.exportLineHeight),
  pngWidth: clampPngWidth(cfg.exportPngWidth), pdfPaper: cfg.exportPdfPaper,
  pdfMargin: Math.min(28, Math.max(8, Math.round(cfg.exportPdfMargin) || 14)),
  mdStyle: cfg.exportMdStyle, remember: cfg.exportRememberStyle,
});
/** 记忆落盘（S8）：记住开写全部样式偏好；关只写开关本身，本次选择只经 opts 覆盖生效。 */
export function applyStyleSel(cfg: MuseConfig, sel: ExportStyleSel): void {
  cfg.exportRememberStyle = sel.remember;
  if (sel.remember) {
    cfg.exportLayout = sel.layout; cfg.exportPalette = sel.palette; cfg.exportPaletteId = sel.paletteId;
    cfg.exportTone = sel.tone; cfg.exportFont = sel.font; cfg.exportDensity = sel.density;
    cfg.exportFontSize = sel.fontSize; cfg.exportLineHeight = sel.lineHeight;
    cfg.exportPngWidth = sel.pngWidth; cfg.exportPdfPaper = sel.pdfPaper; cfg.exportPdfMargin = sel.pdfMargin;
    cfg.exportMdStyle = sel.mdStyle;
  }
  saveConfig(cfg);
}
export const paletteValue = (palette: ExportPaletteSource, id: string): string =>
  palette === 'phycat' || palette === 'custom' ? `${palette}:${id}` : palette;
export function parsePaletteValue(value: string): { palette: ExportPaletteSource; paletteId: string } {
  const [kind, id = ''] = value.split(/:(.*)/s).filter((s) => s !== '');
  return kind === 'phycat' || kind === 'custom' || kind === 'current'
    ? { palette: kind, paletteId: kind === 'current' ? '' : id } : { palette: 'default', paletteId: '' };
}
/** 配色下拉：模板推荐 / 跟随当前 / Phycat 16 套 / 自定义库（标签经 textContent，防注入）。 */
export function buildPaletteSelect(custom: readonly CustomPhycatPalette[], ariaLabel: string): HTMLSelectElement {
  const select = document.createElement('select');
  select.setAttribute('aria-label', ariaLabel);
  const add = (parent: HTMLElement, value: string, label: string): void => {
    const opt = document.createElement('option');
    opt.value = value; opt.textContent = label; parent.appendChild(opt);
  };
  add(select, 'default', '模板推荐（默认）');
  add(select, 'current', '跟随当前主题');
  const phy = document.createElement('optgroup'); phy.label = 'Phycat 内置配色';
  for (const t of PHYCAT_THEMES) add(phy, `phycat:${t.id}`, `Phycat · ${t.label}`);
  select.appendChild(phy);
  if (custom.length) {
    const mine = document.createElement('optgroup'); mine.label = '我的自定义配色';
    for (const p of custom) add(mine, `custom:${p.id}`, p.label);
    select.appendChild(mine);
  }
  return select;
}
const pageDark = (): boolean => document.documentElement.classList.contains('mcb-dark');
const VAR_KEYS: [string, string][] = [
  ['--tb', 'bg'], ['--tf', 'fg'], ['--tm', 'muted'], ['--ta', 'accent'], ['--tu', 'userBg'],
  ['--tc', 'codeBg'], ['--tbd', 'border'], ['--tg', 'gradMid'], ['--tcard', 'cardBg'],
  ['--tbu', 'bubbleUser'], ['--tba', 'bubbleAi'], ['--touter', 'posterOuter'], ['--touter2', 'posterOuter2'],
];

export interface StylePicker {
  root: HTMLElement; sel: ExportStyleSel;
  sync: (format: MuseConfig['exportFormat']) => void;
  setDisabled: (disabled: boolean) => void;
  resolved: (format: 'png' | 'pdf') => ResolvedExportStyle;
}
export function createStylePicker(cfg: MuseConfig, onChange: (sel: ExportStyleSel) => void): StylePicker {
  const sel = selFromConfig(cfg);
  const custom = loadCustomPhycatPalettes();
  const root = el(`<div class="mcb-export-style">
    <div data-visual>
      <div class="mcb-export-row"><span>导出风格</span></div>
      <div class="mcb-export-thumbs" role="radiogroup" aria-label="导出风格"></div>
      <label class="mcb-export-field">配色<span data-palette-slot></span></label>
      <label class="mcb-export-field">字体<span data-font-slot></span></label>
      <div data-segs></div>
      <div data-type-rows></div>
      <p class="mcb-export-note">字体、字号、行高与宽度只影响 PNG / PDF；Markdown 是纯文本，不受影响。具名字体未安装/未加载时按字体栈回退。</p>
    </div>
    <div data-md-segs></div>
    <label class="mcb-export-remember"><input type="checkbox" data-opt="remember">记住导出样式</label>
    <p class="mcb-export-note" data-style-note role="status" hidden></p>
  </div>`);
  const q = <T extends HTMLElement = HTMLElement>(s: string): T => root.querySelector<T>(s)!;
  const thumbs = q('.mcb-export-thumbs');
  const thumbBtns = EXPORT_LAYOUT_IDS.map((id) => {
    const btn = el(`<button type="button" class="mcb-export-thumb" role="radio" aria-checked="false">
      <span class="tb" aria-hidden="true"><span class="tb-card"><i class="tb-h"></i><i class="tb-u"></i><i class="tb-a"></i><i class="tb-c"></i></span></span>
      <span class="tb-label"></span></button>`);
    btn.dataset.layout = id;
    btn.querySelector('.tb-label')!.textContent = EXPORT_TEMPLATES[id].label;
    btn.onclick = () => change({ layout: id });
    thumbs.appendChild(btn);
    return btn;
  });
  // 单选组键盘：方向键移动并选中（roving tabindex），Home/End 到首尾；Enter/空格走原生 click。
  thumbs.addEventListener('keydown', (e) => {
    const cur = EXPORT_LAYOUT_IDS.indexOf(sel.layout);
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (cur + 1) % 6
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (cur + 5) % 6
      : e.key === 'Home' ? 0 : e.key === 'End' ? 5 : -1;
    if (next < 0) return;
    e.preventDefault();
    change({ layout: EXPORT_LAYOUT_IDS[next] });
    thumbBtns[next].focus({ preventScroll: true });
  });
  const paletteSelect = buildPaletteSelect(custom, '导出配色');
  paletteSelect.className = 'mcb-export-select';
  if (![...paletteSelect.options].some((o) => o.value === paletteValue(sel.palette, sel.paletteId))) {
    const stale = document.createElement('option');
    stale.value = paletteValue(sel.palette, sel.paletteId);
    stale.textContent = '已失效的配色（将回退）';
    paletteSelect.prepend(stale);
  }
  paletteSelect.onchange = () => change(parsePaletteValue(paletteSelect.value));
  q('[data-palette-slot]').appendChild(paletteSelect);
  const fontSelect = document.createElement('select');
  fontSelect.className = 'mcb-export-select'; fontSelect.setAttribute('aria-label', '导出字体');
  for (const [value, label] of EXPORT_FONT_OPTIONS) {
    const opt = document.createElement('option'); opt.value = value; opt.textContent = label; fontSelect.appendChild(opt);
  }
  fontSelect.onchange = () => change({ font: fontSelect.value as ExportFontPref });
  q('[data-font-slot]').appendChild(fontSelect);
  // 数值行：滑杆拖动只更新 sel 与徽标/缩略图（不落盘不重采集），松手 change 才通知。
  interface NumRow { row: HTMLElement; paint: () => void }
  const numRows: NumRow[] = [];
  const numRow = (label: string, min: number, max: number, step: number,
    get: () => number, set: (n: number) => void, fmt: (n: number) => string,
    opts: { auto?: boolean; number?: boolean; data: string }): NumRow => {
    const row = el('<div class="mcb-export-numrow"><span></span><input type="range"><span class="mcb-export-badge"></span></div>');
    row.dataset.num = opts.data;
    const range0 = row.querySelector<HTMLInputElement>('input[type="range"]')!;
    range0.min = String(min); range0.max = String(max); range0.step = String(step);
    if (opts.number) {
      const num0 = document.createElement('input');
      num0.type = 'number'; num0.min = String(min); num0.max = String(max); num0.step = String(step);
      num0.className = 'mcb-export-num';
      row.insertBefore(num0, row.querySelector('.mcb-export-badge'));
    }
    if (opts.auto) {
      const auto0 = document.createElement('button');
      auto0.type = 'button'; auto0.className = 'mcb-export-btn'; auto0.dataset.auto = ''; auto0.textContent = '自动';
      row.appendChild(auto0);
    }
    row.querySelector('span')!.textContent = label;
    const range = row.querySelector<HTMLInputElement>('input[type="range"]')!;
    range.setAttribute('aria-label', label);
    const num = row.querySelector<HTMLInputElement>('input[type="number"]');
    if (num) num.setAttribute('aria-label', `${label}数值`);
    const badge = row.querySelector('.mcb-export-badge')!;
    const autoBtn = row.querySelector<HTMLButtonElement>('[data-auto]');
    const paint = (): void => {
      const v = get();
      range.value = String(v || min);
      if (num) num.value = String(v);
      badge.textContent = fmt(v);
      range.setAttribute('aria-valuetext', badge.textContent);
      autoBtn?.classList.toggle('is-on', v === 0);
      autoBtn?.setAttribute('aria-pressed', String(v === 0));
    };
    range.oninput = () => { set(range.valueAsNumber); paint(); paintThumbs(); };
    range.onchange = () => onChange(sel);
    if (num) num.onchange = () => { set(num.valueAsNumber); paint(); paintThumbs(); onChange(sel); };
    if (autoBtn) autoBtn.onclick = () => change({ [opts.data === 'fontSize' ? 'fontSize' : 'lineHeight']: 0 } as Partial<ExportStyleSel>);
    q('[data-type-rows]').appendChild(row);
    const entry = { row, paint };
    numRows.push(entry);
    return entry;
  };
  const widthRow = numRow('图片宽度', 480, 1920, 20, () => sel.pngWidth,
    (n) => { sel.pngWidth = clampPngWidth(n); }, (n) => `${n}px`, { number: true, data: 'pngWidth' });
  numRow('字号', 13, 20, 0.5, () => sel.fontSize,
    (n) => { sel.fontSize = clampExportFontSize(n); }, (n) => (n ? `${n}px` : '自动'), { auto: true, data: 'fontSize' });
  numRow('行高', 1.4, 2, 0.05, () => sel.lineHeight,
    (n) => { sel.lineHeight = clampExportLineHeight(n); }, (n) => (n ? n.toFixed(2) : '自动'), { auto: true, data: 'lineHeight' });
  const marginRow = numRow('页边距', 8, 28, 1, () => sel.pdfMargin,
    (n) => { sel.pdfMargin = Math.min(28, Math.max(8, Math.round(n) || 14)); }, (n) => `${n}mm`, { data: 'pdfMargin' });
  const segRow = <K extends 'tone' | 'density' | 'mdStyle' | 'pdfPaper'>(
    host: HTMLElement, label: string, key: K, items: [ExportStyleSel[K], string][],
  ): void => {
    const row = el('<div class="mcb-export-row"><span></span><div class="mcb-export-seg" role="group"></div></div>');
    row.querySelector('span')!.textContent = label;
    const group = row.querySelector('.mcb-export-seg')!;
    group.setAttribute('aria-label', label);
    for (const [value, text] of items) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.dataset.seg = key; btn.dataset.value = value; btn.textContent = text;
      btn.onclick = () => change({ [key]: value } as Partial<ExportStyleSel>);
      group.appendChild(btn);
    }
    host.appendChild(row);
  };
  segRow(q('[data-segs]'), '明暗', 'tone', [['auto', '跟随'], ['light', '浅色'], ['dark', '深色']]);
  segRow(q('[data-segs]'), '密度', 'density', [['compact', '紧凑'], ['normal', '标准'], ['relaxed', '宽松']]);
  const paperHost = el('<div data-paper-row></div>');
  q('[data-type-rows]').insertBefore(paperHost, marginRow.row);
  segRow(paperHost, '纸张', 'pdfPaper', [['a4', 'A4'], ['letter', 'Letter']]);
  segRow(q('[data-md-segs]'), '文本结构', 'mdStyle', [['standard', '标准归档'], ['note', '笔记'], ['compact', '紧凑对话']]);
  const rememberBox = q<HTMLInputElement>('[data-opt="remember"]');
  rememberBox.onchange = () => change({ remember: rememberBox.checked });
  const opts = (layout: ExportLayoutId = sel.layout): ExportStyleOptions => ({
    layout, palette: sel.palette, paletteId: sel.paletteId, tone: sel.tone,
    font: sel.font, density: sel.density, fontSize: sel.fontSize, lineHeight: sel.lineHeight,
    dark: pageDark(), customPalettes: custom,
  });
  function paintThumbs(): void {
    const fs = (sel.fontSize || 15) / 15;
    const lh = (sel.lineHeight || { compact: 1.45, normal: 1.6, relaxed: 1.78 }[sel.density]) / 1.6;
    for (const btn of thumbBtns) {
      btn.style.setProperty('--tfs', String(fs));
      btn.style.setProperty('--tlh', String(lh));
      btn.style.setProperty('--tfont', resolveExportStyle(cfg, opts()).fonts.body);
    }
  }
  function paint(): void {
    for (const [i, id] of EXPORT_LAYOUT_IDS.entries()) {
      const btn = thumbBtns[i], on = id === sel.layout;
      const { colors } = resolveExportStyle(cfg, opts(id));
      for (const [cssVar, key] of VAR_KEYS) btn.style.setProperty(cssVar, colors[key] ?? colors.bg);
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-checked', String(on));
      btn.tabIndex = on ? 0 : -1;
    }
    paletteSelect.value = paletteValue(sel.palette, sel.paletteId);
    fontSelect.value = sel.font;
    for (const r of numRows) r.paint();
    paintThumbs();
    rememberBox.checked = sel.remember;
    for (const btn of root.querySelectorAll<HTMLButtonElement>('[data-seg]')) {
      const on = sel[btn.dataset.seg as 'tone'] === btn.dataset.value;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', String(on));
    }
  }
  function change(patch: Partial<ExportStyleSel>): void {
    Object.assign(sel, patch);
    paint();
    onChange(sel);
  }
  paint();
  return {
    root, sel,
    sync(format) {
      root.hidden = format === 'json'; // JSON 隐藏全部样式配置（§8.4）
      q('[data-visual]').hidden = format !== 'png' && format !== 'pdf';
      widthRow.row.hidden = format !== 'png';
      marginRow.row.hidden = format !== 'pdf';
      q('[data-paper-row]').hidden = format !== 'pdf';
      q('[data-md-segs]').hidden = format !== 'markdown';
      const notes: string[] = [];
      if (format === 'png' || format === 'pdf') {
        const style = format === 'pdf' ? resolvePdfStyle(cfg, opts()) : resolveExportStyle(cfg, opts());
        if (style.fellBack && !EXPORT_TEMPLATES[sel.layout].pdf && format === 'pdf')
          notes.push(`「${EXPORT_TEMPLATES[sel.layout].label}」不支持 PDF，将按阅读长图版式打印（配色保留）；切回 PNG 恢复该风格。`);
        else if (style.fellBack) notes.push('所选配色已失效，已回退为模板推荐配色。');
        if (format === 'pdf' && style.tone === 'dark')
          notes.push('深色打印请在打印窗口开启「背景图形」，否则底色可能不显示。');
      }
      const note = q('[data-style-note]');
      note.hidden = !notes.length;
      note.textContent = notes.join('');
    },
    setDisabled(disabled) {
      for (const c of root.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('button,input,select'))
        c.disabled = disabled;
    },
    resolved: (format) => (format === 'pdf' ? resolvePdfStyle(cfg, opts()) : resolveExportStyle(cfg, opts())),
  };
}
