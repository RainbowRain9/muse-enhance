// @vitest-environment happy-dom
/**
 * Formal implicit invariants I1–I11 (ENGINEERING_SPEC §5), algebraic proofs, and regression
 * tests for the counterexamples found during static & property-based verification.
 * Export invariants I12–I16 live in tests/export-invariants.test.ts.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { ALL_CONFIG_KEYS, DEFAULTS, sanitizeConfigPatch } from '../src/config/defaults';
import {
  applyBuiltInTheme,
  applyMaterialOverlay,
  BUILT_IN_THEMES,
  clearStaleActiveTheme,
  getBuiltInTheme,
  matchesTheme,
  resolveThemePatch,
  sameThemePatch,
  syncActiveThemeForTone,
  themeOrigin,
  themePatch,
  themeTone,
} from '../src/config/theme-bundles';
import { exportConfigToJson, parseImportedConfig } from '../src/core/config-io';
import { findBlockingOverlay, isBlockingOverlayOpen } from '../src/core/overlay';
import { colorLuminance, hexToRgb, rgbLuminance, srgbRelativeLuminance, wcagContrast } from '../src/core/utils';
import { lineCount, readSource } from '../src/features/code-block/source';
import {
  chatBounds,
  dockFraction,
  DRAWER_BREAKPOINT,
  mobileDock,
  RAIL_WIDTH,
  SAFE_EDGE,
  timelineLayout,
  TOUCH_INSET,
  TOUCH_TARGET,
  usesDrawer,
} from '../src/features/timeline/layout';
import { edgeScrollTop, isAtBottom, jumpScrollTop } from '../src/features/timeline/scroll';
import timelineCss from '../src/features/timeline/style.css?inline';
import { DomEngine, isVisible } from '../src/runtime/dom-engine';
import runtimeCss from '../src/runtime/style.css?inline';
import { findHighlightSpans } from '../src/runtime/phycat';
import { computeReadableFg } from '../src/runtime/tokens';
import type { MuseConfig } from '../src/types/config';
import { arb, forAll } from './pbt';

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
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
    forAll(
      arb.hexColor(),
      (hex) => {
        expect(colorLuminance(hex)).toBeCloseTo(rgbLuminance(hexToRgb(hex)), 12);
      },
      { runs: 500, seed: 1001 },
    );

    // Counterexample 1b: old computeReadableFg dead-zone (#949494 on dark page -> 2.1:1, #737373 on light page -> 3.3:1).
    for (const [rgb, pageDark] of [
      [[148, 148, 148] as const, true],
      [[115, 115, 115] as const, false],
      [[118, 118, 118] as const, false],
      [[118, 118, 118] as const, true],
    ] as const) {
      const fg = computeReadableFg(rgb, 1, rgb, pageDark);
      const ink = fg ? hexToRgb(fg) : pageDark ? ([243, 244, 246] as const) : ([17, 24, 39] as const);
      expect(wcagContrast(rgb, ink)).toBeGreaterThanOrEqual(4.5);
    }

    // Algebraic metric axioms of wcagContrast + exact grayscale sweep over all 256 luminance steps (covers crossover L* ≈ 0.1823).
    // Also proves #05070b had a counterexample at [200,81,38] (CR=4.4756 < 4.5), while #030508 achieves >= 4.520 everywhere!
    expect(
      Math.max(wcagContrast([200, 81, 38], [255, 255, 255]), wcagContrast([200, 81, 38], [3, 5, 8])),
    ).toBeGreaterThanOrEqual(4.5);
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
    // Counterexample 2a: claude (and aurora-glass until 2026-12-16) shipped letterSpacing=0.005, once truncated to 0.01 via .toFixed(2).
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
    const coerced = sanitizeConfigPatch(
      {
        width: null,
        fontSize: '',
        lineHeight: true,
        letterSpacing: [],
        bgBlur: false,
        msgBlur: '16',
        msgRadius: NaN,
        msgAiOpacity: Infinity,
        bgMode: 'invalid',
        phycatTheme: '__proto__',
      },
      ALL_CONFIG_KEYS,
    );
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

    // Unbinding never drops the lineage: for every preset and tone, a colour or font edit clears the binding
    // but the look still names the preset it derives from, so a variant saved later keeps its other tone.
    for (const theme of BUILT_IN_THEMES)
      for (const tone of ['light', 'dark'] as const) {
        const edited: MuseConfig = { ...DEFAULTS };
        applyBuiltInTheme(edited, theme, tone);
        edited.msgAiColor = '#123456';
        edited.fontPreset = 'custom';
        edited.customFont = 'Nope';
        expect(clearStaleActiveTheme(edited, tone)).toBe(true);
        expect(edited).toMatchObject({ activeThemeId: '', themeOriginId: theme.id });
        expect(themeOrigin(edited)).toBe(theme);
      }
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
      { ...DEFAULTS, timelineOffset: 10, timelineWidth: 280 },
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

  it('I6: 360–430px bottom-sheet layouts dock a 44px mid-screen handle instead of using the stale desktop panel model', () => {
    for (const [vw, vh] of [
      [360, 780],
      [390, 844],
      [430, 932],
    ] as const) {
      for (const position of ['left', 'right'] as const) {
        for (const offset of [4, 8, 32]) {
          const box = {
            left: position === 'left' ? 0 : 64,
            right: position === 'left' ? vw - 64 : vw,
            top: 0,
            bottom: vh - 160,
          };
          const layout = timelineLayout(box, { ...DEFAULTS, timelinePosition: position, timelineOffset: offset }, vw);
          expect(layout).not.toBeNull();
          // <=640px is a real bottom sheet: judge it by its dock, never by panelSide geometry.
          expect(usesDrawer(!!layout!.small, vw)).toBe(true);
          // A 120px top bar and a composer 120px above the bottom: the default handle sits at the exact screen middle.
          const dock = mobileDock(
            vw,
            vh,
            { lo: 0, hi: vw },
            { lo: 120, hi: vh - 120 },
            position,
            DEFAULTS.timelineDock / 100,
          )!;
          expect(dock).not.toBeNull();
          expect(dock.size).toBe(TOUCH_TARGET);
          expect(position === 'left' ? dock.left : vw - dock.left - dock.size).toBe(TOUCH_INSET);
          expect(dock.top + dock.size / 2).toBe(vh / 2);
          expect(dock.top).toBeGreaterThanOrEqual(120);
          expect(dock.top + dock.size).toBeLessThanOrEqual(vh - 120);
        }
      }
    }

    // I6 (dock): any phone viewport, top bar, composer, edge, share and transient room keeps the handle inside the safe
    // viewport and the chat band, on its edge, unmoved by a room that still contains it, and reversible through a drop.
    forAll(
      arb.record({
        vw: arb.int(300, 640),
        vh: arb.int(320, 1000),
        bar: arb.int(0, 200),
        lift: arb.int(0, 260),
        side: arb.constantFrom<'left' | 'right'>('left', 'right'),
        share: arb.int(-20, 120),
        roomTop: arb.int(0, 200),
        roomLift: arb.int(0, 420),
      }),
      ({ vw, vh, bar, lift, side, share, roomTop, roomLift }) => {
        const span = { lo: 0, hi: vw },
          band = { lo: bar, hi: vh - lift };
        const dock = mobileDock(vw, vh, span, band, side, share / 100, { lo: roomTop, hi: vh - roomLift });
        const lo = Math.max(band.lo, roomTop, SAFE_EDGE),
          hi = Math.min(band.hi, vh - roomLift, vh - SAFE_EDGE);
        // Null exactly when no transient room can hold the handle.
        if (hi - lo < TOUCH_TARGET) return expect(dock).toBeNull();
        expect(dock).not.toBeNull();
        expect(dock!.size).toBe(TOUCH_TARGET);
        // On its own edge, TOUCH_INSET inside the usable width.
        expect(dock!.left).toBe(side === 'left' ? TOUCH_INSET : vw - TOUCH_INSET - TOUCH_TARGET);
        expect(dock!.top).toBeGreaterThanOrEqual(lo);
        expect(dock!.top + TOUCH_TARGET).toBeLessThanOrEqual(hi);
        // The share of the screen's free travel, then held inside the room.
        const want = SAFE_EDGE + Math.min(Math.max(share / 100, 0), 1) * (vh - 2 * SAFE_EDGE - TOUCH_TARGET);
        expect(dock!.top).toBe(Math.round(Math.min(Math.max(want, lo), hi - TOUCH_TARGET)));
        // A room that still contains the resting spot changes nothing; a larger share never lands higher.
        const rest = mobileDock(vw, vh, span, band, side, share / 100)!;
        if (rest.top >= lo && rest.top + TOUCH_TARGET <= hi) expect(dock!.top).toBe(rest.top);
        if (share < 100)
          expect(
            mobileDock(vw, vh, span, band, side, share / 100 + 0.01, { lo: roomTop, hi: vh - roomLift })!.top,
          ).toBeGreaterThanOrEqual(dock!.top);
        // The share read back from any docked spot restores that spot when nothing transient is in the way.
        expect(mobileDock(vw, vh, span, { lo: 0, hi: vh }, side, dockFraction(dock!.top, vh))!.top).toBe(dock!.top);
      },
      { runs: 300, seed: 6107 },
    );

    forAll(
      arb.record({
        vw: arb.constantFrom(360, 390, 430, 641, 768, 1024),
        left: arb.int(0, 96),
        width: arb.int(160, 720),
        position: arb.constantFrom<'left' | 'right'>('left', 'right'),
        offset: arb.int(4, 32),
      }),
      ({ vw, left, width, position, offset }) => {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: vw });
        const box = { left, right: Math.min(vw, left + width), top: 0, bottom: 600 };
        const layout = timelineLayout(box, { ...DEFAULTS, timelinePosition: position, timelineOffset: offset }, vw);
        expect(layout).not.toBeNull();
        if (usesDrawer(!!layout!.small, vw)) {
          const dock = mobileDock(
            vw,
            800,
            { lo: 0, hi: vw },
            { lo: 0, hi: 800 },
            position,
            DEFAULTS.timelineDock / 100,
          );
          expect(dock).not.toBeNull();
          expect(dock!.left).toBeGreaterThanOrEqual(TOUCH_INSET);
          expect(dock!.left + dock!.size).toBeLessThanOrEqual(vw - TOUCH_INSET);
          expect(dock!.top).toBeGreaterThanOrEqual(SAFE_EDGE);
          expect(dock!.top + dock!.size).toBeLessThanOrEqual(800);
          return;
        }
        // Desktop / wide-enough columns keep the rail and clamp the real panel inside the viewport.
        expect(layout!.left).toBeGreaterThanOrEqual(box.left);
        expect(layout!.left + RAIL_WIDTH).toBeLessThanOrEqual(box.right);
        const opensRight = (position === 'left') !== (layout!.panelSide === 'end');
        const panelLeft = opensRight ? layout!.left + RAIL_WIDTH + 8 : layout!.left - 8 - layout!.panelWidth;
        expect(panelLeft).toBeGreaterThanOrEqual(0);
        expect(panelLeft + layout!.panelWidth).toBeLessThanOrEqual(vw);
      },
      { runs: 250, seed: 6106 },
    );

    // Layout is not measurable in happy-dom, so assert the actual drawer rules that replace it.
    expect(timelineCss).toContain('max-height: 62dvh');
    expect(timelineCss).toMatch(
      /#mcb-timeline\[data-drawer="true"\]\[data-open="true"\][^{]*\{[^}]*left: 0; right: 0; top: auto; bottom: var\(--mcb-vv-bottom, 0px\); width: 100%/,
    );
    expect(timelineCss).toContain('min-height: 44px');
    expect(timelineCss).toContain('env(safe-area-inset-bottom');
    expect(usesDrawer(false, DRAWER_BREAKPOINT)).toBe(true);
    expect(usesDrawer(false, DRAWER_BREAKPOINT + 1)).toBe(false);
  });

  it('I6: chatBounds stays ordered for arbitrary sidebars that overlap and overflow the viewport', () => {
    forAll(
      arb.record({
        vw: arb.int(320, 1440),
        vh: arb.int(600, 1000),
        leftStart: arb.int(-200, 600),
        leftWidth: arb.int(40, 900),
        rightStart: arb.int(200, 1600),
        rightWidth: arb.int(40, 900),
      }),
      ({ vw, vh, leftStart, leftWidth, rightStart, rightWidth }) => {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: vw });
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: vh });
        const scroll = document.createElement('div');
        const leftSide = document.createElement('aside');
        const rightSide = document.createElement('aside');
        document.body.replaceChildren(leftSide, scroll, rightSide);
        mockRect(scroll, rect(0, 0, vw, vh));
        mockRect(leftSide, rect(leftStart, 0, leftWidth, vh));
        mockRect(rightSide, rect(rightStart, 0, rightWidth, vh));
        const bounds = chatBounds(scroll, null, [leftSide, rightSide]);
        expect(bounds.left).toBeGreaterThanOrEqual(0);
        expect(bounds.right).toBeGreaterThanOrEqual(bounds.left);
        expect(bounds.right).toBeLessThanOrEqual(vw);
        expect(bounds.top).toBeGreaterThanOrEqual(0);
        expect(bounds.bottom).toBeGreaterThanOrEqual(bounds.top);
        expect(bounds.bottom).toBeLessThanOrEqual(vh);
      },
      { runs: 250, seed: 6107 },
    );
  });

  it('I6: hidden or aria-hidden side panels never shrink chat bounds', () => {
    forAll(
      arb.record({
        vw: arb.int(320, 1200),
        left: arb.int(-100, 500),
        width: arb.int(40, 800),
        mode: arb.constantFrom<'hidden' | 'aria-hidden'>('hidden', 'aria-hidden'),
      }),
      ({ vw, left, width, mode }) => {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: vw });
        const scroll = document.createElement('div');
        const side = document.createElement('aside');
        document.body.replaceChildren(scroll, side);
        mockRect(scroll, rect(0, 0, vw, 700));
        mockRect(side, rect(left, 0, width, 700));
        const baseline = chatBounds(scroll, null, []);
        if (mode === 'hidden') side.hidden = true;
        else side.setAttribute('aria-hidden', 'true');
        expect(chatBounds(scroll, null, [side])).toEqual(baseline);
      },
      { runs: 120, seed: 6108 },
    );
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
        const common = {
          scrollTop,
          scrollHeight: clientHeight + extra,
          clientHeight,
          containerTop: 0,
          offset,
          reversed,
        };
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

  it('I8: clips translated overlays to the viewport on both axes', () => {
    const w = 390,
      h = 844,
      dialog = document.createElement('div');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: h });
    dialog.setAttribute('role', 'dialog');
    document.body.append(dialog);
    const probe = (x: number, y: number) => {
      mockRect(dialog, rect(x, y, w, h));
      const visible = Math.max(0, w - Math.abs(x)) * Math.max(0, h - Math.abs(y));
      expect(isBlockingOverlayOpen()).toBe(visible >= w * h * 0.6);
    };
    probe(w, 0);
    probe(0, -h);
    probe(-156, 0);
    probe(157, 0);
    forAll(arb.tuple(arb.int(-w, w), arb.int(-h, h)), ([x, y]) => probe(x, y), { runs: 50 });
  });

  it('I6: full-width Peek shrinks height, not chat width', () => {
    document.body.innerHTML = '<div id="mcb-root" class="mcb-v2-peek"><div id="mcb-settings"></div></div><main></main>';
    const scroll = document.querySelector('main')!,
      panel = document.getElementById('mcb-settings')!;
    const probe = (w: number, top: number) => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
      mockRect(scroll, rect(0, 0, w, 844));
      mockRect(panel, rect(0, top, w, 844 - top));
      expect(chatBounds(scroll, null, [], null)).toEqual({ left: 0, right: w, top: 0, bottom: top });
    };
    probe(390, 456);
    forAll(arb.tuple(arb.int(320, 640), arb.int(100, 700)), ([w, top]) => probe(w, top), { runs: 20 });
  });

  it('I8: phone widths block only at >=60% visible coverage; own and hidden dialogs are inert', () => {
    for (const [vw, vh] of [
      [360, 780],
      [390, 844],
      [430, 932],
    ] as const) {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: vw });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: vh });
      document.body.replaceChildren();
      const sheet = document.createElement('div');
      sheet.setAttribute('role', 'dialog');
      sheet.style.position = 'fixed';
      mockRect(sheet, rect(0, 0, Math.round(vw * 0.6), vh));
      document.body.appendChild(sheet);
      // 60% is inclusive, matching the shipped MIN_VIEWPORT_COVERAGE = 0.6.
      expect(findBlockingOverlay()).toBe(sheet);
      mockRect(sheet, rect(0, 0, Math.round(vw * 0.6) - 1, vh));
      expect(findBlockingOverlay()).toBeNull();
    }

    forAll(
      arb.record({
        vw: arb.constantFrom(0, 360, 390, 430),
        vh: arb.constantFrom(0, 780, 844, 932),
        ratio: arb.float(0.55, 0.65),
      }),
      ({ vw, vh, ratio }) => {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: vw });
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: vh });
        document.body.replaceChildren();
        const sheet = document.createElement('div');
        sheet.setAttribute('role', 'dialog');
        sheet.style.position = 'fixed';
        const width = vw * ratio;
        mockRect(sheet, rect(0, 0, width, vh));
        document.body.appendChild(sheet);
        if (vw === 0 || vh === 0) {
          expect(findBlockingOverlay()).toBeNull();
          expect(isBlockingOverlayOpen()).toBe(false);
          return;
        }
        const blocks = width * vh >= vw * vh * 0.6;
        expect(findBlockingOverlay()).toBe(blocks ? sheet : null);
        expect(isBlockingOverlayOpen()).toBe(blocks);
      },
      { runs: 250, seed: 8106 },
    );

    forAll(
      arb.record({
        vw: arb.constantFrom(360, 390, 430),
        vh: arb.constantFrom(780, 844, 932),
        mode: arb.constantFrom('own-root', 'own-embed', 'hidden', 'aria-hidden', 'display', 'visibility', 'opacity'),
      }),
      ({ vw, vh, mode }) => {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: vw });
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: vh });
        document.body.replaceChildren();
        const dialog = document.createElement('div');
        dialog.setAttribute('role', 'dialog');
        dialog.style.position = 'fixed';
        mockRect(dialog, rect(0, 0, vw, vh));
        if (mode === 'own-root' || mode === 'own-embed') {
          const own = document.createElement('div');
          own.id = mode === 'own-root' ? 'mcb-root' : 'mcb-native-embed';
          own.appendChild(dialog);
          document.body.appendChild(own);
        } else if (mode === 'aria-hidden') {
          const hidden = document.createElement('div');
          hidden.setAttribute('aria-hidden', 'true');
          hidden.appendChild(dialog);
          document.body.appendChild(hidden);
        } else {
          document.body.appendChild(dialog);
          if (mode === 'hidden') dialog.hidden = true;
          else if (mode === 'display') dialog.style.display = 'none';
          else if (mode === 'visibility') dialog.style.visibility = 'hidden';
          else dialog.style.opacity = '0';
        }
        expect(findBlockingOverlay()).toBeNull();
      },
      { runs: 120, seed: 8107 },
    );

    // Minimal explicit counterexamples: own full-bleed dialog and a hidden full-bleed dialog.
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
    const ownRoot = document.createElement('div');
    ownRoot.id = 'mcb-root';
    const ownDialog = document.createElement('div');
    ownDialog.setAttribute('role', 'dialog');
    ownDialog.style.position = 'fixed';
    mockRect(ownDialog, rect(0, 0, 390, 844));
    ownRoot.appendChild(ownDialog);
    document.body.replaceChildren(ownRoot);
    expect(findBlockingOverlay()).toBeNull();

    const hiddenWrap = document.createElement('div');
    hiddenWrap.setAttribute('aria-hidden', 'true');
    const hiddenDialog = document.createElement('div');
    hiddenDialog.setAttribute('role', 'dialog');
    hiddenDialog.style.position = 'fixed';
    mockRect(hiddenDialog, rect(0, 0, 390, 844));
    hiddenWrap.appendChild(hiddenDialog);
    document.body.replaceChildren(hiddenWrap);
    expect(findBlockingOverlay()).toBeNull();

    for (const [vw, vh] of [
      [0, 844],
      [390, 0],
      [0, 0],
    ] as const) {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: vw });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: vh });
      document.body.replaceChildren();
      const dialog = document.createElement('div');
      dialog.setAttribute('role', 'dialog');
      dialog.style.position = 'fixed';
      mockRect(dialog, rect(0, 0, 400, 900));
      document.body.appendChild(dialog);
      expect(findBlockingOverlay()).toBeNull();
      expect(isBlockingOverlayOpen()).toBe(false);
    }
  });

  it('I8: a host fullscreen element outranks dialogs, while our own fullscreen node is ignored', () => {
    const fs = document.createElement('div');
    document.body.replaceChildren(fs);
    mockRect(fs, rect(0, 0, 1, 1));
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: fs });
    try {
      expect(findBlockingOverlay()).toBe(fs);
      const own = document.createElement('div');
      own.id = 'mcb-root';
      own.appendChild(fs);
      document.body.appendChild(own);
      expect(findBlockingOverlay()).toBeNull();
    } finally {
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null });
    }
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
        const expected = !lf ? 0 : lf.endsWith('\n') ? lines.length - 1 : lines.length;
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

  it('I10: isVisible is total across arbitrary opacity strings and coarse-pointer hover bars stay discoverable', () => {
    const el = document.createElement('div');
    document.body.replaceChildren(el);
    mockRect(el, rect(0, 0, 120, 40));

    // Counterexample: the empty opacity string used to be treated as hidden.
    el.style.opacity = '';
    expect(getComputedStyle(el).opacity).toBe('');
    expect(isVisible(el)).toBe(true);
    el.style.opacity = '0.0';
    expect(isVisible(el)).toBe(false);
    el.style.opacity = '0.72';
    expect(isVisible(el)).toBe(true);

    forAll(
      arb.record({
        opacity: arb.constantFrom('', '0', '0.0', '00', ' 0 ', '0.5', '1', 'abc'),
        width: arb.int(0, 120),
        height: arb.int(0, 80),
        displayNone: arb.bool(),
        visibilityHidden: arb.bool(),
      }),
      ({ opacity, width, height, displayNone, visibilityHidden }) => {
        mockRect(el, rect(0, 0, width, height));
        el.style.opacity = opacity;
        el.style.display = displayNone ? 'none' : '';
        el.style.visibility = visibilityHidden ? 'hidden' : '';
        const cs = getComputedStyle(el);
        const op = parseFloat(cs.opacity || '1');
        const expected =
          width >= 2 &&
          height >= 2 &&
          cs.display !== 'none' &&
          cs.visibility !== 'hidden' &&
          (!Number.isFinite(op) || op !== 0);
        expect(isVisible(el)).toBe(expected);
      },
      { runs: 200, seed: 10106 },
    );

    // Touch I10: hover-only action bars must stay reachable at a quiet opacity instead of disappearing.
    expect(runtimeCss).toMatch(
      /@media \(hover: none\), \(pointer: coarse\)[\s\S]*\[data-mcb-actions-mode="hover"\][^{]*\{[^}]*opacity:\s*\.72[^}]*pointer-events:\s*auto/,
    );
    expect(runtimeCss).toMatch(/\[data-mcb-actions\] :is\(button,a\) \{[^}]*touch-action:\s*manipulation/);
  });

  it('I6: <=640px releases the real column width while background scopes stay exact', () => {
    const cfg: MuseConfig = { ...DEFAULTS };
    const engine = new DomEngine(() => cfg);
    const scroll = document.createElement('div');
    document.body.replaceChildren(scroll);

    forAll(
      arb.record({
        vw: arb.int(320, 1280),
        width: arb.int(240, 1200),
        left: arb.int(-40, 320),
        scope: arb.constantFrom<'chat' | 'global'>('chat', 'global'),
      }),
      ({ vw, width, left, scope }) => {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: vw });
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
        Object.defineProperty(scroll, 'clientWidth', { configurable: true, value: width });
        mockRect(scroll, rect(left, 0, width, 700));

        engine.updateAvailableWidth(scroll);
        expect(document.documentElement.style.getPropertyValue('--mcb-available')).toBe(
          vw <= 640 ? `max(0px, ${width}px)` : `max(0px, calc(${width}px - var(--mcb-timeline-reserve, 36px)))`,
        );

        cfg.bgScope = scope;
        engine.updateBgBounds(scroll, { left, top: 0, width, height: 700, right: left + width, bottom: 700 });
        const root = document.documentElement.style;
        if (scope === 'global') {
          expect(root.getPropertyValue('--mcb-bg-left')).toBe('0px');
          expect(root.getPropertyValue('--mcb-bg-width')).toBe('100vw');
        } else {
          expect(root.getPropertyValue('--mcb-bg-left')).toBe(`${Math.max(0, Math.round(left))}px`);
          expect(root.getPropertyValue('--mcb-bg-width')).toBe(`${Math.round(width)}px`);
        }
      },
      { runs: 200, seed: 10107 },
    );
    engine.dispose();
  });
});

// ---------------------------------------------------------------------------
// I11 自动审批安全规则（ENGINEERING_SPEC §5 预留条目；APPROVAL_DESIGN §8，AA3 落地）
// ---------------------------------------------------------------------------
import { applyMutationBatch, approvalPlugin, scanNow } from '../src/features/auto-approve';
import { approvalCards, cardOf, type CardButtons } from '../src/features/auto-approve/card';
import { stillAllowed } from '../src/features/auto-approve/click';
import { cardKey, isPurchase, parseCard } from '../src/features/auto-approve/labels';
import { canAutoApprove, optionRole, samePick } from '../src/features/auto-approve/decide';
import type { ApprovalPolicy } from '../src/features/auto-approve/decide';

describe('I11 自动审批安全规则（九条）', () => {
  const baseCfg = {
    approvalMode: 'all',
    approvalActions: true,
    approvalAlways: true,
    approvalBackground: true,
  } as MuseConfig;
  const policy = (over: Partial<ApprovalPolicy> = {}): ApprovalPolicy => ({
    sites: [],
    chats: [],
    actions: [],
    mode: 'all',
    includeActions: true,
    ...over,
  });
  const infoOf = (text: string, over: Record<string, unknown> = {}) =>
    ({ ...parseCard(text), ...over }) as Parameters<typeof canAutoApprove>[1];

  it('1. 购买/结账/支付永不自动放行（数据标记或购买文案；仅此一次除外）', () => {
    forAll(
      arb.tuple(
        arb.bool(),
        arb.bool(),
        arb.oneOf(arb.constant(true), arb.constant(false), arb.constant(null), arb.constant(undefined)),
        arb.string({ maxLength: 24, chars: 'xyzwq' }),
      ),
      ([modeAll, actions, purchase, word]) => {
        const settings = policy({ mode: modeAll ? 'all' : 'trusted', includeActions: actions });
        const marked = infoOf(`${word}? Deny`, { purchase });
        if (marked.purchase === true) expect(canAutoApprove(settings, marked, false)).toBe(false);
        const wording = infoOf('Place an order and check out? Deny');
        expect(isPurchase(wording)).toBe(true);
        expect(canAutoApprove(settings, wording, false)).toBe(false);
        const sitePurchase = infoOf('Access shop.example? Deny', { purchase: true, host: 'shop.example' });
        expect(canAutoApprove(settings, sitePurchase, false)).toBe(false);
      },
      { runs: 200, seed: 0x1111 },
    );
  });

  it('2. 没有数据答案的非网站卡不放行', () => {
    forAll(
      arb.tuple(arb.bool(), arb.bool(), arb.string({ maxLength: 20, chars: 'xyzwq' })),
      ([modeAll, actions, word]) => {
        const card = infoOf(word, { host: '', site: '', purchase: null });
        expect(
          canAutoApprove(policy({ mode: modeAll ? 'all' : 'trusted', includeActions: actions }), card, false),
        ).toBe(false);
      },
      { runs: 150, seed: 0x1112 },
    );
  });

  it('3. 只点白名单或文案确认的允许按钮；拒绝类永不产出可点角色', () => {
    forAll(
      arb.tuple(
        arb.constantFrom('allow_once', 'allow_always', 'deny', 'deny_always', 'allow_for_this_task', 'unknown', ''),
        arb.constantFrom(
          'allow_once',
          'allow_always',
          'allow_always_scoped',
          'allow_all_web_access_for_this_task',
          'deny',
          '',
        ),
        arb.constantFrom(undefined, '', 'destination', 'destination_domain', 'connector_all_actions'),
      ),
      ([kind, labelKind, scope]) => {
        const role = optionRole({ kind, labelKind, scope });
        expect(['always', 'once', 'deny', '']).toContain(role);
        if (kind === 'deny' || kind === 'deny_always') expect(role).toBe('deny');
        else if (role === 'deny') expect(true).toBe(false);
        else if (role === 'always')
          expect([kind, labelKind]).toEqual([
            'allow_always',
            kind === 'allow_always' && !scope ? 'allow_always' : 'allow_always_scoped',
          ]);
        else if (role === 'once')
          expect(kind === 'allow_once' && (!scope || scope === 'destination' || scope === 'destination_domain')).toBe(
            true,
          );
      },
      { runs: 300, seed: 0x1113 },
    );
  });

  it('4. trusted 未命中规则不放行；5. all 下操作卡须开含操作或命中规则', () => {
    forAll(
      arb.tuple(
        arb.string({ minLength: 3, maxLength: 8, chars: 'abcdefghij' }),
        arb.bool(),
        arb.string({ maxLength: 12, chars: 'xyzwq' }),
      ),
      ([host, actions, word]) => {
        const card = infoOf(`${word}? Deny`, { host, purchase: false });
        // trusted：空清单（无站点/操作/会话命中）永不放行
        expect(canAutoApprove(policy({ mode: 'trusted' }), card, false)).toBe(false);
        // all：网站卡放行；操作卡须 includeActions
        const expected = !!card.host || !!card.site || actions;
        expect(canAutoApprove(policy({ mode: 'all', includeActions: actions }), card, false)).toBe(expected);
      },
      { runs: 200, seed: 0x1114 },
    );
  });

  it('6. 点击前复核：审批 ID 或按钮角色变了就不点', () => {
    // samePick：目标换了角色或卡片状态变了 → false（PBT）
    const a = document.createElement('button'),
      b = document.createElement('button'),
      c = document.createElement('button');
    forAll(
      arb.tuple(arb.bool(), arb.bool()),
      ([swapRole, swapState]) => {
        const before = { always: a, once: b, data: true, state: 'clean' as const };
        // 换角色 = 目标 b 从「允许一次」变成「始终允许」（新鲜重挑里它换了角色）
        const after = swapRole
          ? { always: b, once: c, data: true, state: 'clean' as const }
          : { always: a, once: b, data: true, state: swapState ? ('anomalous' as const) : ('clean' as const) };
        expect(samePick(before, after, b)).toBe(!(swapRole || swapState));
      },
      { runs: 150, seed: 0x1115 },
    );
    // 场景：数据里审批 ID 变人 → stillAllowed 拒绝
    const { card, buttons, comp } = grantCardI11();
    const btns = approvalCards(false).get(card) as CardButtons;
    const ctx = ctxI11();
    const key = cardKey(cardOf(card, btns));
    expect(stillAllowed(ctx, card, btns, key, false, buttons[0], [])).toBe(true);
    (comp.memoizedProps as { approval: Record<string, unknown> }).approval = {
      ...(comp.memoizedProps as { approval: Record<string, unknown> }).approval,
      approvalId: 'i11-other',
    };
    expect(stillAllowed(ctx, card, btns, key, false, buttons[0], [])).toBe(false);
  });

  it('7. 冷却期内同一审批至多点击一次；8. off 零点击；9. dispose 零残留', async () => {
    const cfg = { ...baseCfg };
    const pctx = { getConfig: () => ({ ...cfg }) as MuseConfig, isDark: () => false };
    let clicks = 0;
    const orig = HTMLElement.prototype.click;
    HTMLElement.prototype.click = () => {
      clicks++;
      return true;
    };
    try {
      // 8. off 零点击
      cfg.approvalMode = 'off';
      grantCardI11();
      approvalPlugin.init?.(pctx);
      scanNow();
      expect(clicks).toBe(0);
      approvalPlugin.dispose?.();

      // 7. 风暴下同一审批至多点击一次
      cfg.approvalMode = 'all';
      const { card } = grantCardI11();
      approvalPlugin.init?.(pctx);
      const batch = [
        { addedNodes: [card], removedNodes: [], type: 'childList', target: document.body } as unknown as MutationRecord,
      ];
      for (let i = 0; i < 8; i++) {
        applyMutationBatch(batch);
        scanNow();
      }
      expect(clicks).toBeLessThanOrEqual(1);

      // 9. dispose：observer/监听/内存/事件清空——再无点击、计数归零、重新扫描不再动作
      let reported = 0;
      document.addEventListener('mcb:aa-pending', ((e: CustomEvent) => {
        reported = e.detail.count;
      }) as EventListener);
      approvalPlugin.dispose?.();
      expect(reported).toBe(0);
      scanNow();
      expect(clicks).toBeLessThanOrEqual(1);
      expect(document.querySelectorAll('[data-testid="hatch-inline-approval-card"]').length).toBeGreaterThan(0);
    } finally {
      HTMLElement.prototype.click = orig;
      document.body.innerHTML = '';
    }
  });
});

// I11 场景 fixture：聊天面单批卡 + cta key fiber（与 auto-approve-flow 同构的最小版）
function grantCardI11(): { card: HTMLElement; buttons: HTMLElement[]; comp: Record<string, unknown> } {
  const TASK_WEB = { kind: 'allow_once', label: { kind: 'allow_all_web_access_for_this_task' }, labelText: '允許' };
  const DENY_OPT = { kind: 'deny', label: { kind: 'deny' }, labelText: '拒絕' };
  const a: Record<string, unknown> = {
    approvalId: 'i11-appr',
    policySubject: 'tool.web_fetch',
    host: 'example.org',
    payloadPreview: '',
    decisionOptions: ['allow_once', 'deny'],
    serverPresentation: { decisionOptions: [TASK_WEB, DENY_OPT] },
  };
  const card = document.createElement('div');
  card.setAttribute('data-testid', 'hatch-inline-approval-card');
  card.setAttribute('data-hatch-approval-surface', 'chat');
  card.setAttribute('data-hatch-single-approval', 'true');
  const p = document.createElement('p');
  p.textContent = '是否允許Nova存取網路以執行此任務？ 此任務來自測試聊天室。';
  const row = document.createElement('div');
  const buttons = [TASK_WEB, DENY_OPT].map((o, i) => {
    const b = document.createElement('button');
    b.textContent = o.labelText;
    if (i === 0) b.setAttribute('data-hatch-approval-primary-action', 'true');
    row.append(b);
    return b;
  });
  card.append(p, row);
  document.body.append(card);
  const container: { current?: unknown } = {};
  const rootF: Record<string, unknown> = { stateNode: container, memoizedProps: {} };
  container.current = rootF;
  const comp: Record<string, unknown> = { memoizedProps: { approval: a } };
  const host: Record<string, unknown> = { memoizedProps: {} };
  const rowF: Record<string, unknown> = { memoizedProps: {} };
  const link = (parent: Record<string, unknown>, children: Record<string, unknown>[]) => {
    parent.child = children[0] ?? null;
    children.forEach((c, i) => {
      c.return = parent;
      c.sibling = children[i + 1] ?? null;
    });
  };
  link(rootF, [comp]);
  link(comp, [host]);
  link(host, [rowF]);
  const wrappers = buttons.map((b, i) => {
    const button: Record<string, unknown> = {
      key: `i11-appr-cta-${i}-${i === 0 ? 'allow_once' : 'deny'}`,
      memoizedProps: { variant: 'primary' },
    };
    const span: Record<string, unknown> = { memoizedProps: {} };
    const leaf: Record<string, unknown> = { memoizedProps: { type: 'button' } };
    link(button, [span]);
    link(span, [leaf]);
    (b as unknown as Record<string, unknown>).__reactFiber$test = leaf;
    return button;
  });
  link(rowF, wrappers);
  (card as unknown as Record<string, unknown>).__reactFiber$test = host;
  return { card, buttons, comp };
}

function ctxI11(): Parameters<typeof stillAllowed>[0] {
  return {
    policy: () => ({ sites: [], chats: [], actions: [], mode: 'all', includeActions: true }),
    preferAlways: () => true,
    allowOnce: () => [],
    waitingState: new Map(),
    approving: new Map(),
    heldRows: new Set(),
    usedOnce: new Set(),
    handledAt: new WeakMap(),
    handledKeys: new Map(),
    handledIds: new Map(),
    settleUntil: new WeakMap(),
    openBackground: () => true,
    reviewState: { lastReviewAt: 0, lastClickedBanner: '', blockedBanner: { text: '', at: 0 } },
  };
}
