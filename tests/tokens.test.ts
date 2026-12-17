import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { BG_PRESETS, PHYCAT_THEMES, getBgPreset, getPhycatTheme } from '../src/config/presets';
import { loadCustomPhycatPalettes, upsertCustomPhycatPalette } from '../src/config/phycat-palettes';
import {
  hexToRgb,
  mixRgb,
  parseRgb,
  rgbaStr,
  srgbRelativeLuminance,
  wcagContrast,
  type RgbTuple,
} from '../src/core/utils';
import { classifyTokenColor } from '../src/features/code-block/theme';
import {
  ACCENT_SURFACE,
  fitContrast,
  resolveAccentTokens,
  resolvePanelVars,
  resolveTimelineVars,
  type AccentTokens,
} from '../src/runtime/tokens';
import settingsCss from '../src/styles/settings.css?inline';
import type { MuseConfig } from '../src/types/config';
import { arb, forAll } from './pbt';

const hex = ([r, g, b]: RgbTuple) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
const read = (css: string): RgbTuple => {
  const m = /^rgba\((\d+), (\d+), (\d+), [\d.]+\)$/.exec(css);
  if (!m) throw new Error(css);
  return [+m[1], +m[2], +m[3]];
};
const q = (c: RgbTuple): RgbTuple => [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])];
const same = (a: RgbTuple, b: RgbTuple, tol = 0) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
/** Every accent source except Phycat is off, so `msgUserColor` is the only input. */
const base = (patch: Partial<MuseConfig> = {}): MuseConfig => ({ ...DEFAULTS, phycat: false, bgMode: 'off', ...patch });
const TONES = [
  ['light', false],
  ['dark', true],
] as const;
/** Selected-state tint strength per tone: the exact contract the CSS consumes through --v2-active-bg. */
const ALPHA: Record<'light' | 'dark', number> = { light: 0.13, dark: 0.22 };

/**
 * The legibility contract of the four accent variables:
 * ink text ≥ 4.5:1 on the panel; ring (switch fill, chip border, focus outline, pill outline against its track) ≥ 3:1 on the panel;
 * and the text on a selected pill ≥ 4.5:1 against the pill as actually painted, i.e. the surface tinted with the *fitted* ring.
 */
function expectLegible(tok: AccentTokens, tone: 'light' | 'dark') {
  const surface = ACCENT_SURFACE[tone],
    ink = read(tok['mcb-accent']),
    ring = read(tok['v2-ring']),
    fg = read(tok['v2-active-fg']);
  const pill = mixRgb(surface, ring, ALPHA[tone]);
  expect(wcagContrast(ink, surface)).toBeGreaterThanOrEqual(4.5);
  expect(wcagContrast(ring, surface)).toBeGreaterThanOrEqual(3);
  expect(wcagContrast(fg, pill)).toBeGreaterThanOrEqual(4.5);
  expect(tok['v2-active-ring']).toBe(tok['v2-ring']);
  expect(tok['v2-active-bg']).toBe(tok['v2-ring'].replace(/, 1\.00\)$/, `, ${ALPHA[tone].toFixed(2)})`));
}

