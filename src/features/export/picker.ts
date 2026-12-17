// 导出样式选择器（v0.24 批次 3，调研设计 §八）：六风格 CSS 模拟缩略图只用解析器
// style.colors 变量着色，不读正文、不建 Canvas/Blob/图片，切换零重采集；配色复用
// Phycat 16 套与自定义库，不另建颜色编辑器。选择先落本地 sel，记住开关开时才写 cfg。
import { loadCustomPhycatPalettes } from '../../config/phycat-palettes';
import { PHYCAT_THEMES } from '../../config/presets';
import { saveConfig } from '../../core/storage';
import type {
  CustomPhycatPalette, ExportDensity, ExportFontPref, ExportLayoutId, ExportMdStyle,
  ExportPaletteSource, ExportTonePref, MuseConfig,
} from '../../types/config';
import { el } from '../../ui/controls';
import {
  EXPORT_LAYOUT_IDS, EXPORT_TEMPLATES, resolveExportStyle, resolvePdfStyle,
  type ExportStyleOptions, type ResolvedExportStyle,
} from './appearance';

export interface ExportStyleSel {
  layout: ExportLayoutId; palette: ExportPaletteSource; paletteId: string;
  tone: ExportTonePref; font: ExportFontPref; density: ExportDensity;
  mdStyle: ExportMdStyle; remember: boolean;
}
export const selFromConfig = (cfg: MuseConfig): ExportStyleSel => ({
  layout: cfg.exportLayout, palette: cfg.exportPalette, paletteId: cfg.exportPaletteId,
  tone: cfg.exportTone, font: cfg.exportFont, density: cfg.exportDensity,
  mdStyle: cfg.exportMdStyle, remember: cfg.exportRememberStyle,
});
/** 记忆落盘（S8）：记住开写全部样式偏好；关只写开关本身，本次选择只经 opts 覆盖生效。 */
export function applyStyleSel(cfg: MuseConfig, sel: ExportStyleSel): void {
  cfg.exportRememberStyle = sel.remember;
  if (sel.remember) {
    cfg.exportLayout = sel.layout; cfg.exportPalette = sel.palette; cfg.exportPaletteId = sel.paletteId;
    cfg.exportTone = sel.tone; cfg.exportFont = sel.font; cfg.exportDensity = sel.density;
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
      <div data-segs></div>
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
  const segRow = <K extends 'tone' | 'font' | 'density' | 'mdStyle'>(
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
  segRow(q('[data-segs]'), '字体', 'font', [['auto', '自动'], ['sans', '无衬线'], ['serif', '衬线'], ['mono', '等宽']]);
  segRow(q('[data-segs]'), '密度', 'density', [['compact', '紧凑'], ['normal', '标准'], ['relaxed', '宽松']]);
  segRow(q('[data-md-segs]'), '文本结构', 'mdStyle', [['standard', '标准归档'], ['note', '笔记'], ['compact', '紧凑对话']]);
  const rememberBox = q<HTMLInputElement>('[data-opt="remember"]');
  rememberBox.onchange = () => change({ remember: rememberBox.checked });
  const opts = (layout: ExportLayoutId = sel.layout): ExportStyleOptions => ({
    layout, palette: sel.palette, paletteId: sel.paletteId, tone: sel.tone,
    font: sel.font, density: sel.density, dark: pageDark(), customPalettes: custom,
  });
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
