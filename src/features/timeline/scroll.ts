/**
 * 统一处理普通 / 反向（flex-direction: column-reverse）滚动容器的坐标。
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

export const scrollLimit = (scroll: HTMLElement): number => Math.max(0, scroll.scrollHeight - scroll.clientHeight);

export function isReversedScroll(scroll: HTMLElement): boolean {
  if (scroll.scrollTop < 0) return true;
  const { flexDirection } = getComputedStyle(scroll);
  return flexDirection === 'column-reverse' || flexDirection === 'row-reverse';
}

export function jumpScrollTop({ scrollTop, scrollHeight, clientHeight, containerTop, targetTop, offset, reversed }: JumpMetrics): number {
  const max = Math.max(0, scrollHeight - clientHeight);
  const raw = scrollTop + targetTop - containerTop - offset;
  return (reversed ? Math.min(0, Math.max(-max, raw)) : Math.max(0, Math.min(max, raw))) || 0;
}

export function edgeScrollTop(reversed: boolean, bottom: boolean, max: number): number {
  const m = Math.max(0, max);
  if (reversed) return bottom ? 0 : (m > 0 ? -m : 0);
  return bottom ? m : 0;
}

export function isAtBottom(scrollTop: number, max: number, reversed: boolean): boolean {
  return max > 0 && (reversed ? scrollTop >= -2 : scrollTop >= max - 2);
}
