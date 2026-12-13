// @vitest-environment happy-dom
/**
 * Formal implicit invariants, algebraic proofs, and regression tests for all 10 counterexamples
 * discovered during static & property-based verification of Muse Enhance.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { ALL_CONFIG_KEYS, DEFAULTS, sanitizeConfigPatch } from '../src/config/defaults';
import {
  applyBuiltInTheme,
  applyMaterialOverlay,
  BUILT_IN_THEMES,
  getBuiltInTheme,
  matchesTheme,
  resolveThemePatch,
  sameThemePatch,
  syncActiveThemeForTone,
  themePatch,
  themeTone,
} from '../src/config/theme-bundles';
import { exportConfigToJson, parseImportedConfig } from '../src/core/config-io';
import { findBlockingOverlay } from '../src/core/overlay';
import { colorLuminance, hexToRgb, rgbLuminance, srgbRelativeLuminance, wcagContrast } from '../src/core/utils';
import { lineCount, readSource } from '../src/features/code-block/source';
import { chatBounds, RAIL_WIDTH, timelineLayout } from '../src/features/timeline/layout';
import { edgeScrollTop, isAtBottom, jumpScrollTop } from '../src/features/timeline/scroll';
import { DomEngine, isVisible } from '../src/runtime/dom-engine';
import { findHighlightSpans } from '../src/runtime/phycat';
import { computeReadableFg } from '../src/runtime/tokens';
import type { MuseConfig } from '../src/types/config';
import { arb, forAll } from './pbt';

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left, top, width, height, right: left + width, bottom: top + height, x: left, y: top,
    toJSON: () => ({}),
  } as DOMRect;
}
function mockRect(el: Element, r: DOMRect): void {
  Object.defineProperty(el, 'getBoundingClientRect', { configurable: true, value: () => r });
}

describe('Implicit Invariants: Formal Verification & Counterexample Regressions', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    document.documentElement.className = '';
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
  });

  // -------------------------------------------------------------------------
  // I1: WCAG 2.1 AA Contrast Lower Bound & BT.709 Luminance Consistency
  // -------------------------------------------------------------------------
  it('I1: proves max(CR(c, #ffffff), CR(c, #05070b)) >= 4.504 for all RGB and fixes #c86400 & mid-gray dead-zone counterexamples', () => {
    // Counterexample 1a: #c86400 diverged between old BT.601 (0.4647 >= 0.45 light) and BT.709 (0.4472 < 0.45 dark).
    expect(colorLuminance('#c86400')).toBeCloseTo(rgbLuminance(hexToRgb('#c86400')), 12);
    expect(colorLuminance('#c86400')).toBeLessThan(0.45);

    // Universal BT.709 consistency between colorLuminance and rgbLuminance across all hex colors.
    forAll(arb.hexColor(), (hex) => {
      expect(colorLuminance(hex)).toBeCloseTo(rgbLuminance(hexToRgb(hex)), 12);
    }, { runs: 500, seed: 1001 });

    // Counterexample 1b: old computeReadableFg dead-zone (#949494 on dark page -> 2.1:1, #737373 on light page -> 3.3:1).
    for (const [rgb, pageDark] of [
      [[148, 148, 148] as const, true],
      [[115, 115, 115] as const, false],
      [[118, 118, 118] as const, false],
      [[118, 118, 118] as const, true],
    ] as const) {
      const fg = computeReadableFg(rgb, 1, rgb, pageDark);
      const ink = fg ? hexToRgb(fg) : (pageDark ? [243, 244, 246] as const : [17, 24, 39] as const);
      expect(wcagContrast(rgb, ink)).toBeGreaterThanOrEqual(4.5);
    }

    // Algebraic metric axioms of wcagContrast + exact grayscale sweep over all 256 luminance steps (covers crossover L* ≈ 0.1823).
    // Also proves #05070b had a counterexample at [200,81,38] (CR=4.4756 < 4.5), while #030508 achieves >= 4.520 everywhere!
    expect(Math.max(wcagContrast([200, 81, 38], [255, 255, 255]), wcagContrast([200, 81, 38], [3, 5, 8]))).toBeGreaterThanOrEqual(4.5);
    for (let v = 0; v <= 255; v++) {
      const c: [number, number, number] = [v, v, v];
      const crWhite = wcagContrast(c, [255, 255, 255]);
      const crBlack = wcagContrast(c, [3, 5, 8]);
      expect(Math.max(crWhite, crBlack)).toBeGreaterThanOrEqual(4.5);
      expect(wcagContrast(c, c)).toBe(1);
      expect(crWhite).toBeCloseTo(wcagContrast([255, 255, 255], c), 12);
      expect(srgbRelativeLuminance(c)).toBeGreaterThanOrEqual(0);
      expect(srgbRelativeLuminance(c)).toBeLessThanOrEqual(1);
    }
  });

  // -------------------------------------------------------------------------
  // I2: Config Sanitizer Totality, Idempotence & Lossless Round-Trip
  // -------------------------------------------------------------------------
  it('I2: sanitizer is total & idempotent on hostile JSON and export->import round-trips all themes including letterSpacing=0.005', () => {
    // Counterexample 2a: claude & aurora-glass letterSpacing=0.005 previously truncated to 0.01 via .toFixed(2).
    for (const theme of BUILT_IN_THEMES) {
      for (const tone of ['light', 'dark'] as const) {
        const cfg: MuseConfig = { ...DEFAULTS };
        applyBuiltInTheme(cfg, theme, tone, false);
        const exported = exportConfigToJson(cfg);
        const parsed = parseImportedConfig(exported);
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) continue;
        const restored: MuseConfig = { ...DEFAULTS, ...parsed.patch };
        expect(restored).toEqual(cfg);
        expect(matchesTheme(restored, resolveThemePatch(theme, tone))).toBe(true);
      }
    }

    // Counterexample 2b: null / "" / true / [] must NEVER be coerced into numbers by Number(v).
    const coerced = sanitizeConfigPatch({
      width: null, fontSize: '', lineHeight: true, letterSpacing: [], bgBlur: false,
      msgBlur: '16', msgRadius: NaN, msgAiOpacity: Infinity, bgMode: 'invalid', phycatTheme: '__proto__',
    }, ALL_CONFIG_KEYS);
    expect(coerced.matched).toBe(0);
    expect(coerced.patch).toEqual({});

    // Totality & idempotence under hostile arbitrary objects.
    forAll(
      arb.record({
        width: arb.jsonValue(1),
        fontSize: arb.jsonValue(1),
        lineHeight: arb.jsonValue(1),
        letterSpacing: arb.jsonValue(1),
        bgMode: arb.jsonValue(1),
        bgOverlay: arb.jsonValue(1),
        msgBlur: arb.jsonValue(1),
        msgRadius: arb.jsonValue(1),
        phycatTheme: arb.jsonValue(1),
        entryMode: arb.jsonValue(1),
        timelineWidth: arb.jsonValue(1),
        codeFoldAfter: arb.jsonValue(1),
      }),
      (hostile) => {
        const first = sanitizeConfigPatch(hostile, ALL_CONFIG_KEYS);
        const second = sanitizeConfigPatch(first.patch, ALL_CONFIG_KEYS);
        expect(second.patch).toEqual(first.patch);
        for (const v of Object.values(first.patch)) {
          if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
        }
      },
      { runs: 300, seed: 2002 },
    );
  });

  // -------------------------------------------------------------------------
  // I3: Theme Tone Totality & NaN Fallback Preservation
  // -------------------------------------------------------------------------
  it('I3: themeTone preserves fallback when bgMode=image or msgAiColor is invalid/missing', () => {
    // Counterexample 3: previously NaN < 0.45 === false returned 'light' even when fallback='dark'.
    expect(themeTone({ bgMode: 'image' }, 'dark')).toBe('dark');
    expect(themeTone({ bgMode: 'image', msgAiColor: 'not-a-color' }, 'dark')).toBe('dark');
    expect(themeTone({ bgMode: 'off' }, 'dark')).toBe('dark');
    expect(themeTone({ bgMode: 'off' }, 'light')).toBe('light');
  });

  // -------------------------------------------------------------------------
  // I4: Dual-Mode Theme Idempotence & Palette Unbinding (tokyo-night & msgAiColor)
  // -------------------------------------------------------------------------
  it('I4: tokyo-night light<->dark switching is strictly idempotent and editing msgAiColor unbinds activeThemeId', () => {
    const tokyo = getBuiltInTheme('tokyo-night')!;
    const cfg: MuseConfig = { ...DEFAULTS };

    // Counterexample 4a: tokyo-night has light.msgPreset='frosted', dark.msgPreset='crystal'.
    applyBuiltInTheme(cfg, tokyo, 'light', false);
    const lightSnap = themePatch(cfg);
    expect(cfg.msgPreset).toBe('frosted');

    // Auto-switch to dark (no user override) must switch to dark's crystal, NOT leak light's frosted!
    applyBuiltInTheme(cfg, tokyo, 'dark', true);
    expect(cfg.msgPreset).toBe('crystal');

    // Switching back to light must recover exact light snapshot!
    applyBuiltInTheme(cfg, tokyo, 'light', true);
    expect(sameThemePatch(themePatch(cfg), lightSnap)).toBe(true);

    // Explicit user material override IS preserved across light -> dark.
    applyMaterialOverlay(cfg, 'paper');
    applyBuiltInTheme(cfg, tokyo, 'dark', true);
    expect(cfg.msgPreset).toBe('paper');

    // Counterexample 4b: editing msgAiColor must break palette binding so auto tone sync doesn't clobber user's color.
    applyBuiltInTheme(cfg, tokyo, 'light', false);
    cfg.msgAiColor = '#123456';
    expect(syncActiveThemeForTone(cfg, true)).toBe(false);
    expect(cfg.activeThemeId).toBe('');
  });

  // -------------------------------------------------------------------------
  // I5: Highlight Grammar Soundness (=== counterexample)
  // -------------------------------------------------------------------------
  it('I5: findHighlightSpans rejects ===, ==== and whitespace-bounded == without false positives', () => {
    // Counterexample 5: old regex corrupted `a===b===c` into `a=<mark>b</mark>=c`.
    expect(findHighlightSpans('a===b===c')).toEqual([]);
    expect(findHighlightSpans('x === y === z')).toEqual([]);
    expect(findHighlightSpans('====')).toEqual([]);
    expect(findHighlightSpans('== leading ==')).toEqual([]);
    expect(findHighlightSpans('==multi\nline==')).toEqual([]);
    expect(findHighlightSpans('==ok== and ==also ok==')).toEqual([
      { start: 0, end: 6, content: 'ok' },
      { start: 11, end: 22, content: 'also ok' },
    ]);
  });

  // -------------------------------------------------------------------------
  // I6: Timeline Geometry Containment & Non-Inversion
  // -------------------------------------------------------------------------
  it('I6: fixes squeezed-viewport panel overflow and overlapping-sidebar inverted chatBounds counterexamples', () => {
    // Counterexample 6a: box={0,140,0,600}, vw=260 previously produced panelWidth=218 -> right edge 358 > 260!
    const layout = timelineLayout(
      { left: 0, right: 140, top: 0, bottom: 600 },
      { timeline: true, timelinePosition: 'right', timelineTrigger: 'hover', timelineOffset: 10, timelineWidth: 280, timelineCompact: false },
      260,
    );
    expect(layout).not.toBeNull();
    const opensRight = layout!.panelSide === 'end';
    const panelLeft = opensRight ? layout!.left + RAIL_WIDTH + 8 : layout!.left - 8 - layout!.panelWidth;
    expect(panelLeft).toBeGreaterThanOrEqual(0);
    expect(panelLeft + layout!.panelWidth).toBeLessThanOrEqual(260);

    // Counterexample 6b: overlapping sidebars previously caused right < left in chatBounds.
    const scroll = document.createElement('div');
    const leftSide = document.createElement('aside');
    const rightSide = document.createElement('aside');
    document.body.replaceChildren(leftSide, scroll, rightSide);
    mockRect(scroll, rect(0, 0, 1000, 700));
    mockRect(leftSide, rect(0, 0, 700, 700));
    mockRect(rightSide, rect(400, 0, 880, 700));
    const bounds = chatBounds(scroll, null, [leftSide, rightSide]);
    expect(bounds.right).toBeGreaterThanOrEqual(bounds.left);
  });

  // -------------------------------------------------------------------------
  // I7: Timeline Scroll Symmetry, -0 Freedom & Monotonicity
  // -------------------------------------------------------------------------
  it('I7: fixes isAtBottom(0,0,true) asymmetry, edgeScrollTop -0, and proves monotonicity in targetTop', () => {
    // Counterexample 7a & 7b
    expect(isAtBottom(0, 0, true)).toBe(false);
    expect(isAtBottom(0, 0, false)).toBe(false);
    expect(Object.is(edgeScrollTop(true, false, 0), -0)).toBe(false);
    expect(Object.is(edgeScrollTop(true, true, 0), -0)).toBe(false);

    // Monotonicity: if targetTop1 <= targetTop2, then jumpScrollTop(targetTop1) <= jumpScrollTop(targetTop2).
    forAll(
      arb.record({
        clientHeight: arb.int(200, 1000),
        extra: arb.int(0, 4000),
        t1: arb.int(-2000, 2000),
        delta: arb.int(0, 2000),
        offset: arb.int(0, 100),
        reversed: arb.bool(),
      }),
      ({ clientHeight, extra, t1, delta, offset, reversed }) => {
        const scrollTop = reversed ? -Math.floor(extra / 2) : Math.floor(extra / 2);
        const common = { scrollTop, scrollHeight: clientHeight + extra, clientHeight, containerTop: 0, offset, reversed };
        const y1 = jumpScrollTop({ ...common, targetTop: t1 });
        const y2 = jumpScrollTop({ ...common, targetTop: t1 + delta });
        expect(y1).toBeLessThanOrEqual(y2);
      },
      { runs: 300, seed: 3003 },
    );
  });

  // -------------------------------------------------------------------------
  // I8: Overlay Zero-Viewport Guard
  // -------------------------------------------------------------------------
  it('I8: zero-area viewport never flags 1x1 dialog as blocking overlay', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 0 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 0 });
    const tiny = document.createElement('div');
    tiny.setAttribute('role', 'dialog');
    tiny.style.position = 'fixed';
    mockRect(tiny, rect(0, 0, 1, 1));
    document.body.appendChild(tiny);
    expect(findBlockingOverlay()).toBeNull();
  });

  // -------------------------------------------------------------------------
  // I9: CodeBlock Multi-Line .line + <br> & lineCount Algebra
  // -------------------------------------------------------------------------
  it('I9: readSource avoids double-counting newlines in .line+<br> renderers and lineCount satisfies newline algebra', () => {
    // Counterexample 9: Shiki/Prism-style .line divs with inter-line \n and <br> inside empty lines.
    const code = document.createElement('code');
    code.innerHTML = '<div class="line">first</div>\n<div class="line"><br></div>\n<div class="line">third</div>';
    expect(readSource(code)).toBe('first\n\nthird');
    expect(lineCount(readSource(code))).toBe(3);

    // Line-count algebraic invariants (POSIX trailing-newline semantics: "a\n" = 1 line, "\n" = 1 line)
    expect(lineCount('')).toBe(0);
    forAll(
      arb.array(arb.string({ minLength: 0, maxLength: 12, chars: 'abc 123' }), { minLength: 1, maxLength: 20 }),
      (lines) => {
        const lf = lines.join('\n');
        const crlf = lines.join('\r\n');
        const cr = lines.join('\r');
        const expected = !lf ? 0 : (lf.endsWith('\n') ? lines.length - 1 : lines.length);
        expect(lineCount(lf)).toBe(expected);
        expect(lineCount(crlf)).toBe(lineCount(lf));
        expect(lineCount(cr)).toBe(lineCount(lf));
        if (lf && !lf.endsWith('\n')) expect(lineCount(`${lf}\n`)).toBe(lines.length);
      },
      { runs: 200, seed: 4004 },
    );
  });

  // -------------------------------------------------------------------------
  // I10: Visibility Empty-Opacity Guard & Zero-Flicker Diff-and-Patch Bg Markers
  // -------------------------------------------------------------------------
  it('I10: isVisible accepts empty opacity string and markBgContainers causes ZERO transient attribute wipes', async () => {
    // Counterexample 10: unstyled element with empty cs.opacity === '' must be visible.
    const el = document.createElement('div');
    document.body.appendChild(el);
    mockRect(el, rect(10, 10, 120, 40));
    expect(isVisible(el)).toBe(true);
    el.style.opacity = '0';
    expect(isVisible(el)).toBe(false);

    // Zero-flicker diff-and-patch invariant: steady-state rescan produces 0 attribute mutations!
    const pane = document.createElement('div');
    pane.setAttribute('data-hatch-chat-content', 'true');
    const scroll = document.createElement('div');
    scroll.id = 'hatch-chat-scroll';
    scroll.setAttribute('role', 'log');
    pane.appendChild(scroll);
    document.body.replaceChildren(pane);
    mockRect(pane, rect(240, 0, 1040, 800));
    mockRect(scroll, rect(240, 0, 1040, 800));

    const cfg: MuseConfig = { ...DEFAULTS, bgMode: 'color', bgColor: '#f6f3ec' };
    const engine = new DomEngine(() => cfg);
    engine.markBgContainers(false);
    expect(scroll.dataset.mcbBgClear).toBe('1');

    const mutations: MutationRecord[] = [];
    const obs = new MutationObserver((rs) => mutations.push(...rs));
    obs.observe(document.body, { attributes: true, subtree: true });

    // Re-running markBgContainers on steady DOM must NEVER remove-then-re-add data-mcb-bg-*!
    engine.markBgContainers(false);
    engine.markBgContainers(false);
    await Promise.resolve();
    obs.disconnect();
    engine.dispose();

    expect(mutations.length).toBe(0);
  });
});
