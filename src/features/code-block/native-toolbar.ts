export const ACTION = 'button, [role="button"], a[download]';
const MESSAGE = '[data-message-item], [data-message-role], [role="log"], [data-mcb-md]';
const COPY_RE = /复制|複製|\b(?:copy|copied)\b/i;
const DL_RE = /下载|下載|保存|导出|另存|\b(?:download|save|export)\b/i;

function actionLabel(button: HTMLElement): string {
  const icon = button.querySelector('svg');
  return [button.getAttribute('aria-label'), button.title, button.dataset.testid, button.dataset.tooltip,
    icon?.getAttribute('aria-label'), icon?.getAttribute('class'), icon?.dataset.icon, button.textContent]
    .filter(Boolean).join(' ');
}

export function hasCopyAction(tb: HTMLElement): boolean {
  const btns = [...tb.querySelectorAll<HTMLElement>(ACTION)].filter((b) => !b.closest('[data-mcb-gen]'));
  return btns.length === 2 || btns.some((b) => COPY_RE.test(actionLabel(b)));
}

/** 只认紧邻当前代码区的操作行，不向整条消息查找复制、下载按钮。 */
export function findNativeToolbar(pre: HTMLPreElement, bar: HTMLElement): HTMLElement | null {
  let body: HTMLElement = pre;
  const inHatch = !!pre.closest('.hatch-md-code');
  // Muse 可能在 pre 外套多层滚动容器或 .hatch-md-code 壳层。
  for (let depth = 0; depth < (inHatch ? 5 : 3); depth++) {
    const parent = body.parentElement;
    if (!parent || parent === document.body || parent.matches(`${MESSAGE}, .ur-sm, .prose`)) break;
    const prev = body.previousElementSibling === bar ? bar.previousElementSibling : body.previousElementSibling;
    if (prev instanceof HTMLElement && !prev.matches(`${ACTION}, ${MESSAGE}, [data-mcb-gen], pre, p`) &&
        !prev.querySelector('pre, textarea, input, [contenteditable="true"]')) {
      const buttons = [...prev.querySelectorAll<HTMLElement>(ACTION)].filter((btn) => !btn.closest('[data-mcb-gen]'));
      const labels = buttons.map(actionLabel);
      const copy = labels.findIndex((label) => COPY_RE.test(label));
      const download = labels.findIndex((label, i) => buttons[i].hasAttribute('download') || DL_RE.test(label));
      if (buttons.length === 2 && copy >= 0 && download >= 0 && copy !== download) return prev;

      const dedicated = !parent.matches(MESSAGE) &&
        (parent.matches('.hatch-md-code') || [...parent.children].every((el) => el === prev || el === body || el === bar));
      if (dedicated && buttons.length >= 1 && buttons.length <= 3) {
        if (inHatch && buttons.every((btn, i) => btn.querySelector('svg') || i === copy || i === download)) return prev;
        if (buttons.length === 2 && buttons.every((btn, i) => {
          const unlabeled = !btn.getAttribute('aria-label') && !btn.title && !btn.textContent?.trim();
          return btn.querySelector('svg') && (i === copy || i === download || unlabeled);
        })) return prev;
      }
    }
    const siblingPre = [...parent.children].some((el) => el !== body && el !== bar && (el.matches('pre') || !!el.querySelector('pre')));
    if (parent.matches(MESSAGE) || siblingPre || (!inHatch && [...parent.children].some((el) => el !== body && el !== bar))) break;
    body = parent;
  }
  return null;
}
