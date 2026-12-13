import type { TimelineConfig } from '../../types/config';

export const RAIL_WIDTH = 30;
const PANEL_GAP = 8;
const SIDE = '[data-hatch-status-panel-surface], [data-hatch-pane-frame], aside';

type Bounds = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

export function chatBounds(scroll: HTMLElement, pane: HTMLElement | null, sides: HTMLElement[]): Bounds {
  const rect = scroll.getBoundingClientRect();
  const frame = pane?.getBoundingClientRect() ?? rect;
  let left = Math.max(0, frame.left, rect.left + scroll.clientLeft);
  let right = Math.min(innerWidth, frame.right, rect.right,
    scroll.clientWidth ? rect.left + scroll.clientLeft + scroll.clientWidth : rect.right);
  const top = Math.max(0, frame.top, rect.top);
  const bottom = Math.max(top, Math.min(innerHeight, frame.bottom, rect.bottom));
  for (const side of sides) {
    const r = side.getBoundingClientRect();
    if (!r.width || !side.isConnected || side.closest('[hidden], [aria-hidden="true"]') ||
        r.bottom <= top || r.top >= bottom || r.height < (bottom - top) * 0.5) continue;
    if (r.left <= left + 1 && r.right > left) left = r.right;
    else if (r.right >= right - 1 && r.left < right) right = r.left;
  }
  const drawer = document.querySelector<HTMLElement>('#mcb-root.mcb-v2-peek > #mcb-settings:not([hidden])');
  if (drawer) right = Math.min(right, drawer.getBoundingClientRect().left);
  return { left, right: Math.max(left, right), top, bottom };
}

export function sidePanels(pane: HTMLElement): HTMLElement[] {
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
  if (width < RAIL_WIDTH + cfg.timelineOffset + 4 || maxHeight < 150) return null;
  const inward = cfg.timelinePosition === 'left'
    ? box.right - 10 - (left + RAIL_WIDTH + PANEL_GAP)
    : left - PANEL_GAP - (box.left + 10);
  const outward = cfg.timelinePosition === 'left'
    ? left - PANEL_GAP - 8
    : viewportWidth - (left + RAIL_WIDTH + PANEL_GAP) - 8;
  const panelSide = inward >= 218 || inward >= outward ? 'start' : 'end';
  const room = Math.max(0, Math.floor(panelSide === 'start' ? inward : outward));
  // Clamp to actual available room so panel NEVER overflows [0, viewportWidth].
  const panelWidth = Math.min(cfg.timelineWidth, room);
  return {
    left,
    top: Math.round((box.top + box.bottom) / 2),
    panelWidth,
    maxHeight,
    panelSide,
    small: width < 540 || height < 380 || room < 218,
  } as const;
}
