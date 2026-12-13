// @vitest-environment happy-dom
/**
 * Every historical bug fix in Muse Enhance git history turned into executable property-based tests.
 * Covers commits: 4d9a845 (v0.11.1), 6b4112a (v0.13.4), 24c4009/fc0dade (v0.13.5),
 * 116d47a / 64b64a7 / 76d8a77 / 1853ac9 / 6f473e7 (v0.14.0), and zero-latency conversation switching.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ALL_CONFIG_KEYS, DEFAULTS, normalizeEntryMode, sanitizeConfigPatch, TIMELINE_RANGES } from '../src/config/defaults';
import { CALLOUT_ALIAS, CALLOUT_META } from '../src/config/presets';
import {
  applyBuiltInTheme,
  applyMaterialOverlay,
  BUILT_IN_THEMES,
  loadThemeBackups,
  popThemeBackup,
  pushThemeBackup,
  sameThemePatch,
  SURFACE_MATERIALS,
  THEME_KEYS,
  themePatch,
  themeTone,
  type MaterialId,
  type ThemeTone,
} from '../src/config/theme-bundles';
import { findBlockingOverlay, isBlockingOverlayOpen } from '../src/core/overlay';
import { saveConfig } from '../src/core/storage';
import { hexToRgb, mixRgb, wcagContrast } from '../src/core/utils';
import { CodeBlock } from '../src/features/code-block/block';
import { lineCount, readSource } from '../src/features/code-block/source';
import { chatBounds, RAIL_WIDTH, timelineLayout } from '../src/features/timeline/layout';
import { edgeScrollTop, isAtBottom, jumpScrollTop } from '../src/features/timeline/scroll';
import { bootRuntime, type RuntimeHandle } from '../src/runtime';
import { DomEngine } from '../src/runtime/dom-engine';
import { enhancePhycat, findHighlightSpans, revertCallouts, revertHighlights } from '../src/runtime/phycat';
import { computeReadableFg } from '../src/runtime/tokens';
import type { MuseConfig } from '../src/types/config';
import { NativeSettingsHost } from '../src/ui/native-settings-host';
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

describe('Historical Bugs -> Property-Based Tests', () => {
  let activeRuntime: RuntimeHandle | undefined;

  beforeEach(() => {
    localStorage.clear();
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    document.documentElement.className = '';
    document.documentElement.removeAttribute('style');
    document.documentElement.removeAttribute('data-theme');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
  });

  afterEach(() => {
    activeRuntime?.dispose();
    activeRuntime = undefined;
  });

  // -------------------------------------------------------------------------
  // Bug 1 — Commit 4d9a845 (v0.11.1):
  // Hydration clash from body.prepend, lost mounts, and sandbox highlight/callout DOM corruption
  // -------------------------------------------------------------------------
  it('[4d9a845] never prepends to document.body and always self-heals removed style/bg mounts', () => {
    forAll(
      arb.record({
        bgMode: arb.constantFrom<MuseConfig['bgMode']>('off', 'preset', 'color'),
        existingCount: arb.int(1, 5),
      }),
      ({ bgMode, existingCount }) => {
        activeRuntime?.dispose();
        document.head.innerHTML = '';
        document.body.innerHTML = '';
        document.documentElement.className = '';

        const originalChildren: HTMLElement[] = [];
        for (let i = 0; i < existingCount; i++) {
          const child = document.createElement('div');
          child.id = `next-node-${i}`;
          document.body.appendChild(child);
          originalChildren.push(child);
        }

        const cfg: MuseConfig = { ...DEFAULTS, bgMode };
        activeRuntime = bootRuntime({ config: cfg });

        // Hydration safety: original first child must remain body.firstElementChild.
        expect(document.body.firstElementChild).toBe(originalChildren[0]);
        expect(document.getElementById('mcb-style')?.isConnected).toBe(true);
        if (bgMode !== 'off') {
          expect(document.getElementById('mcb-bg-layer')?.isConnected).toBe(true);
        }

        // Self-healing: host wipes style + bg-layer -> refreshNow restores them without duplicates.
        document.getElementById('mcb-style')?.remove();
        document.getElementById('mcb-bg-layer')?.remove();
        activeRuntime.refreshNow();

        expect(document.querySelectorAll('#mcb-style').length).toBe(1);
        expect(document.body.firstElementChild).toBe(originalChildren[0]);
        if (bgMode !== 'off') {
          expect(document.querySelectorAll('#mcb-bg-layer').length).toBe(1);
        }
        activeRuntime.dispose();
        activeRuntime = undefined;
      },
      { runs: 25, seed: 101 },
    );
  });

  it('[4d9a845] highlight & callout enhancement is reversible, idempotent, and immune to === / code blocks', () => {
    const tokenChars = 'abc123 =!?\n\t';
    const calloutTypes = [...Object.keys(CALLOUT_META), ...Object.keys(CALLOUT_ALIAS), 'custom'];

    forAll(
      arb.record({
        text: arb.string({ minLength: 0, maxLength: 60, chars: tokenChars }),
        codeText: arb.string({ minLength: 1, maxLength: 20, chars: 'a=b ' }),
        calloutType: arb.constantFrom(...calloutTypes),
        fold: arb.constantFrom('', '+', '-'),
        title: arb.string({ minLength: 0, maxLength: 16, chars: 'abc 123' }),
        body: arb.string({ minLength: 1, maxLength: 24, chars: 'xyz 456' }),
      }),
      ({ text, codeText, calloutType, fold, title, body }) => {
        // 1. Pure span parser invariants
        const spans = findHighlightSpans(text);
        let prevEnd = 0;
        for (const s of spans) {
          expect(s.start).toBeGreaterThanOrEqual(prevEnd);
          expect(s.end).toBeGreaterThan(s.start + 4);
          expect(text.slice(s.start, s.end)).toBe(`==${s.content}==`);
          expect(s.content).not.toContain('\n');
          expect(s.content[0]).not.toMatch(/[\s=]/);
          expect(s.content[s.content.length - 1]).not.toMatch(/[\s=]/);
          if (s.start > 0) expect(text[s.start - 1]).not.toBe('=');
          if (s.end < text.length) expect(text[s.end]).not.toBe('=');
          prevEnd = s.end;
        }

        // 2. DOM round-trip + idempotence + code immunity
        const scroll = document.createElement('div');
        scroll.id = 'hatch-chat-scroll';
        const row = document.createElement('div');
        row.dataset.messageItem = '1';
        const p = document.createElement('p');
        p.textContent = text;
        const code = document.createElement('code');
        code.textContent = `==${codeText}==`;
        const bq = document.createElement('blockquote');
        const bqp = document.createElement('p');
        bqp.textContent = `[!${calloutType}]${fold}${title ? ` ${title}` : ''}\n${body}`;
        bq.appendChild(bqp);
        row.append(p, code, bq);
        scroll.appendChild(row);
        document.body.replaceChildren(scroll);

        const origP = p.textContent;
        const origCode = code.textContent;
        const origBq = bq.textContent;

        const cfg: MuseConfig = { ...DEFAULTS, phycat: true, phycatCallout: true, phycatMark: true };
        enhancePhycat(cfg, [row]);
        const onceHtml = row.innerHTML;

        // Idempotence: second enhancement changes nothing.
        enhancePhycat(cfg, [row]);
        expect(row.innerHTML).toBe(onceHtml);
        // Code tag must never receive highlight marks.
        expect(code.querySelector('mark')).toBeNull();
        expect(code.textContent).toBe(origCode);
        // Callout parsed cleanly & fold flag respected.
        expect(bq.classList.contains('mcb-callout')).toBe(true);
        expect(bq.dataset.mcbCollapsed).toBe(fold === '-' ? '1' : '0');

        // Exact lossless round-trip on revert.
        revertHighlights(row);
        revertCallouts(row);
        expect(p.textContent).toBe(origP);
        expect(bq.textContent).toBe(origBq);
        expect(row.querySelector('.mcb-callout-title, mark.mcb-phycat-mark, [data-mcb-callout-src], [data-mcb-mark-delim]')).toBeNull();
      },
      { runs: 150, seed: 202 },
    );
  });

  // -------------------------------------------------------------------------
  // Bug 2 — Commit 6b4112a (v0.13.4):
  // entryMode migration, CodeBlock duplication/disposal & NativeSettingsHost false-positives
  // -------------------------------------------------------------------------
  it('[6b4112a] normalizeEntryMode maps legacy values and always returns a valid EntryMode', () => {
    forAll(arb.jsonValue(2), (raw) => {
      const mode = normalizeEntryMode(raw);
      expect(['native', 'topbar', 'floating']).toContain(mode);
      if (raw === 'rail') expect(mode).toBe('native');
      if (raw === 'both') expect(mode).toBe('topbar');
      if (raw === 'native' || raw === 'topbar' || raw === 'floating') expect(mode).toBe(raw);
    }, { runs: 300, seed: 303 });
  });

  it('[6b4112a] CodeBlock preserves native buttons, never duplicates bars, and disposes losslessly', () => {
    forAll(
      arb.record({
        lines: arb.array(arb.string({ minLength: 0, maxLength: 18, chars: 'abc123 ();' }), { minLength: 1, maxLength: 15 }),
        foldAfter: arb.int(0, 10),
        wrap: arb.bool(),
        lineNumbers: arb.bool(),
        hasNative: arb.bool(),
      }),
      ({ lines, foldAfter, wrap, lineNumbers, hasNative }) => {
        const msg = document.createElement('div');
        msg.dataset.messageItem = '1';
        const wrapper = document.createElement('div');
        let nativeCopy: HTMLButtonElement | null = null;
        if (hasNative) {
          const tb = document.createElement('div');
          tb.innerHTML = '<button aria-label="Copy">c</button><button aria-label="Download">d</button>';
          nativeCopy = tb.firstElementChild as HTMLButtonElement;
          wrapper.appendChild(tb);
        }
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.className = 'language-ts';
        code.textContent = lines.join('\n');
        pre.appendChild(code);
        wrapper.appendChild(pre);
        msg.appendChild(wrapper);
        document.body.replaceChildren(msg);

        const cfg = { codeBlocks: true, codeMacDots: true, codeLineNumbers: lineNumbers, codeWrap: wrap, codeFoldAfter: foldAfter };
        const block = new CodeBlock(pre, cfg);
        block.update(cfg);
        block.update(cfg); // idempotent update

        expect(msg.querySelectorAll('.mcb-code-bar').length).toBe(1);
        const joined = lines.join('\n');
        const expectedLines = !joined ? 0 : (joined.endsWith('\n') ? lines.length - 1 : lines.length);
        expect(lineCount(readSource(code))).toBe(expectedLines);
        if (hasNative) {
          expect(nativeCopy!.isConnected).toBe(true);
          expect(msg.querySelector('.mcb-code-copy')).toBeNull();
        } else {
          expect(msg.querySelector('.mcb-code-copy')).not.toBeNull();
        }

        block.dispose();
        expect(msg.querySelector('.mcb-code-bar')).toBeNull();
        expect(msg.querySelector('[data-mcb-code-toolbar]')).toBeNull();
        expect(pre.dataset.mcbCode).toBeUndefined();
        expect(pre.dataset.mcbNumbers).toBeUndefined();
      },
      { runs: 100, seed: 404 },
    );
  });

  it('[6b4112a] NativeSettingsHost ignores hidden dialogs & decoy chat links, and cleans up completely', () => {
    forAll(
      arb.record({
        hiddenAttr: arb.bool(),
        closedState: arb.bool(),
        displayNone: arb.bool(),
        inChatLog: arb.bool(),
      }),
      ({ hiddenAttr, closedState, displayNone, inChatLog }) => {
        document.body.innerHTML = '';
        const host = document.createElement('div');
        if (inChatLog) host.setAttribute('role', 'log');
        const dlg = document.createElement('div');
        dlg.setAttribute('role', 'dialog');
        if (hiddenAttr) dlg.hidden = true;
        if (closedState) dlg.dataset.state = 'closed';
        if (displayNone) dlg.style.display = 'none';
        dlg.innerHTML = '<div style="display:flex"><div id="side"><button>通用</button><button>浏览器</button><button>法律信息</button></div><div id="content"><p>Body</p></div></div>';
        host.appendChild(dlg);
        document.body.appendChild(host);
        mockRect(dlg, rect(100, 80, 720, 520));
        mockRect(dlg.querySelector('#side')!, rect(100, 80, 200, 520));
        mockRect(dlg.querySelector('#content')!, rect(300, 80, 520, 520));
        Object.defineProperty(dlg, 'getClientRects', { configurable: true, value: () => [rect(100, 80, 720, 520)] });

        const nativeHost = new NativeSettingsHost({ onSelectBeautify: () => {}, onDeselectBeautify: () => {} });
        const synced = nativeHost.sync();
        const shouldMatch = !hiddenAttr && !closedState && !displayNone && !inChatLog;
        expect(synced).toBe(shouldMatch);

        if (shouldMatch) {
          nativeHost.activateBeautify();
          expect(nativeHost.isBeautifyActive()).toBe(true);
          nativeHost.cleanup();
          expect(nativeHost.isBeautifyActive()).toBe(false);
          expect(dlg.querySelector('#mcb-native-nav-btn, #mcb-native-embed, [data-mcb-native-item]')).toBeNull();
          expect(dlg.querySelector('.mcb-native-beautify-selected, .mcb-native-host-active')).toBeNull();
        }
      },
      { runs: 60, seed: 505 },
    );
  });

  // -------------------------------------------------------------------------
  // Bug 3 — Commits 24c4009 & fc0dade (v0.13.5):
  // Timeline reachability under squeezed chat panes & strict viewport containment
  // -------------------------------------------------------------------------
  it('[fc0dade] timelineLayout stays reachable under sidebar squeeze and never overflows [0, viewportWidth]', () => {
    const [minOff, maxOff] = TIMELINE_RANGES.timelineOffset;
    const [minW, maxW] = TIMELINE_RANGES.timelineWidth;

    forAll(
      arb.record({
        vw: arb.int(260, 2560),
        leftRatio: arb.float(0, 0.45),
        rightRatio: arb.float(0.55, 1),
        height: arb.int(120, 1200),
        pos: arb.constantFrom<'left' | 'right'>('left', 'right'),
        offset: arb.int(minOff, maxOff),
        width: arb.int(minW, maxW),
      }),
      ({ vw, leftRatio, rightRatio, height, pos, offset, width }) => {
        const left = Math.round(vw * leftRatio);
        const right = Math.max(left, Math.round(vw * rightRatio));
        const box = { left, right, top: 0, bottom: height };
        const cfg = {
          timeline: true, timelinePosition: pos, timelineTrigger: 'hover' as const,
          timelineOffset: offset, timelineWidth: width, timelineCompact: false,
        };
        const layout = timelineLayout(box, cfg, vw);
        const boxW = Math.floor(right - left);
        const maxH = Math.min(540, height - 124);

        if (boxW < RAIL_WIDTH + offset + 4 || maxH < 150) {
          expect(layout).toBeNull();
          return;
        }
        expect(layout).not.toBeNull();
        const l = layout!;
        // Rail stays inside chat box.
        expect(l.left).toBeGreaterThanOrEqual(left);
        expect(l.left + RAIL_WIDTH).toBeLessThanOrEqual(right);
        // Panel width is bounded and strictly contained in [0, vw].
        expect(l.panelWidth).toBeGreaterThanOrEqual(0);
        expect(l.panelWidth).toBeLessThanOrEqual(width);

        const opensRight = (pos === 'left') !== (l.panelSide === 'end');
        const panelLeft = opensRight ? l.left + RAIL_WIDTH + 8 : l.left - 8 - l.panelWidth;
        const panelRight = panelLeft + l.panelWidth;
        if (l.panelWidth > 0) {
          expect(panelLeft).toBeGreaterThanOrEqual(0);
          expect(panelRight).toBeLessThanOrEqual(vw);
        }
      },
      { runs: 400, seed: 606 },
    );
  });

  it('[fc0dade] chatBounds always yields valid non-inverted bounds even under arbitrary overlapping sidebars', () => {
    forAll(
      arb.record({
        scrollLeft: arb.int(0, 300),
        scrollWidth: arb.int(100, 1000),
        leftSideW: arb.int(0, 600),
        rightSideW: arb.int(0, 600),
      }),
      ({ scrollLeft, scrollWidth, leftSideW, rightSideW }) => {
        const scroll = document.createElement('div');
        const leftSide = document.createElement('aside');
        const rightSide = document.createElement('aside');
        document.body.replaceChildren(leftSide, scroll, rightSide);
        mockRect(scroll, rect(scrollLeft, 0, scrollWidth, 700));
        mockRect(leftSide, rect(0, 0, leftSideW, 700));
        mockRect(rightSide, rect(1280 - rightSideW, 0, rightSideW, 700));

        const b = chatBounds(scroll, null, [leftSide, rightSide]);
        expect(b.left).toBeGreaterThanOrEqual(0);
        expect(b.right).toBeGreaterThanOrEqual(b.left);
        expect(b.right).toBeLessThanOrEqual(1280);
        expect(b.top).toBeGreaterThanOrEqual(0);
        expect(b.bottom).toBeGreaterThanOrEqual(b.top);
        expect(b.bottom).toBeLessThanOrEqual(800);
      },
      { runs: 150, seed: 607 },
    );
  });

  // -------------------------------------------------------------------------
  // Bug 4 — Commit 116d47a (v0.14.0):
  // Theme bundle non-theme isolation & bounded deduplicated LIFO backup stack
  // -------------------------------------------------------------------------
  it('[116d47a] built-in themes never mutate non-theme fields and backup stack obeys bounded LIFO', () => {
    const nonThemeKeys = ALL_CONFIG_KEYS.filter((k) => !(THEME_KEYS as readonly string[]).includes(k) && k !== 'activeThemeId');

    forAll(
      arb.record({
        width: arb.int(640, 2000),
        timeline: arb.bool(),
        codeBlocks: arb.bool(),
        entryMode: arb.constantFrom<MuseConfig['entryMode']>('native', 'topbar', 'floating'),
        seq: arb.array(
          arb.tuple(arb.int(0, BUILT_IN_THEMES.length - 1), arb.constantFrom<ThemeTone>('light', 'dark')),
          { minLength: 1, maxLength: 10 },
        ),
      }),
      ({ width, timeline, codeBlocks, entryMode, seq }) => {
        localStorage.clear();
        const cfg: MuseConfig = { ...DEFAULTS, width, timeline, codeBlocks, entryMode };
        const beforeNonTheme = Object.fromEntries(nonThemeKeys.map((k) => [k, cfg[k]]));

        for (const [idx, tone] of seq) {
          const prevPatch = themePatch(cfg);
          const beforeTop = loadThemeBackups()[0];
          pushThemeBackup(cfg, `step-${idx}`);
          const after = loadThemeBackups();
          expect(after.length).toBeLessThanOrEqual(5);
          if (beforeTop && sameThemePatch(beforeTop.patch, prevPatch)) {
            expect(after[0].id).toBe(beforeTop.id);
          }
          applyBuiltInTheme(cfg, BUILT_IN_THEMES[idx], tone, false);
        }

        // Non-theme settings must be completely untouched.
        for (const k of nonThemeKeys) expect(cfg[k]).toBe(beforeNonTheme[k]);

        // Popping all backups yields strictly <= 5 items and empties cleanly.
        let popped = 0;
        while (popThemeBackup()) popped++;
        expect(popped).toBeLessThanOrEqual(5);
        expect(loadThemeBackups().length).toBe(0);
      },
      { runs: 100, seed: 707 },
    );
  });

  // -------------------------------------------------------------------------
  // Bug 5 — Commit 64b64a7 (v0.14.0):
  // Reversed & normal scroll container jump/edge/bottom math
  // -------------------------------------------------------------------------
  it('[64b64a7] jumpScrollTop, edgeScrollTop & isAtBottom are bounded, exact, symmetric, and -0 free', () => {
    forAll(
      arb.record({
        clientHeight: arb.int(100, 1200),
        extraHeight: arb.int(0, 6000),
        scrollFrac: arb.float(0, 1),
        containerTop: arb.int(0, 200),
        targetDelta: arb.int(-3000, 3000),
        offset: arb.int(0, 150),
        reversed: arb.bool(),
      }),
      ({ clientHeight, extraHeight, scrollFrac, containerTop, targetDelta, offset, reversed }) => {
        const scrollHeight = clientHeight + extraHeight;
        const max = extraHeight;
        const scrollTop = reversed ? -Math.round(scrollFrac * max) : Math.round(scrollFrac * max);
        const targetTop = containerTop + targetDelta;

        const next = jumpScrollTop({ scrollTop, scrollHeight, clientHeight, containerTop, targetTop, offset, reversed });
        const lo = reversed ? -max : 0;
        const hi = reversed ? 0 : max;
        expect(next).toBeGreaterThanOrEqual(lo);
        expect(next).toBeLessThanOrEqual(hi);

        const desired = scrollTop + (targetTop - containerTop) - offset;
        if (desired >= lo && desired <= hi) {
          // Exact visual alignment when unclamped.
          expect(next).toBeCloseTo(desired, 6);
        }

        const topEdge = edgeScrollTop(reversed, false, max);
        const botEdge = edgeScrollTop(reversed, true, max);
        expect(Object.is(topEdge, -0)).toBe(false);
        expect(Object.is(botEdge, -0)).toBe(false);
        expect(topEdge).toBeGreaterThanOrEqual(lo);
        expect(topEdge).toBeLessThanOrEqual(hi);
        expect(botEdge).toBeGreaterThanOrEqual(lo);
        expect(botEdge).toBeLessThanOrEqual(hi);

        if (max === 0) {
          expect(isAtBottom(0, 0, reversed)).toBe(false);
        } else {
          expect(isAtBottom(botEdge, max, reversed)).toBe(true);
          if (max > 10) expect(isAtBottom(topEdge, max, reversed)).toBe(false);
        }
      },
      { runs: 500, seed: 808 },
    );
  });

  // -------------------------------------------------------------------------
  // Bug 6 — Commit 76d8a77 (v0.14.0):
  // Cross-tone WCAG AA readability & live html.className wipe self-healing
  // -------------------------------------------------------------------------
  it('[76d8a77] computeReadableFg guarantees WCAG 2.1 AA >= 4.5:1 across all RGB, alpha & page tones', () => {
    forAll(
      arb.record({
        fillRgb: arb.rgb(),
        bgRgb: arb.rgb(),
        alpha: arb.float(0, 1),
        pageDark: arb.bool(),
      }),
      ({ fillRgb, bgRgb, alpha, pageDark }) => {
        const fg = computeReadableFg(fillRgb, alpha, bgRgb, pageDark);
        const eff = mixRgb(bgRgb, fillRgb, alpha);
        const actualInk = fg ? hexToRgb(fg) : (pageDark ? [243, 244, 246] as const : [17, 24, 39] as const);
        const cr = wcagContrast(eff, actualInk);
        expect(cr).toBeGreaterThanOrEqual(4.5);
      },
      { runs: 2000, seed: 909 },
    );
  });

  it('[76d8a77] restores all mcb-* classes when host overwrites documentElement.className', async () => {
    const cfg: MuseConfig = { ...DEFAULTS, bgMode: 'color', bgColor: '#faf9f5', bubbles: true, polish: true, phycat: true };
    activeRuntime = bootRuntime({ config: cfg });
    expect(document.documentElement.classList.contains('mcb-bg-on')).toBe(true);

    // Host brutally resets className (as Next.js ThemeProvider does on dark/light toggle).
    document.documentElement.className = 'dark';
    await Promise.resolve();
    await Promise.resolve();

    expect(document.documentElement.classList.contains('mcb-dark')).toBe(true);
    expect(document.documentElement.classList.contains('mcb-bg-on')).toBe(true);
    expect(document.documentElement.classList.contains('mcb-bubbles')).toBe(true);
    expect(document.documentElement.classList.contains('mcb-polish')).toBe(true);
    expect(document.documentElement.classList.contains('mcb-phycat')).toBe(true);
  });

  // -------------------------------------------------------------------------
  // Bug 7 — Commit 1853ac9 (v0.14.0):
  // Dual-mode theme idempotence, orthogonal materials, and overlay occlusion guards
  // -------------------------------------------------------------------------
  it('[1853ac9] dual-mode switching is strictly idempotent and preserves user-chosen orthogonal materials', () => {
    const nonDefaultThemes = BUILT_IN_THEMES.filter((t) => t.id !== 'default');
    const materialIds = SURFACE_MATERIALS.map((m) => m.id);

    forAll(
      arb.record({
        themeIdx: arb.int(0, nonDefaultThemes.length - 1),
        startTone: arb.constantFrom<ThemeTone>('light', 'dark'),
        overrideMat: arb.constantFrom<MaterialId | null>(null, ...materialIds),
      }),
      ({ themeIdx, startTone, overrideMat }) => {
        const theme = nonDefaultThemes[themeIdx];
        const otherTone: ThemeTone = startTone === 'dark' ? 'light' : 'dark';
        const cfg: MuseConfig = { ...DEFAULTS };

        applyBuiltInTheme(cfg, theme, startTone, false);
        const baseSnap = themePatch(cfg);

        if (overrideMat) applyMaterialOverlay(cfg, overrideMat);
        const withMatSnap = themePatch(cfg);

        // Toggle tone A -> B -> A with preserveMaterial = true
        applyBuiltInTheme(cfg, theme, otherTone, true);
        if (overrideMat && overrideMat !== theme[startTone].msgPreset) {
          expect(cfg.msgPreset).toBe(overrideMat);
        }
        applyBuiltInTheme(cfg, theme, startTone, true);

        if (!overrideMat) {
          expect(sameThemePatch(themePatch(cfg), baseSnap)).toBe(true);
        } else {
          expect(cfg.msgPreset).toBe(withMatSnap.msgPreset);
          expect(cfg.bgMode).toBe(baseSnap.bgMode);
          expect(cfg.bgColor).toBe(baseSnap.bgColor);
          expect(cfg.bgPreset).toBe(baseSnap.bgPreset);
        }
      },
      { runs: 200, seed: 1010 },
    );
  });

  it('[1853ac9] findBlockingOverlay obeys own-exclusion, 60% threshold, max-area, and zero-viewport guard', () => {
    forAll(
      arb.record({
        vw: arb.constantFrom(0, 1280),
        vh: arb.constantFrom(0, 800),
        covA: arb.float(0.1, 1.0),
        covB: arb.float(0.1, 1.0),
        aHidden: arb.bool(),
        ownOnly: arb.bool(),
      }),
      ({ vw, vh, covA, covB, aHidden, ownOnly }) => {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: vw });
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: vh });
        document.body.innerHTML = '';

        const makeDlg = (id: string, cov: number, hidden: boolean, insideOwn: boolean) => {
          const el = document.createElement('div');
          el.id = id;
          el.setAttribute('role', 'dialog');
          el.style.position = 'fixed';
          if (hidden) el.style.display = 'none';
          const w = Math.sqrt(cov) * Math.max(vw, 100);
          const h = Math.sqrt(cov) * Math.max(vh, 100);
          mockRect(el, rect(0, 0, w, h));
          if (insideOwn) {
            const root = document.createElement('div');
            root.id = 'mcb-root';
            root.appendChild(el);
            document.body.appendChild(root);
          } else {
            document.body.appendChild(el);
          }
          return el;
        };

        const a = makeDlg('dlg-a', covA, aHidden, ownOnly);
        const b = makeDlg('dlg-b', covB, false, ownOnly);
        const found = findBlockingOverlay();

        if (vw === 0 || vh === 0 || ownOnly) {
          expect(found).toBeNull();
          expect(isBlockingOverlayOpen()).toBe(false);
          return;
        }
        const areaA = aHidden ? 0 : Math.min(Math.sqrt(covA) * vw, vw) * Math.min(Math.sqrt(covA) * vh, vh);
        const areaB = Math.min(Math.sqrt(covB) * vw, vw) * Math.min(Math.sqrt(covB) * vh, vh);
        const thresh = vw * vh * 0.6;
        const okA = areaA >= thresh;
        const okB = areaB >= thresh;
        if (!okA && !okB) expect(found).toBeNull();
        else if (okA && (!okB || areaA >= areaB)) expect(found).toBe(a);
        else expect(found).toBe(b);
      },
      { runs: 150, seed: 1111 },
    );
  });

  // -------------------------------------------------------------------------
  // Bug 8 — Commit 6f473e7 & Zero-Latency Conversation Switch:
  // Disjointness of action bars & surfaces, antichain surfaces, 0ms frame-0 & SPA switch
  // -------------------------------------------------------------------------
  it('[6f473e7] action bars and message surfaces are strictly disjoint antichains and clean up when bubbles=false', () => {
    forAll(
      arb.record({
        role: arb.constantFrom<'user' | 'assistant'>('user', 'assistant'),
        msgLen: arb.int(12, 80),
        nestedCard: arb.bool(),
        hasHoverActions: arb.bool(),
      }),
      ({ role, msgLen, nestedCard, hasHoverActions }) => {
        const cfg: MuseConfig = { ...DEFAULTS, bubbles: true };
        const engine = new DomEngine(() => cfg);
        const scroll = document.createElement('div');
        scroll.id = 'hatch-chat-scroll';
        const row = document.createElement('div');
        row.dataset.messageItem = '1';
        row.dataset.messageRole = role;
        row.style.opacity = '1';
        const outer = document.createElement('div');
        outer.style.cssText = 'border-radius:14px;background-color:#ffffff;opacity:1';
        const inner = document.createElement('div');
        if (nestedCard) inner.style.cssText = 'border-radius:12px;background-color:#f8f9fa;opacity:1';
        const p = document.createElement('p');
        p.textContent = 'x'.repeat(msgLen);
        inner.appendChild(p);
        outer.appendChild(inner);
        row.appendChild(outer);

        let actions: HTMLElement | null = null;
        if (hasHoverActions) {
          actions = document.createElement('div');
          actions.style.display = 'none';
          actions.innerHTML = '<button aria-label="回复">↩</button><button aria-label="更多">…</button>';
          row.appendChild(actions);
        }
        scroll.appendChild(row);
        document.body.replaceChildren(scroll);

        mockRect(row, rect(0, 0, 700, 120));
        mockRect(outer, rect(0, 0, 480, 90));
        mockRect(inner, rect(10, 10, 460, 70));
        if (actions) mockRect(actions, rect(0, 92, 80, 28));

        engine.markActionBars([row]);
        engine.markMessageSurfaces([row]);

        const surfaces = [...row.querySelectorAll('[data-mcb-msg-surface]')];
        const actNodes = [...row.querySelectorAll('[data-mcb-actions]')];

        // Disjointness: no surface is an action bar, inside one, or contains one.
        for (const s of surfaces) {
          expect(s.hasAttribute('data-mcb-actions')).toBe(false);
          expect(s.closest('[data-mcb-actions]')).toBeNull();
          expect(s.querySelector('[data-mcb-actions]')).toBeNull();
        }
        // Antichain: no surface contains another surface.
        for (const a of surfaces) {
          for (const b of surfaces) if (a !== b) expect(a.contains(b)).toBe(false);
        }
        // Action bars never wrap message content.
        for (const a of actNodes) expect(a.querySelector('p')).toBeNull();

        // Disabling bubbles removes 100% of markers.
        cfg.bubbles = false;
        engine.markActionBars();
        engine.markMessageSurfaces();
        expect(row.querySelector('[data-mcb-msg-surface], [data-mcb-actions]')).toBeNull();
        engine.dispose();
      },
      { runs: 80, seed: 1212 },
    );
  });

  it('[zero-latency] applies custom styles at 0ms on cold start and synchronously on SPA conversation switch without timers', async () => {
    const cfg: MuseConfig = {
      ...DEFAULTS,
      bgMode: 'color', bgColor: '#1c1916', bgScope: 'global',
      bubbles: true, phycat: true, phycatCallout: true, phycatMark: true,
      msgPreset: 'paper', msgAiMode: 'color', msgAiColor: '#26221d', msgAiOpacity: 88,
    };
    saveConfig(cfg);

    // 1. Cold boot sets CSS, classes, and CSS vars synchronously at 0ms (no timers!).
    activeRuntime = bootRuntime({ config: cfg });
    expect(document.getElementById('mcb-style')).not.toBeNull();
    expect(document.documentElement.classList.contains('mcb-bg-on')).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--mcb-bg-paint')).toBe('#1c1916');
    expect(document.documentElement.style.getPropertyValue('--mcb-ai-bg')).toContain('38, 34, 29');

    // Mount conversation 1
    const pane = document.createElement('div');
    pane.setAttribute('data-hatch-chat-content', 'true');
    const scroll = document.createElement('div');
    scroll.id = 'hatch-chat-scroll';
    scroll.setAttribute('role', 'log');
    pane.appendChild(scroll);
    document.body.appendChild(pane);
    mockRect(pane, rect(260, 0, 1020, 800));
    mockRect(scroll, rect(260, 0, 1020, 800));
    activeRuntime.refreshNow();
    expect(scroll.dataset.mcbBgClear).toBe('1');

    // 2. SPA conversation switch via history.pushState + replacing messages (0 timers advanced!)
    history.pushState({}, '', '/c/conv-zero-flash');
    const newRow = document.createElement('div');
    newRow.dataset.messageItem = '1';
    newRow.dataset.messageRole = 'assistant';
    newRow.style.opacity = '1';
    const bubble = document.createElement('div');
    bubble.style.cssText = 'border-radius:14px;background-color:#ffffff;opacity:1';
    bubble.innerHTML = '<p>Hello ==instant==</p><blockquote><p>[!tip] Zero Flash\nBody</p></blockquote>';
    newRow.appendChild(bubble);
    mockRect(newRow, rect(280, 20, 720, 120));
    mockRect(bubble, rect(280, 20, 480, 100));
    scroll.replaceChildren(newRow);

    // Wait ONLY for the MutationObserver microtask (0ms, zero setTimeout/rAF needed!).
    await Promise.resolve();
    await Promise.resolve();

    expect(scroll.dataset.mcbBgClear).toBe('1'); // never wiped/flickered!
    expect(bubble.dataset.mcbMsgSurface).toBe('assistant');
    expect(bubble.querySelector('mark.mcb-phycat-mark')?.textContent).toBe('instant');
    expect(bubble.querySelector('blockquote.mcb-callout')?.getAttribute('data-mcb-callout')).toBe('tip');

    // 3. Also verify themeTone fallback bug fix directly
    expect(themeTone({ bgMode: 'image' }, 'dark')).toBe('dark');
    expect(themeTone({ bgMode: 'image' }, 'light')).toBe('light');

    // 4. Verify sanitizer rejects non-number coercions on hostile JSON
    const { patch } = sanitizeConfigPatch({ width: null, bgBlur: '', fontSize: true, msgAiOpacity: [], bgMode: 'hacked' }, ALL_CONFIG_KEYS);
    expect(patch).toEqual({});
  });
});
