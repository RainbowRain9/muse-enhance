export const ACTION = 'button, [role="button"], a[download]';
const MESSAGE = '[data-message-item], [data-message-role], [role="log"]';

function actionLabel(button: HTMLElement): string {
  const icon = button.querySelector('svg');
  return [button.getAttribute('aria-label'), button.title, button.dataset.testid, button.dataset.tooltip,
    icon?.getAttribute('aria-label'), icon?.getAttribute('class'), icon?.dataset.icon, button.textContent]
    .filter(Boolean).join(' ');
}

/** 只认紧邻当前代码区的操作行，不向整条消息查找复制、下载按钮。 */
export function findNativeToolbar(pre: HTMLPreElement, bar: HTMLElement): HTMLElement | null {
  let body: HTMLElement = pre;
  // Muse 可能在 pre 外套一两层横向滚动容器。
  for (let depth = 0; depth < 3; depth++) {
    const parent = body.parentElement;
    if (!parent || parent === document.body || parent.matches('[role="log"]')) break;
    const prev = body.previousElementSibling === bar ? bar.previousElementSibling : body.previousElementSibling;
    if (prev instanceof HTMLElement && !prev.matches(`${ACTION}, ${MESSAGE}, [data-mcb-gen], pre, p`) &&
        !prev.querySelector('pre, textarea, input, [contenteditable="true"]')) {
      const buttons = [...prev.querySelectorAll<HTMLElement>(ACTION)].filter((btn) => !btn.closest('[data-mcb-gen]'));
      if (buttons.length === 2) {
        const labels = buttons.map(actionLabel);
        const copy = labels.findIndex((label) => /复制|複製|\b(?:copy|copied)\b/i.test(label));
        const download = labels.findIndex((label, i) => buttons[i].hasAttribute('download') || /下载|下載|\bdownload\b/i.test(label));
        if (copy >= 0 && download >= 0 && copy !== download) return prev;

        // 部分版本仅有两个 SVG，没有按钮文案。只在独立的「操作行 + 代码区」外壳内接受。
        const dedicated = !parent.matches(MESSAGE) && [...parent.children].every((el) => el === prev || el === body || el === bar);
        const iconPair = buttons.every((btn, i) => {
          const unlabeled = !btn.getAttribute('aria-label') && !btn.title && !btn.textContent?.trim();
          return btn.querySelector('svg') && (i === copy || i === download || unlabeled);
        });
        if (dedicated && iconPair) return prev;
      }
    }
    if (parent.matches(MESSAGE) || [...parent.children].some((el) => el !== body && el !== bar)) break;
    body = parent;
  }
  return null;
}