describe('parseRgb: one parser for hex, rgb() and hsl()', () => {
  it('reads 3/4/6/8-digit hex and ignores a trailing alpha', () => {
    for (const s of ['#abc', '#ABCD', '#aabbcc', '#AABBCC80', '  #aabbcc  '])
      expect(parseRgb(s)).toEqual([170, 187, 204]);
    for (const s of ['', '#ab', '#12345', '#1234567', '#gggggg', '#aabbccdd.', 'aabbcc'])
      expect(parseRgb(s)).toBeNull();
  });

  it('reads comma and space rgb()/rgba() and treats a near-zero alpha as transparent', () => {
    for (const s of ['rgb(1, 2, 3)', ' rgb( 1 2 3 ) ', 'rgba(1,2,3,0.5)', 'rgb(1 2 3 / 50%)', 'rgb(1 2 3 / 1)'])
      expect(parseRgb(s)).toEqual([1, 2, 3]);
    for (const s of ['rgba(1,2,3,0)', 'rgba(1, 2, 3, .01)', 'rgb(1 2 3 / 1%)']) expect(parseRgb(s)).toBeNull();
    // Outside the supported grammar it yields null, so callers fall back instead of misreading a channel.
    expect(parseRgb('rgb(100%, 0%, 0%)')).toEqual([255, 0, 0]); // percent channels (v0.21: was null while isPhycatColor accepted them)
    expect(parseRgb('rgb(-1 2 3)')).toEqual([0, 2, 3]); // out-of-range channels clamp
    for (const s of ['rgb(1 2)', 'oklch(0.5 0.1 200)', 'red', 'var(--x)']) expect(parseRgb(s)).toBeNull();
  });

  it('reads hsl()/hsla() including negative hues and angle units', () => {
    expect(parseRgb('hsl(0, 100%, 50%)')).toEqual([255, 0, 0]);
    expect(parseRgb('hsl(120 100% 50%)')).toEqual([0, 255, 0]);
    expect(parseRgb('hsl(240,100%,50%)')).toEqual([0, 0, 255]);
    expect(parseRgb('HSLA(60, 100%, 50%, .4)')).toEqual([255, 255, 0]);
    expect(parseRgb('hsl(-120, 100%, 50%)')).toEqual([0, 0, 255]);
    expect(parseRgb('hsl(480, 100%, 50%)')).toEqual([0, 255, 0]);
    expect(parseRgb('hsl(30, 100%, 50%)')).toEqual([255, 127.5, 0]);
    expect(q(parseRgb('hsl(90, 100%, 50%)')!)).toEqual([128, 255, 0]);
    // Legacy hsla() with a comma alpha is the same color; only malformed channel lists yield null.
    expect(parseRgb('hsla(0, 100%, 50%, .4)')).toEqual([255, 0, 0]);
    for (const s of ['hsl(120)', 'hsl(0, 1, 1)', 'hslx(0, 100%, 50%)', 'hsl(a, 100%, 50%)', 'hsl(0, 100%, 5 0%)'])
      expect(parseRgb(s)).toBeNull();
  });

  it('[pbt] angle units and alpha are equivalent to the plain degree form', () => {
    forAll(
      arb.int(-720, 1080),
      (h) => {
        const want = parseRgb(`hsl(${h}, 70%, 40%)`)!;
        for (const css of [
          `hsl(${h}deg, 70%, 40%)`,
          `hsl(${h / 0.9}grad, 70%, 40%)`,
          `hsl(${h / 360}turn, 70%, 40%)`,
          `hsl(${(h * Math.PI) / 180}rad, 70%, 40%)`,
          `HSLA(${h}, 70%, 40%, .4)`,
        ])
          expect(same(parseRgb(css)!, want, 1e-6)).toBe(true);
      },
      { runs: 300 },
    );
  });

  it('[pbt] matches the CSS Color 4 reference for every hue, saturation and lightness', () => {
    // Independent chroma-based formulation; the implementation uses the piecewise k formula.
    const reference = (h: number, s: number, l: number): RgbTuple => {
      const c = (1 - Math.abs(2 * l - 1)) * s,
        hp = (((h / 60) % 6) + 6) % 6,
        x = c * (1 - Math.abs((hp % 2) - 1)),
        m = l - c / 2;
      const [r, g, b] =
        hp < 1
          ? [c, x, 0]
          : hp < 2
            ? [x, c, 0]
            : hp < 3
              ? [0, c, x]
              : hp < 4
                ? [0, x, c]
                : hp < 5
                  ? [x, 0, c]
                  : [c, 0, x];
      return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
    };
    forAll(
      arb.tuple(arb.int(-540, 900), arb.int(0, 100), arb.int(0, 100)),
      ([h, s, l]) => {
        const got = parseRgb(`hsl(${h}, ${s}%, ${l}%)`)!,
          want = reference(h, s / 100, l / 100);
        for (let i = 0; i < 3; i++) expect(Math.abs(got[i] - want[i])).toBeLessThan(1e-6);
      },
      { runs: 400 },
    );
    forAll(arb.rgb(), (rgb) => expect(parseRgb(hex(rgb))).toEqual(rgb));
  });

  it('classifies functional token colors like their hex twins', () => {
    for (const [twin, css] of [
      ['#ff0000', 'hsl(0, 100%, 50%)'],
      ['#00ff00', 'hsl(120 100% 50%)'],
      ['#0000ff', 'rgb(0 0 255)'],
      ['#ff0000', '#ff0000cc'],
      ['#00ff00', '#0f08'],
    ] as const)
      expect(classifyTokenColor(css)).toBe(classifyTokenColor(twin));
    expect(classifyTokenColor('rgb(100%, 0%, 0%)')).toBe(classifyTokenColor('#ff0000'));
    for (const css of ['hsl(120)', 'rgba(255, 0, 0, 0)']) expect(classifyTokenColor(css)).toBeNull();
  });
});

