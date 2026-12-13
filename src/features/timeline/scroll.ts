/**
 * Muse 的聊天滚动容器是 `flex-direction: column-reverse`：
 * scrollTop = 0 是视觉底部，向上滚动得到负值（最小为 -max）。
 * 这里集中处理普通/反向两种滚动坐标，避免跳转逻辑再夹错方向。
 */
export interface JumpMetrics {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  containerTop: number;
  targetTop: number;
  offset: number;
  reversed: boolean;
}

export function scrollLimit(scroll: HTMLElement): number {
  return Math.max(0, scroll.scrollHeight - scroll.clientHeight);
}

export function isReversedScroll(scroll: HTMLElement): boolean {
  if (scroll.scrollTop < 0) return true;
  const { flexDirection } = getComputedStyle(scroll);
  return flexDirection === 'column-reverse' || flexDirection === 'row-reverse';
}

export function jumpScrollTop({ scrollTop, scrollHeight, clientHeight, containerTop, targetTop, offset, reversed }: JumpMetrics): number {
  const max = Math.max(0, scrollHeight - clientHeight);
  const raw = scrollTop + targetTop - containerTop - offset;
  return reversed
    ? Math.min(0, Math.max(-max, raw))
    : Math.max(0, Math.min(max, raw));
}

export function edgeScrollTop(reversed: boolean, bottom: boolean, max: number): number {
  if (reversed) return bottom ? 0 : -max;
  return bottom ? max : 0;
}

export function isAtBottom(scrollTop: number, max: number, reversed: boolean): boolean {
  return reversed ? scrollTop >= -2 : max > 0 && scrollTop >= max - 2;
}
