// @vitest-environment happy-dom
/**
 * v0.21 invariant counterexamples (found by multi-seed PBT + fuzz audit, 2026-12-15)
 * turned into regression + property tests. Each block names the counterexample it guards.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { applyThemeEntry, BUILT_IN_THEMES, themeIsBound, themeTone } from '../src/config/theme-bundles';
import { guardImportedPatch } from '../src/core/config-io';
import { findBlockingOverlay } from '../src/core/overlay';
import { parseStoredConfig, saveConfig } from '../src/core/storage';
import { parseRgb, wcagContrast, mixRgb, type RgbTuple } from '../src/core/utils';
import { readSource } from '../src/features/code-block/source';
import { dockFraction, dragDock, mobileDock } from '../src/features/timeline/layout';
import { readableSurface } from '../src/runtime/tokens';
import type { MuseConfig } from '../src/types/config';
import { arb, forAll } from './pbt';
import { rect } from './helpers';

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
});

describe('R1 gradient inner-point contrast', () => {
  it('counterexample #f00000 -> #009600 now reaches AA at inner points too', () => {
    const out = readableSurface(
      [
        [240, 0, 0],
        [0, 150, 0],
      ],
      1,
      [[255, 255, 255]],
    );
    const ink: RgbTuple = out.fg === '#ffffff' ? [255, 255, 255] : [3, 5, 8];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const at = mixRgb(out.fills[0], out.fills[1], t);
      expect(wcagContrast(mixRgb([255, 255, 255], at, out.alpha), ink)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('property: random gradients reach AA at ends and quarter points', () => {
    const chan = arb.int(0, 255);
    forAll(
      arb.tuple(chan, chan, chan, chan, chan, chan, chan, chan, chan),
      ([r1, g1, b1, r2, g2, b2, br, bg, bb]) => {
        const out = readableSurface(
          [
            [r1, g1, b1],
            [r2, g2, b2],
          ],
          1,
          [[br, bg, bb]],
        );
        const ink: RgbTuple = out.fg === '#ffffff' ? [255, 255, 255] : [3, 5, 8];
        for (const t of [0, 0.25, 0.5, 0.75, 1]) {
          const at = mixRgb(out.fills[0], out.fills[1], t);
          expect(wcagContrast(mixRgb([br, bg, bb], at, out.alpha), ink)).toBeGreaterThanOrEqual(4.5);
        }
      },
      { runs: 300 },
    );
  });
});

describe('R2 import guard whitespace and comma URLs', () => {
  it('counterexample: whitespace-only external values are removed, not left in patch', () => {
    const patch: Partial<MuseConfig> = { customFontUrl: '', bgImageUrl: '\n' };
    guardImportedPatch(patch);
    expect(patch.customFontUrl ?? '').toBe('');
    expect(patch.bgImageUrl ?? '').toBe('');
    expect('bgImageUrl' in patch).toBe(false);
  });
  it('google-fonts comma URL survives as one pending URL', () => {
    const url = 'https://fonts.googleapis.com/css2?family=A,B&display=swap';
    const { pendingExternal } = guardImportedPatch({ customFontUrl: url });
    expect(pendingExternal[0]?.urls).toEqual([url]);
  });
  it('property: guarded patch never retains external keys, pending only https', () => {
    forAll(
      arb.tuple(arb.string({ maxLength: 40 }), arb.string({ maxLength: 40 })),
      ([a, b]) => {
        const patch: Partial<MuseConfig> = { customFontUrl: a, bgImageUrl: b };
        const { pendingExternal } = guardImportedPatch(patch);
        expect(patch.customFontUrl).toBeUndefined();
        expect(patch.bgImageUrl).toBeUndefined();
        for (const p of pendingExternal) for (const u of p.urls) expect(u.startsWith('https://')).toBe(true);
      },
      { runs: 200 },
    );
  });
});

describe('R3 gradient second endpoint unbinds theme', () => {
  it('counterexample: editing msgAiColor2 after applying a theme unbinds it', () => {
    const theme = BUILT_IN_THEMES.find((t) => t.id !== 'default')!;
    const cfg: MuseConfig = { ...DEFAULTS };
    applyThemeEntry(cfg, theme, 'light', false);
    expect(themeIsBound(cfg, theme, 'light')).toBe(true);
    cfg.msgAiColor2 = '#123456';
    expect(themeIsBound(cfg, theme, 'light')).toBe(false);
  });
});

describe('R4 own timeline drawer is never a blocking overlay', () => {
  it('counterexample: open drawer covering >60% does not block', () => {
    document.body.innerHTML = `<main id="chat"></main>
      <nav id="mcb-timeline" data-mcb-gen="1"><div id="mcb-panel-list" role="dialog"></div></nav>`;
    const panel = document.getElementById('mcb-panel-list')!;
    rect(panel, 0, 0, 390, 496); // 62% of 390x800
    expect(findBlockingOverlay()).toBeNull();
  });
});

describe('R5 envelope unknown keys do not resurrect', () => {
  it('counterexample: corrupt payload after a future-key read clears extraKeys', () => {
    const withFuture = JSON.stringify({ v: 2, cfg: { width: 1320, futureKey: 7 } });
    expect(parseStoredConfig(withFuture)?.width).toBe(1320);
    expect(parseStoredConfig('{broken')).toBeNull();
    saveConfig({ ...DEFAULTS });
    const saved = JSON.parse(localStorage.getItem('muse-chat-beautify:v1') ?? '{}');
    expect(JSON.stringify(saved)).not.toContain('futureKey');
  });
});

describe('R6 dock geometry rounding and non-finite inputs', () => {
  it('property: dragDock stays inside fractional span/room', () => {
    forAll(
      arb.tuple(arb.float(0, 400), arb.float(500, 900), arb.float(-500, 500), arb.float(-500, 500)),
      ([lo, hi, dx, dy]) => {
        const span = { lo, hi: lo + hi },
          room = { lo: 0.3, hi: 799.7 };
        const out = dragDock({ left: 100, top: 100, size: 44 }, dx, dy, span, room);
        if (!out) return;
        expect(out.left).toBeGreaterThanOrEqual(Math.ceil(span.lo));
        expect(out.left + 44).toBeLessThanOrEqual(Math.floor(span.hi));
        expect(out.top).toBeGreaterThanOrEqual(Math.ceil(room.lo));
        expect(out.top + 44).toBeLessThanOrEqual(Math.floor(room.hi));
      },
      { runs: 300 },
    );
  });
  it('non-finite inputs are rejected, dockFraction(NaN) is the middle', () => {
    expect(dragDock({ left: 0, top: 0, size: 44 }, NaN, 0, { lo: 0, hi: 390 }, { lo: 0, hi: 800 })).toBeNull();
    expect(dockFraction(NaN, 800)).toBe(0.5);
    const docked = mobileDock(360, 800, { lo: -100, hi: 1000 }, { lo: 0, hi: 800 }, 'right', 0.5)!;
    expect(docked.left).toBeGreaterThanOrEqual(0);
    expect(docked.left + docked.size).toBeLessThanOrEqual(360);
  });
});

describe('R8 readSource line-container <br>', () => {
  it('counterexample: a<br>b inside a line container is two lines', () => {
    const code = document.createElement('code');
    code.innerHTML = '<div class="line">a<br>b</div><div class="line">c</div>';
    expect(readSource(code)).toBe('a\nb\nc');
    code.innerHTML = '<div class="line">a<br></div><div class="line"><br></div><div class="line">c</div>';
    expect(readSource(code)).toBe('a\n\nc');
  });
});

describe('R10 parseRgb clamping and percent channels', () => {
  it('counterexamples: out-of-range channels clamp, rgb() percents parse', () => {
    expect(parseRgb('rgb(999, 0, 0)')).toEqual([255, 0, 0]);
    expect(parseRgb('rgb(100%, 0%, 0%)')).toEqual([255, 0, 0]);
    const hsl = parseRgb('hsl(0, 200%, 50%)')!;
    for (const c of hsl) {
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThanOrEqual(255);
    }
  });
  it('property: parsed channels always within [0,255]', () => {
    forAll(
      arb.tuple(arb.int(-100, 400), arb.int(-100, 400), arb.int(-100, 400)),
      ([r, g, b]) => {
        const out = parseRgb(`rgb(${r}, ${g}, ${b})`)!;
        for (const c of out) {
          expect(c).toBeGreaterThanOrEqual(0);
          expect(c).toBeLessThanOrEqual(255);
        }
      },
      { runs: 100 },
    );
  });
});

describe('themeTone fallback property (I3)', () => {
  it('bgMode off always returns fallback; invalid colors fall back', () => {
    forAll(
      arb.tuple(arb.constantFrom('light' as const, 'dark' as const), arb.string({ maxLength: 12 })),
      ([fb, junk]) => {
        expect(themeTone({ bgMode: 'off' }, fb)).toBe(fb);
        expect(themeTone({ bgMode: 'image', msgAiColor: junk }, fb)).toBe(fb);
      },
      { runs: 100 },
    );
  });
});

describe('PBT seed replay (bug #110 acceptance)', () => {
  it('same PBT_SEED reproduces the same counterexample; empty seed is not 0', () => {
    const run = () => {
      try {
        forAll(
          arb.int(0, 100),
          (x) => {
            expect(x).toBeLessThan(50);
          },
          { runs: 50, seed: 7 },
        );
        return '';
      } catch (e) {
        return (e as Error).message;
      }
    };
    const prev = process.env.PBT_SEED;
    try {
      process.env.PBT_SEED = '42';
      const a = run(),
        b = run();
      expect(a).toContain('PBT_SEED=42');
      expect(a).toBe(b); // deterministic replay
      process.env.PBT_SEED = '';
      expect(run()).toContain('seed=7,'); // empty env falls back to the property base seed, not seed 0
    } finally {
      if (prev === undefined) delete process.env.PBT_SEED;
      else process.env.PBT_SEED = prev;
    }
  });
});
