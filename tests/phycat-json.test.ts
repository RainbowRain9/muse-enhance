import { afterEach, describe, expect, it, vi } from 'vitest';
import { ALL_CONFIG_KEYS, DEFAULTS, sanitizeConfigPatch } from '../src/config/defaults';
import { CALLOUT_META, coFields, getPhycatTheme, PHYCAT_THEMES } from '../src/config/presets';
import {
  exportPhycatJson,
  isPhycatColor,
  loadCustomPhycatPalettes,
  parsePhycatJson,
  resolveCustomPhycatPalette,
  resolvePhycatPalette,
  sanitizeCustomPhycatPalettes,
  upsertCustomPhycatPalette,
} from '../src/config/phycat-palettes';
import { exportConfigToJson } from '../src/core/config-io';
import { encodeThemeShareCode, parseConfigInput } from '../src/core/share-code';
import { applyPhycatThemeVars, enhancePhycat, revertCallouts } from '../src/runtime/phycat';
import { createPhycatControls } from '../src/ui/phycat-controls';
// Original Style Settings fixtures: sumruler/obsidian-theme-phycat v0.3.10, presets/{light,dark}.
import sakura from './fixtures/phycat/sakura.json';
import vampire from './fixtures/phycat/vampire.json';

afterEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
  document.documentElement.className = '';
  document.getElementById('mcb-phy-vars')?.remove();
  vi.unstubAllGlobals();
});

