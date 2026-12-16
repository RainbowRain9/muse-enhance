// MAIN world bridge. Two duties, no config read, no clicks:
// 1. route hints: history hooks only signal that the URL may have changed; the ISOLATED side
//    re-checks location itself (runtime route handler).
// 2. approval marking (stage 6, ported from homieyangg/muse-auto-approve): write approval id /
//    policy / destination / purchase / decision-option marks of each card onto data-mcb-aa-* for
//    the ISOLATED reader, delta-only (a steady re-mark changes 0 attributes). Scheduling is
//    observer + rAF — the upstream 2s interval and 50ms debounce are deliberately not ported.
import { BRIDGE_ATTR, MARK_EVENT, markItems, markPending, onMarkRequest } from '../src/features/auto-approve/data';

(() => {
  const w = window as Window & { __mcbBridge?: boolean };
  if (w.__mcbBridge) return;
  w.__mcbBridge = true;
  for (const m of ['pushState', 'replaceState'] as const) {
    const orig = history[m];
    history[m] = function (this: History, ...args: Parameters<History['pushState']>) {
      const prev = location.href;
      const res = orig.apply(this, args);
      if (location.href !== prev) window.dispatchEvent(new CustomEvent('mcb:route-change'));
      return res;
    };
  }

  // B-level marker for the reader's capability probe (design §5.2).
  document.documentElement.setAttribute(BRIDGE_ATTR, '1');

  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      try {
        markItems();
        markPending();
      } catch (err) {
        console.warn('[Muse 美化][approval] bridge failed', err);
      }
    });
  };
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener('mcb:route-change', schedule);
  document.addEventListener(MARK_EVENT, onMarkRequest, true);
  schedule();
})();
