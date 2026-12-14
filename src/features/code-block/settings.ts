import { CODE_BLOCK_DEFAULTS } from '../../config/defaults';
import type { CodeBlockConfig, CodeThemeId } from '../../types/config';
import { fields, el, selectButton } from '../../ui/controls';
import { CODE_THEMES, resolveCodeTheme } from './theme';

export function createCodeBlockControls(cfg: CodeBlockConfig, onChange: () => void) {
  const controls = document.createElement('div');
  controls.className = 'mcb-code-settings';
  const commit = (key?: string, settle?: boolean) => { sync(); if (!key || settle) onChange(); }; // fold slider previews the badge only; release settles
  const { check, range, reset, sync, syncers } = fields(cfg, commit);
  const tile = (id: CodeThemeId, label: string) => {
    const btn = el(`<button type="button" class="mcb-code-theme-tile" data-code-theme="${id}"><span class="mcb-code-theme-name">${label}</span><span class="mcb-code-theme-preview"><span>const</span> <span>fn</span><span>()</span> <span>"str"</span> <span>42</span> <span>// c</span></span></button>`);
    const preview = btn.lastElementChild as HTMLElement;
    const paint = () => {
      const p = resolveCodeTheme({ ...cfg, codeTheme: id }, document.documentElement.classList.contains('mcb-dark'));
      preview.style.background = p.bg; preview.style.borderColor = p.edge;
      [p.kw, p.fn, p.punct, p.str, p.num, p.com].forEach((color, i) => { (preview.children[i] as HTMLElement).style.color = color; });
    };
    if (id === 'auto') syncers.push(paint); else paint();
    btn.onclick = () => { cfg.codeTheme = id; commit(); };
    syncers.push(() => selectButton(btn, cfg.codeTheme === id));
    return btn;
  };
  const options = document.createElement('div'); options.id = 'mcb-code-options';
  const enable = check('mcb-code-enable', 'codeBlocks', '美化消息中的代码块');
  enable.querySelector('input')?.setAttribute('aria-controls', options.id);
  const hint = el('<span class="mcb-v2-subnote" id="mcb-code-hint">拖至最左可关闭自动折叠。</span>');
  options.append(
    check('mcb-code-dots', 'codeMacDots', '顶栏显示三色圆点'),
    check('mcb-code-lines', 'codeLineNumbers', '显示行号'),
    check('mcb-code-wrap', 'codeWrap', '默认自动换行'),
    range('mcb-code-fold-after', 'codeFoldAfter', '长代码自动折叠', v => v ? `超过 ${v} 行` : '仅手动', hint),
    el(`<div class="mcb-col"><label>代码高亮主题</label><div class="mcb-code-theme-grid" id="mcb-code-themes"></div><span class="mcb-v2-subnote">自动跟随外观，固定仅改代码。</span></div>`),
  );
  options.querySelector('#mcb-code-themes')!.append(tile('auto', '自动'), ...CODE_THEMES.map(t => tile(t.id, t.label)));
  syncers.push(() => { options.hidden = !cfg.codeBlocks; });
  controls.append(enable, options, reset('mcb-code-reset', '重置代码块设置', Object.keys(CODE_BLOCK_DEFAULTS) as (keyof CodeBlockConfig)[]));
  sync();
  return { controls, sync };
}