describe('Phycat Style Settings', () => {
  it.each([
    [sakura, 194, ['light']],
    [vampire, 194, ['dark']],
    [{ ...sakura, ...vampire }, 388, ['light', 'dark']],
  ] as const)('reads real preset keys and exports just the supported subset (%#)', (source, length, modes) => {
    expect(Object.keys(source)).toHaveLength(length);
    const result = parsePhycatJson(JSON.stringify(source));
    if (!result.ok) throw Error(result.error);
    expect(result.modes).toEqual(modes);
    expect(result.invalid).toBe(0);
    expect(result.count + result.ignored).toBe(length);
    expect(result.count).toBeGreaterThan(100 * modes.length);
    const out = exportPhycatJson(result, 'both');
    expect(Object.keys(out)).toHaveLength(result.count);
    for (const [key, value] of Object.entries(out)) expect(source[key as keyof typeof source]).toBe(value);
    for (const mode of modes) {
      expect(out[`phycat-colors@@phycat-callout-tip-background@@${mode}`]).toBeDefined();
      expect(out[`phycat-colors@@h2-shadow-color@@${mode}`]).toBeDefined();
      for (let n = 1; n <= 6; n++) expect(out[`phycat-headings@@h${n}-${mode}-color`]).toBeDefined();
    }
    expect(Object.keys(out).join()).not.toMatch(/modal|database|nav-c-|cards/);
    expect(parsePhycatJson(out)).toEqual({ ...result, ignored: 0 });
  });

  it('retains every built-in ID and 15 independent Callout palettes', () => {
    expect(PHYCAT_THEMES.map((t) => t.id).sort()).toEqual(
      'mint sakura sky forest prune amber terracotta mono vampire abyss radiation everforest golden cherry prussian mauve'
        .split(' ')
        .sort(),
    );
    expect(Object.keys(CALLOUT_META)).toHaveLength(15);
    for (const t of PHYCAT_THEMES)
      for (const p of [t.light, t.dark]) {
        for (const [k, value] of Object.entries(p))
          if (k !== 'grad') expect(isPhycatColor(value), `${t.id}: ${k}`).toBe(true);
        const out = exportPhycatJson(p, 'dark');
        for (const kind of Object.keys(CALLOUT_META))
          for (const prop of coFields) expect(out[`phycat-colors@@phycat-callout-${kind}-${prop}@@dark`]).toBeTruthy();
      }
    expect(getPhycatTheme('sakura').light.primary).toBe('#ff7096');
    expect(getPhycatTheme('vampire').dark.primary).toBe('#ff5555');
  });

  it('accepts HEX and functional colors while rejecting malformed channels, CSS and unknown keys', () => {
    for (const v of [
      '#012',
      '#abcd',
      '#A0b0c0',
      '#00ff00ee',
      'rgb(10%, 50%, 100%)',
      'rgba(0,1,2,.4)',
      'rgb(0 1 2 / 90%)',
      'hsl(-10deg 20% 30%)',
      'hsla(.4turn, 0%, 100%, .5)',
    ])
      expect(isPhycatColor(v), v).toBe(true);
    for (const v of [
      null,
      {},
      4,
      '#fffff',
      'red',
      'url(x)',
      '#123; color:red',
      'rgba(1,2,3,2)',
      'rgb(0/2/3)',
      'rgb(1 2 3 4)',
      'rgb(256,0,0)',
      'hsl(0,1,2)',
      'hsla(0,101%,20%,.5)',
      'rgb(,,)',
    ])
      expect(isPhycatColor(v)).toBe(false);
    const res = parsePhycatJson({
      'phycat-colors@@primary-color@@dark': '#fed',
      'phycat-headings@@h3-light-color': 'var(--x)',
      'phycat-colors@@constructor@@light': '#000',
      'phycat-colors@@phycat-callout-constructor-background@@light': '#000',
    });
    expect(res).toEqual({ ok: true, dark: { primary: '#fed' }, modes: ['dark'], count: 1, invalid: 1, ignored: 2 });
    for (const raw of ['{', [], {}, null, { 'phycat-colors@@primary-color@@light': '#12' }])
      expect(parsePhycatJson(raw).ok).toBe(false);
    expect(
      sanitizeCustomPhycatPalettes([{ id: 'a', label: 'bad', light: { grad: 'url(x)', primary: 'var(--x)' } }]),
    ).toEqual([]);
    expect(
      sanitizeConfigPatch({ phycatH1Align: 'right', phycatH2Style: 'plain', phycatCustomId: '../id' }, ALL_CONFIG_KEYS)
        .matched,
    ).toBe(0);
  });

  it('merges partial slots by token, derives gradients and never stores fallback colors', async () => {
    const first = upsertCustomPhycatPalette({
      label: 'A',
      light: { primary: '#abc', 'phycat-h2-gradient-middle': '#fac' },
    })!;
    expect(resolveCustomPhycatPalette(first, 'dark')).toEqual(getPhycatTheme('vampire').dark);
    expect(resolveCustomPhycatPalette(first, 'light').grad).toContain('#fac');
    upsertCustomPhycatPalette({ id: first.id, label: 'A', light: { h6: '#f00' }, dark: { h4: '#aab' } });
    const second = upsertCustomPhycatPalette({ label: 'B', dark: { primary: '#def' }, fallbackThemeId: 'sky' })!;
    expect(resolveCustomPhycatPalette(second, 'light')).toEqual(getPhycatTheme('sky').light);
    const cfg = { ...DEFAULTS, phycatCustomId: first.id };
    expect(resolvePhycatPalette(cfg, false)).toMatchObject({ primary: '#abc', h6: '#f00' });
    const list = loadCustomPhycatPalettes();
    expect(list).toHaveLength(2);
    expect(list[1].dark).toEqual({ h4: '#aab' });
    const backup = exportConfigToJson(cfg),
      short = await encodeThemeShareCode(cfg),
      full = await encodeThemeShareCode(cfg, { includePhycat: true });
    expect(short).toBe(await encodeThemeShareCode(DEFAULTS));
    localStorage.clear();
    expect(await parseConfigInput(backup)).toMatchObject({
      ok: true,
      palettes: list,
      patch: { phycatCustomId: first.id },
    });
    expect(await parseConfigInput(short)).toEqual({ ok: true, via: 'share', includesCss: false, patch: {} });
    expect(await parseConfigInput(full)).toMatchObject({
      ok: true,
      palettes: [list[1]],
      patch: { phycatCustomId: first.id },
    });
    expect(loadCustomPhycatPalettes()).toEqual([]);
  });

  it('recolors existing Callouts without rewriting the row or losing folded state', () => {
    const row = document.createElement('article');
    row.innerHTML = '<blockquote><p>[!tip]- Title\nBody</p></blockquote>';
    const cfg = { ...DEFAULTS, phycatH1Align: 'center', phycatH2Style: 'twin', phycatTheme: 'vampire' } as const;
    applyPhycatThemeVars(cfg);
    enhancePhycat(cfg, [row]);
    const root = document.documentElement,
      bq = row.querySelector('blockquote')!,
      before = row.innerHTML;
    for (const k of coFields) expect(bq.style.getPropertyValue(`--co-${k}`)).toBe(`var(--phycat-callout-tip-${k})`);
    expect(root.matches('.mcb-phycat-h1-center.mcb-phycat-h2-twin')).toBe(true);
    root.classList.add('mcb-dark');
    applyPhycatThemeVars(cfg);
    expect(document.querySelector('#mcb-phy-vars')?.textContent).toContain('--phycat-callout-tip-title-color:#8be9fd');
    expect(row.innerHTML).toBe(before);
    revertCallouts(row);
    expect(row.innerHTML).toBe('<blockquote><p>[!tip]- Title\nBody</p></blockquote>');
  });

  it('imports paste and file into the current palette, switches back to built-in and deletes', async () => {
    const cfg = { ...DEFAULTS };
    const panel = createPhycatControls(cfg, () => panel.sync());
    panel.sync();
    document.body.append(panel.controls);
    const text = panel.controls.querySelector('textarea')!,
      select = panel.controls.querySelector('select')!;
    const click = (id: string) => panel.controls.querySelector<HTMLButtonElement>(id)!.click();
    text.value = JSON.stringify(sakura);
    click('#mcb-phy-import-apply');
    const id = cfg.phycatCustomId;
    expect(id).toBeTruthy();
    expect(select.value).toBe(id);
    const file = panel.controls.querySelector<HTMLInputElement>('[type=file]')!;
    Object.defineProperty(file, 'files', { value: [new File([JSON.stringify(vampire)], 'vampire.json')] });
    await file.onchange!.call(file, new Event('change'));
    click('#mcb-phy-import-update');
    expect(loadCustomPhycatPalettes()).toHaveLength(1);
    expect(select.selectedOptions[0].textContent).toContain('双模');
    click('[data-h1=center]');
    click('[data-h2=twin]');
    click('[data-phy-theme=sky]');
    expect(cfg).toMatchObject({
      phycatCustomId: '',
      phycatTheme: 'sky',
      phycatH1Align: 'center',
      phycatH2Style: 'twin',
    });
    select.value = id;
    select.dispatchEvent(new Event('change'));
    expect(cfg.phycatCustomId).toBe(id);
    vi.stubGlobal('confirm', () => true);
    click('#mcb-phy-custom-delete');
    expect(cfg.phycatCustomId).toBe('');
    expect(loadCustomPhycatPalettes()).toEqual([]);
  });
});
