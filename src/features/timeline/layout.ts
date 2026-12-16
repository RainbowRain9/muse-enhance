import { clamp } from '../../core/utils';
import { EDITOR, bounds } from '../../core/dom';
import { NARROW_MAX_WIDTH } from '../../config/defaults';
import type { TimelineConfig } from '../../types/config';

export const RAIL_WIDTH = 30;
export const SAFE_EDGE = 8;
export const TOUCH_INSET = 16;
export const TOUCH_TARGET = 44;
export const DRAWER_BREAKPOINT = NARROW_MAX_WIDTH;
const PANEL_GAP = 4;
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
  if (editorTop != null && editorTop > top + Math.max(80, (bottom - top) * 0.3)) {
    bottom = Math.max(top, Math.min(bottom, editorTop - COMPOSER_GAP));
  }
  left = Math.min(innerWidth, Math.max(0, left));
  return { left, right: Math.min(innerWidth, Math.max(left, right)), top, bottom };
}

type Range = { lo: number; hi: number };
export type DockSide = TimelineConfig['timelinePosition'];
export interface MobileDock { left: number; top: number; size: number }

const inside = (r: Range, vh: number): Range => ({ lo: Math.max(r.lo, SAFE_EDGE), hi: Math.min(r.hi, vh - SAFE_EDGE) });
const share = (y: number) => clamp(Number.isFinite(y) ? y : 0.5, 0, 1);

/**
 * Phone entry: a 44px handle on the `side` edge at share `y` (0..1) of the screen's free travel, so 0.5 is the exact
 * middle. `span` is the usable width, `band` the resting range (below the top bar, above the composer) and `room` what
 * a transient surface (keyboard, bottom Peek sheet) leaves of it: it only clamps the spot, never re-centres a dragged handle.
 */
export function mobileDock(viewportWidth: number, viewportHeight: number, span: Range, band: Range, side: DockSide, y: number, room: Range = band): MobileDock | null {
  const vw = Math.floor(viewportWidth), vh = Math.floor(viewportHeight), size = TOUCH_TARGET, base = inside(band, vh), rest = inside(room, vh);
  span = { lo: clamp(span.lo, 0, vw), hi: clamp(span.hi, 0, vw) }; // polluted safe-area vars cannot push the handle off-screen
  const free = { lo: Math.max(base.lo, rest.lo), hi: Math.min(base.hi, rest.hi) }, travel = vh - 2 * SAFE_EDGE - size;
  const rawLeft = side === 'left' ? span.lo + TOUCH_INSET : span.hi - TOUCH_INSET - size;
  const left = clamp(Math.round(rawLeft), Math.ceil(span.lo), Math.floor(span.hi - size));
  // No viewport, no horizontal room, or a (transient) band that cannot hold the handle.
  if (!(vw > 0 && vh > 0) || rawLeft < span.lo || rawLeft + size > span.hi || free.hi - free.lo < size) return null;
  const top = clamp(Math.round(Math.min(Math.max(SAFE_EDGE + share(y) * travel, free.lo), free.hi - size)), Math.ceil(free.lo), Math.floor(free.hi - size));
  return { left, top, size };
}

/** Free drag of a docked handle inside `room` (already viewport-safe); the band only matters again on drop. */
export function dragDock(d: MobileDock, dx: number, dy: number, span: Range, room: Range): MobileDock | null {
  if (room.hi - room.lo < d.size || ![dx, dy, span.lo, span.hi, room.lo, room.hi].every(Number.isFinite)) return null;
  // Clamp after rounding too: fractional bounds could otherwise round up to 0.5px outside.
  return { ...d, left: clamp(Math.round(clamp(d.left + dx, span.lo, span.hi - d.size)), Math.ceil(span.lo), Math.floor(span.hi - d.size)), top: clamp(Math.round(clamp(d.top + dy, room.lo, room.hi - d.size)), Math.ceil(room.lo), Math.floor(room.hi - d.size)) };
}

/** Inverse of the resting spot in `mobileDock`: the share of the screen's free travel for a handle whose top edge is at `top`. */
export function dockFraction(top: number, viewportHeight: number): number {
  const travel = Math.floor(viewportHeight) - 2 * SAFE_EDGE - TOUCH_TARGET;
  return travel > 0 && Number.isFinite(top) ? clamp((top - SAFE_EDGE) / travel, 0, 1) : 0.5;
}

export const usesDrawer = (small: boolean, viewportWidth: number): boolean => small || viewportWidth <= DRAWER_BREAKPOINT;

export function sidePanels(pane: HTMLElement): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(SIDE)].filter((side) =>
    !side.contains(pane) && !pane.contains(side) && !side.closest('#mcb-root, [role="dialog"]'),
  );
}

export function timelineLayout(box: Bounds, cfg: Pick<TimelineConfig, 'timelineOffset' | 'timelinePosition' | 'timelineWidth'>, viewportWidth = innerWidth) {
  const width = Math.floor(box.right - box.left);
  const height = Math.floor(box.bottom - box.top);
  const maxHeight = Math.min(480, height - 124);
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
  const panelWidth = Math.min(cfg.timelineWidth, 300, room);
  return {
    left,
    top: Math.round((box.top + box.bottom) / 2),
    panelWidth,
    maxHeight,
    panelSide,
    small: width < 540 || height < 380 || room < 218,
  } as const;
}
