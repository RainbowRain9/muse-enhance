import { MD_PREVIEW_DEFAULTS } from '../../config/defaults';
import type { MdPreviewConfig } from '../../types/config';
import { fields } from '../../ui/controls';

export function createMdPreviewControls(cfg: MdPreviewConfig, onChange: () => void) {
  const controls = document.createElement('div');
  controls.className = 'mcb-md-preview-settings';
  const commit = () => { sync(); onChange(); };
  const { check, range, reset, sync, syncers } = fields(cfg, commit);
  const options = document.createElement('div');
  options.id = 'mcb-md-preview-options';
  const enable = check('mcb-md-preview-toggle', 'mdPreview', '美化文件预览 Markdown');
  enable.querySelector('input')?.setAttribute('aria-controls', options.id);
  options.append(
    check('mcb-md-preview-phycat', 'mdPreviewPhycat', '应用 Phycat 排版风格'),
    range('mcb-md-preview-width', 'mdPreviewWidth', '预览正文栏宽度', (v) => (v ? `${v}px` : '默认')),
  );
  syncers.push(() => { options.hidden = !cfg.mdPreview; });
  controls.append(enable, options, reset('mcb-md-preview-reset', '重置文件预览设置', Object.keys(MD_PREVIEW_DEFAULTS) as (keyof MdPreviewConfig)[]));
  sync();
  return { controls, sync };
}
