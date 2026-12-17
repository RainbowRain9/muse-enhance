// 「效率增强」对话导出分组（EXPORT_DESIGN §12.2）：默认偏好持久化，样式偏好与
// 导出窗口选择器同步同一组 cfg 字段（v0.24 批次 3）；图片/来源链接每次导出
// 单独确认，不进设置。
import { loadCustomPhycatPalettes } from '../../config/phycat-palettes';
import type { ExportConfig } from '../../types/config';
import { el, fields, note } from '../../ui/controls';
import { buildPaletteSelect, paletteValue, parsePaletteValue } from './picker';

export function createExportControls(cfg: ExportConfig, onChange: () => void, onOpen: () => void) {
  const controls = document.createElement('div');
  controls.className = 'mcb-export-settings';
  const { check, seg, sync, syncers } = fields(cfg, () => { sync(); onChange(); });
  const openRow = el('<div class="mcb-row"><span>把当前对话保存为文件或复制单条</span><button type="button" class="mcb-btn" id="mcb-export-open">导出当前对话</button></div>');
  openRow.querySelector('button')!.onclick = onOpen;
  const paletteRow = el('<div class="mcb-row"><span>导出配色</span></div>');
  const paletteSelect = buildPaletteSelect(loadCustomPhycatPalettes(), '导出配色');
  paletteSelect.id = 'mcb-export-palette';
  paletteSelect.onchange = () => {
    const { palette, paletteId } = parsePaletteValue(paletteSelect.value);
    cfg.exportPalette = palette; cfg.exportPaletteId = paletteId;
    sync(); onChange();
  };
  syncers.push(() => {
    const value = paletteValue(cfg.exportPalette, cfg.exportPaletteId);
    paletteSelect.value = [...paletteSelect.options].some((o) => o.value === value) ? value : 'default';
  });
  paletteRow.appendChild(paletteSelect);
  controls.append(
    openRow,
    seg('mcb-export-format', 'exportFormat', 'export-format', [['markdown', 'Markdown'], ['json', 'JSON'], ['png', 'PNG 长图'], ['pdf', 'PDF 打印']], '默认格式'),
    seg('mcb-export-layout', 'exportLayout', 'export-layout',
      [['reader', '阅读'], ['phycat', 'Phycat'], ['bubble', '气泡'], ['document', '文档'], ['poster', '海报'], ['terminal', '终端']], '导出风格'),
    paletteRow,
    seg('mcb-export-tone', 'exportTone', 'export-tone', [['auto', '跟随'], ['light', '浅色'], ['dark', '深色']], '导出明暗'),
    seg('mcb-export-font', 'exportFont', 'export-font', [['auto', '自动'], ['sans', '无衬线'], ['serif', '衬线'], ['mono', '等宽']], '导出字体'),
    seg('mcb-export-density', 'exportDensity', 'export-density', [['compact', '紧凑'], ['normal', '标准'], ['relaxed', '宽松']], '导出密度'),
    seg('mcb-export-md-style', 'exportMdStyle', 'export-md-style', [['standard', '标准归档'], ['note', '笔记'], ['compact', '紧凑对话']], 'Markdown 结构'),
    check('mcb-export-remember', 'exportRememberStyle', '记住导出样式'),
    check('mcb-export-frontmatter', 'exportFrontmatter', '包含 Obsidian 元数据'),
    check('mcb-export-timestamps', 'exportTimestamps', '包含消息时间'),
    check('mcb-export-actions', 'exportMessageActions', '消息快捷操作（复制为 Markdown）'),
    note('样式偏好与导出窗口同步；关闭「记住导出样式」后，窗口里的临时选择不再保存。图片和来源链接在每次导出时单独确认，不会保存为默认开启。'),
  );
  sync();
  return { controls, sync };
}
