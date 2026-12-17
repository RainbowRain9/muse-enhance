// 「效率增强」对话导出分组（EXPORT_DESIGN §12.2）：默认偏好持久化，
// 图片/来源链接每次导出单独确认，不进设置。
import type { ExportConfig } from '../../types/config';
import { el, fields, note } from '../../ui/controls';

export function createExportControls(cfg: ExportConfig, onChange: () => void, onOpen: () => void) {
  const controls = document.createElement('div');
  controls.className = 'mcb-export-settings';
  const { check, seg, sync } = fields(cfg, () => { sync(); onChange(); });
  const openRow = el('<div class="mcb-row"><span>把当前对话保存为文件或复制单条</span><button type="button" class="mcb-btn" id="mcb-export-open">导出当前对话</button></div>');
  openRow.querySelector('button')!.onclick = onOpen;
  controls.append(
    openRow,
    seg('mcb-export-format', 'exportFormat', 'export-format', [['markdown', 'Markdown'], ['json', 'JSON'], ['png', 'PNG 长图'], ['pdf', 'PDF 打印']], '默认格式'),
    check('mcb-export-frontmatter', 'exportFrontmatter', '包含 Obsidian 元数据'),
    check('mcb-export-timestamps', 'exportTimestamps', '包含消息时间'),
    check('mcb-export-actions', 'exportMessageActions', '消息快捷操作（复制为 Markdown）'),
    note('图片和来源链接在每次导出时单独确认，不会保存为默认开启。快捷键待冲突验证后提供。'),
  );
  sync();
  return { controls, sync };
}