describe('fitContrast: minimal lightness correction that keeps hue', () => {
  const passes = (c: RgbTuple, surface: RgbTuple, min: number, tint?: RgbTuple) =>
    wcagContrast(c, surface) >= min && (!tint || wcagContrast(c, tint) >= min);

  it('returns a readable color unchanged and otherwise corrects it', () => {
    expect(fitContrast([0, 68, 204], ACCENT_SURFACE.light, 4.5)).toEqual([0, 68, 204]);
    expect(fitContrast([255, 255, 255], ACCENT_SURFACE.dark, 4.5)).toEqual([255, 255, 255]);
    expect(
      wcagContrast(fitContrast([255, 255, 255], ACCENT_SURFACE.light, 4.5), ACCENT_SURFACE.light),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it('judges candidates after the 8-bit rounding they are emitted with', () => {
    // Regression: the float fit (13.667, 148.818, 193.616) reached 3.0014 but shipped as (14, 149, 194) at 2.9938.
    expect(fitContrast([18, 196, 255], ACCENT_SURFACE.light, 3)).toEqual([14, 148, 193]);
    expect(fitContrast([63, 121, 78], ACCENT_SURFACE.dark, 3)).toEqual([91, 140, 103]);
    for (const [rgb, tone] of [
      [[18, 196, 255], 'light'],
      [[63, 121, 78], 'dark'],
    ] as const)
      expect(wcagContrast(fitContrast(rgb, ACCENT_SURFACE[tone], 3), ACCENT_SURFACE[tone])).toBeGreaterThanOrEqual(3);
  });

  it('[pbt] emits the first passing 8-bit color on the way to black or white; one step back fails', () => {
    forAll(
      arb.rgb(),
      (rgb) => {
        for (const [tone] of TONES) {
          const surface = ACCENT_SURFACE[tone],
            pole: RgbTuple = tone === 'light' ? [0, 0, 0] : [255, 255, 255];
          for (const tint of [undefined, mixRgb(surface, rgb, 0.2)]) {
            const fit = fitContrast(rgb, surface, 3, tint);
            expect(passes(fit, surface, 3, tint)).toBe(true);
            if (passes(rgb, surface, 3, tint)) {
              expect(fit).toEqual(rgb);
              continue;
            }
            const i = [0, 1, 2].reduce(
              (best, k) => (Math.abs(pole[k] - rgb[k]) > Math.abs(pole[best] - rgb[best]) ? k : best),
              0,
            );
            // The emitted color is the first quantized grid point that passes, so the point before it must fail.
            let step = Math.max(1, Math.floor(((fit[i] - rgb[i]) / (pole[i] - rgb[i])) * 4096) - 40);
            while (step < 4096 && !same(q(mixRgb(rgb, pole, step / 4096)), fit)) step++;
            expect(same(q(mixRgb(rgb, pole, step / 4096)), fit)).toBe(true);
            expect(passes(q(mixRgb(rgb, pole, (step - 1) / 4096)), surface, 3, tint)).toBe(false);
            // Hue survives: the result stays on the source→pole segment, only lightness moves.
            for (let k = 0; k < 3; k++) {
              expect(Math.abs(fit[k] - (rgb[k] + (step / 4096) * (pole[k] - rgb[k])))).toBeLessThanOrEqual(0.5 + 1e-6);
              expect(pole[k] ? fit[k] - rgb[k] : rgb[k] - fit[k]).toBeGreaterThanOrEqual(0);
            }
          }
        }
      },
      { runs: 120 },
    );
  });
});

describe('resolveAccentTokens', () => {
  beforeEach(() => localStorage.clear());

  it('derives the accent from the Phycat primary of the tone currently shown', () => {
    const inkFrom = (cfg: MuseConfig, src: string, tone: 'light' | 'dark') =>
      expect(resolveAccentTokens(cfg, tone === 'dark')['mcb-accent']).toBe(
        rgbaStr(fitContrast(parseRgb(src)!, ACCENT_SURFACE[tone], 4.5), 1),
      );
    for (const t of PHYCAT_THEMES) {
      const cfg = { ...DEFAULTS, phycat: true, phycatTheme: t.id };
      inkFrom(cfg, getPhycatTheme(t.id).light.primary, 'light');
      inkFrom(cfg, getPhycatTheme(t.id).dark.primary, 'dark');
    }
    // A custom palette wins over the built-in one and may use functional color syntax.
    const rec = upsertCustomPhycatPalette({
      label: '功能色',
      light: { primary: 'rgb(10, 40, 120)' },
      dark: { primary: 'hsl(210, 100%, 70%)' },
      fallbackThemeId: 'mint',
    })!;
    const custom = { ...DEFAULTS, phycatCustomId: rec.id };
    expect(resolveAccentTokens(custom, false)['mcb-accent']).toBe('rgba(10, 40, 120, 1.00)');
    expect(resolveAccentTokens(custom, true)['mcb-accent']).toBe('rgba(102, 179, 255, 1.00)');
    expect(loadCustomPhycatPalettes().map((p) => p.light?.primary)).toEqual(['rgb(10, 40, 120)']);
    for (const tone of ['light', 'dark'] as const) expectLegible(resolveAccentTokens(custom, tone === 'dark'), tone);
  });

  it('falls back from Phycat to the background preset accent, then the user-bubble color, then stock blue', () => {
    for (const p of BG_PRESETS)
      for (const [tone, dark] of TONES) {
        const cfg = { ...base({ msgUserColor: '#123456' }), bgMode: 'preset' as const, bgPreset: p.id };
        const inkOf = (src: string) => rgbaStr(fitContrast(hexToRgb(src), ACCENT_SURFACE[tone], 4.5), 1);
        expect(resolveAccentTokens(cfg, dark)['mcb-accent']).toBe(inkOf(getBgPreset(p.id).accent));
        // Phycat on: neither the preset accent nor the bubble color is consulted.
        expect(resolveAccentTokens({ ...cfg, phycat: true, phycatTheme: 'mono' }, dark)['mcb-accent']).toBe(
          inkOf(getPhycatTheme('mono')[tone].primary),
        );
      }
    // Color, image and off backgrounds have no accent of their own.
    for (const mode of ['off', 'color', 'image'] as const)
      for (const [tone, dark] of TONES)
        expect(resolveAccentTokens({ ...base({ msgUserColor: '#123456' }), bgMode: mode }, dark)['mcb-accent']).toBe(
          rgbaStr(fitContrast(hexToRgb('#123456'), ACCENT_SURFACE[tone], 4.5), 1),
        );
    // An unparsable source resolves to the stock blue instead of throwing.
    const stock = resolveAccentTokens(base({ msgUserColor: '#4d6bfe' }), false);
    expect(stock['mcb-accent']).toBe('rgba(69, 96, 228, 1.00)');
    expect(stock['v2-ring']).toBe('rgba(77, 107, 254, 1.00)');
    for (const bad of ['nope', '', '#12', 'rgb(1,2)', 'hsl(x)'])
      expect(resolveAccentTokens(base({ msgUserColor: bad }), false)).toEqual(stock);
  });

  it('leaves an already readable accent untouched', () => {
    expect(resolveAccentTokens(base({ msgUserColor: '#0044cc' }), false)).toEqual({
      'mcb-accent': 'rgba(0, 68, 204, 1.00)',
      'v2-ring': 'rgba(0, 68, 204, 1.00)',
      'v2-active-ring': 'rgba(0, 68, 204, 1.00)',
      'v2-active-bg': 'rgba(0, 68, 204, 0.13)',
      'v2-active-fg': 'rgba(0, 68, 204, 1.00)',
    });
    // On the dark surface the ink and ring stay, but the pill text needs extra lift to read on its own tint.
    expect(resolveAccentTokens(base({ msgUserColor: '#66aaff' }), true)).toEqual({
      'mcb-accent': 'rgba(102, 170, 255, 1.00)',
      'v2-ring': 'rgba(102, 170, 255, 1.00)',
      'v2-active-ring': 'rgba(102, 170, 255, 1.00)',
      'v2-active-bg': 'rgba(102, 170, 255, 0.22)',
      'v2-active-fg': 'rgba(151, 197, 255, 1.00)',
    });
  });

  it('keeps near-white, near-black and high-luminance accents legible on their surface', () => {
    const cases: [boolean, string[]][] = [
      [
        false,
        [
          '#ffffff',
          '#fdfdfd',
          '#ffff00',
          '#f8f9fa',
          '#e5e7eb',
          '#ffe58f',
          '#94a3b8',
          '#f1f3f6',
          '#00ffff',
          '#c0c0c0',
          '#4d6bfe',
        ],
      ],
      [
        true,
        [
          '#000000',
          '#020202',
          '#111318',
          '#1a1a1a',
          '#111827',
          '#3b0764',
          '#2e3037',
          '#334155',
          '#0f766e',
          '#7c2d12',
          '#4d6bfe',
        ],
      ],
    ];
    for (const [dark, sources] of cases)
      for (const src of sources) {
        const tok = resolveAccentTokens(base({ msgUserColor: src }), dark);
        expectLegible(tok, dark ? 'dark' : 'light');
        const ink = read(tok['mcb-accent']),
          from = hexToRgb(src);
        // Corrected toward black on the light surface and toward white on the dark one, never sideways.
        if (dark) expect(Math.min(...ink.map((v, i) => v - from[i]))).toBeGreaterThanOrEqual(0);
        else expect(Math.max(...ink.map((v, i) => v - from[i]))).toBeLessThanOrEqual(0);
      }
  });

  it('[pbt] every accent stays legible for every source color in both tones', () => {
    forAll(
      arb.rgb(),
      (rgb) => {
        for (const [tone, dark] of TONES) {
          const tok = resolveAccentTokens(base({ msgUserColor: hex(rgb) }), dark);
          expectLegible(tok, tone);
          expect(Object.keys(tok).sort()).toEqual([
            'mcb-accent',
            'v2-active-bg',
            'v2-active-fg',
            'v2-active-ring',
            'v2-ring',
          ]);
          // Corrected toward black on the light surface and toward white on the dark one, never sideways.
          const shift = read(tok['mcb-accent']).map((v, i) => v - rgb[i]);
          if (dark) expect(Math.min(...shift)).toBeGreaterThanOrEqual(0);
          else expect(Math.max(...shift)).toBeLessThanOrEqual(0);
        }
      },
      { runs: 300 },
    );
  });
});

describe('settings surface greys', () => {
  const decl = (name: string) =>
    [...settingsCss.matchAll(new RegExp(`${name}:\\s*(#[0-9a-f]{3,8})(?![0-9a-fA-F])`, 'g'))].map((m) => m[1]);
  /** An #rrggbbaa token painted over an opaque under-color. */
  const over = (under: string, top: string) =>
    mixRgb(hexToRgb(under), hexToRgb(top.slice(0, 7)), parseInt(top.slice(7), 16) / 255);

  it('keeps body and secondary text within AA on the panel, its cards and the tab track', () => {
    const [bgLight, bgDark] = decl('--v2-bg'),
      fg = decl('--mcb-fg'),
      muted = decl('--mcb-muted');
    const [trackLight, trackDark] = decl('--v2-tab-track'),
      [cardLight, cardDark] = decl('--v2-card-bg');
    expect(decl('--v2-card-elev')).toEqual(['#fff', '#ffffff16']);
    for (const [i, bg] of [bgLight, bgDark].entries()) {
      expect(wcagContrast(hexToRgb(fg[i]), hexToRgb(bg))).toBeGreaterThanOrEqual(7);
      for (const surface of [hexToRgb(bg), over(bg, [trackLight, trackDark][i]), over(bg, [cardLight, cardDark][i])])
        expect(wcagContrast(hexToRgb(muted[i]), surface)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('fits the accent against a surface at least as hard as every real panel surface', () => {
    const [bgLight, bgDark] = decl('--v2-bg');
    /** The panel color plus the track, card and raised card as the browser actually paints them. */
    const painted = (bg: string, i: number): RgbTuple[] =>
      [bg, ...['--v2-tab-track', '--v2-card-bg', '--v2-card-elev'].map((n) => decl(n)[i])].map((c) =>
        c.length === 9 ? over(bg, c) : hexToRgb(c),
      );
    // Dark ink is hardest to read on the darkest light surface, light ink on the lightest dark one.
    const lightL = Math.min(...painted(bgLight, 0).map(srgbRelativeLuminance)),
      darkL = Math.max(...painted(bgDark, 1).map(srgbRelativeLuminance));
    expect(lightL - srgbRelativeLuminance(ACCENT_SURFACE.light)).toBeGreaterThanOrEqual(-1e-9);
    expect(srgbRelativeLuminance(ACCENT_SURFACE.dark) - darkL).toBeGreaterThanOrEqual(-1e-9);
    // …but stays within a small margin, so accents are corrected no further than the design needs.
    expect(lightL - srgbRelativeLuminance(ACCENT_SURFACE.light)).toBeLessThan(0.03);
    expect(srgbRelativeLuminance(ACCENT_SURFACE.dark) - darkL).toBeLessThan(0.03);
  });
});

describe('P2-1 表面材质共享计算（Timeline/侧边面板首帧 Token）', () => {
  it('属性：follow 时两表面除前缀外逐值相等，且只由气泡维度决定', () => {
    forAll(
      arb.record({
        mode: arb.constantFrom('auto', 'color', 'gradient', 'transparent'),
        op: arb.int(0, 100),
        blur: arb.int(0, 32),
        border: arb.constantFrom('none', 'subtle', 'luminous'),
        shadow: arb.constantFrom('none', 'soft', 'float'),
      }),
      ({ mode, op, blur, border, shadow }) => {
        const cfg = base({
          timelineFollow: true,
          panelFollow: true,
          msgAiMode: mode as MuseConfig['msgAiMode'],
          msgAiOpacity: op,
          msgBlur: blur,
          msgBorder: border as MuseConfig['msgBorder'],
          msgShadow: shadow as MuseConfig['msgShadow'],
          timelineOpacity: 7,
          panelOpacity: 93,
        });
        const tl = resolveTimelineVars(cfg);
        const pn = resolvePanelVars(cfg);
        for (const k of ['Bg', 'Backdrop', 'Radius', 'Border', 'Shadow'])
          expect(pn[`pn${k}`].replaceAll('pn-', 'tl-')).toBe(tl[`tl${k}`]);
      },
    );
  });

  it('最小反例：非 follow 时各用自身维度，Timeline solid 强制不透明无模糊', () => {
    const cfg = base({
      timelineFollow: false,
      timelineStyle: 'solid',
      timelineMode: 'color',
      timelineOpacity: 40,
      timelineBlur: 9,
      panelFollow: false,
      panelMode: 'transparent',
    });
    expect(resolveTimelineVars(cfg).tlBg).toContain('100%');
    expect(resolveTimelineVars(cfg).tlBackdrop).toContain('blur(0px)');
    expect(resolvePanelVars(cfg).pnBg).toBe('#0000');
  });
});
