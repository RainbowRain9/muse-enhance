// @vitest-environment happy-dom
/**
 * Selected session row highlight contract (user feedback 2026-12-17: the native selected row was too faint
 * to tell which conversation was active; users should also pick the treatment style themselves). Muse paints
 * the current row with `fill-secondary-elevated/50`: light `#0000000d` at 50% (~2.5% ink over white), dark
 * `#ffffff1f` at 50% (~6% paper over the dark panel). Muse Enhance overlays an accent tint and/or inset
 * ring / left bar chosen by `rowActiveStyle` (both / tint / ring / bar); strength is `rowActiveOpacity`.
 */
import { describe, expect, it } from 'vitest';
import { DEFAULTS, RANGES } from '../src/config/defaults';
import { mixRgb, parseRgb, wcagContrast, type RgbTuple } from '../src/core/utils';
import { resolveAccentTokens } from '../src/runtime/tokens';
import runtimeCss from '../src/runtime/style.css?inline';
import type { MuseConfig } from '../src/types/config';
import { cssRules } from './motion-css';
import { arb, forAll } from './pbt';

const hex = ([r, g, b]: RgbTuple) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
const base = (msgUserColor: string) => ({ ...DEFAULTS, phycat: false, bgMode: 'off' as const, msgUserColor });
const rules = cssRules(runtimeCss);
const rowRule = (cls: string) =>
  rules.find((r) => r.selector === `html.${cls} [data-testid="hatch-thread-row"][aria-current="page"]`);
const RING_EXPR = 'var(--v2-ring, var(--mcb-accent))';
/** Muse's own selected row: fill-secondary-elevated (light black 5%, dark white 12%) at 50% utility opacity. */
const NATIVE_ALPHA = { light: 0x0d / 255 / 2, dark: 0x1f / 255 / 2 };
const PANEL_BASE: Record<'light' | 'dark', RgbTuple> = { light: [255, 255, 255], dark: [24, 28, 40] };

describe('selected session row highlight', () => {
  it('offers tint / inset ring / left bar rules driven by rowActiveOpacity and user style', () => {
    const tint = rowRule('mcb-row-tint');
    const ring = rowRule('mcb-row-ring');
    const bar = rowRule('mcb-row-bar');
    expect(tint, 'missing tint rule').toBeTruthy();
    expect(ring, 'missing ring rule').toBeTruthy();
    expect(bar, 'missing bar rule').toBeTruthy();
    expect(tint!.body).toContain(
      `color-mix(in srgb, ${RING_EXPR} var(--mcb-row-on, ${DEFAULTS.rowActiveOpacity}%), transparent) !important`,
    );
    expect(ring!.body).toContain(`box-shadow: inset 0 0 0 1.5px ${RING_EXPR} !important`);
    expect(bar!.body).toContain(`box-shadow: inset 3.5px 0 0 ${RING_EXPR} !important`);
    expect(DEFAULTS.rowActive).toBe(true);
    expect(DEFAULTS.rowActiveStyle).toBe('both');
    expect(DEFAULTS.rowActiveOpacity).toBe(28);
    expect(RANGES.rowActiveOpacity).toEqual([0, 60, 2]);
    // A non-selected row is untouched: no rule targets the row without its current-page state.
    expect(
      rules.some((r) => /hatch-thread-row/.test(r.selector) && !r.selector.includes('[aria-current="page"]')),
    ).toBe(false);
  });

  it('wires the style classes and tint token through runtime, with the master off switch clearing all of them', async () => {
    const { bootRuntime } = await import('../src/runtime');
    const cfg: MuseConfig = { ...DEFAULTS, rowActive: true, rowActiveStyle: 'both', rowActiveOpacity: 40 };
    const rt = bootRuntime({ config: cfg });
    const root = document.documentElement;
    const cls = () => ['mcb-row-tint', 'mcb-row-ring', 'mcb-row-bar'].filter((c) => root.classList.contains(c));
    expect(cls()).toEqual(['mcb-row-tint', 'mcb-row-ring']);
    expect(root.classList.contains('mcb-row-on')).toBe(true);
    expect(root.style.getPropertyValue('--mcb-row-on')).toBe('40%');
    cfg.rowActiveStyle = 'tint';
    rt.applyTokens();
    expect(cls()).toEqual(['mcb-row-tint']);
    cfg.rowActiveStyle = 'ring';
    rt.applyTokens();
    expect(cls()).toEqual(['mcb-row-ring']);
    cfg.rowActiveStyle = 'bar';
    rt.applyTokens();
    expect(cls()).toEqual(['mcb-row-tint', 'mcb-row-bar']);
    cfg.rowActiveOpacity = 12;
    rt.applyTokens('rowActiveOpacity');
    expect(root.style.getPropertyValue('--mcb-row-on')).toBe('12%');
    cfg.rowActive = false;
    rt.applyTokens();
    expect(cls()).toEqual([]);
    expect(root.classList.contains('mcb-row-on')).toBe(false);
    rt.dispose();
  });

  it('[pbt] the default tint out-contrasts Muse native selection for every accent in both tones', () => {
    const alpha = DEFAULTS.rowActiveOpacity / 100;
    forAll(
      arb.rgb(),
      (rgb) => {
        for (const [tone, dark] of [
          ['light', false],
          ['dark', true],
        ] as const) {
          const ring = parseRgb(resolveAccentTokens(base(hex(rgb)), dark)['v2-ring'])!;
          const surface = PANEL_BASE[tone];
          const nativeBg = mixRgb(surface, tone === 'light' ? [0, 0, 0] : [255, 255, 255], NATIVE_ALPHA[tone]);
          const selectedBg = mixRgb(surface, ring, alpha);
          const nativeCr = wcagContrast(surface, nativeBg);
          const selectedCr = wcagContrast(surface, selectedBg);
          expect(alpha).toBeGreaterThan(NATIVE_ALPHA[tone] * 4);
          expect(selectedCr).toBeGreaterThan(nativeCr * 1.1);
          expect(selectedCr).toBeGreaterThan(tone === 'light' ? 1.25 : 1.3);
          // Host text stays readable on the tinted row in both tones.
          const ink: RgbTuple = dark ? [255, 255, 255] : [15, 23, 42];
          expect(wcagContrast(ink, selectedBg)).toBeGreaterThanOrEqual(4.5);
        }
      },
      { runs: 300 },
    );
  });
});
