import { DEFAULTS, RANGES, sanitizeConfigNumber } from '../config/defaults';
import { debounce, normalizeHex } from '../core/utils';
import type { MuseConfig } from '../types/config';

type Keys<T, V> = Extract<{ [K in keyof T]: T[K] extends V ? K : never }[keyof T], keyof MuseConfig>;
/** Template helper for internal constants/presets ONLY: never interpolate user data (config values,
 * imported labels, URLs, file names) into the HTML string — assign those via textContent instead. */
export const el = <T extends HTMLElement = HTMLElement>(html: string): T => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as T;
};

export const option = (textContent: string, value = '', title = '') => Object.assign(document.createElement('option'), { textContent, value, title });
export const button = (id: string, text: string, extra = '') => `<button type="button" class="mcb-btn${extra}" id="mcb-${id}">${text}</button>`;
export const note = (text: string) => el(`<div class="mcb-v2-subnote">${text}</div>`);
export const group = (title: string | null, nodes: Element[], extra = ''): HTMLElement => {
  const g = el(`<section class="mcb-v2-group">${title ? `<div class="mcb-v2-group-title">${title}</div>` : ''}<div class="mcb-v2-card ${extra}"></div></section>`);
  g.lastElementChild!.append(...nodes);
  return g;
};
export function selectButton(btn: HTMLElement, on: boolean, active = 'is-active', attr = 'aria-pressed') {
  btn.classList.toggle(active, on);
  btn.setAttribute(attr, String(on));
}

/** Continuous controls (sliders / color pickers) whose live preview is pure root tokens: hosts may
 * apply them without the full appearance pass and settle with a full commit on `change` (release). */
export const TOKEN_KEYS = new Set('width bgOverlay bgToneOverlay bgBlur msgAiOpacity msgUserOpacity msgBlur msgSaturate msgRadius fontSize fontWeight lineHeight letterSpacing mdPreviewWidth bgColor msgAiColor msgAiColor2 msgUserColor msgUserColor2 timelineOpacity timelineBlur timelineSaturate timelineRadius timelineColor timelineColor2 panelOpacity panelBlur panelSaturate panelRadius panelColor panelColor2 rowActiveOpacity'.split(' '));

/** Each host owns its commit policy. Values are bound to typed keys, not DOM attributes. A commit
 * argument names the continuous key being scrubbed; no argument means a full (structural) commit. */
