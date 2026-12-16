// @vitest-environment happy-dom
/**
 * Every historical bug fix in Muse Enhance git history turned into executable property-based tests.
 * Covers commits: 4d9a845 (v0.11.1), 6b4112a (v0.13.4), 24c4009/fc0dade (v0.13.5),
 * 116d47a / 64b64a7 / 76d8a77 / 1853ac9 / 6f473e7 (v0.14.0), and zero-latency conversation switching.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALL_CONFIG_KEYS,
  DEFAULTS,
  normalizeEntryMode,
  sanitizeConfigPatch,
  TIMELINE_RANGES,
} from '../src/config/defaults';
import { CALLOUT_ALIAS, CALLOUT_META, FONT_PRESETS, MONO_PRESETS, PHYCAT_THEMES } from '../src/config/presets';
import {
  addCustomTheme,
  applyBuiltInTheme,
  applyMaterialOverlay,
  BUILT_IN_THEMES,
  clearStaleActiveTheme,
  loadCustomThemes,
  loadThemeBackups,
  popThemeBackup,
  pushThemeBackup,
  resolveCustomThemePatch,
  resolveEffectiveTone,
  resolveThemePatch,
  sameThemePatch,
  SURFACE_MATERIALS,
  syncActiveThemeForTone,
  THEME_KEYS,
  themePatch,
  themeTone,
  type MaterialId,
  type ThemeTone,
} from '../src/config/theme-bundles';
import { afterExit, mountStyle, setVars, shouldSuppressScrollAnchor } from '../src/core/dom';
import { findBlockingOverlay, isBlockingOverlayOpen } from '../src/core/overlay';
import { loadConfig, saveConfig } from '../src/core/storage';
import { hexToRgb, mixRgb, wcagContrast } from '../src/core/utils';
import { codeBlockPlugin } from '../src/features/code-block';
import { CodeBlock } from '../src/features/code-block/block';
import { loadCustomPhycatPalettes, saveCustomPhycatPalettes } from '../src/config/phycat-palettes';
import { classifyTokenColor } from '../src/features/code-block/theme';
import { lineCount, readSource } from '../src/features/code-block/source';
import {
  chatBounds,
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
import { TimelineView } from '../src/features/timeline/view';
import timelineCss from '../src/features/timeline/style.css?inline';
import { bootRuntime, type RuntimeHandle } from '../src/runtime';
import { DomEngine, isVisible } from '../src/runtime/dom-engine';
import { enhancePhycat, findHighlightSpans, HL_EMOJI, revertCallouts, revertHighlights } from '../src/runtime/phycat';
import { computeReadableFg, resolveAccentTokens, resolveMessageStyleTokens } from '../src/runtime/tokens';
import runtimeCss from '../src/runtime/style.css?inline';
import settingsCss from '../src/styles/settings.css?inline';
import { animationName, compareSpec, cssRules, specificity, subjectIds, type CssRule } from './motion-css';
import { codeCss } from '../src/styles';
import type { MuseConfig } from '../src/types/config';
import { EntryTriggerController } from '../src/ui/entry-trigger';
import { mountSettings } from '../src/ui/settings';
import { createThemeBundleControls } from '../src/ui/theme-bundles';
import { NativeSettingsHost } from '../src/ui/native-settings-host';
import { arb, forAll, type Arb } from './pbt';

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
        expect(
          row.querySelector('.mcb-callout-title, mark.mcb-phycat-mark, [data-mcb-callout-src], [data-mcb-mark-delim]'),
        ).toBeNull();
      },
      { runs: 150, seed: 202 },
    );
  });

  it('[phycat] linked Shiki tokens always reflect the current tone; fixed themes ignore it', () => {
    const root = document.documentElement;
    forAll(
      arb.tuple(
        arb.hexColor(),
        arb.hexColor(),
        arb.bool(),
        arb.constantFrom<MuseConfig['codeTheme']>('auto', 'github-light', 'one-dark'),
      ),
      ([light, dark, initial, codeTheme]) => {
        root.classList.toggle('mcb-dark', initial);
        document.body.innerHTML = `<article data-message-item><pre><code><span style="--shiki-light:${light};--shiki-dark:${dark}">x</span></code></pre></article>`;
        const span = document.querySelector('code span')!,
          ctx = { getConfig: () => ({ ...DEFAULTS, codeTheme }), isDark: () => root.classList.contains('mcb-dark') };
        try {
          codeBlockPlugin.init!(ctx);
          for (const tone of [initial, !initial, !initial, initial]) {
            root.classList.toggle('mcb-dark', tone);
            codeBlockPlugin.onAppearance!(ctx);
            const useDark = codeTheme === 'auto' ? tone : codeTheme === 'one-dark';
            expect(span.getAttribute('data-mcb-tok')).toBe(classifyTokenColor(useDark ? dark : light));
          }
        } finally {
          codeBlockPlugin.dispose!();
        }
        expect(span.hasAttribute('data-mcb-tok')).toBe(false);
      },
      { runs: 32, seed: 191 },
    );
  });

  it('[phycat] over-capacity palette writes never drop existing records', () => {
    forAll(
      arb.tuple(arb.int(1, 20), arb.int(1, 20)),
      ([local, incoming]) => {
        const rows = Array.from({ length: local + incoming }, (_, i) => ({
          id: `p${i}`,
          label: `P${i}`,
          createdAt: '2026-12-14',
          light: { h1: '#abc' },
        }));
        expect(saveCustomPhycatPalettes(rows.slice(0, local))).toBe(true);
        expect(saveCustomPhycatPalettes(rows)).toBe(rows.length <= 20);
        expect(loadCustomPhycatPalettes()).toEqual(rows.length <= 20 ? rows : rows.slice(0, local));
      },
      { runs: 36, seed: 18203 },
    );
  });

  it('[phycat] six colored markers are bounded and lossless, including inline formatting', () => {
    forAll(
      arb.record({
        color: arb.constantFrom(...(Object.keys(HL_EMOJI) as (keyof typeof HL_EMOJI)[])),
        body: arb.string({ minLength: 1, maxLength: 24, chars: '中ab012' }),
      }),
      ({ color, body }) => {
        const emoji = HL_EMOJI[color],
          token = `==${emoji}${body}==`;
        expect(findHighlightSpans(token)).toEqual([{ start: 0, end: token.length, content: emoji + body, color }]);
        for (const invalid of [
          `=${token}`,
          `${token}=`,
          `==${emoji}==`,
          `==${emoji} ${body}==`,
          `==${emoji}${body} ==`,
          `==${emoji}a\n${body}==`,
          `==${emoji}a\r${body}==`,
          `==${emoji}a===${body}==`,
        ]) {
          expect(findHighlightSpans(invalid)).toEqual([]);
        }
        const row = document.createElement('div');
        row.innerHTML =
          `<p>${token} ==普通== ==${emoji}<strong>${body}</strong>== ${emoji}==<i>${body}</i>==</p>` +
          `<pre>${token}</pre><code>${token}</code><span class="katex">${token}</span><kbd>${token}</kbd>`;
        const original = row.innerHTML;
        enhancePhycat(DEFAULTS, [row]);
        const once = row.innerHTML;
        expect(row.querySelectorAll('mark')).toHaveLength(2);
        expect(row.querySelector('mark')!.textContent).toBe(body);
        expect(row.querySelectorAll(`[data-mcb-hl="${color}"]`)).toHaveLength(2);
        expect(row.querySelector('i')!.hasAttribute('data-mcb-hl')).toBe(false);
        enhancePhycat(DEFAULTS, [row]);
        expect(row.innerHTML).toBe(once);
        revertHighlights(row);
        expect(row.innerHTML).toBe(original);
      },
      { runs: 72, seed: 194388 },
    );
  });

  // -------------------------------------------------------------------------
  // Bug 2 — Commit 6b4112a (v0.13.4):
  // entryMode migration, CodeBlock duplication/disposal & NativeSettingsHost false-positives
  // -------------------------------------------------------------------------
  it('[6b4112a] normalizeEntryMode maps legacy values and always returns a valid EntryMode', () => {
    forAll(
      arb.jsonValue(2),
      (raw) => {
        const mode = normalizeEntryMode(raw);
        expect(['native', 'topbar', 'floating']).toContain(mode);
        if (raw === 'rail') expect(mode).toBe('native');
        if (raw === 'both') expect(mode).toBe('topbar');
        if (raw === 'native' || raw === 'topbar' || raw === 'floating') expect(mode).toBe(raw);
      },
      { runs: 300, seed: 303 },
    );
  });

  it('[6b4112a] CodeBlock preserves native buttons, never duplicates bars, and disposes losslessly', () => {
    forAll(
      arb.record({
        lines: arb.array(arb.string({ minLength: 0, maxLength: 18, chars: 'abc123 ();' }), {
          minLength: 1,
          maxLength: 15,
        }),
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

        const cfg = {
          codeBlocks: true,
          codeMacDots: true,
          codeLineNumbers: lineNumbers,
          codeWrap: wrap,
          codeFoldAfter: foldAfter,
        };
        const block = new CodeBlock(pre, cfg);
        block.update(cfg);
        block.update(cfg); // idempotent update

        expect(msg.querySelectorAll('.mcb-code-bar').length).toBe(1);
        const joined = lines.join('\n');
        const expectedLines = !joined ? 0 : joined.endsWith('\n') ? lines.length - 1 : lines.length;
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
        dlg.innerHTML =
          '<div style="display:flex"><div id="side"><button>通用</button><button>浏览器</button><button>法律信息</button></div><div id="content"><p>Body</p></div></div>';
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
          timeline: true,
          timelinePosition: pos,
          timelineTrigger: 'hover' as const,
          timelineOffset: offset,
          timelineWidth: width,
          timelineCompact: false,
          timelineDock: DEFAULTS.timelineDock,
          timelineStyle: DEFAULTS.timelineStyle,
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
    // themeOriginId is bookkeeping of the theme engine like activeThemeId (which preset the look derives from).
    const nonThemeKeys = ALL_CONFIG_KEYS.filter(
      (k) => !(THEME_KEYS as readonly string[]).includes(k) && k !== 'activeThemeId' && k !== 'themeOriginId',
    );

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

        const next = jumpScrollTop({
          scrollTop,
          scrollHeight,
          clientHeight,
          containerTop,
          targetTop,
          offset,
          reversed,
        });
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
        const actualInk = fg ? hexToRgb(fg) : pageDark ? ([243, 244, 246] as const) : ([17, 24, 39] as const);
        const cr = wcagContrast(eff, actualInk);
        expect(cr).toBeGreaterThanOrEqual(4.5);
      },
      { runs: 2000, seed: 909 },
    );
  });

  it('[76d8a77] restores all mcb-* classes when host overwrites documentElement.className', async () => {
    const cfg: MuseConfig = {
      ...DEFAULTS,
      bgMode: 'color',
      bgColor: '#faf9f5',
      bubbles: true,
      polish: true,
      phycat: true,
    };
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
      bgMode: 'color',
      bgColor: '#1c1916',
      bgScope: 'global',
      bubbles: true,
      phycat: true,
      phycatCallout: true,
      phycatMark: true,
      msgPreset: 'paper',
      msgAiMode: 'color',
      msgAiColor: '#26221d',
      msgAiOpacity: 88,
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
    const { patch } = sanitizeConfigPatch(
      { width: null, bgBlur: '', fontSize: true, msgAiOpacity: [], bgMode: 'hacked' },
      ALL_CONFIG_KEYS,
    );
    expect(patch).toEqual({});
  });

  // -------------------------------------------------------------------------
  // Bug 9 — Mobile drawer / narrow Timeline (2026-12):
  // squeezed rails become a 44px handle docked mid-screen on an edge; overlapping sidebars cannot invert bounds.
  // -------------------------------------------------------------------------
  it('[mobile-drawer] uses drawer rules instead of stale panel geometry and keeps the docked handle inside the phone', () => {
    expect(usesDrawer(false, DRAWER_BREAKPOINT)).toBe(true);
    expect(usesDrawer(false, DRAWER_BREAKPOINT + 1)).toBe(false);
    expect(usesDrawer(true, 4096)).toBe(true);
    const full = { lo: 0, hi: 390 },
      tall = { lo: 0, hi: 844 };
    expect(mobileDock(0, 844, full, tall, 'right', 0.5)).toBeNull();
    expect(mobileDock(390, 0, full, tall, 'right', 0.5)).toBeNull();
    expect(mobileDock(390, 60, full, { lo: 0, hi: 50 }, 'right', 0.5)).toBeNull();
    expect(mobileDock(390, 844, { lo: 0, hi: 20 }, tall, 'right', 0.5)).toBeNull();

    // Counterexample (v0.19.2 and earlier): the handle was pinned to the bottom-right corner on the composer line,
    // covering the end of the last text lines; it now rests at the exact screen middle on the configured edge.
    const dock = mobileDock(390, 844, full, { lo: 0, hi: 692 }, 'right', 0.5)!;
    expect(dock).toEqual({ left: 390 - TOUCH_INSET - TOUCH_TARGET, top: 400, size: TOUCH_TARGET });

    // happy-dom has no layout: assert the shipped sheet rules instead of inventing measurements.
    expect(timelineCss).toContain('max-height: 62dvh');
    expect(timelineCss).toMatch(
      /#mcb-timeline\[data-drawer="true"\]\[data-open="true"\][^{]*\{[^}]*left: 0; right: 0; top: auto; bottom: var\(--mcb-vv-bottom, 0px\); width: 100%/,
    );
    expect(timelineCss).toMatch(/#mcb-timeline\[data-drawer="true"\] #mcb-list-pin \{ display: none; \}/);
    expect(timelineCss).toMatch(/#mcb-timeline\[data-drawer="true"\] #mcb-list-close \{ display: inline-flex; \}/);
    expect(timelineCss).toContain('min-height: 44px');
    expect(timelineCss).toContain('env(safe-area-inset-bottom');

    forAll(
      arb.record({
        vw: arb.int(0, 1600),
        vh: arb.int(0, 1200),
        bar: arb.int(-200, 1600),
        composer: arb.int(-200, 1600),
        peek: arb.int(-200, 1800),
        peekRight: arb.bool(),
        side: arb.constantFrom<'left' | 'right'>('left', 'right'),
        share: arb.int(0, 100),
      }),
      ({ vw, vh, bar, composer, peek, peekRight, side, share }) => {
        // The band runs from the top bar down to 8px above the composer. A right-hand Peek drawer caps the usable
        // width at its left edge; a bottom Peek sheet caps the room at its top.
        const c = composer > 0 ? composer : null,
          p = peek >= 0 ? peek : null;
        const band = { lo: bar, hi: c != null ? c - 8 : vh };
        const span = !peekRight && p != null && p < vw ? { lo: 0, hi: p } : { lo: 0, hi: vw };
        const room = peekRight && p != null ? { lo: bar, hi: p } : band;
        const d = mobileDock(vw, vh, span, band, side, share / 100, room);
        if (!d) {
          const lo = Math.max(band.lo, room.lo, SAFE_EDGE),
            hi = Math.min(band.hi, room.hi, vh - SAFE_EDGE);
          const left = side === 'left' ? TOUCH_INSET : Math.floor(vw) - TOUCH_INSET - TOUCH_TARGET;
          // Null exactly for an empty viewport, no horizontal room, or a room too short for the handle.
          expect(vw <= 0 || vh <= 0 || left < span.lo || left + TOUCH_TARGET > span.hi || hi - lo < TOUCH_TARGET).toBe(
            true,
          );
          return;
        }
        expect(d.size).toBe(TOUCH_TARGET);
        expect(d.top).toBeGreaterThanOrEqual(SAFE_EDGE);
        expect(d.top + d.size).toBeLessThanOrEqual(vh - SAFE_EDGE);
        // Never on the composer line and never under the Peek sheet.
        expect(d.top + d.size).toBeLessThanOrEqual(room.hi);
        if (side === 'right') expect(d.left + d.size).toBe(span.hi - TOUCH_INSET);
        else expect(d.left).toBe(TOUCH_INSET);
        expect(d.left).toBeGreaterThanOrEqual(span.lo);
        expect(d.left + d.size).toBeLessThanOrEqual(span.hi);
      },
      { runs: 300, seed: 1717 },
    );

    forAll(
      arb.record({
        vw: arb.constantFrom(360, 390, 430),
        left: arb.int(0, 96),
        width: arb.int(160, 420),
        position: arb.constantFrom<'left' | 'right'>('left', 'right'),
        offset: arb.int(4, 32),
      }),
      ({ vw, left, width, position, offset }) => {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: vw });
        const box = { left, right: Math.min(vw, left + width), top: 0, bottom: 600 };
        const layout = timelineLayout(box, { ...DEFAULTS, timelinePosition: position, timelineOffset: offset }, vw);
        expect(layout).not.toBeNull();
        // Never infer a phone drawer from panelSide: the drawer's real contract is the dock.
        expect(usesDrawer(!!layout!.small, vw)).toBe(true);
        const vh = vw === 360 ? 780 : vw === 390 ? 844 : 932;
        const d = mobileDock(vw, vh, { lo: 0, hi: vw }, { lo: 0, hi: vh }, position, DEFAULTS.timelineDock / 100)!;
        expect(d.left).toBeGreaterThanOrEqual(TOUCH_INSET);
        expect(d.left + d.size).toBeLessThanOrEqual(vw - TOUCH_INSET);
        expect(d.top).toBeGreaterThanOrEqual(SAFE_EDGE);
      },
      { runs: 150, seed: 1718 },
    );

    // A small desktop chat above the 640px breakpoint must also use the sheet.
    const small = timelineLayout({ left: 72, right: 372, top: 0, bottom: 678 }, DEFAULTS, 1280)!;
    expect(small.small).toBe(true);
    expect(usesDrawer(!!small.small, 1280)).toBe(true);
    const wide = timelineLayout({ left: 72, right: 972, top: 0, bottom: 678 }, DEFAULTS, 1280)!;
    expect(wide.small).toBe(false);
    expect(usesDrawer(!!wide.small, 1280)).toBe(false);
  });

  it('[mobile-drawer] overlapping sidebars that overflow the viewport always yield ordered bounds', () => {
    // Old counterexample: left 0..900, right 500..1500 => right < left before the clamp.
    const scroll = document.createElement('div');
    const leftSide = document.createElement('aside');
    const rightSide = document.createElement('aside');
    document.body.replaceChildren(leftSide, scroll, rightSide);
    mockRect(scroll, rect(0, 0, 1000, 700));
    mockRect(leftSide, rect(0, 0, 900, 700));
    mockRect(rightSide, rect(500, 0, 1000, 700));
    expect(chatBounds(scroll, null, [leftSide, rightSide])).toEqual({ left: 900, right: 900, top: 0, bottom: 700 });

    forAll(
      arb.record({
        vw: arb.int(320, 1400),
        vh: arb.int(600, 1000),
        leftStart: arb.int(-300, 700),
        leftWidth: arb.int(40, 1600),
        rightStart: arb.int(-100, 1800),
        rightWidth: arb.int(40, 1600),
      }),
      ({ vw, vh, leftStart, leftWidth, rightStart, rightWidth }) => {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: vw });
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: vh });
        document.body.replaceChildren(leftSide, scroll, rightSide);
        mockRect(scroll, rect(0, 0, vw, vh));
        mockRect(leftSide, rect(leftStart, 0, leftWidth, vh));
        mockRect(rightSide, rect(rightStart, 0, rightWidth, vh));
        const b = chatBounds(scroll, null, [leftSide, rightSide]);
        expect(b.left).toBeGreaterThanOrEqual(0);
        expect(b.right).toBeGreaterThanOrEqual(b.left);
        expect(b.right).toBeLessThanOrEqual(vw);
        expect(b.top).toBeGreaterThanOrEqual(0);
        expect(b.bottom).toBeGreaterThanOrEqual(b.top);
        expect(b.bottom).toBeLessThanOrEqual(vh);
      },
      { runs: 250, seed: 1719 },
    );
  });

  // -------------------------------------------------------------------------
  // Bug 10 — Mobile blocking overlay (2026-12):
  // 60% is inclusive, zero viewports and own/hidden nodes never block.
  // -------------------------------------------------------------------------
  it('[mobile-overlay] applies the 60% threshold at phone sizes and ignores own/hidden/fullscreen decoys', () => {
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
      { runs: 250, seed: 1818 },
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
      { runs: 120, seed: 1819 },
    );

    // Minimal explicit counterexamples: our own dialog and a hidden full-bleed dialog.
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
    }

    // Fullscreen wins even when its rect is tiny; our own fullscreen node must not hide the UI.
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
  // Bug 11 — Touch I10 (2026-12):
  // empty opacity stays visible; coarse hover bars remain reachable at .72.
  // -------------------------------------------------------------------------
  it('[mobile-touch] treats empty opacity as visible and keeps hover-only action bars reachable', () => {
    const el = document.createElement('div');
    document.body.replaceChildren(el);
    mockRect(el, rect(0, 0, 120, 40));
    el.style.opacity = '';
    expect(getComputedStyle(el).opacity).toBe('');
    expect(isVisible(el)).toBe(true);
    el.style.opacity = '0.0';
    expect(isVisible(el)).toBe(false);
    el.style.opacity = '0.72';
    expect(isVisible(el)).toBe(true);

    activeRuntime = bootRuntime({ config: { ...DEFAULTS } });
    const css = document.getElementById('mcb-style')?.textContent || '';
    expect(css).toMatch(
      /@media \(hover: none\), \(pointer: coarse\)[\s\S]*\[data-mcb-actions-mode="hover"\][^{]*\{[^}]*opacity:\s*\.72[^}]*pointer-events:\s*auto/,
    );
    expect(css).toMatch(/\[data-mcb-actions\] :is\(button,a\) \{[^}]*touch-action:\s*manipulation/);

    forAll(
      arb.record({
        opacity: arb.constantFrom('', '0', '0.0', '00', ' 0 ', '0.5', '1', 'abc', '1e-3'),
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
      { runs: 200, seed: 1919 },
    );
  });

  // -------------------------------------------------------------------------
  // Bug 12 — Narrow column & background (2026-12):
  // <=640px must not reserve the timeline rail; background scopes stay exact.
  // -------------------------------------------------------------------------
  it('[mobile-column] releases the real column width at 640px and keeps background tokens exact', () => {
    const cfg: MuseConfig = { ...DEFAULTS };
    const engine = new DomEngine(() => cfg);
    const scroll = document.createElement('div');
    document.body.replaceChildren(scroll);

    const probe = (vw: number, width: number): string => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: vw });
      Object.defineProperty(scroll, 'clientWidth', { configurable: true, value: width });
      mockRect(scroll, rect(0, 0, width, 700));
      engine.updateAvailableWidth(scroll);
      return document.documentElement.style.getPropertyValue('--mcb-available');
    };
    expect(probe(640, 360)).toBe('max(0px, 360px)');
    expect(probe(641, 360)).toBe('max(0px, calc(360px - var(--mcb-timeline-reserve, 36px)))');

    cfg.bgScope = 'global';
    engine.updateBgBounds(scroll, { left: 12, top: 0, width: 360, height: 700, right: 372, bottom: 700 });
    expect(document.documentElement.style.getPropertyValue('--mcb-bg-left')).toBe('0px');
    expect(document.documentElement.style.getPropertyValue('--mcb-bg-width')).toBe('100vw');

    cfg.bgScope = 'chat';
    engine.updateBgBounds(scroll, { left: -12, top: 0, width: 360, height: 700, right: 348, bottom: 700 });
    expect(document.documentElement.style.getPropertyValue('--mcb-bg-left')).toBe('0px');
    expect(document.documentElement.style.getPropertyValue('--mcb-bg-width')).toBe('360px');
    engine.dispose();
  });

  it('[keyboard] visual bottom gap and dock use the same coordinate space', () => {
    const original = Object.getOwnPropertyDescriptor(window, 'visualViewport');
    const vv = Object.assign(new EventTarget(), { height: 500, offsetTop: 0 });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
    try {
      activeRuntime = bootRuntime({ config: { ...DEFAULTS } });
      const probe = (height: number, offset: number) => {
        vv.offsetTop = offset;
        vv.height = height;
        vv.dispatchEvent(new Event('resize'));
        const style = document.documentElement.style;
        const gap = parseFloat(style.getPropertyValue('--mcb-vv-bottom'));
        expect(gap).toBe(844 - height - offset);
        expect(parseFloat(style.getPropertyValue('--mcb-vv-height'))).toBe(height);
        // The dock works in the same visual-viewport coordinates as the gap: the composer is at 700 - offset and the
        // room ends 8px above it, so the handle always clears both the keyboard and the composer.
        const composer = 700 - offset,
          room = { lo: 0, hi: Math.min(composer - 8, height) };
        const dock = mobileDock(390, height, { lo: 0, hi: 390 }, { lo: 0, hi: composer - 8 }, 'right', 0.5, room)!;
        expect(dock).not.toBeNull();
        expect(dock.top).toBeGreaterThanOrEqual(SAFE_EDGE);
        expect(dock.top + dock.size).toBeLessThanOrEqual(room.hi);
        // Mid-screen is half of the visible travel, which always fits above the composer for these heights.
        expect(dock.top).toBe(Math.round(SAFE_EDGE + (height - 2 * SAFE_EDGE - TOUCH_TARGET) / 2));
      };
      probe(500, 0);
      forAll(arb.tuple(arb.int(250, 700), arb.int(0, 144)), ([h, top]) => probe(h, top), { runs: 50 });
    } finally {
      if (original) Object.defineProperty(window, 'visualViewport', original);
      else Reflect.deleteProperty(window, 'visualViewport');
    }
  });

  it('[mobile-shell] fixed application roots never count as lightboxes, actual dialogs still block', () => {
    const probe = (tag: string, width: number, height: number) => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
      document.body.innerHTML = `<${tag}></${tag.split(' ')[0]}>`;
      const shell = document.body.firstElementChild as HTMLElement;
      if (tag === 'div') shell.innerHTML = '<div id="hatch-chat-scroll"></div>';
      shell.style.position = 'fixed';
      mockRect(shell, rect(0, 0, width, height));
      expect(findBlockingOverlay()).toBeNull();
      const dialog = document.createElement('div');
      dialog.setAttribute('role', 'dialog');
      mockRect(dialog, rect(0, 0, width, height));
      shell.appendChild(dialog);
      expect(findBlockingOverlay()).toBe(dialog);
      dialog.remove();
      shell.setAttribute('data-radix-portal', '');
      expect(findBlockingOverlay()).toBe(shell);
    };
    for (const tag of ['main', 'div id="__next"', 'section data-hatch-full-page-shell', 'div']) probe(tag, 390, 844);
    forAll(
      arb.tuple(
        arb.constantFrom('main', 'div id="app"', 'div id="root"', 'div'),
        arb.int(320, 1440),
        arb.int(400, 1080),
      ),
      ([tag, width, height]) => probe(tag, width, height),
      { runs: 35 },
    );
  });

  it('[mobile-entry] checks the final inset-adjusted box against peers and the live Timeline dock', () => {
    const probe = (width: number, inset: number, right: number, crowded: boolean) => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
      document.documentElement.style.setProperty('--mcb-safe-top', `${inset}px`);
      document.documentElement.style.setProperty('--mcb-safe-right', `${right}px`);
      document.body.innerHTML =
        '<div id="mcb-root"></div><textarea></textarea><nav id="mcb-timeline" data-drawer="true" data-mcb-gen="1"></nav>';
      const root = document.getElementById('mcb-root')!,
        timeline = document.querySelector('nav')!;
      const boxes = crowded
        ? [rect(width - 42, 10, 32, 32), rect(width - 42, 96, 32, 32), rect(10, 96, 110, 32)]
        : [132, 90, 48].map((dx) => rect(width - dx, inset, 32, 32));
      for (const box of boxes) {
        const peer = document.createElement('button');
        mockRect(peer, box);
        document.body.append(peer);
      }
      mockRect(document.querySelector('textarea')!, rect(0, 700, width, 100));
      const dock = rect(width - 60, 638, 44, 46);
      mockRect(timeline, dock);
      const ctrl = new EntryTriggerController({ root, getMode: () => 'floating', onToggle: () => {} });
      const check = (obstacles: DOMRect[]) => {
        ctrl.update();
        const fab = root.querySelector<HTMLElement>('#mcb-trigger-fallback')!;
        expect(fab.hidden).toBe(false);
        const x = width - parseFloat(fab.style.right) - 32,
          y = parseFloat(fab.style.top);
        expect(y).toBeGreaterThanOrEqual(inset);
        expect(y + 32).toBeLessThanOrEqual(688);
        expect(x + 32).toBeLessThanOrEqual(width - right);
        for (const b of obstacles) expect(x < b.right && x + 32 > b.left && y < b.bottom && y + 32 > b.top).toBe(false);
        return rect(x, y, 44, 44);
      };
      const moved = check([...boxes, dock]);
      mockRect(timeline, moved);
      check([...boxes, moved]);
    };
    probe(390, 0, 0, true);
    probe(390, 47, 0, false);
    forAll(
      arb.tuple(arb.int(320, 640), arb.int(0, 60), arb.int(0, 32), arb.bool()),
      ([width, top, right, crowded]) => probe(width, top, right, crowded),
      { runs: 30 },
    );
  });

  it('[mobile-sheet] modal focus and scroll lock follow visibility, not the Peek preference', () => {
    document.body.innerHTML = '<button id="under">page</button>';
    const opener = document.getElementById('under')!,
      handle = mountSettings('test', { ...DEFAULTS })!;
    const panel = document.getElementById('mcb-settings')!,
      lock = () => document.documentElement.classList.contains('mcb-sheet-lock');
    const probe = (peek: boolean, tab: string, backwards: boolean) => {
      opener.focus();
      handle.open(tab);
      expect(panel.contains(document.activeElement)).toBe(true);
      expect(panel.getAttribute('role')).toBe('dialog');
      expect(panel.getAttribute('aria-modal')).toBe('true');
      expect(lock()).toBe(true);
      handle.setPeek(peek);
      expect(lock()).toBe(!peek);
      expect(panel.hasAttribute('aria-modal')).toBe(!peek);
      opener.focus();
      const key = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: backwards, bubbles: true, cancelable: true });
      opener.dispatchEvent(key);
      expect(key.defaultPrevented).toBe(!peek);
      expect(panel.contains(document.activeElement)).toBe(!peek);
      handle.close();
      expect(lock()).toBe(false);
      expect(document.activeElement === opener).toBe(true);
    };
    probe(false, 'appearance', false);
    forAll(
      arb.tuple(
        arb.bool(),
        arb.constantFrom('appearance', 'bubbles', 'typography', 'markdown', 'layout', 'general'),
        arb.bool(),
      ),
      ([peek, tab, backwards]) => probe(peek, tab, backwards),
      { runs: 10 },
    );
  });

  it('[review] action classification precedes bubble styling and disabled refreshes never repeat global clears', () => {
    const cfg = { ...DEFAULTS },
      engine = new DomEngine(() => cfg);
    document.body.innerHTML =
      '<section id="hatch-chat-scroll"><div data-message-item><div class="bar"><button aria-label="回复">↩</button></div></div></section>';
    const row = document.querySelector<HTMLElement>('[data-message-item]')!,
      bar = row.firstElementChild as HTMLElement;
    const host = document.createElement('style');
    document.head.append(host);
    activeRuntime = bootRuntime({ config: cfg });
    const probe = (hidden: boolean) => {
      cfg.bubbles = false;
      activeRuntime!.applyAppearance();
      expect(bar.hasAttribute('data-mcb-actions')).toBe(false);
      host.textContent = `.bar{display:${hidden ? 'none' : 'flex'};opacity:${hidden ? '0' : '1'};pointer-events:${hidden ? 'none' : 'auto'}}`;
      cfg.bubbles = true;
      activeRuntime!.applyAppearance();
      engine.markActionBars([row]);
      expect(bar.dataset.mcbActionsMode).toBe(hidden ? 'hover' : undefined);
    };
    probe(true);
    forAll(arb.bool(), probe, { runs: 6 });
    cfg.bubbles = false;
    activeRuntime.applyAppearance();
    const query = document.querySelectorAll;
    let clears = 0;
    document.querySelectorAll = ((s: string) => {
      if (s.startsWith('[data-mcb-action')) clears++;
      return query.call(document, s);
    }) as typeof document.querySelectorAll;
    try {
      forAll(arb.bool(), (full) => (full ? activeRuntime!.refreshNow() : activeRuntime!.applyAppearance()), {
        runs: 5,
      });
    } finally {
      document.querySelectorAll = query;
    }
    expect(clears).toBe(0);
  });

  it('[review] mounted diagnostics reflect current runtime settings and scroll reuses floating candidates', () => {
    const cfg = { ...DEFAULTS };
    document.body.innerHTML =
      '<main><div id="hatch-chat-scroll"></div><textarea></textarea><button>跳到底部</button></main>';
    const main = document.querySelector('main')!,
      editor = main.querySelector('textarea')!;
    mockRect(editor, rect(0, 680, 360, 60));
    const button = main.querySelector('button')!,
      engine = new DomEngine(() => cfg);
    activeRuntime = bootRuntime({ config: cfg });
    const ui = mountSettings('test', cfg, undefined, activeRuntime.applyAppearance, activeRuntime)!;
    const query = main.querySelectorAll,
      log = console.log;
    let scans = 0,
      diagnosis = '';
    engine.markFloatingChatControls();
    main.querySelectorAll = ((selector: string) => {
      if (selector.includes('button')) scans++;
      return query.call(main, selector);
    }) as typeof query;
    console.log = (_, text) => {
      diagnosis = text;
    };
    try {
      const probe = (width: number, hidden: boolean) => {
        cfg.width = width;
        mockRect(button, rect(150, 625, hidden ? 0 : 40, 40));
        engine.markFloatingChatControls(false);
        expect(button.hasAttribute('data-mcb-scroll-bottom')).toBe(!hidden);
        expect(scans).toBe(0);
        document.getElementById('mcb-diag')!.click();
        expect(JSON.parse(diagnosis)).toMatchObject({ mounted: { style: true }, cfg: { width } });
      };
      probe(1180, false);
      forAll(arb.tuple(arb.int(820, 1680), arb.bool()), ([w, h]) => probe(w, h), { runs: 5 });
    } finally {
      console.log = log;
      main.querySelectorAll = query;
      engine.dispose();
      ui.close();
    }
  });

  it('[review] a new import backup immediately replaces the restore target and hint', () => {
    const cfg = { ...DEFAULTS },
      themes = createThemeBundleControls(cfg, () => {});
    const button = themes.controls.querySelector<HTMLButtonElement>('#mcb-theme-restore')!;
    const probe = (radius: number) => {
      cfg.msgRadius = radius;
      themes.backup(`导入前${radius}`);
      cfg.msgRadius = 6;
      themes.sync();
      expect(button.disabled).toBe(false);
      expect(button.title).toContain(`导入前${radius}`);
      button.click();
      expect(cfg.msgRadius).toBe(radius);
    };
    probe(20);
    forAll(arb.int(7, 26), probe, { runs: 8 });
    cfg.msgRadius = 13;
    themes.backup('旧');
    cfg.msgRadius = 19;
    themes.backup('新');
    themes.sync();
    expect(button.title).toContain('新');
    button.click();
    expect(button.title).toContain('旧');
  });

  it('[review] flat question extraction preserves order, nested duplicates collapse only within one row', () => {
    const engine = new DomEngine(() => DEFAULTS);
    const probe = (n: number) => {
      document.body.innerHTML =
        '<main id="hatch-chat-scroll">' +
        '<div data-message-role="user"><div data-message-role="user">相同问题</div></div>'.repeat(n) +
        '</main>';
      const { questions } = engine.getChat();
      expect(questions).toHaveLength(n);
      expect(
        questions.every((q, i) => q.element === document.querySelector('main')!.children[i] && q.text === '相同问题'),
      ).toBe(true);
    };
    probe(2);
    forAll(arb.int(1, 30), probe, { runs: 12 });
  });

  it('[review] top editors are local obstacles and moving or removing one needs no resize', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    const field = document.createElement('textarea');
    document.body.append(field);
    mockRect(field, rect(0, 24, 170, 32));
    const ui = mountSettings('test', { ...DEFAULTS })!,
      btn = document.getElementById('mcb-trigger-fallback')!;
    expect(btn.hidden).toBe(false);
    const probe = (top: number) => {
      mockRect(field, rect(0, top, 390, 32));
      ui.refreshHost();
      const y = parseFloat(btn.style.top);
      expect(btn.hidden).toBe(false);
      expect(y >= top + 32 || y + 32 <= top).toBe(true);
    };
    probe(12);
    forAll(arb.int(0, 760), probe, { runs: 12 });
    field.remove();
    ui.refreshHost();
    expect(btn.style.top).toBe('10px');
  });

  it('[review] only a visible modal contains external focus', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    const ui = mountSettings('test', { ...DEFAULTS })!,
      panel = document.getElementById('mcb-settings')!;
    const probe = (peek: boolean) => {
      ui.open();
      ui.setPeek(peek);
      opener.focus();
      expect(panel.contains(document.activeElement)).toBe(!peek);
      ui.close();
    };
    probe(false);
    forAll(arb.bool(), probe, { runs: 5 });
  });

  it('[mobile-controls] every slider retains an accessible name and a synchronized formatted value', () => {
    const cfg = { ...DEFAULTS },
      handle = mountSettings('test', cfg)!;
    handle.open('markdown');
    const range = document.querySelector<HTMLInputElement>('#mcb-code-fold-after')!;
    expect(range.getAttribute('aria-describedby')).toBe('mcb-code-hint');
    expect(document.getElementById('mcb-code-hint')?.textContent).toContain('关闭自动折叠');
    for (const input of document.querySelectorAll<HTMLInputElement>('#mcb-settings input[type=range]')) {
      expect(document.querySelector(`label[for="${input.id}"]`)?.textContent).toBeTruthy();
      expect(input.getAttribute('aria-valuetext')).toBeTruthy();
    }
    for (const id of ['position', 'trigger']) {
      const seg = document.getElementById(`mcb-timeline-${id}`)!;
      expect(seg.getAttribute('role')).toBe('group');
      expect(seg.getAttribute('aria-label')).toMatch(/位置|展开/);
    }
    const probe = (n: number) => {
      cfg.codeFoldAfter = n;
      handle.sync();
      expect(range.getAttribute('aria-valuetext')).toBe(n ? `超过 ${n} 行` : '仅手动');
    };
    probe(0);
    forAll(arb.int(1, 200), probe, { runs: 8 });
    handle.close();
  });

  it('[code-theme] Shiki colors keep their token at the 200° hue boundary in both hex and rgb forms', () => {
    expect(classifyTokenColor('#164258')).toBe('op');
    forAll(
      arb.int(22, 80),
      (step) => {
        const rgb = [10, 10 + 2 * step, 10 + 3 * step];
        const hex = '#' + rgb.map((x) => x.toString(16).padStart(2, '0')).join('');
        const token = classifyTokenColor(hex);
        expect(['op', 'str', 'num', 'fn']).toContain(token);
        expect(classifyTokenColor(`rgb(${rgb.join(', ')})`)).toBe(token);
      },
      { runs: 30 },
    );
  });

  it('[fields] selecting the current tone must not reapply a theme over local typography', () => {
    const cfg = { ...DEFAULTS };
    let commits = 0;
    const handle = mountSettings('test', cfg, () => {
      commits++;
    })!;
    const probe = (mode: MuseConfig['themeMode'], fontSize: number) => {
      cfg.themeMode = mode;
      applyBuiltInTheme(cfg, BUILT_IN_THEMES[1], mode === 'dark' ? 'dark' : 'light');
      cfg.fontSize = fontSize;
      handle.sync();
      const before = { ...cfg };
      const selected = document.querySelector<HTMLButtonElement>(`[data-theme-mode="${mode}"]`)!;
      expect(selected.getAttribute('aria-pressed')).toBe('true');
      selected.click();
      expect(cfg).toEqual(before);
      expect(commits).toBe(0);
    };
    probe('auto', 19);
    forAll(
      arb.tuple(arb.constantFrom<MuseConfig['themeMode']>('auto', 'light', 'dark'), arb.int(13, 20)),
      ([mode, size]) => probe(mode, size),
      { runs: 8 },
    );
  });

  it('[fields] sliders and color pickers isolate both overlay channels and both gradient endpoints', () => {
    const cfg = { ...DEFAULTS },
      handle = mountSettings('test', cfg)!;
    const input = (id: string, value: string) => {
      const control = document.querySelector<HTMLInputElement>(`#mcb-${id}`)!;
      control.value = value;
      control.dispatchEvent(new Event('input', { bubbles: true }));
      return control;
    };
    const probe = (image: boolean, opacity: number, ai: boolean, color: string) => {
      cfg.bgMode = image ? 'image' : 'preset';
      handle.sync();
      const other = image ? 'bgToneOverlay' : 'bgOverlay',
        old = cfg[other];
      const slider = input('bg-overlay-range', String(opacity));
      expect(slider.getAttribute('aria-valuetext')).toBe(`${opacity}%`);
      expect(cfg[image ? 'bgOverlay' : 'bgToneOverlay']).toBe(opacity);
      expect(cfg[other]).toBe(old);
      const side = ai ? 'ai' : 'user',
        key = ai ? 'msgAiColor2' : 'msgUserColor2';
      const before = { ...cfg };
      input(`msg-${side}-picker2`, color);
      expect(cfg).toEqual({
        ...before,
        [key]: color,
        [ai ? 'msgAiMode' : 'msgUserMode']: 'gradient',
        msgPreset: 'custom',
      });
      expect(document.querySelector<HTMLInputElement>(`#mcb-msg-${side}-hex2`)!.value).toBe(color);
    };
    probe(false, 15, false, '#abcdef');
    forAll(
      arb.tuple(arb.bool(), arb.int(0, 18), arb.bool(), arb.int(0, 0xffffff)),
      ([image, step, ai, rgb]) => probe(image, step * 5, ai, `#${rgb.toString(16).padStart(6, '0')}`),
      { runs: 9 },
    );
    expect(input('fontsize-range', '12.5').getAttribute('aria-valuetext')).toBe('默认');
    expect(input('lh-range', '1.35').getAttribute('aria-valuetext')).toBe('默认');
    expect([cfg.fontSize, cfg.lineHeight]).toEqual([0, 0]);
    const overlay = [cfg.bgOverlay, cfg.bgToneOverlay];
    document.getElementById('mcb-msg-reset')!.click();
    expect(cfg.msgAiColor2).toBe(DEFAULTS.msgAiColor2);
    expect(cfg.msgUserColor2).toBe(DEFAULTS.msgUserColor2);
    expect([cfg.bgOverlay, cfg.bgToneOverlay]).toEqual(overlay);
  });

  // -------------------------------------------------------------------------
  // Bug 13 — Default native mobile entry (2026-12):
  // the fallback/topbar trigger must stay on-screen and clear of topbar peers.
  // -------------------------------------------------------------------------
  it('[mobile-entry] default native entry is always on-screen and never covers the topbar anchor', () => {
    forAll(
      arb.record({
        vw: arb.constantFrom(360, 390, 430),
        vh: arb.constantFrom(780, 844, 932),
        hasAnchor: arb.bool(),
        anchorX: arb.int(100, 430),
        peer: arb.bool(),
      }),
      ({ vw, vh, hasAnchor, anchorX, peer }) => {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: vw });
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: vh });
        document.body.replaceChildren();
        const root = document.createElement('div');
        root.id = 'mcb-root';
        document.body.appendChild(root);

        let anchor: HTMLButtonElement | null = null;
        if (hasAnchor) {
          const x = Math.min(Math.max(anchorX, Math.floor(vw * 0.35)), vw - 40);
          anchor = document.createElement('button');
          anchor.type = 'button';
          anchor.setAttribute('aria-label', '语音通话');
          mockRect(anchor, rect(x, 12, 32, 32));
          document.body.appendChild(anchor);
          if (peer) {
            const beside = document.createElement('button');
            beside.setAttribute('aria-label', '更多');
            mockRect(beside, rect(Math.min(x + 40, vw - 4), 12, 32, 32));
            document.body.appendChild(beside);
          }
        }

        const ctrl = new EntryTriggerController({ root, getMode: () => 'native', onToggle: () => {} });
        ctrl.update();
        const topbar = root.querySelector<HTMLElement>('#mcb-trigger-topbar')!;
        const fallback = root.querySelector<HTMLElement>('#mcb-trigger-fallback')!;
        expect(topbar.hidden && fallback.hidden).toBe(false);
        const shown = !topbar.hidden ? topbar : fallback;
        const width = parseFloat(shown.style.width) || TOUCH_TARGET;
        const height = parseFloat(shown.style.height) || TOUCH_TARGET;
        const right = parseFloat(shown.style.right);
        const top = parseFloat(shown.style.top);
        // Muse's own top-bar buttons are 36px (size-9); the trigger matches them when it sits beside one.
        expect(width).toBe(36);
        expect(height).toBe(36);
        expect(Number.isFinite(right)).toBe(true);
        expect(Number.isFinite(top)).toBe(true);
        const left = vw - right - width;
        expect(left).toBeGreaterThanOrEqual(0);
        expect(right).toBeGreaterThanOrEqual(0);
        expect(top).toBeGreaterThanOrEqual(0);
        expect(left + width).toBeLessThanOrEqual(vw);
        expect(top + height).toBeLessThanOrEqual(vh);

        if (!topbar.hidden && anchor) {
          const a = anchor.getBoundingClientRect();
          const overlaps =
            left < a.right + 2 && left + width > a.left - 2 && top < a.bottom + 2 && top + height > a.top - 2;
          expect(overlaps).toBe(false);
        }
        root.remove();
      },
      { runs: 150, seed: 2019 },
    );
  });

  it('[mobile-gift] the trigger sits beside the gift control through a header-wide click layer whenever the row has room', () => {
    // v0.19.2 only recognised call buttons, so on Muse phones (menu, centred avatar, unlabelled gift icon) the trigger
    // dropped below the top bar instead of standing next to the gift. Markup taken from the live DOM.
    forAll(
      arb.record({
        vw: arb.int(320, 640),
        vh: arb.int(560, 1000),
        inset: arb.int(0, 48),
        margin: arb.int(12, 72),
        labelled: arb.bool(),
      }),
      ({ vw, vh, inset, margin, labelled }) => {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: vw });
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: vh });
        document.body.replaceChildren();
        const root = document.createElement('div');
        root.id = 'mcb-root';
        document.body.appendChild(root);
        const make = (tag: string, attrs: Record<string, string>, box: DOMRect) => {
          const el = document.createElement(tag);
          for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
          mockRect(el, box);
          document.body.appendChild(el);
          return el;
        };
        const top = inset + 12,
          giftLeft = vw - margin - 36;
        const layer = make('a', { href: '#' }, rect(0, inset, vw, 60));
        make('button', { 'aria-label': '菜单' }, rect(12, top, 36, 36));
        const avatar = make('div', { role: 'button', 'aria-label': 'Kain' }, rect(vw / 2 - 28, top - 12, 56, 56));
        // aria-label="邀请" data-testid="hatch-invite-friends-button"; phones render the icon without a text label.
        make(
          'button',
          labelled ? { 'aria-label': '邀请', 'data-testid': 'hatch-invite-friends-button' } : {},
          rect(giftLeft, top, 36, 36),
        );
        const ctrl = new EntryTriggerController({ root, getMode: () => 'native', onToggle: () => {} });
        ctrl.update();
        const topbar = root.querySelector<HTMLElement>('#mcb-trigger-topbar')!,
          fallback = root.querySelector<HTMLElement>('#mcb-trigger-fallback')!;
        // A labelled control anchors anywhere in the top bar; an unlabelled one only while it hugs the right edge.
        const anchored = labelled || margin <= 48;
        // The centred avatar is a real control and only blocks the spot when it reaches the 36px the trigger needs.
        // When it does, the trigger takes the gift's other side if 8px + 36px fit inside the 10px page margin.
        const spot = giftLeft - 8 - 36,
          a = avatar.getBoundingClientRect();
        const leftBlocked = a.right + 2 > spot && a.left - 2 < giftLeft - 8;
        const rightOk = vw - margin + 8 + 36 <= vw - 10;
        if (!anchored || (leftBlocked && !rightOk)) {
          expect(topbar.hidden).toBe(true);
          expect(fallback.hidden).toBe(false);
          return;
        }
        expect(layer.getBoundingClientRect().width).toBe(vw);
        expect(topbar.hidden).toBe(false);
        expect(fallback.hidden).toBe(true);
        // Same size and row as the gift button, 8px away on whichever side is free.
        expect([topbar.style.width, topbar.style.height, topbar.style.top]).toEqual(['36px', '36px', `${top}px`]);
        if (leftBlocked)
          expect(parseFloat(topbar.style.right)).toBe(margin - 8 - 36); // gift.right + 8 + 36 from the right edge
        else expect(vw - parseFloat(topbar.style.right)).toBe(giftLeft - 8);
        root.remove();
      },
      { runs: 250, seed: 2020 },
    );
  });

  // -------------------------------------------------------------------------
  // Bug 13b — Phone pill over its own button (2026-12):
  // the docked pill is a positioned pseudo-element of .mcb-rail, so it painted over the
  // static handle button: backdrop-filter blurred the icon away and a tap on the 28px
  // pill hit the container, not the button.
  // -------------------------------------------------------------------------
  it('[mobile-pill] the handle button is stacked above the docked pill in every drawer state', () => {
    mountStyle('mcb-timeline-style', timelineCss);
    forAll(
      arb.record({
        drawer: arb.bool(),
        dragging: arb.bool(),
        side: arb.constantFrom<'left' | 'right'>('left', 'right'),
      }),
      ({ drawer, dragging, side }) => {
        const view = new TimelineView(vi.fn(), vi.fn());
        document.body.replaceChildren(view.nav);
        view.nav.dataset.drawer = String(drawer);
        view.nav.dataset.small = String(drawer);
        view.nav.dataset.position = side;
        view.nav.toggleAttribute('data-dragging', dragging);
        const btn = getComputedStyle(view.nav.querySelector<HTMLElement>('#mcb-timeline-open')!);
        // Drawer: above the pill (z-index: auto = 0) on either edge, resting or dragging. Desktop: nothing to cover.
        if (drawer) {
          expect(Number(btn.zIndex)).toBeGreaterThan(0);
          expect(btn.position).toBe('relative');
        } else {
          expect(btn.zIndex).toBe('');
          expect(btn.position).toBe('');
        }
        view.dispose();
      },
      { runs: 60, seed: 2021 },
    );
    // The pill itself never leaves the default layer, so the button is the only thing above it.
    const pill =
      /#mcb-timeline\[data-drawer="true"\]\[data-small="true"\] \.mcb-rail::before\s*\{[^}]*\}/.exec(
        timelineCss,
      )?.[0] ?? '';
    expect(pill).toMatch(/content: ''/);
    expect(pill).not.toMatch(/z-index/);
  });

  // -------------------------------------------------------------------------
  // Bug 13c — Scrim without an exit (2026-12):
  // a CSS animation only restarts when animation-name changes, so `reverse` on the
  // finished fade-in left nothing running and afterExit hid the scrim the moment it closed.
  // -------------------------------------------------------------------------
  it('[motion-exit] a close always leaves a running exit, whatever ran before and however long ago it finished', () => {
    vi.useFakeTimers();
    try {
      /** Resting and leaving animation of the surface `id` as the cascade resolves them: the most specific rule of each state. */
      const names = (css: string, id: string): [string, string] => {
        const rules = cssRules(css).filter(
          (r) =>
            animationName(r.body) &&
            !/animation\s*:[^;]*!important/.test(r.body) &&
            subjectIds(r.selector).includes(id),
        );
        const win = (rs: CssRule[]) =>
          rs.sort((x, y) => compareSpec(specificity(y.selector), specificity(x.selector)) || y.index - x.index)[0];
        const closed = rules.filter((r) => /\[data-state="closed"\]/.test(r.selector));
        return [animationName(win(rules.filter((r) => !closed.includes(r))).body), animationName(win(closed).body)];
      };
      const surfaces: [string, string, string][] = [
        [settingsCss, '#mcb-settings', 'sheet'],
        [settingsCss, '#mcb-backdrop', 'scrim'],
        [timelineCss, '#mcb-timeline', 'directory'],
        [timelineCss, '#mcb-timeline-scrim', 'scrim'],
      ];
      // Counterexample: with the v0.19.2 scrim rule both states resolve to one animation, so the first close hides it at once.
      expect(names(settingsCss.replace(/mcb-v2-fade-out/g, 'mcb-v2-fade'), '#mcb-backdrop')).toEqual([
        'mcb-v2-fade',
        'mcb-v2-fade',
      ]);
      expect(names(settingsCss, '#mcb-backdrop')).toEqual(['mcb-v2-fade', 'mcb-v2-fade-out']);
      forAll(
        arb.record({
          surface: arb.int(0, surfaces.length - 1),
          gaps: arb.array(arb.int(0, 2000), { minLength: 6, maxLength: 6 }),
          reopen: arb.array(arb.bool(), { minLength: 6, maxLength: 6 }),
        }),
        ({ surface, gaps, reopen }) => {
          const [css, id, name] = surfaces[surface];
          const [rest, exit] = names(css, id);
          const el = document.createElement('div');
          document.body.replaceChildren(el);
          // Engine rule: one animation object per name; it starts only when the name changes and ends 300ms later.
          let now = 0,
            run = { name: rest, start: -1e6 };
          el.getAnimations = () =>
            now - run.start >= 300
              ? []
              : ([
                  { playState: 'running', effect: { getComputedTiming: () => ({ endTime: 300 }) } },
                ] as unknown as Animation[]);
          const enter = (closed: boolean) => {
            const next = closed ? exit : rest;
            if (next !== run.name) run = { name: next, start: now };
            el.dataset.state = closed ? 'closed' : 'open';
          };
          const hide = vi.fn();
          for (let i = 0; i < 6; i++) {
            now += gaps[i];
            enter(true);
            afterExit(el, hide);
            expect(hide, `${name}: never hidden before its exit has run`).not.toHaveBeenCalled();
            if (!reopen[i]) {
              now += 300;
              el.dispatchEvent(new Event('animationend'));
              expect(hide).toHaveBeenCalledTimes(1);
              return;
            }
            now += 100;
            enter(false);
            el.dispatchEvent(new Event('animationcancel'));
            expect(hide, `${name}: reopened mid-exit`).not.toHaveBeenCalled();
          }
        },
        { runs: 200, seed: 2022 },
      );
    } finally {
      vi.useRealTimers();
    }
  });

  // -------------------------------------------------------------------------
  // Bug 14 — User question bubble intermittent native fallback (2026-12):
  // hatch-chat-groupable-bubble must always resolve as user surface (regardless
  // of grouped corner radii, narrow 1-char width, opacity:0 mount, nested role
  // wrapper, or host html.style wipe) and explicit color/gradient modes stay active.
  // -------------------------------------------------------------------------
  it('[user-bubble] marks hatch-chat-groupable-bubble across grouped radii, short widths, opacity:0 mounts & self-heals html.style', async () => {
    forAll(
      arb.record({
        width: arb.int(20, 680),
        height: arb.int(24, 180),
        topLeft: arb.int(0, 22),
        bottomRight: arb.int(0, 22),
        opacityZero: arb.bool(),
        nestedRole: arb.bool(),
        msgPreset: arb.constantFrom<MuseConfig['msgPreset']>('auto', 'minimal', 'paper', 'custom'),
        msgUserMode: arb.constantFrom<MuseConfig['msgUserMode']>('auto', 'color', 'gradient', 'native'),
        bgGlass: arb.bool(),
      }),
      ({ width, height, topLeft, bottomRight, opacityZero, nestedRole, msgPreset, msgUserMode, bgGlass }) => {
        const cfg: MuseConfig = {
          ...DEFAULTS,
          bubbles: true,
          bgMode: 'color',
          bgColor: '#faf9f5',
          bgGlass,
          msgPreset,
          msgUserMode,
          msgUserColor: '#ece7dc',
          msgUserOpacity: 96,
        };
        const tokens = resolveMessageStyleTokens(cfg, false, null);
        const expectedUserOn =
          msgUserMode === 'color' || msgUserMode === 'gradient'
            ? true
            : msgUserMode === 'native'
              ? false
              : msgPreset !== 'auto' || bgGlass;
        expect(tokens.userOn).toBe(expectedUserOn);

        const engine = new DomEngine(() => cfg);
        const scroll = document.createElement('div');
        scroll.id = 'hatch-chat-scroll';
        const row = document.createElement('div');
        row.dataset.messageItem = 'u1';
        const roleHost = nestedRole ? document.createElement('div') : row;
        roleHost.dataset.messageRole = 'user';
        if (opacityZero) roleHost.style.opacity = '0';

        const bubble = document.createElement('div');
        bubble.className =
          'hatch-chat-groupable-bubble min-h-[44px] px-[15px] py-[11px] rounded-22 bg-chat-user-bubble text-chat-user-text max-w-full';
        bubble.style.borderTopLeftRadius = `${topLeft}px`;
        bubble.style.borderBottomRightRadius = `${bottomRight}px`;
        bubble.innerHTML = '<p>测试</p>';
        roleHost.appendChild(bubble);
        if (nestedRole) row.appendChild(roleHost);
        scroll.appendChild(row);
        document.body.replaceChildren(scroll);

        mockRect(row, rect(0, 0, 720, Math.max(height, 44)));
        mockRect(roleHost, rect(0, 0, 720, Math.max(height, 44)));
        mockRect(bubble, rect(720 - width, 0, width, height));

        engine.markMessageSurfaces([row]);
        expect(bubble.dataset.mcbNativeBubble).toBe('user');
        expect(bubble.dataset.mcbMsgSurface).toBe('user');
        expect(roleHost.hasAttribute('data-mcb-msg-surface')).toBe(false);
        engine.dispose();
      },
      { runs: 120, seed: 2026 },
    );

    // Explicit regression: runtime retries rows that start zero-sized, handles delayed role attr, and self-heals wiped html.style.
    const cfg: MuseConfig = {
      ...DEFAULTS,
      bubbles: true,
      bgMode: 'color',
      bgColor: '#faf9f5',
      msgPreset: 'minimal',
      msgUserMode: 'color',
      msgUserColor: '#ece7dc',
      msgUserOpacity: 96,
    };
    activeRuntime = bootRuntime({ config: cfg });
    const scroll = document.createElement('div');
    scroll.id = 'hatch-chat-scroll';
    scroll.setAttribute('role', 'log');
    document.body.replaceChildren(scroll);

    const row = document.createElement('div');
    row.dataset.messageItem = 'delayed';
    const bubble = document.createElement('div');
    bubble.className = 'hatch-chat-groupable-bubble bg-chat-user-bubble';
    bubble.innerHTML = '<p>测试在对话中创建交互图表、解释和设计预览的效果。</p>';
    row.appendChild(bubble);
    mockRect(row, rect(0, 0, 0, 0));
    mockRect(bubble, rect(0, 0, 0, 0));
    scroll.appendChild(row);
    await Promise.resolve();
    await Promise.resolve();

    // Now layout settles and data-message-role arrives.
    mockRect(row, rect(0, 0, 720, 56));
    mockRect(bubble, rect(320, 0, 360, 44));
    row.dataset.messageRole = 'user';
    await Promise.resolve();
    await Promise.resolve();
    expect(bubble.dataset.mcbMsgSurface).toBe('user');

    // Host overwrites documentElement.style (wiping --mcb-user-bg / --mcb-width) without touching className.
    document.documentElement.setAttribute('style', 'color-scheme: light;');
    await Promise.resolve();
    await Promise.resolve();
    expect(document.documentElement.style.getPropertyValue('--mcb-user-bg')).toContain('236, 231, 220');
    expect(document.documentElement.classList.contains('mcb-msg-user-on')).toBe(true);
    expect(runtimeCss).toContain(
      'html.mcb-bubbles.mcb-msg-user-on [data-message-role="user"] .hatch-chat-groupable-bubble',
    );
    // Inner user surfaces must never re-apply 80% inside an already-80% [data-message-role="user"] row (causes 64% shrinkage + misalignment).
    expect(runtimeCss).toContain(
      'html.mcb-bubbles [data-message-role="user"] { width: 100%; align-self: flex-end; max-width: min(80%, 900px); }',
    );
    expect(runtimeCss).toContain(
      'html.mcb-bubbles [data-message-role="assistant"] { width: 100%; align-self: flex-start; max-width: min(96%, 1080px); }',
    );
    expect(runtimeCss).toContain(
      'html.mcb-bubbles :is([data-mcb-msg-surface]:not([data-message-role]), [data-message-role="user"] .hatch-chat-groupable-bubble) { max-width: 100% !important; }',
    );
    expect(runtimeCss).toContain(
      'html.mcb-bubbles :is([data-message-role="user"], [data-message-role="assistant"]) :not([data-mcb-msg-surface], .hatch-chat-groupable-bubble):has([data-mcb-msg-surface], .hatch-chat-groupable-bubble) { width: 100%; max-width: 100% !important; }',
    );
    expect(runtimeCss).toContain('margin-inline-start: auto !important; align-self: flex-end !important;');
    expect(runtimeCss).not.toMatch(/\[data-mcb-msg-surface="user"\][^{]*\{[^}]*max-width:\s*min\(80%,\s*900px\)/);

    // Media wrappers (data-hatch-thread-media / data-hatch-video-wrapper / aspect-ratio) must never collapse via width: fit-content
    // or receive inner padding, and inline media inside assistant prose must not be mistaken for the assistant message surface.
    forAll(
      arb.record({
        proseLen: arb.constantFrom(0, 12, 48, 120),
        videoAttr: arb.constantFrom<'data-hatch-thread-media' | 'data-hatch-video-wrapper'>(
          'data-hatch-thread-media',
          'data-hatch-video-wrapper',
        ),
      }),
      ({ proseLen, videoAttr }) => {
        const engine = new DomEngine(() => ({ ...DEFAULTS, bubbles: true }));
        const row = document.createElement('div');
        row.dataset.messageItem = 'm1';
        row.dataset.messageRole = 'assistant';
        if (proseLen > 0) {
          const p = document.createElement('p');
          p.textContent = '文'.repeat(proseLen);
          row.appendChild(p);
        }
        const media = document.createElement('div');
        media.setAttribute(videoAttr, 'true');
        media.className = 'hatch-chat-groupable-bubble rounded-22 bg-black/5';
        media.setAttribute('role', 'button');
        media.style.cssText = 'aspect-ratio: 0.79558 / 1; width: 222.762px;';
        media.innerHTML = '<div><video></video></div><span class="sr-only">视频时长：0:16</span>';
        row.appendChild(media);
        document.body.replaceChildren(row);

        mockRect(row, rect(0, 0, 720, 340));
        mockRect(media, rect(0, 40, 223, 280));
        engine.markMessageSurfaces([row]);

        if (proseLen > 24) {
          expect(media.hasAttribute('data-mcb-msg-surface')).toBe(false);
        } else {
          expect(media.dataset.mcbMsgSurface).toBe('assistant');
        }
        expect(media.hasAttribute('data-mcb-msg-pad')).toBe(false);
        engine.dispose();
      },
      { runs: 40, seed: 2027 },
    );

    expect(runtimeCss).toContain(
      ':not([data-hatch-thread-media],[data-hatch-video-wrapper],[style*="aspect-ratio"]) { width: fit-content !important; }',
    );
  });

  // -------------------------------------------------------------------------
  // Bug 15 — Phycat Callout inside streaming .prose / span-wrapped paragraphs (2026-12):
  // split inline spans, nested wrappers, streaming characterData inside blockquote,
  // [!type]- collapse hiding & font-style: normal override against .prose blockquote.
  // -------------------------------------------------------------------------
  it('[phycat-callout] parses span-split / streamed [!tip]- callouts losslessly and resets prose italic', async () => {
    forAll(
      arb.record({
        mode: arb.constantFrom<'span-split' | 'span-nl' | 'direct-text' | 'nested-div'>(
          'span-split',
          'span-nl',
          'direct-text',
          'nested-div',
        ),
        fold: arb.constantFrom<'' | '-' | '+'>('', '-', '+'),
        title: arb.string({ minLength: 1, maxLength: 12, chars: '要点测试abc123' }),
      }),
      ({ mode, fold, title }) => {
        const cfg: MuseConfig = { ...DEFAULTS, phycat: true, phycatCallout: true };
        const scroll = document.createElement('div');
        scroll.id = 'hatch-chat-scroll';
        const row = document.createElement('div');
        row.dataset.messageItem = 'c1';
        const bq = document.createElement('blockquote');
        const head = `[!tip]${fold} ${title}`;
        if (mode === 'span-split') {
          bq.innerHTML = `<p><span>[!tip]</span><span>${fold} ${title}</span></p><ul><li>Body</li></ul>`;
        } else if (mode === 'span-nl') {
          bq.innerHTML = `<p><span>${head}\nBody</span></p>`;
        } else if (mode === 'direct-text') {
          bq.append(document.createTextNode(head), Object.assign(document.createElement('p'), { textContent: 'Body' }));
        } else {
          bq.innerHTML = `<div><p>${head}</p></div><p>Body</p>`;
        }
        const rawHtml = bq.innerHTML;
        const rawText = bq.textContent;
        row.appendChild(bq);
        scroll.appendChild(row);
        document.body.replaceChildren(scroll);

        enhancePhycat(cfg, [row]);
        expect(bq.classList.contains('mcb-callout')).toBe(true);
        expect(bq.dataset.mcbCallout).toBe('tip');
        expect(bq.dataset.mcbCollapsed).toBe(fold === '-' ? '1' : '0');
        expect(bq.querySelector('.mcb-callout-title-text')?.textContent).toBe(title);
        expect(bq.querySelector('[data-mcb-callout-src="1"]')).not.toBeNull();

        revertCallouts(row);
        expect(bq.classList.contains('mcb-callout')).toBe(false);
        expect(bq.querySelector('.mcb-callout-title')).toBeNull();
        expect(bq.querySelector('[data-mcb-callout-src]')).toBeNull();
        expect(bq.textContent).toBe(rawText);
        if (mode !== 'direct-text') expect(bq.innerHTML).toBe(rawHtml);
      },
      { runs: 80, seed: 2028 },
    );

    // Explicit regression: streaming "[!" then "tip]- 要点" inside an existing blockquote must upgrade on the second chunk.
    const cfg: MuseConfig = { ...DEFAULTS, phycat: true, phycatCallout: true };
    activeRuntime = bootRuntime({ config: cfg });
    const scroll = document.createElement('div');
    scroll.id = 'hatch-chat-scroll';
    scroll.setAttribute('role', 'log');
    const row = document.createElement('div');
    row.dataset.messageItem = 'stream-co';
    row.dataset.messageRole = 'assistant';
    row.innerHTML =
      '<div data-mcb-msg-surface="assistant"><div class="prose"><blockquote><p><span>[!</span><span></span></p><ul><li>可见=汇编指令能直接访问</li></ul></blockquote></div></div>';
    scroll.appendChild(row);
    document.body.replaceChildren(scroll);
    await Promise.resolve();
    await Promise.resolve();

    const bq = row.querySelector('blockquote')!;
    expect(bq.classList.contains('mcb-callout')).toBe(false);
    bq.querySelectorAll('span')[1].textContent = 'tip]- 要点（自己答完再看）';
    await Promise.resolve();
    await Promise.resolve();

    expect(bq.classList.contains('mcb-callout')).toBe(true);
    expect(bq.dataset.mcbCollapsed).toBe('1');
    expect(bq.querySelector('.mcb-callout-title-text')?.textContent).toBe('要点（自己答完再看）');
    expect(runtimeCss).toMatch(
      /html\.mcb-phycat-callout blockquote\.mcb-callout\s*\{[^}]*font-style:\s*normal !important;/,
    );
    expect(runtimeCss).toContain(
      'html.mcb-phycat-callout blockquote.mcb-callout :is(p::before, p::after) { content: none !important; }',
    );
    expect(runtimeCss).toMatch(
      /html\.mcb-phycat :is\(\[data-message-item\],\[data-mcb-md-phy\]\) :is\(blockquote, blockquote p\)\s*\{\s*font-style:\s*normal !important;\s*\}/,
    );
    expect(runtimeCss).toContain(
      'html.mcb-phycat :is([data-message-item],[data-mcb-md-phy]) blockquote :is(p::before, p::after) { content: none !important; }',
    );
    expect(runtimeCss).toMatch(
      /blockquote:not\(\.mcb-callout\)::after[\s\S]*blockquote\.mcb-callout::after\s*\{[^}]*content:\s*var\(--co-wm,\s*"✨"\) !important;/,
    );
  });

  // Bug (2026-12-15): streaming chunks enhance a Callout before its header/body is
  // complete; later text lands inside the hidden source node, so the box can never
  // open until refresh. Any chunk split must converge to the one-shot render.
  it('[phycat-callout-stream] any streaming split converges to the complete render and stays openable', async () => {
    const cfg: MuseConfig = { ...DEFAULTS, phycat: true, phycatCallout: true };
    forAll(
      arb.record({
        fold: arb.constantFrom<'' | '-' | '+'>('', '-', '+'),
        cut1: arb.int(1, 30),
        cut2: arb.int(1, 30),
      }),
      ({ fold, cut1, cut2 }) => {
        const full = `[!question]${fold} 题目\n正文第一行\n正文第二行`;
        const cuts = [...new Set([cut1, cut2].filter((c) => c < full.length))].sort((a, b) => a - b);
        const row = document.createElement('div');
        row.dataset.messageItem = 'stream-split';
        const bq = document.createElement('blockquote'),
          p = document.createElement('p');
        const text = document.createTextNode('');
        p.append(text);
        bq.append(p);
        row.append(bq);
        document.body.replaceChildren(row);
        for (const end of [...cuts, full.length]) {
          text.nodeValue = full.slice(0, end);
          enhancePhycat(cfg, [row]);
        }
        expect(bq.classList.contains('mcb-callout')).toBe(true);
        expect(bq.querySelector('.mcb-callout-title-text')?.textContent).toBe('题目');
        expect(bq.dataset.mcbCollapsed).toBe(fold === '-' ? '1' : '0');
        // Body must not be trapped inside a hidden source node.
        for (const src of bq.querySelectorAll('[data-mcb-callout-src="1"]'))
          expect(src.textContent).not.toContain('正文');
        expect(bq.textContent).toContain('正文第二行');
        if (fold) {
          (bq.querySelector('.mcb-callout-fold') as HTMLElement).click();
          expect(bq.dataset.mcbCollapsed).toBe(fold === '-' ? '0' : '1');
        }
        revertCallouts(row);
        expect(bq.textContent).toBe(full);
      },
      { runs: 60, seed: 20261215 },
    );

    // Runtime path: observer + prescreen must deliver later chunks inside an
    // already-enhanced Callout to the repair pass, not filter them as own nodes.
    activeRuntime = bootRuntime({ config: cfg });
    const scroll = document.createElement('div');
    scroll.id = 'hatch-chat-scroll';
    scroll.setAttribute('role', 'log');
    const row = document.createElement('div');
    row.dataset.messageItem = 'stream-repair';
    row.dataset.messageRole = 'assistant';
    row.innerHTML =
      '<div data-mcb-msg-surface="assistant"><div class="prose"><blockquote><p>[!question]</p></blockquote></div></div>';
    scroll.appendChild(row);
    document.body.replaceChildren(scroll);
    await Promise.resolve();
    await Promise.resolve();
    const bq = row.querySelector('blockquote')!;
    expect(bq.querySelector('.mcb-callout-title-text')?.textContent).toBe('Question');
    bq.querySelector('p')!.firstChild!.nodeValue = '[!question]- 题目\n正文';
    await Promise.resolve();
    await Promise.resolve();
    expect(bq.querySelector('.mcb-callout-title-text')?.textContent).toBe('题目');
    expect(bq.dataset.mcbCollapsed).toBe('1');
    (bq.querySelector('.mcb-callout-fold') as HTMLElement).click();
    expect(bq.dataset.mcbCollapsed).toBe('0');
    for (const src of bq.querySelectorAll('[data-mcb-callout-src="1"]')) expect(src.textContent).not.toContain('正文');
  });

  it('[split-scrim] keeps findChatPane scoped to chat pane and clears white veil/dimmed opacity when Space or File Preview opens', () => {
    forAll(
      arb.record({ bgMode: arb.constantFrom<MuseConfig['bgMode']>('off', 'color') }),
      ({ bgMode }) => {
        activeRuntime?.dispose();
        document.body.innerHTML = '';
        document.documentElement.className = '';
        const box = (x: number, y: number, w: number, h: number) =>
          ({ left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, x, y, toJSON: () => ({}) }) as DOMRect;
        const main = document.createElement('main');
        const leftWrap = document.createElement('div');
        const frame = document.createElement('div');
        frame.setAttribute('data-hatch-pane-frame', '1');
        const content = document.createElement('div');
        content.setAttribute('data-hatch-chat-content', '1');
        content.style.opacity = '0.35';
        const scroll = document.createElement('div');
        scroll.id = 'hatch-chat-scroll';
        scroll.setAttribute('role', 'log');
        scroll.innerHTML = '<div data-message-item="1" data-message-role="assistant"><p>Chat content</p></div>';
        const scrim = document.createElement('div');
        scrim.className = 'pointer-events-none absolute inset-0';
        scrim.style.backgroundColor = 'rgba(255, 255, 255, 0.75)';
        scrim.style.backdropFilter = 'blur(8px)';
        const preview = document.createElement('div');
        preview.setAttribute('data-mcb-md', '1');
        preview.textContent = 'Preview side panel';
        content.append(scroll);
        frame.append(content, scrim);
        leftWrap.append(frame);
        main.append(leftWrap, preview);
        document.body.append(main);

        main.getBoundingClientRect = () => box(48, 0, 1430, 1001);
        leftWrap.getBoundingClientRect = () => box(48, 0, 642, 1001);
        frame.getBoundingClientRect = () => box(48, 0, 642, 1001);
        content.getBoundingClientRect = () => box(48, 0, 642, 1001);
        scroll.getBoundingClientRect = () => box(48, 48, 642, 900);
        scrim.getBoundingClientRect = () => box(48, 0, 642, 1001);
        preview.getBoundingClientRect = () => box(690, 0, 788, 1001);

        activeRuntime = bootRuntime({ config: { ...DEFAULTS, bgMode } });
        activeRuntime.refreshNow();
        activeRuntime.refreshNow();
        expect(activeRuntime.getDiagnostics().lastErrors).toEqual([]);
        expect(scrim.getAttribute('data-mcb-chat-scrim')).toBe('1');
        expect(content.getAttribute('data-mcb-chat-unveil')).toBe('1');
        expect(preview.hasAttribute('data-mcb-chat-scrim')).toBe(false);
        if (bgMode !== 'off') expect(document.documentElement.style.getPropertyValue('--mcb-bg-width')).toBe('642px');
        expect(runtimeCss).toContain('[data-mcb-chat-scrim="1"]');
        expect(runtimeCss).toContain('[data-mcb-chat-unveil="1"]');
        activeRuntime.dispose();
        activeRuntime = undefined;
      },
      { runs: 6, seed: 29 },
    );
  });

  it('[scroll-anchor] suppresses browser scroll anchoring at visual top and during downward scroll in normal & column-reverse chats', () => {
    forAll(
      arb.record({
        clientHeight: arb.int(320, 1200),
        extraHeight: arb.constantFrom(0, 120, 600, 4300, 10000),
        frac: arb.float(0, 1),
        reversed: arb.bool(),
        scrollingDown: arb.bool(),
      }),
      ({ clientHeight, extraHeight, frac, reversed, scrollingDown }) => {
        const scrollHeight = clientHeight + extraHeight;
        const scrollTop = reversed ? -Math.round(frac * extraHeight) : Math.round(frac * extraHeight);
        const got = shouldSuppressScrollAnchor({ scrollTop, scrollHeight, clientHeight, reversed, scrollingDown });
        const atBottom = isAtBottom(scrollTop, extraHeight, reversed);
        const topEdge = reversed ? -extraHeight : 0;
        const nearTop = scrollTop - topEdge <= Math.max(240, Math.round(clientHeight * 0.6));
        if (extraHeight === 0 || atBottom) {
          expect(got).toBe(false);
        } else if (scrollingDown || nearTop) {
          expect(got).toBe(true);
        } else {
          expect(got).toBe(false);
        }
      },
      { runs: 250, seed: 2028 },
    );

    // Explicit regression: column-reverse #hatch-chat-scroll starting at top (-max) keeps overflow-anchor suppressed while scrolling down.
    vi.useFakeTimers();
    try {
      activeRuntime?.dispose();
      document.body.innerHTML = '';
      const scroll = document.createElement('div');
      scroll.id = 'hatch-chat-scroll';
      scroll.setAttribute('role', 'log');
      scroll.style.flexDirection = 'column-reverse';
      scroll.innerHTML = '<div data-message-item="1" data-message-role="user"><p>Top message</p></div>';
      document.body.append(scroll);
      let curTop = -4300;
      Object.defineProperty(scroll, 'clientHeight', { configurable: true, value: 700 });
      Object.defineProperty(scroll, 'scrollHeight', { configurable: true, value: 5000 });
      Object.defineProperty(scroll, 'scrollTop', {
        configurable: true,
        get: () => curTop,
        set: (v: number) => {
          curTop = v;
        },
      });

      activeRuntime = bootRuntime({ config: { ...DEFAULTS } });
      activeRuntime.refreshNow();
      expect(runtimeCss).toContain('[data-mcb-no-anchor="1"] { overflow-anchor: none !important; }');
      expect(scroll.dataset.mcbNoAnchor).toBe('1');

      // User scrolls downward past the initial top threshold; anchor suppression stays active during scroll.
      scroll.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
      curTop = -3500;
      scroll.dispatchEvent(new Event('scroll', { bubbles: true }));
      expect(scroll.dataset.mcbNoAnchor).toBe('1');

      // Once user stops scrolling mid-chat, normal scroll anchoring resumes for bottom streaming.
      vi.advanceTimersByTime(650);
      expect(scroll.hasAttribute('data-mcb-no-anchor')).toBe(false);

      // Scrolling back up to the top re-arms top anchor suppression.
      curTop = -4300;
      scroll.dispatchEvent(new Event('scroll', { bubbles: true }));
      expect(scroll.dataset.mcbNoAnchor).toBe('1');

      activeRuntime.dispose();
      activeRuntime = undefined;
      expect(scroll.hasAttribute('data-mcb-no-anchor')).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  // -------------------------------------------------------------------------
  // Selection ring (2026-12, after v0.19.2): merging the theme card and the code theme tile into
  // one shared accent ring dropped the .is-active gate, so every preset looked selected at once.
  // -------------------------------------------------------------------------
  it('[selection-ring] only the selected theme card and code theme tile wear the accent ring, in both tones and after any click sequence', () => {
    mountStyle('mcb-code-style', codeCss); // Features mount their sheets before the settings sheet, as in the app.
    const TILES = '.mcb-theme-card, .mcb-code-theme-tile';
    let pageDark = false;
    const cfg: MuseConfig = { ...DEFAULTS };
    const handle = mountSettings('test', cfg)!;
    const settings = document.getElementById('mcb-settings')!;
    const tile = <T extends HTMLElement = HTMLElement>(selector: string) => settings.querySelector<T>(selector)!;
    const all = (selector: string) => [...settings.querySelectorAll<HTMLButtonElement>(selector)];
    /** Two inert probes resolve the tokens exactly as the cascade paints them, so no assertion hard-codes a color format. */
    const probe = (decl: string) => {
      const p = document.createElement('i');
      p.style.borderColor = decl;
      settings.append(p);
      return p;
    };
    const ringProbe = probe('var(--v2-ring)'),
      neutralProbe = probe('var(--mcb-border)');
    /** Same order as the app: the runtime re-resolves the accent tokens, then the panel syncs. */
    const syncPage = () => {
      setVars(document.documentElement, resolveAccentTokens(cfg, pageDark), '--');
      handle.sync();
    };
    const flipDark = () => {
      const before = resolveEffectiveTone(cfg.themeMode, pageDark);
      pageDark = !pageDark;
      document.documentElement.classList.toggle('mcb-dark', pageDark);
      syncActiveThemeForTone(cfg, pageDark, undefined, before);
      syncPage();
    };
    /** Selection stays exclusive, and the class never disagrees with aria-pressed. */
    const expectSelection = () => {
      expect(all('.mcb-theme-card.is-active').length).toBeLessThanOrEqual(1);
      expect(all('.mcb-code-theme-tile.is-active').map((el) => el.dataset.codeTheme)).toEqual([cfg.codeTheme]);
      for (const el of all(TILES))
        expect(el.getAttribute('aria-pressed') === 'true').toBe(el.classList.contains('is-active'));
    };
    /** The ring is a function of the selected state alone: the selected tile wears it, every resting tile keeps the neutral hairline. */
    const expectExclusiveRing = () => {
      const ring = getComputedStyle(ringProbe).borderColor,
        neutral = getComputedStyle(neutralProbe).borderColor;
      expect(neutral).not.toBe(ring);
      for (const el of all(TILES)) {
        const on = el.classList.contains('is-active'),
          style = getComputedStyle(el);
        expect(style.borderColor).toBe(on ? ring : neutral);
        expect(style.boxShadow.includes(ring)).toBe(on);
      }
      expectSelection();
    };

    // Minimal counterexample from the report, in both tones: Claude is the chosen preset, so it alone wears the ring.
    syncPage();
    expectExclusiveRing();
    tile('.mcb-theme-card[data-theme-id="claude"]').click();
    expect(all('.mcb-theme-card.is-active').map((c) => c.dataset.themeId)).toEqual(['claude']);
    expectExclusiveRing();
    flipDark();
    expectExclusiveRing();
    flipDark();

    const steps: Record<string, (n: number) => void> = {
      pick: (n) => all('.mcb-theme-card')[n % all('.mcb-theme-card').length].click(), // 一键选择预设主题
      code: (n) => all('[data-code-theme]')[n % 9].click(),
      mode: (n) => all('[data-theme-mode]')[n % 3].click(), // 跟随系统 / 始终浅色 / 始终深色
      dark: flipDark, // 系统明暗热切
      tweak: () => {
        cfg.bgColor = '#102030';
        handle.sync();
      }, // 手动调色板会解绑当前主题
      save: () => {
        // 保存为自定义主题会重建卡片网格；旧主题经二次确认删除，至多留一张，网格不随序列数膨胀
        const stale = all('.mcb-theme-del')[1];
        if (stale) {
          stale.click();
          stale.click();
        }
        tile('#mcb-theme-save').click();
        tile<HTMLInputElement>('#mcb-theme-name').value = '自定义搭配';
        tile('#mcb-theme-save-ok').click();
      },
      restore: () => tile('#mcb-theme-restore').click(),
    };
    // A cold style read costs ~2ms in happy-dom, so every step gets the cheap DOM check and each sequence one full cascade sweep.
    forAll(
      arb.array(arb.tuple(arb.constantFrom(...Object.keys(steps)), arb.int(0, 11)), { minLength: 1, maxLength: 6 }),
      (seq) => {
        for (const [name, n] of seq) {
          steps[name](n);
          expectSelection();
        }
        setVars(document.documentElement, resolveAccentTokens(cfg, pageDark), '--');
        expectExclusiveRing();
      },
      { runs: 8, seed: 1912 },
    );
  });

  // -------------------------------------------------------------------------
  // Theme origin (2026-12, after v0.19.2): a theme saved from a tweaked preset took its fallback from
  // activeThemeId, which any colour or font edit had already cleared, so its other tone fell back to
  // the native "原版增强" look instead of the preset the user started from.
  // -------------------------------------------------------------------------
  it('[theme-origin] a variant of any preset keeps that preset as its other tone after arbitrary edits, unbinding and a reload', () => {
    const editors = {
      bgColor: arb.hexColor(),
      msgAiColor: arb.hexColor(),
      msgAiColor2: arb.hexColor(),
      msgUserColor: arb.hexColor(),
      fontPreset: arb.constantFrom(...FONT_PRESETS.map((f) => f.id)),
      monoPreset: arb.constantFrom(...MONO_PRESETS.map((f) => f.id)),
      phycatTheme: arb.constantFrom(...PHYCAT_THEMES.map((t) => t.id)),
      bgMode: arb.constantFrom<MuseConfig['bgMode']>('off', 'preset', 'color'),
      msgAiMode: arb.constantFrom<MuseConfig['msgAiMode']>('auto', 'color', 'gradient'),
      msgUserMode: arb.constantFrom<MuseConfig['msgUserMode']>('auto', 'color', 'gradient', 'native'),
      msgRadius: arb.int(6, 26),
      fontSize: arb.int(13, 20),
      msgAiOpacity: arb.int(0, 100),
      bgBlur: arb.int(0, 24),
    };
    const edit = arb.oneOf(
      ...(Object.keys(editors) as (keyof typeof editors)[]).map((key) =>
        arb.map(editors[key] as Arb<unknown>, (value) => [key, value] as const),
      ),
    );
    forAll(
      arb.record({
        theme: arb.int(0, BUILT_IN_THEMES.length - 1),
        tone: arb.constantFrom<ThemeTone>('light', 'dark'),
        edits: arb.array(edit, { maxLength: 8 }),
      }),
      ({ theme, tone, edits }) => {
        const source = BUILT_IN_THEMES[theme],
          other: ThemeTone = tone === 'dark' ? 'light' : 'dark';
        const cfg: MuseConfig = { ...DEFAULTS };
        applyBuiltInTheme(cfg, source, tone);
        for (const [key, value] of edits) Object.assign(cfg, { [key]: value });
        clearStaleActiveTheme(cfg, tone); // What the settings panel's commit() runs after every change.
        saveConfig(cfg); // The lineage has to outlive a reload, not just the open panel.
        const reloaded = loadConfig(),
          saved = addCustomTheme('变体', reloaded, tone);
        expect(saved.fallbackThemeId).toBe(source.id);
        expect(sameThemePatch(resolveCustomThemePatch(saved, tone), themePatch(reloaded))).toBe(true);
        expect(sameThemePatch(resolveCustomThemePatch(saved, other), resolveThemePatch(source, other))).toBe(true);
      },
      { runs: 300, seed: 1214 },
    );
  });

  it('[theme-origin] recolouring a preset in the mounted panel and saving it keeps the preset as the other tone and names it in the hint', () => {
    const cfg: MuseConfig = { ...DEFAULTS };
    mountSettings('test', cfg);
    const settings = document.getElementById('mcb-settings')!;
    const tile = <T extends HTMLElement = HTMLElement>(selector: string) => settings.querySelector<T>(selector)!;
    forAll(
      arb.tuple(arb.int(0, BUILT_IN_THEMES.length - 1), arb.constantFrom<ThemeTone>('light', 'dark')),
      ([idx, tone]) => {
        const source = BUILT_IN_THEMES[idx],
          here = tone === 'dark' ? '深色' : '浅色',
          other = tone === 'dark' ? '浅色' : '深色';
        tile(`#mcb-theme-mode-seg button[data-theme-mode="${tone}"]`).click();
        tile(`.mcb-theme-card[data-theme-id="${source.id}"]`).click();
        const picker = tile<HTMLInputElement>('#mcb-msg-ai-picker');
        picker.value = '#1a2b3c';
        picker.dispatchEvent(new Event('input'));
        expect(cfg.activeThemeId).toBe('');
        tile('#mcb-theme-save').click();
        expect(tile('#mcb-theme-slot-hint').textContent).toBe(
          `当前保存槽位：${here}；未配置的${other}沿用「${source.label}」`,
        );
        tile<HTMLInputElement>('#mcb-theme-name').value = '变体';
        tile('#mcb-theme-save-ok').click();
        expect(loadCustomThemes()[0]).toMatchObject({ fallbackThemeId: source.id, [tone]: { msgAiColor: '#1a2b3c' } });
      },
      { runs: 18, seed: 1215 },
    );
  });

  it('[2a7c917e] code-block chrome is never marked as a message surface', () => {
    forAll(
      arb.record({
        role: arb.constantFrom<'assistant' | 'user'>('assistant', 'user'),
        native: arb.bool(),
        paintedHeader: arb.bool(),
        paintedWrapper: arb.bool(),
      }),
      ({ role, native, paintedHeader, paintedWrapper }) => {
        const cfg: MuseConfig = { ...DEFAULTS, bubbles: true };
        const engine = new DomEngine(() => cfg);
        const scroll = document.createElement('div');
        scroll.id = 'hatch-chat-scroll';
        const row = document.createElement('div');
        row.dataset.messageItem = '1';
        row.dataset.messageRole = role;
        const bubble = document.createElement('div');
        bubble.className = 'hatch-chat-groupable-bubble';
        bubble.style.cssText = 'background-color:#e9eaeb;border-radius:14px';
        bubble.textContent = 'assistant reply';
        const wrap = document.createElement('div');
        wrap.className = 'hatch-md-code';
        wrap.style.cssText = `border-radius:12px;${paintedWrapper ? 'background-color:#fff7ed' : 'background-color:transparent'}`;
        let header: HTMLElement | null = null;
        if (native) {
          header = document.createElement('div');
          header.className = 'hatch-md-code-header';
          header.style.cssText = `border-radius:12px 12px 0 0;${paintedHeader ? 'background-color:#f59e0b0f' : 'background-color:transparent'}`;
          header.innerHTML =
            '<span>TypeScript</span><div class="hatch-md-code-actions"><button aria-label="复制代码"><svg></svg></button><button aria-label="下载代码"><svg></svg></button></div>';
          wrap.appendChild(header);
        }
        const bodyWrap = document.createElement('div');
        bodyWrap.className = 'ur-sm-code';
        const pre = document.createElement('pre');
        pre.innerHTML = '<code>const a = 1;</code>';
        bodyWrap.appendChild(pre);
        wrap.appendChild(bodyWrap);
        bubble.appendChild(wrap);
        row.appendChild(bubble);
        scroll.appendChild(row);
        document.body.replaceChildren(scroll);

        mockRect(row, rect(0, 0, 720, 260));
        mockRect(bubble, rect(0, 0, 640, 200));
        mockRect(wrap, rect(0, 0, 600, 160));
        mockRect(pre, rect(0, 40, 600, 120));
        if (header) mockRect(header, rect(0, 0, 600, 40));

        const block = new CodeBlock(pre, cfg);
        block.update(cfg);
        engine.markMessageSurfaces([row]);

        expect(bubble.dataset.mcbMsgSurface).toBe(role);
        for (const chrome of [wrap, header, pre]) {
          if (!chrome) continue;
          expect(chrome.hasAttribute('data-mcb-msg-surface')).toBe(false);
          expect(chrome.hasAttribute('data-mcb-native-bubble')).toBe(false);
        }
        expect(wrap.querySelector('[data-mcb-msg-surface],[data-mcb-native-bubble]')).toBeNull();
        block.dispose();
        engine.dispose();
      },
      { runs: 40, seed: 1216 },
    );
  });

  it('[900bdf50] watermark hover transition resolves for plain quotes as well as callouts', () => {
    const rule = cssRules(runtimeCss).find(
      (r) => /blockquote:not\(\.mcb-callout\)::after/.test(r.selector) && /transition\s*:/.test(r.body),
    )!;
    expect(rule).toBeTruthy();
    const decl = /transition\s*:\s*([^;]+)/.exec(rule.body)![1];
    forAll(
      arb.constantFrom('plain', ...Object.keys(CALLOUT_META)),
      (kind) => {
        const cfg: MuseConfig = { ...DEFAULTS, phycat: true, phycatCallout: true };
        document.documentElement.className = 'mcb-phycat mcb-phycat-callout mcb-phycat-wm';
        const row = document.createElement('div');
        row.dataset.messageItem = '1';
        const bq = document.createElement('blockquote');
        const p = document.createElement('p');
        p.textContent = kind === 'plain' ? '引用正文' : `[!${kind}] 标题\n正文`;
        bq.appendChild(p);
        row.appendChild(bq);
        document.body.replaceChildren(row);
        if (kind !== 'plain') enhancePhycat(cfg, [row]);
        expect(bq.classList.contains('mcb-callout')).toBe(kind !== 'plain');
        expect(bq.matches(kind === 'plain' ? 'blockquote:not(.mcb-callout)' : 'blockquote.mcb-callout')).toBe(true);
        expect(rule.selector).toContain(
          kind === 'plain' ? 'blockquote:not(.mcb-callout)::after' : 'blockquote.mcb-callout::after',
        );
        // --co-ease is declared only on .mcb-callout; plain quotes need the fallback or their transition is invalid.
        expect(decl).not.toMatch(/var\(--co-ease\s*\)/);
        expect(decl).toContain('var(--co-ease, cubic-bezier(0.34, 1.56, 0.64, 1))');
      },
      { runs: 30, seed: 900 },
    );
  });

  it('[7537f84e] assistant bubbles keep their native full width while user bubbles hug content', () => {
    const fitRules = cssRules(runtimeCss).filter((r) => /(?:^|[;\s])width\s*:\s*fit-content\s*!important/.test(r.body));
    expect(fitRules.length).toBeGreaterThan(0);
    expect(
      fitRules.some(
        (r) =>
          r.selector.includes('[data-mcb-msg-surface="user"]') &&
          r.selector.includes('[data-message-role="user"] .hatch-chat-groupable-bubble'),
      ),
    ).toBe(true);
    document.documentElement.className = 'mcb-bubbles';
    document.head.innerHTML = `<style>${fitRules.map((r) => `${r.selector} { ${r.body} }`).join('\n')}</style>`;
    forAll(
      arb.record({
        role: arb.constantFrom<'assistant' | 'user'>('assistant', 'user'),
        withCode: arb.bool(),
        media: arb.bool(),
      }),
      ({ role, withCode, media }) => {
        const row = document.createElement('div');
        row.dataset.messageRole = role;
        row.dataset.messageItem = '1';
        const bubble = document.createElement('div');
        bubble.className = 'hatch-chat-groupable-bubble rounded-22 w-full';
        bubble.dataset.mcbMsgSurface = role;
        if (media) bubble.setAttribute('data-hatch-thread-media', 'true');
        bubble.innerHTML = withCode
          ? '<div class="hatch-md-code"><pre><code>const a = 1;</code></pre></div>'
          : '<p>正文</p>';
        row.appendChild(bubble);
        document.body.replaceChildren(row);
        expect(getComputedStyle(bubble).width).toBe(role === 'user' && !media ? 'fit-content' : '');
      },
      { runs: 60, seed: 7537 },
    );
  });
});
