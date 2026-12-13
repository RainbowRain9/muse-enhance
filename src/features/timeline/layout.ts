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

export function timelineLayout(box: Bounds, cfg: TimelineConfig, viewportWidth = innerWidth) {
  const width = Math.floor(box.right - box.left);
  const height = Math.floor(box.bottom - box.top);
  const maxHeight = Math.min(540, height - 124);
  const left = cfg.timelinePosition === 'left'
    ? Math.ceil(box.left) + cfg.timelineOffset
    : Math.floor(box.right) - cfg.timelineOffset - RAIL_WIDTH;
  // 浮层侧栏可能把聊天区压到只剩一条窄缝，此时仍保留按钮入口，而不是整体消失。
  if (width < RAIL_WIDTH + cfg.timelineOffset + 4 || maxHeight < 150) return null;
  // 内侧优先留在聊天区内；只有聊天区窄到放不下可用目录时才向另一侧溢出。
  const inward = cfg.timelinePosition === 'left'
    ? box.right - 10 - (left + RAIL_WIDTH + PANEL_GAP)
    : left - PANEL_GAP - (box.left + 10);
  const outward = cfg.timelinePosition === 'left'
    ? left - PANEL_GAP - 8
    : viewportWidth - (left + RAIL_WIDTH + PANEL_GAP) - 8;
  // 默认朝聊天区内部展开；内侧放不下时才翻向另一侧，优先保证目录完整可见。
  const panelSide = inward >= 218 || inward >= outward ? 'start' : 'end';
  const room = Math.max(0, panelSide === 'start' ? inward : outward);
  const panelWidth = Math.min(cfg.timelineWidth, Math.max(room, 218));
  return {
    left,
    top: Math.round((box.top + box.bottom) / 2),
    panelWidth,
    maxHeight,
    panelSide,
    small: width < 540 || height < 380 || room < 218,
  } as const;
}
