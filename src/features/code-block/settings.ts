import { CODE_BLOCK_DEFAULTS, MAX_CODE_FOLD_AFTER, normalizeCodeFoldAfter } from '../../config/defaults';
import type { CodeBlockConfig, CodeThemeId } from '../../types/config';
import { CODE_THEMES, resolveCodeTheme } from './theme';

export function createCodeBlockControls(cfg: CodeBlockConfig, onChange: () => void) {
  const controls = document.createElement('div');
  controls.className = 'mcb-code-settings';
  const autoPalette = resolveCodeTheme({ ...cfg, codeTheme: 'auto' }, document.documentElement.classList.contains('mcb-dark'));
  const themeTiles = [{ id: 'auto' as CodeThemeId, label: '自动', palette: autoPalette }, ...CODE_THEMES.map((item) => ({ id: item.id as CodeThemeId, label: item.label, palette: item.palette }))];
  const tile = ({ id, label, palette: p }: typeof themeTiles[number]) => `<button type="button" class="mcb-code-theme-tile" data-code-theme="${id}" aria-pressed="false"><span class="mcb-code-theme-name">${label}</span><span class="mcb-code-theme-preview" style="background:${p.bg};border-color:${p.edge}"><span style="color:${p.kw}">const</span> <span style="color:${p.fn}">fn</span><span style="color:${p.punct}">()</span> <span style="color:${p.str}">"str"</span> <span style="color:${p.num}">42</span> <span style="color:${p.com}">// c</span></span></button>`;
  controls.innerHTML = `
    <div class="mcb-row"><label for="mcb-code-enable">美化消息中的代码块</label><input type="checkbox" id="mcb-code-enable" aria-controls="mcb-code-options"></div>
    <div id="mcb-code-options">
      <div class="mcb-row"><label for="mcb-code-dots">顶栏显示三色圆点</label><input type="checkbox" id="mcb-code-dots"></div>
      <div class="mcb-row"><label for="mcb-code-lines">显示行号</label><input type="checkbox" id="mcb-code-lines"></div>
      <div class="mcb-row"><label for="mcb-code-wrap">默认自动换行</label><input type="checkbox" id="mcb-code-wrap"></div>
      <div class="mcb-col"><div class="mcb-col-head"><label for="mcb-code-fold-after">长代码自动折叠</label><output class="mcb-badge" for="mcb-code-fold-after"></output></div><input type="range" id="mcb-code-fold-after" min="0" max="${MAX_CODE_FOLD_AFTER}" step="1" aria-describedby="mcb-code-hint"><span class="mcb-v2-subnote" id="mcb-code-hint">拖到最左侧可关闭自动折叠。每个代码块都能单独展开、折叠或换行。</span></div>
      <div class="mcb-col"><label>代码高亮主题</label><div class="mcb-code-theme-grid" id="mcb-code-themes">${themeTiles.map(tile).join('')}</div><span class="mcb-v2-subnote">自动会跟随外观主题与明暗；固定主题只改变代码配色。</span></div>
    </div>
    <div class="mcb-row"><button type="button" class="mcb-btn">重置代码块设置</button></div>`;
  const inp = (id: string) => controls.querySelector<HTMLInputElement>(`#mcb-code-${id}`)!;
  const toggles = { codeBlocks: inp('enable'), codeMacDots: inp('dots'), codeLineNumbers: inp('lines'), codeWrap: inp('wrap') };
  const options = controls.querySelector<HTMLElement>('#mcb-code-options')!, threshold = inp('fold-after'), badge = controls.querySelector('output')!;
  const themeBtns = [...controls.querySelectorAll<HTMLButtonElement>('.mcb-code-theme-tile')];
  const autoPreview = controls.querySelector<HTMLElement>('.mcb-code-theme-tile[data-code-theme="auto"] .mcb-code-theme-preview');
  const keys = Object.keys(toggles) as (keyof typeof toggles)[];
  const sync = () => {
    for (const k of keys) toggles[k].checked = cfg[k];
    options.hidden = !cfg.codeBlocks; threshold.value = String(cfg.codeFoldAfter);
    badge.value = cfg.codeFoldAfter ? `超过 ${cfg.codeFoldAfter} 行` : '仅手动';
    threshold.setAttribute('aria-valuetext', badge.value);
    if (autoPreview) {
      const p = resolveCodeTheme({ ...cfg, codeTheme: 'auto' }, document.documentElement.classList.contains('mcb-dark'));
      autoPreview.style.background = p.bg; autoPreview.style.borderColor = p.edge;
      const cols = [p.kw, p.fn, p.punct, p.str, p.num, p.com];
      autoPreview.querySelectorAll<HTMLElement>('span').forEach((el, i) => { if (cols[i]) el.style.color = cols[i]; });
    }
    for (const btn of themeBtns) { const on = btn.dataset.codeTheme === cfg.codeTheme; btn.setAttribute('aria-pressed', String(on)); btn.classList.toggle('is-active', on); }
  };
  const commit = () => { sync(); onChange(); };
  for (const k of keys) toggles[k].addEventListener('change', () => { cfg[k] = toggles[k].checked; commit(); });
  for (const btn of themeBtns) btn.addEventListener('click', () => { cfg.codeTheme = btn.dataset.codeTheme as CodeThemeId; commit(); });
  threshold.addEventListener('input', () => { cfg.codeFoldAfter = normalizeCodeFoldAfter(threshold.valueAsNumber); commit(); });
  controls.querySelector('button.mcb-btn')!.addEventListener('click', () => { Object.assign(cfg, CODE_BLOCK_DEFAULTS); commit(); });
  sync();
  return { controls, sync };
}
