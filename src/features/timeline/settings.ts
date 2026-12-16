import { TIMELINE_DEFAULTS } from '../../config/defaults';
import type { TimelineConfig } from '../../types/config';
import { fields } from '../../ui/controls';

export function createTimelineControls(cfg: TimelineConfig, onChange: () => void) {
  const controls = document.createElement('div');
  controls.className = 'mcb-timeline-options';
  const { check, range, seg, reset, sync, syncers } = fields(cfg, () => { sync(); onChange(); });
  syncers.push(() => { controls.hidden = !cfg.timeline; });
  controls.append(
    seg('mcb-timeline-position', 'timelinePosition', 'position', [['left', '左侧'], ['right', '右侧']], 'Timeline 位置'),
    seg('mcb-timeline-trigger', 'timelineTrigger', 'trigger', [['hover', '悬停'], ['click', '点击']], '展开方式'),
    check('mcb-timeline-compact', 'timelineCompact', '紧凑显示（每条一行）'),
    seg('mcb-tl-style', 'timelineStyle', 'tls', [['glass', '毛玻璃'], ['solid', '实色']], '目录卡片样式'),
    range('mcb-timelineOffset', 'timelineOffset', '距聊天区边缘', ' px'),
    range('mcb-timelineWidth', 'timelineWidth', '目录宽度', ' px'),
    reset('mcb-timeline-reset', '重置目录样式', Object.keys(TIMELINE_DEFAULTS) as (keyof TimelineConfig)[]),
  );
  sync();
  return { controls, sync };
}