export function fields<T extends Partial<MuseConfig>>(cfg: T, commit: (key?: string, settle?: boolean) => void) {
  const syncers: (() => void)[] = [], values = cfg as Record<string, unknown>;
  const sync = () => syncers.forEach(fn => { fn(); });
  const check = (id: string, key: Keys<T, boolean>, label: string, save: (v: boolean) => void = () => commit()) => {
    const row = el(`<div class="mcb-row"><label for="${id}">${label}</label><input id="${id}" type="checkbox"></div>`);
    const input = row.querySelector('input')!;
    input.onchange = () => { values[key] = input.checked; save(input.checked); };
    syncers.push(() => { input.checked = !!cfg[key]; });
    return row;
  };
  const range = (id: string, key: Keys<T, number> & keyof typeof RANGES, label: string, unit: string | ((n: number) => string), extra?: Element, save: (key?: string) => void = commit) => {
    const [min, max, step] = RANGES[key], valueId = id.replace(/-range$/, '') + '-val';
    const col = el(`<div class="mcb-col"><div class="mcb-col-head"><label for="${id}">${label}</label><span class="mcb-badge" id="${valueId}"></span></div><input id="${id}" type="range" min="${min}" max="${max}" step="${step}"></div>`);
    const input = col.querySelector('input')!, badge = col.querySelector('.mcb-badge')!;
    if (extra) col.append(extra);
    if (extra?.classList.contains('mcb-v2-subnote')) input.setAttribute('aria-describedby', extra.id);
    const field = () => key === 'bgOverlay' && cfg.bgMode !== 'image' ? 'bgToneOverlay' : key;
    const paint = () => { const n = Number(values[field()]); badge.textContent = typeof unit === 'string' ? n + unit : unit(n); input.setAttribute('aria-valuetext', badge.textContent); };
    input.oninput = () => { values[field()] = sanitizeConfigNumber(key, input.valueAsNumber); paint(); save(field()); };
    input.onchange = () => commit(field(), true); // release/blur settles token scrubbing (no row rescan)
    syncers.push(() => { input.value = String(Math.max(min, Number(values[field()]))); paint(); });
    return col;
  };
  const seg = <K extends Keys<T, string>>(id: string, key: K, attr: string, items: [T[K] & string, string][], label?: string, save = commit) => {
    const row = el(label ? `<div class="mcb-row"><span>${label}</span></div>` : '<div class="mcb-col"></div>');
    const group = el(`<div class="mcb-seg${label ? '' : ' mcb-seg-4'}" id="${id}" role="group" aria-label="${label || attr}"></div>`);
    for (const [value, text] of items) {
      const button = el(`<button type="button" data-${attr}="${value}">${text}</button>`);
      button.onclick = () => { if (key === 'themeMode' && cfg[key] === value) return; cfg[key] = value; save(); };
      syncers.push(() => selectButton(button, cfg[key] === value, 'mcb-seg-on'));
      group.append(button);
    }
    row.append(group); return row;
  };
  const reset = (id: string, label: string, keys: readonly (keyof MuseConfig)[], pre?: () => Promise<void>) => {
    const row = el(`<div class="mcb-row"><button class="mcb-btn" id="${id}" type="button" style="width:100%">${label}</button></div>`);
    row.querySelector('button')!.onclick = async () => { if (pre) await pre(); for (const k of keys) values[k] = DEFAULTS[k]; commit(); };
    return row;
  };
  const choices = (host: HTMLElement, attr: string, key: keyof T, active: string, select: (value: string) => void) => {
    for (const btn of host.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`)) {
      const value = btn.getAttribute(`data-${attr}`)!;
      btn.onclick = () => { select(value); commit(); };
      syncers.push(() => selectButton(btn, value === String(cfg[key]), active));
    }
  };
  return { check, range, seg, reset, choices, sync, syncers };
}

/** Re-evaluate the tab stops after tab changes, filtering and disclosure toggles. */
export function trapTab(event: KeyboardEvent, panel: HTMLElement): void {
  const stops = [...panel.querySelectorAll<HTMLElement>('button,input,textarea,select,summary,a[href],[tabindex]')]
    .filter(el => el.tabIndex >= 0 && !el.matches(':disabled,input[type=hidden]') && !el.closest('[hidden],[inert]') &&
      (!el.closest('details:not([open])') || el.tagName === 'SUMMARY') && getComputedStyle(el).display !== 'none');
  const first = stops[0], last = stops.at(-1);
  if (!first || (panel.contains(event.target as Node) && document.activeElement !== (event.shiftKey ? first : last))) return;
  event.preventDefault(); (event.shiftKey ? last! : first).focus({ preventScroll: true });
}

/** One held-back imported external URL awaiting per-item confirmation; hosts render via textContent. */
export function pendingExternalRow(label: string, hosts: string[], onEnable: () => void): HTMLElement {
  const row = el('<div class="mcb-row mcb-v2-pending-ext"><span></span><span><button type="button" class="mcb-btn">启用</button><button type="button" class="mcb-btn">忽略</button></span></div>');
  row.firstElementChild!.textContent = `导入含${label}（${hosts.join('、')}），未启用`;
  const [enable, ignore] = row.querySelectorAll('button');
  enable.onclick = () => { onEnable(); row.remove(); };
  ignore.onclick = () => row.remove();
  return row;
}

type ColorKey = 'bgColor' | `msg${'Ai' | 'User'}Color${'' | '2'}` | `timelineColor${'' | '2'}` | `panelColor${'' | '2'}`;
/** Native picker, typed hex and preset swatches share one commit/sync path. Picker input is a
 * token scrub (save(key)); release (`change`) and swatch clicks settle with a full save(). */
export function colorFields(cfg: MuseConfig, syncers: (() => void)[]) {
  const colorPair = (id: string, key: ColorKey, save: (key?: string, settle?: boolean) => void, suffix = '') => {
    const row = el(`<div class="mcb-color-${key === 'bgColor' ? 'row' : 'mini'}"><input id="${id}-picker${suffix}" type="color"><input id="${id}-hex${suffix}" type="text" maxlength="9"></div>`);
    const [picker, hex] = row.querySelectorAll('input');
    picker.oninput = () => { cfg[key] = hex.value = picker.value; save(key); };
    picker.onchange = () => save(key, true);
    hex.oninput = debounce(() => { const color = normalizeHex(hex.value, ''); if (color) { cfg[key] = color; save(key); } }, 150);
    syncers.push(() => { picker.value = normalizeHex(cfg[key], DEFAULTS[key]); if (document.activeElement !== hex) hex.value = picker.value; });
    return row;
  };
  const swatches = (id: string, attr: string, list: readonly { hex: string; label: string }[], key: 'bgColor' | 'msgAiColor' | 'msgUserColor' | 'timelineColor' | 'panelColor', save: (key?: string) => void) => {
    const row = el(`<div class="mcb-swatches" id="${id}"></div>`);
    for (const { hex, label } of list) {
      const item = el(`<button class="mcb-swatch" type="button" data-${attr}="${hex}" title="${label}" aria-label="${label} ${hex}" aria-pressed="false" style="background:${hex}"></button>`);
      item.onclick = () => { cfg[key] = hex; save(); };
      syncers.push(() => { const on = cfg[key].toLowerCase() === hex.toLowerCase(); item.classList.toggle('mcb-swatch-on', on); item.setAttribute('aria-pressed', String(on)); });
      row.append(item);
    }
    return row;
  };
  return { colorPair, swatches };
}
