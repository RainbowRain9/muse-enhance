import { CODE_BLOCK_DEFAULTS, MAX_CODE_FOLD_AFTER, normalizeCodeFoldAfter } from '../../config/defaults';
import type { CodeBlockConfig } from '../../types/config';

export function createCodeBlockControls(cfg: CodeBlockConfig, onChange: () => void) {
  const controls = document.createElement('div');
  controls.className = 'mcb-code-settings';
  controls.innerHTML = `
    <div class="mcb-row">
      <label for="mcb-code-enable">美化消息中的代码块</label>
      <input type="checkbox" id="mcb-code-enable" aria-controls="mcb-code-options">
    </div>
    <div id="mcb-code-options">
      <div class="mcb-row">
        <label for="mcb-code-dots">顶栏显示三色圆点</label>
        <input type="checkbox" id="mcb-code-dots">
      </div>
      <div class="mcb-row">
        <label for="mcb-code-lines">显示行号</label>
        <input type="checkbox" id="mcb-code-lines">
      </div>
      <div class="mcb-row">
        <label for="mcb-code-wrap">默认自动换行</label>
        <input type="checkbox" id="mcb-code-wrap">
      </div>
      <div class="mcb-col">
        <div class="mcb-col-head">
          <label for="mcb-code-fold-after">长代码自动折叠</label>
          <output class="mcb-badge" for="mcb-code-fold-after"></output>
        </div>
        <input type="range" id="mcb-code-fold-after" min="0" max="${MAX_CODE_FOLD_AFTER}" step="1" aria-describedby="mcb-code-hint">
        <span class="mcb-v2-subnote" id="mcb-code-hint">拖到最左侧可关闭自动折叠。每个代码块都能单独展开、折叠或换行。</span>
      </div>
    </div>
    <div class="mcb-row"><button type="button" class="mcb-btn">重置代码块设置</button></div>
  `;
  const input = (id: string) => controls.querySelector<HTMLInputElement>(`#mcb-code-${id}`)!;
  const toggles = {
    codeBlocks: input('enable'),
    codeMacDots: input('dots'),
    codeLineNumbers: input('lines'),
    codeWrap: input('wrap'),
  };
  const options = controls.querySelector<HTMLElement>('#mcb-code-options')!;
  const threshold = input('fold-after');
  const badge = controls.querySelector('output')!;
  const keys = Object.keys(toggles) as (keyof typeof toggles)[];
  const sync = () => {
    for (const key of keys) toggles[key].checked = cfg[key];
    options.hidden = !cfg.codeBlocks;
    threshold.value = String(cfg.codeFoldAfter);
    badge.value = cfg.codeFoldAfter ? `超过 ${cfg.codeFoldAfter} 行` : '仅手动';
    threshold.setAttribute('aria-valuetext', badge.value);
  };
  const commit = () => {
    sync();
    onChange();
  };
  for (const key of keys) {
    toggles[key].addEventListener('change', () => {
      cfg[key] = toggles[key].checked;
      commit();
    });
  }
  threshold.addEventListener('input', () => {
    cfg.codeFoldAfter = normalizeCodeFoldAfter(threshold.valueAsNumber);
    commit();
  });
  controls.querySelector('button')!.addEventListener('click', () => {
    Object.assign(cfg, CODE_BLOCK_DEFAULTS);
    commit();
  });
  sync();
  return { controls, sync };
}
