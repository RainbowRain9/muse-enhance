// 自定义 CSS 编辑器控件（AA6 自 settings.ts 抽出瘦身）：DOM、事件绑定与 sync 注册一体化，
// 行为零变化。商店子集版退化为占位（与原 settings.ts 分支一致）。
import { MAX_CUSTOM_CSS } from '../config/defaults';
import { debounce } from '../core/utils';
import { button, el, note } from './controls';

export interface CustomCssControls {
  /** editor（商店子集为隐藏占位）与 safeNote，按原顺序放进「高级自定义」分组。 */
  editor: HTMLElement;
  safeNote: HTMLElement;
  /** 全量恢复默认后调用：强制 sync 重新绑定文本框内容。 */
  invalidate: () => void;
}

export function createCustomCssControls(
  cfg: { customCss: string; customCssEnabled: boolean; customCssLive: boolean },
  commit: () => void,
  syncers: Array<() => void>,
): CustomCssControls {
  const doc = document.documentElement;
  const safeNote = note('安全模式：移除 mcb-safe 并刷新以恢复 CSS。');
  safeNote.classList.add('mcb-v2-safe-note');
  safeNote.hidden = true;
  const editor = __MCB_STORE_SUBSET__
    ? el('<div hidden></div>')
    : el(`<div class="mcb-col mcb-v2-css-editor"><div class="mcb-col-head"><label for="mcb-v2-custom-css">自定义 CSS</label><span class="mcb-v2-css-count" id="mcb-v2-css-count"></span></div><textarea id="mcb-v2-custom-css" maxlength="${MAX_CUSTOM_CSS}" spellcheck="false" placeholder="/* 仅作用于本机聊天页 */"></textarea><div class="mcb-v2-css-actions">${button('v2-css-apply', '应用')}${button('v2-css-clear', '清空')}</div></div>`);
  const text = editor.querySelector<HTMLTextAreaElement>('textarea') ?? document.createElement('textarea');
  const count = editor.querySelector<HTMLElement>('span') ?? document.createElement('span');
  const save = () => {
    cfg.customCss = text.value.slice(0, MAX_CUSTOM_CSS);
    commit();
  };
  const showCount = () => {
    count.textContent = `${text.value.length} / ${MAX_CUSTOM_CSS} 字符`;
  };
  const live = debounce(save, 180);
  text.oninput = () => {
    showCount();
    if (cfg.customCssLive && cfg.customCssEnabled) live();
  };
  text.onkeydown = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) {
      e.preventDefault();
      save();
    }
  };
  editor.querySelector<HTMLElement>('#mcb-v2-css-apply')?.addEventListener('click', save);
  editor.querySelector<HTMLElement>('#mcb-v2-css-clear')?.addEventListener('click', () => {
    text.value = '';
    cfg.customCss = '';
    commit();
  });
  let bound: string | null = null;
  syncers.push(() => {
    if (cfg.customCss !== bound) {
      if (text.value !== cfg.customCss) text.value = cfg.customCss;
      bound = cfg.customCss;
    }
    showCount();
    safeNote.hidden = !doc.hasAttribute('data-mcb-safe-mode');
  });
  return { editor, safeNote, invalidate: () => { bound = null; } };
}
