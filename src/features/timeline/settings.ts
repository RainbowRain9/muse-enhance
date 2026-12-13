import { TIMELINE_DEFAULTS, TIMELINE_RANGES } from '../../config/defaults';
import type { TimelineConfig } from '../../types/config';

export function createTimelineControls(cfg: TimelineConfig, onChange: () => void) {
  const controls = document.createElement('div');
  controls.className = 'mcb-timeline-options';
  controls.innerHTML = `
    <div class="mcb-row">
      <span>Timeline 位置</span>
      <div class="mcb-seg" role="group" aria-label="Timeline 位置">
        <button type="button" data-position="left">左侧</button>
        <button type="button" data-position="right">右侧</button>
      </div>
    </div>
    <div class="mcb-row">
      <span>展开方式</span>
      <div class="mcb-seg" role="group" aria-label="目录展开方式">
        <button type="button" data-trigger="hover">悬停</button>
        <button type="button" data-trigger="click">点击</button>
      </div>
    </div>
    <div class="mcb-row">
      <label for="mcb-timeline-compact">紧凑显示（每条一行）</label>
      <input id="mcb-timeline-compact" type="checkbox">
    </div>
    <div class="mcb-row"><button type="button" class="mcb-btn">重置目录样式</button></div>`;
  const compact = controls.querySelector('input')!;
  const reset = controls.querySelector<HTMLButtonElement>('.mcb-btn')!;
  const positions = controls.querySelectorAll<HTMLButtonElement>('[data-position]');
  const triggers = controls.querySelectorAll<HTMLButtonElement>('[data-trigger]');
  const sizes = (['timelineOffset', 'timelineWidth'] as const).map((key) => {
    const [min, max] = TIMELINE_RANGES[key];
    const row = document.createElement('div');
    row.className = 'mcb-col';
    row.innerHTML = `<div class="mcb-col-head">
      <label for="mcb-${key}">${key === 'timelineWidth' ? '目录宽度' : '距聊天区边缘'}</label>
      <output for="mcb-${key}" class="mcb-badge"></output>
    </div><input type="range" id="mcb-${key}" min="${min}" max="${max}" step="${key === 'timelineWidth' ? 4 : 1}">`;
    reset.parentElement!.before(row);
    const input = row.querySelector('input')!;
    const output = row.querySelector('output')!;
    input.addEventListener('input', () => {
      cfg[key] = input.valueAsNumber;
      commit();
    });
    return { key, input, output };
  });
  function selected(btn: HTMLButtonElement, pressed: boolean) {
    btn.setAttribute('aria-pressed', String(pressed));
    btn.classList.toggle('mcb-seg-on', pressed);
  }
  function sync() {
    controls.hidden = !cfg.timeline;
    positions.forEach((btn) => selected(btn, btn.dataset.position === cfg.timelinePosition));
    triggers.forEach((btn) => selected(btn, btn.dataset.trigger === cfg.timelineTrigger));
    compact.checked = cfg.timelineCompact;
    for (const { key, input, output } of sizes) {
      input.value = String(cfg[key]);
      output.value = `${cfg[key]} px`;
    }
  }
  function commit() { sync(); onChange(); }
  positions.forEach((btn) => btn.addEventListener('click', () => {
    cfg.timelinePosition = btn.dataset.position === 'left' ? 'left' : 'right';
    commit();
  }));
  triggers.forEach((btn) => btn.addEventListener('click', () => {
    cfg.timelineTrigger = btn.dataset.trigger === 'click' ? 'click' : 'hover';
    commit();
  }));
  compact.addEventListener('change', () => { cfg.timelineCompact = compact.checked; commit(); });
  reset.addEventListener('click', () => { Object.assign(cfg, TIMELINE_DEFAULTS); commit(); });
  sync();
  return { controls, sync };
}
