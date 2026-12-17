import { PANEL_DEFAULTS } from '../../config/defaults';
import { MSG_AI_SWATCHES } from '../../config/presets';
import type { MuseConfig } from '../../types/config';
import { colorFields, fields } from '../../ui/controls';

export function createPanelControls(cfg: MuseConfig, onChange: (key?: string, settle?: boolean) => void) {
  const controls = document.createElement('div');
  controls.className = 'mcb-panel-options';
  const { check, range, seg, reset, sync, syncers } = fields(cfg, (key, settle) => { sync(); onChange(key, settle); });
  const { colorPair, swatches } = colorFields(cfg, syncers);
  const mat = document.createElement('div');
  mat.className = 'mcb-msg-sec';
  const colors = document.createElement('div');
  colors.className = 'mcb-col';
  const pair = document.createElement('div');
  pair.className = 'mcb-color-pair';
  const saveColor = (key?: string, settle?: boolean) => { if (cfg.panelMode !== 'gradient') cfg.panelMode = 'color'; sync(); onChange(key, settle); };
  const second = colorPair('mcb-pn', 'panelColor2', (k, settle) => { cfg.panelMode = 'gradient'; sync(); onChange(k, settle); }, '2');
  pair.append(colorPair('mcb-pn', 'panelColor', saveColor), second);
  colors.append(pair, swatches('mcb-pn-swatches', 'pn-swatch', MSG_AI_SWATCHES, 'panelColor', saveColor));
  const opacity = document.createElement('div');
  opacity.append(range('mcb-pn-op', 'panelOpacity', '面板不透明度', '%'));
  mat.append(
    seg('mcb-pn-mode', 'panelMode', 'pn-mode', [['auto', '随明暗'], ['color', '纯色'], ['gradient', '渐变'], ['transparent', '无框']]),
    colors, opacity,
    range('mcb-pn-blur', 'panelBlur', '模糊度', 'px'),
    range('mcb-pn-sat', 'panelSaturate', '饱和度', '%'),
    range('mcb-pn-rad', 'panelRadius', '面板圆角', 'px'),
    seg('mcb-pn-border', 'panelBorder', 'pn-border', [['none', '无'], ['subtle', '细边'], ['luminous', '高光']], '玻璃边框'),
    seg('mcb-pn-shadow', 'panelShadow', 'pn-shadow', [['none', '无'], ['soft', '柔和'], ['float', '立体']], '悬浮阴影'),
  );
  const enable = check('mcb-pn-enable', 'panelEnabled', '美化侧边面板');
  const follow = check('mcb-pn-follow', 'panelFollow', '面板跟随气泡材质');
  const rowActive = check('mcb-row-on', 'rowActive', '高亮当前会话');
  const rowStyle = seg('mcb-row-style', 'rowActiveStyle', 'row-style', [['both', '淡底+描边'], ['tint', '仅淡底'], ['ring', '仅描边'], ['bar', '左侧色条']], '高亮样式');
  const rowOpacity = range('mcb-row-on-op', 'rowActiveOpacity', '淡底浓度', '%');
  syncers.push(() => {
    mat.hidden = !cfg.panelEnabled || cfg.panelFollow;
    follow.hidden = !cfg.panelEnabled;
    rowStyle.hidden = !cfg.rowActive;
    rowOpacity.hidden = !cfg.rowActive || cfg.rowActiveStyle === 'ring';
    colors.hidden = cfg.panelMode !== 'color' && cfg.panelMode !== 'gradient';
    second.hidden = cfg.panelMode !== 'gradient';
    opacity.hidden = cfg.panelMode === 'transparent';
  });
  controls.append(enable, follow, rowActive, rowStyle, rowOpacity, mat, reset('mcb-pn-reset', '重置面板样式', Object.keys(PANEL_DEFAULTS) as (keyof MuseConfig)[]));
  sync();
  return { controls, sync };
}
