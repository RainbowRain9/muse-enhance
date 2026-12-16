import { TIMELINE_DEFAULTS } from '../../config/defaults';
import { MSG_AI_SWATCHES } from '../../config/presets';
import type { MuseConfig } from '../../types/config';
import { colorFields, fields } from '../../ui/controls';

export function createTimelineControls(cfg: MuseConfig, onChange: (key?: string, settle?: boolean) => void) {
  const controls = document.createElement('div');
  controls.className = 'mcb-timeline-options';
  const { check, range, seg, reset, sync, syncers } = fields(cfg, (key, settle) => { sync(); onChange(key, settle); });
  const { colorPair, swatches } = colorFields(cfg, syncers);
  syncers.push(() => { controls.hidden = !cfg.timeline; });
  const mat = document.createElement('div');
  mat.className = 'mcb-msg-sec';
  const colors = document.createElement('div');
  colors.className = 'mcb-col';
  const pair = document.createElement('div');
  pair.className = 'mcb-color-pair';
  const saveColor = (key?: string, settle?: boolean) => { if (cfg.timelineMode !== 'gradient') cfg.timelineMode = 'color'; sync(); onChange(key, settle); };
  const second = colorPair('mcb-tl', 'timelineColor2', (k, settle) => { cfg.timelineMode = 'gradient'; sync(); onChange(k, settle); }, '2');
  pair.append(colorPair('mcb-tl', 'timelineColor', saveColor), second);
  colors.append(pair, swatches('mcb-tl-swatches', 'tl-swatch', MSG_AI_SWATCHES, 'timelineColor', saveColor));
  const opacity = document.createElement('div');
  opacity.append(range('mcb-tl-op', 'timelineOpacity', '目录卡片不透明度', '%'));
  mat.append(
    seg('mcb-tl-mode', 'timelineMode', 'tl-mode', [['auto', '随明暗'], ['color', '纯色'], ['gradient', '渐变'], ['transparent', '无框']]),
    colors, opacity,
    range('mcb-tl-blur', 'timelineBlur', '模糊度', 'px'),
    range('mcb-tl-sat', 'timelineSaturate', '饱和度', '%'),
    range('mcb-tl-rad', 'timelineRadius', '目录卡片圆角', 'px'),
    seg('mcb-tl-border', 'timelineBorder', 'tl-border', [['none', '无'], ['subtle', '细边'], ['luminous', '高光']], '玻璃边框'),
    seg('mcb-tl-shadow', 'timelineShadow', 'tl-shadow', [['none', '无'], ['soft', '柔和'], ['float', '立体']], '悬浮阴影'),
  );
  syncers.push(() => {
    mat.hidden = cfg.timelineFollow;
    colors.hidden = cfg.timelineMode !== 'color' && cfg.timelineMode !== 'gradient';
    second.hidden = cfg.timelineMode !== 'gradient';
    opacity.hidden = cfg.timelineMode === 'transparent';
  });
  controls.append(
    seg('mcb-timeline-position', 'timelinePosition', 'position', [['left', '左侧'], ['right', '右侧']], 'Timeline 位置'),
    seg('mcb-timeline-trigger', 'timelineTrigger', 'trigger', [['hover', '悬停'], ['click', '点击']], '展开方式'),
    check('mcb-timeline-compact', 'timelineCompact', '紧凑显示（每条一行）'),
    check('mcb-tl-follow', 'timelineFollow', '目录卡片跟随气泡材质'),
    mat,
    range('mcb-timelineOffset', 'timelineOffset', '距聊天区边缘', ' px'),
    range('mcb-timelineWidth', 'timelineWidth', '目录宽度', ' px'),
    reset('mcb-timeline-reset', '重置目录样式', Object.keys(TIMELINE_DEFAULTS) as (keyof MuseConfig)[]),
  );
  sync();
  return { controls, sync };
}
