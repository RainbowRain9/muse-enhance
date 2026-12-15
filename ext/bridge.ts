// MAIN world bridge: only signals that the URL may have changed. No config, no DOM writes,
// no business data. The ISOLATED side re-checks location itself (runtime route handler).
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
})();
