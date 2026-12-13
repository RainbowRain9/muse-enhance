import type { TimelineConfig } from '../../types/config';

export const RAIL_WIDTH = 30;
const PANEL_GAP = 8;
const SIDE = '[data-hatch-status-panel-surface], [data-hatch-pane-frame], aside';

type Bounds = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

// 滚动区是聊天空白边距的外边界，不是居中的消息列，也不是含 Agent 详情的整页 main。
export function chatBounds(scroll: HTMLElement, pane: HTMLElement | null, sides: HTMLElement[]): Bounds {
  const rect = scroll.getBoundingClientRect();
  const frame = pane?.getBoundingClientRect() ?? rect;
  let left = Math.max(0, frame.left, rect.left + scroll.clientLeft);
  let right = Math.min(innerWidth, frame.right, rect.right,
    scroll.clientWidth ? rect.left + scroll.clientLeft + scroll.clientWidth : rect.right);
  const top = Math.max(0, frame.top, rect.top);
  const bottom = Math.min(innerHeight, frame.bottom, rect.bottom);
  // 窄屏下侧栏可能覆盖聊天区而不是压缩它。
  for (const side of sides) {
    const r = side.getBoundingClientRect();
    if (!r.width || !side.isConnected || side.closest('[hidden], [aria-hidden="true"]') ||
        r.bottom <= top || r.top >= bottom || r.height < (bottom - top) * .5) continue;
    if (r.left <= left + 1 && r.right > left) left = r.right;
    else if (r.right >= right - 1 && r.left < right) right = r.left;
  }
  const drawer = document.querySelector<HTMLElement>('#mcb-root.mcb-v2-peek > #mcb-settings:not([hidden])');
  if (drawer) right = Math.min(right, drawer.getBoundingClientRect().left);
  return { left, right, top, bottom };
}

export function sidePanels(pane: HTMLElement): HTMLElement[] {
  // 只检查与聊天区分开的面板，排除它的祖先框架、消息内的 aside 和设置窗口。
  return [...document.querySelectorAll<HTMLElement>(SIDE)].filter((side) =>
    !side.contains(pane) && !pane.contains(side) && !side.closest('#mcb-root, [role="dialog"]'),
  );
}

export function timelineLayout(box: Bounds, cfg: TimelineConfig) {
  const width = Math.floor(box.right - box.left);
  const height = Math.floor(box.bottom - box.top);
  const panelWidth = Math.min(cfg.timelineWidth, width - cfg.timelineOffset - RAIL_WIDTH - PANEL_GAP - 10);
  const maxHeight = Math.min(540, height - 124);
  if (panelWidth < 218 || maxHeight < 150) return null;
  return {
    left: cfg.timelinePosition === 'left'
      ? Math.ceil(box.left) + cfg.timelineOffset
      : Math.floor(box.right) - cfg.timelineOffset - RAIL_WIDTH,
    top: Math.round((box.top + box.bottom) / 2),
    panelWidth,
    maxHeight,
    small: width < 540 || height < 380,
  };
}
