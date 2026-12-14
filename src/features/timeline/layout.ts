import { EDITOR, bounds } from '../../core/dom';
import { NARROW_MAX_WIDTH } from '../../config/defaults';
import type { TimelineConfig } from '../../types/config';

export const RAIL_WIDTH = 30;
/** Keep the rail's outer edge off the viewport edge so edge gestures never own the trigger. */
export const SAFE_EDGE = 8;
/** Mobile entry inset from the safe edge; larger than SAFE_EDGE to clear right-edge back gestures. */
export const TOUCH_INSET = 16;
export const TOUCH_TARGET = 44;
export const DRAWER_BREAKPOINT = NARROW_MAX_WIDTH;
export const DRAWER_MAX_RATIO = 0.62;
const PANEL_GAP = 8;
const COMPOSER_GAP = 8;
const SIDE = '[data-hatch-status-panel-surface], [data-hatch-pane-frame], aside';
const COMPOSER = `:is([data-mcb-composer-dock="1"],[data-hatch-chat-composer-anchor]) :is(${EDITOR})`;
const PEEK = '#mcb-root.mcb-v2-peek > #mcb-settings:not([hidden])';

type Bounds = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

export function peekPanel(): HTMLElement | null {
  return document.querySelector<HTMLElement>(PEEK);
}

export function peekLimits() {
  const r = peekPanel()?.getBoundingClientRect();
  if (!r?.width || !r.height) return {};
  return r.left <= 0 && r.right >= innerWidth ? { top: r.top } : { left: r.left };
}

/** Locate the actual editor, never a whole composer wrapper, so its top is safe to reserve. */
export function findComposerEditor(pane?: HTMLElement | null): HTMLElement | null {
  return document.querySelector<HTMLElement>(COMPOSER) ??
    pane?.querySelector<HTMLElement>(EDITOR) ?? null;
}

export function composerTop(pane?: HTMLElement | null): number | null {
  const el = findComposerEditor(pane);
  const r = el?.getBoundingClientRect();
  return r && r.width > 0 && r.height > 0 && r.top > 0 ? r.top : null;
}

export function chatBounds(scroll: HTMLElement, pane: HTMLElement | null, sides: HTMLElement[], editorTop = composerTop(pane), peek = peekLimits()): Bounds {
  const rect = bounds(scroll);
  const frame = pane?.getBoundingClientRect() ?? rect;
  let left = Math.max(0, frame.left, rect.left + scroll.clientLeft);
  let right = Math.min(innerWidth, frame.right, rect.right,
    scroll.clientWidth ? rect.left + scroll.clientLeft + scroll.clientWidth : rect.right);
  const top = Math.max(0, frame.top, rect.top);
  let bottom = Math.max(top, Math.min(innerHeight, frame.bottom, rect.bottom));
  const baseLeft = left, baseRight = right;
  for (const side of sides) {
    const r = bounds(side);
    if (!r.width || !side.isConnected || side.closest('[hidden], [aria-hidden="true"]') ||
        r.bottom <= top || r.top >= bottom || r.height < (bottom - top) * 0.5) continue;
    if (r.left <= baseLeft + 1 && r.right > baseLeft) left = Math.max(left, r.right);
    else if (r.right >= baseRight - 1 && r.left < baseRight) right = Math.min(right, r.left);
  }
  if (peek.left != null) right = Math.min(right, peek.left);
  if (peek.top != null) bottom = Math.max(top, Math.min(bottom, peek.top));
  // A floating composer can sit over the scroller; keep the rail/panel above it instead of over the input.
  // Only reserve editors that actually sit in the lower part of the pane (not a header search field).
  if (editorTop != null && editorTop > top + Math.max(80, (bottom - top) * 0.3)) {
    bottom = Math.max(top, Math.min(bottom, editorTop - COMPOSER_GAP));
  }
  left = Math.min(innerWidth, Math.max(0, left));
  return { left, right: Math.min(innerWidth, Math.max(left, right)), top, bottom };
}

export interface MobileDock { right: number; bottom: number; left: number; top: number; size: number; maxHeight: number }

/** Bottom-right trigger geometry: inset from gestures, above the composer, clamped to the visual viewport. */
export function mobileDock(
  viewportWidth: number, viewportHeight: number,
  composerTop: number | null = null, peekLeft: number | null = null,
): MobileDock | null {
  const vw = Math.floor(viewportWidth), vh = Math.floor(viewportHeight);
  if (vw <= 0 || vh <= 0) return null;
  const size = TOUCH_TARGET;
  const limit = peekLeft != null && peekLeft < vw ? Math.max(0, peekLeft) : vw;
  const right = vw - limit + TOUCH_INSET;
  const bottom = TOUCH_INSET + (composerTop && composerTop > 0 ? Math.max(0, vh - composerTop) : 0);
  const left = vw - right - size, top = vh - bottom - size;
  if (left < TOUCH_INSET || top < SAFE_EDGE) return null;
  return { right, bottom, left, top, size, maxHeight: Math.floor(vh * DRAWER_MAX_RATIO) };
}

export const usesDrawer = (small: boolean, viewportWidth: number): boolean => small || viewportWidth <= DRAWER_BREAKPOINT;

export function sidePanels(pane: HTMLElement): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(SIDE)].filter((side) =>
    !side.contains(pane) && !pane.contains(side) && !side.closest('#mcb-root, [role="dialog"]'),
  );
}

export function timelineLayout(box: Bounds, cfg: TimelineConfig, viewportWidth = innerWidth) {
  const width = Math.floor(box.right - box.left);
  const height = Math.floor(box.bottom - box.top);
  const maxHeight = Math.min(540, height - 124);
  const inset = Math.max(cfg.timelineOffset, SAFE_EDGE);
  const left = cfg.timelinePosition === 'left'
    ? Math.ceil(box.left) + inset
    : Math.floor(box.right) - inset - RAIL_WIDTH;
  if (width < RAIL_WIDTH + inset + SAFE_EDGE || maxHeight < 150) return null;
  const inward = cfg.timelinePosition === 'left'
    ? box.right - 10 - (left + RAIL_WIDTH + PANEL_GAP)
    : left - PANEL_GAP - (box.left + 10);
  const outward = cfg.timelinePosition === 'left'
    ? left - PANEL_GAP - SAFE_EDGE
    : viewportWidth - (left + RAIL_WIDTH + PANEL_GAP) - SAFE_EDGE;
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
