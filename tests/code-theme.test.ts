/**
 * Code highlighting themes: fixed palettes, auto derivation, Shiki inline token
 * mapping and reversible theme switching.
 *
 * Everything here is deterministic: DOM fixtures are local, PBT uses a fixed
 * seed, and no real Muse page or network is involved.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { CODE_BLOCK_DEFAULTS, DEFAULTS } from '../src/config/defaults';
import { BUILT_IN_THEMES, resolveThemePatch } from '../src/config/theme-bundles';
import { isPhycatColor, resolvePhycatPalette, upsertCustomPhycatPalette } from '../src/config/phycat-palettes';
import { hexToRgb, wcagContrast } from '../src/core/utils';
import { codeBlockPlugin } from '../src/features/code-block';
import { CodeBlock } from '../src/features/code-block/block';
import {
  applyShikiTokens,
  buildCodeThemeCss,
  classifyTokenColor,
  CODE_THEMES,
  codeThemeState,
  resolveCodeTheme,
  type CodePalette,
  type CodeThemeConfig,
} from '../src/features/code-block/theme';
import { createCodeBlockControls } from '../src/features/code-block/settings';
import type { CodeBlockConfig, CodeThemeId } from '../src/types/config';
import { arb, forAll } from './pbt';

const TOKENS = ['kw', 'str', 'num', 'com', 'fn', 'type', 'var', 'const', 'op', 'punct'] as const;
const REQUIRED_KEYS: readonly (keyof CodePalette)[] = ['bg', 'head', 'ink', ...TOKENS];
const FIXED_IDS: readonly Exclude<CodeThemeId, 'auto'>[] = [
  'one-dark',
  'tokyo-night',
  'tokyo-night-day',
  'github-dark',
  'github-light',
  'catppuccin-mocha',
  'catppuccin-latte',
  'nord',
];
const HEX = /^#[0-9a-f]{6}$/i;

const blocks: CodeBlock[] = [];

function fixedConfig(id: Exclude<CodeThemeId, 'auto'>): CodeBlockConfig {
  return { ...CODE_BLOCK_DEFAULTS, codeTheme: id };
}

function mountBlock(markup: string): { pre: HTMLPreElement; block: CodeBlock } {
  document.body.innerHTML = `<article data-message-item>${markup}</article>`;
  const pre = document.querySelector('pre') as HTMLPreElement;
  const block = new CodeBlock(pre, CODE_BLOCK_DEFAULTS);
  blocks.push(block);
  return { pre, block };
}

afterEach(() => {
  for (const block of blocks) block.dispose();
  blocks.length = 0;
  document.body.replaceChildren();
});

interface Snapshot {
  tags: string[];
  count: number;
  text: string;
  shape: string[];
  attrs: string[][];
}

function snapshot(root: Element): Snapshot {
  const elements = [root, ...root.querySelectorAll('*')];
  return {
    tags: elements.map((el) => el.tagName),
    count: elements.length,
    text: root.textContent ?? '',
    shape: elements.map((el) => `${el.tagName}<${el.parentElement?.tagName ?? '-'}`),
    attrs: elements.map((el) => Array.from(el.attributes, (attr) => attr.name).sort()),
  };
}

function attributeDiff(before: Snapshot, after: Snapshot): { tag: string; added: string[]; removed: string[] }[] {
  const changed: { tag: string; added: string[]; removed: string[] }[] = [];
  for (let i = 0; i < before.count; i++) {
    const added = after.attrs[i].filter((name) => !before.attrs[i].includes(name));
    const removed = before.attrs[i].filter((name) => !after.attrs[i].includes(name));
    if (added.length || removed.length) changed.push({ tag: after.tags[i], added, removed });
  }
  return changed;
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('fixed code themes', () => {
  it('covers exactly the 8 non-auto CodeThemeIds with complete, valid hex palettes', () => {
    expect(CODE_THEMES).toHaveLength(FIXED_IDS.length);
    expect(new Set(CODE_THEMES.map((theme) => theme.id)).size).toBe(FIXED_IDS.length);
    expect(CODE_THEMES.map((theme) => theme.id).sort()).toEqual([...FIXED_IDS].sort());

    const invalid: string[] = [];
    for (const theme of CODE_THEMES) {
      for (const key of REQUIRED_KEYS) {
        const value = theme.palette[key];
        if (typeof value !== 'string' || !HEX.test(value)) invalid.push(`${theme.id}.${key}=${String(value)}`);
      }
    }
    expect(invalid).toEqual([]);
  });

  it('keeps body text (ink on bg) at WCAG AA 4.5:1', () => {
    const failures = CODE_THEMES.flatMap((theme) => {
      const ratio = wcagContrast(hexToRgb(theme.palette.ink), hexToRgb(theme.palette.bg));
      return ratio >= 4.5 ? [] : [`${theme.id} ink/bg = ${ratio.toFixed(2)}:1`];
    });
    expect(failures).toEqual([]);
  });

  it('keeps every token color at least 3:1 against its background', () => {
    const failures: string[] = [];
    for (const theme of CODE_THEMES) {
      const bg = hexToRgb(theme.palette.bg);
      for (const token of TOKENS) {
        const ratio = wcagContrast(hexToRgb(theme.palette[token]), bg);
        if (ratio < 3) failures.push(`${theme.id}.${token} ${theme.palette[token]} = ${ratio.toFixed(2)}:1`);
      }
    }
    expect(failures).toEqual([]);
  });
});

describe('auto code theme', () => {
  it('resolves a complete, deterministic palette for all 9 appearance themes in both tones', () => {
    expect(BUILT_IN_THEMES).toHaveLength(9);
    expect(new Set(BUILT_IN_THEMES.map((theme) => theme.id)).size).toBe(9);

    const failures: string[] = [];
    for (const theme of BUILT_IN_THEMES) {
      for (const tone of ['light', 'dark'] as const) {
        const dark = tone === 'dark';
        const cfg: CodeThemeConfig = {
          ...DEFAULTS,
          ...resolveThemePatch(theme, tone),
          activeThemeId: theme.id,
          codeTheme: 'auto',
        };
        const label = `${theme.id}/${tone}`;
        const palette = resolveCodeTheme(cfg, dark);
        const again = resolveCodeTheme(cfg, dark);
        if (!palette || typeof palette !== 'object') {
          failures.push(`${label}: palette is ${String(palette)}`);
          continue;
        }
        if (JSON.stringify(palette) !== JSON.stringify(again)) failures.push(`${label}: non-deterministic palette`);
        for (const key of REQUIRED_KEYS) {
          const value = palette[key];
          if (!isPhycatColor(value)) failures.push(`${label}.${key}=${String(value)}`);
        }
        const phy = resolvePhycatPalette(cfg, dark);
        expect(palette).toMatchObject({
          bg: phy['code-block-bg'],
          head: phy['code-block-header-bg'],
          kw: phy['code-keyword'],
          ink: phy['code-normal'],
        });
        const state = codeThemeState(cfg);
        if (state.id !== 'auto') failures.push(`${label}: state.id=${state.id}`);
        if (JSON.stringify(state.light) !== JSON.stringify(resolveCodeTheme(cfg, false)))
          failures.push(`${label}: state.light mismatch`);
        if (JSON.stringify(state.dark) !== JSON.stringify(resolveCodeTheme(cfg, true)))
          failures.push(`${label}: state.dark mismatch`);
      }
    }
    expect(failures).toEqual([]);
  });

  it('links imported code colors in auto, but never overrides a manual theme', () => {
    const rec = upsertCustomPhycatPalette({
      label: 'Demo',
      light: {
        'code-block-bg': '#123',
        'code-block-header-bg': 'rgba(0,0,0,.1)',
        'code-keyword': 'hsl(200 80% 50%)',
        'code-important': '#abc',
      },
      dark: { 'code-string': '#af3' },
    })!;
    const cfg = { ...DEFAULTS, phycatCustomId: rec.id };
    const state = codeThemeState(cfg);
    expect(state.light).toMatchObject({
      bg: '#123',
      head: 'rgba(0,0,0,.1)',
      kw: 'hsl(200 80% 50%)',
      important: '#abc',
    });
    expect(state.dark.str).toBe('#af3');
    const { pre, block } = mountBlock('<pre class="shiki"><code><span style="color:#c678dd">const</span></code></pre>');
    block.update(cfg, state);
    expect(pre.dataset.mcbCodeLinked).toBe('true');
    expect(pre.querySelector('span')!.dataset.mcbTok).toBe('kw');
    expect(document.querySelector('#mcb-code-theme')!.textContent).toContain('--mcb-code-kw:hsl(200 80% 50%)');
    for (const t of CODE_THEMES) {
      const fixed = codeThemeState({ ...cfg, codeTheme: t.id });
      expect(fixed).toMatchObject({ linked: false, light: t.palette, dark: t.palette });
      block.update(cfg, fixed);
      expect(pre.hasAttribute('data-mcb-code-linked')).toBe(false);
    }
    const off = codeThemeState({ ...cfg, phycat: false });
    expect(off.linked).toBe(false);
    expect(off.light).toEqual(resolveCodeTheme({ codeTheme: 'auto' }, false));
    localStorage.clear();
  });

  it('uses the existing neutral palettes for the default appearance theme', () => {
    const light = resolveCodeTheme({ codeTheme: 'auto', activeThemeId: 'default' }, false);
    const dark = resolveCodeTheme({ codeTheme: 'auto', activeThemeId: 'default' }, true);

    expect(light).not.toBeUndefined();
    expect(dark).not.toBeUndefined();
    expect(light).toMatchObject({ bg: '#f8f9fb', head: '#f1f3f6', ink: '#475569' });
    expect(dark).toMatchObject({ bg: '#1a1d24', head: '#252933', ink: '#c0c8d4' });
    // No active theme and the default phycat theme also resolve to the neutral pair.
    expect(resolveCodeTheme({ codeTheme: 'auto' }, false)).toEqual(light);
    expect(resolveCodeTheme({ codeTheme: 'auto' }, true)).toEqual(dark);
  });

  it('keeps auto body text at WCAG AA 4.5:1 when a mid-gray AI surface drives the background', () => {
    const failures: string[] = [];
    for (const dark of [false, true]) {
      const cfg: CodeThemeConfig = { ...DEFAULTS, codeTheme: 'auto', activeThemeId: 'claude', msgAiColor: '#999999' };
      const palette = resolveCodeTheme(cfg, dark);
      if (!palette) {
        failures.push(`${dark ? 'dark' : 'light'}: no palette`);
        continue;
      }
      const ratio = wcagContrast(hexToRgb(palette.ink), hexToRgb(palette.bg));
      if (ratio < 4.5)
        failures.push(`${dark ? 'dark' : 'light'} ${palette.ink} on ${palette.bg} = ${ratio.toFixed(2)}:1`);
    }
    expect(failures).toEqual([]);
  });
});

describe('Shiki inline token mapping', () => {
  it('reclassifies mounted tokens on root-only tone changes without touching toolbar state', async () => {
    const root = document.documentElement;
    document.body.innerHTML =
      '<article data-message-item><pre class="shiki"><code><span style="--shiki-light:#c678dd;--shiki-dark:#98c379">x</span></code></pre></article>';
    const span = document.querySelector('code span')!;
    const ctx = { getConfig: () => ({ ...DEFAULTS }), isDark: () => root.classList.contains('mcb-dark') };
    const changes: MutationRecord[] = [];
    const writes = new MutationObserver((batch) => changes.push(...batch));
    try {
      codeBlockPlugin.init!(ctx);
      await tick();
      expect(span.getAttribute('data-mcb-tok')).toBe('kw');
      const bar = document.querySelector('.mcb-code-bar')!;
      writes.observe(bar, { subtree: true, childList: true, attributes: true });
      root.classList.add('mcb-dark');
      await tick();
      expect(span.getAttribute('data-mcb-tok')).toBe('str');
      root.classList.remove('mcb-dark');
      await tick();
      expect(span.getAttribute('data-mcb-tok')).toBe('kw');
      expect(document.querySelector('.mcb-code-bar')).toBe(bar);
      expect([...changes, ...writes.takeRecords()]).toEqual([]);
    } finally {
      writes.disconnect();
      codeBlockPlugin.dispose!();
      root.classList.remove('mcb-dark');
    }
  });

  it('only adds data-mcb-tok while preserving node count, text and parent structure', () => {
    document.body.innerHTML =
      '<article data-message-item><pre><code>' +
      '<span style="--shiki-light:#c678dd;--shiki-dark:#98c379">const</span> ' +
      '<span style="color:#d19a66">42</span> ' +
      '<span style="color:transparent">x</span>' +
      '</code></pre></article>';
    const pre = document.querySelector('pre')!;
    const spans = [...pre.querySelectorAll('span')];
    const before = snapshot(pre);

    const written = applyShikiTokens(pre, 'one-dark');
    const after = snapshot(pre);

    expect(written).toBe(2);
    expect(after.count).toBe(before.count);
    expect(after.text).toBe(before.text);
    expect(after.shape).toEqual(before.shape);
    // one-dark is dark: --shiki-dark wins over --shiki-light.
    expect(spans[0].dataset.mcbTok).toBe('str');
    expect(spans[1].dataset.mcbTok).toBe('num');
    expect(spans[2].hasAttribute('data-mcb-tok')).toBe(false);
    expect(attributeDiff(before, after)).toEqual([
      { tag: 'SPAN', added: ['data-mcb-tok'], removed: [] },
      { tag: 'SPAN', added: ['data-mcb-tok'], removed: [] },
    ]);
  });

  it('selects --shiki-light for light themes and falls back to the inline color', () => {
    document.body.innerHTML =
      '<pre><code>' +
      '<span style="--shiki-light:#c678dd;--shiki-dark:#98c379">const</span>' +
      '<span style="color:#d19a66">42</span>' +
      '</code></pre>';
    const pre = document.querySelector('pre')!;
    const spans = [...pre.querySelectorAll('span')];

    expect(applyShikiTokens(pre, 'github-light')).toBe(2);
    expect(spans[0].dataset.mcbTok).toBe('kw');
    expect(spans[1].dataset.mcbTok).toBe('num');
  });

  it('reclassifies existing spans when switching between fixed themes', () => {
    document.body.innerHTML =
      '<pre><code><span style="--shiki-light:#c678dd;--shiki-dark:#98c379">const</span></code></pre>';
    const pre = document.querySelector('pre')!;
    const span = pre.querySelector('span')!;

    expect(applyShikiTokens(pre, 'one-dark')).toBe(1);
    expect(span.dataset.mcbTok).toBe('str');
    expect(applyShikiTokens(pre, 'github-light')).toBe(1);
    expect(span.dataset.mcbTok).toBe('kw');
  });

  it('performs zero attribute writes when the same input is mapped twice', async () => {
    document.body.innerHTML =
      '<pre><code><span style="color:#c678dd">const</span><span style="color:#98c379">x</span></code></pre>';
    const pre = document.querySelector('pre')!;
    const records: MutationRecord[] = [];
    const observer = new MutationObserver((batch) => records.push(...batch));
    observer.observe(pre, { subtree: true, attributes: true, attributeFilter: ['data-mcb-tok'] });

    expect(applyShikiTokens(pre, 'one-dark')).toBe(2);
    await tick();
    expect(records.length).toBeGreaterThan(0);

    records.length = 0;
    expect(applyShikiTokens(pre, 'one-dark')).toBe(0);
    await tick();
    expect(records).toEqual([]);
    observer.disconnect();
  });

  it('does not tag colors it cannot classify', () => {
    document.body.innerHTML =
      '<pre><code>' +
      '<span style="color:transparent">a</span>' +
      '<span style="color:currentcolor">b</span>' +
      '<span style="color:var(--unset)">c</span>' +
      '</code></pre>';
    const pre = document.querySelector('pre')!;

    expect(applyShikiTokens(pre, 'one-dark')).toBe(0);
    expect(pre.querySelectorAll('[data-mcb-tok]')).toHaveLength(0);
    expect(classifyTokenColor('transparent')).toBeNull();
    expect(classifyTokenColor('currentcolor')).toBeNull();
    expect(classifyTokenColor('')).toBeNull();
  });

  it('removes every data-mcb-tok attribute when the block is disposed', () => {
    const { pre, block } = mountBlock(
      '<pre><code><span style="color:#c678dd">const</span><span style="color:#98c379">x</span></code></pre>',
    );
    const cfg = fixedConfig('one-dark');
    block.update(cfg, codeThemeState(cfg));
    expect(pre.querySelectorAll('[data-mcb-tok]').length).toBe(2);

    block.dispose();
    expect(pre.querySelectorAll('[data-mcb-tok]')).toHaveLength(0);
  });
});

describe('theme switching', () => {
  it('marks pre and bar, keeps one style element, and clears inline tokens back to auto', () => {
    const { pre, block } = mountBlock(
      '<pre><code><span style="--shiki-light:#c678dd;--shiki-dark:#98c379">const</span>' +
        '<span style="color:#d19a66">42</span></code></pre>',
    );
    const fixed = fixedConfig('one-dark');
    block.update(fixed, codeThemeState(fixed));

    const bar = pre.previousElementSibling as HTMLElement;
    expect(bar).not.toBeNull();
    expect(bar.classList.contains('mcb-code-bar')).toBe(true);
    expect(pre.getAttribute('data-mcb-code-theme')).toBe('one-dark');
    expect(bar.getAttribute('data-mcb-code-theme')).toBe('one-dark');
    expect(pre.querySelectorAll('[data-mcb-tok]')).toHaveLength(2);

    const style = () => document.querySelectorAll<HTMLStyleElement>('style#mcb-code-theme');
    expect(style()).toHaveLength(1);
    expect(style()[0].dataset.mcbGen).toBe('1');
    expect(style()[0].textContent).toContain('[data-mcb-code-theme="one-dark"]');

    // Re-applying the same theme must not create a second style element.
    block.update(fixed, codeThemeState(fixed));
    expect(style()).toHaveLength(1);

    const auto: CodeBlockConfig = { ...CODE_BLOCK_DEFAULTS, codeTheme: 'auto' };
    block.update(auto, codeThemeState(auto));

    expect(pre.getAttribute('data-mcb-code-theme')).toBe('auto');
    expect(bar.getAttribute('data-mcb-code-theme')).toBe('auto');
    expect(pre.getAttribute('data-mcb-code-auto-light')).toBe('auto-light');
    expect(pre.getAttribute('data-mcb-code-auto-dark')).toBe('auto-dark');
    expect(pre.querySelectorAll('[data-mcb-tok]')).toHaveLength(0);
    expect(style()).toHaveLength(1);
    expect(style()[0].textContent).toContain('[data-mcb-code-theme="auto"][data-mcb-code-auto-light="auto-light"]');

    block.dispose();
    expect(style()).toHaveLength(0);
    expect(pre.hasAttribute('data-mcb-code-theme')).toBe(false);
    expect(pre.hasAttribute('data-mcb-code-auto-light')).toBe(false);
    expect(bar.hasAttribute('data-mcb-code-theme')).toBe(false);
    expect(bar.isConnected).toBe(false);
  });

  it('scopes syntax token overrides away from auto mode and refreshes the auto tile preview on sync', () => {
    const css = buildCodeThemeCss();
    expect(css).toContain('pre[data-mcb-code]:not([data-mcb-code-theme="auto"]) :is(.hljs-keyword');
    expect(css).not.toContain('\npre[data-mcb-code] .hljs-keyword');

    const cfg = { ...DEFAULTS, codeTheme: 'auto' as CodeThemeId };
    const { controls, sync } = createCodeBlockControls(cfg, () => {});
    const preview = controls.querySelector<HTMLElement>(
      '.mcb-code-theme-tile[data-code-theme="auto"] .mcb-code-theme-preview',
    )!;
    const initialBg = preview.style.background;

    document.documentElement.classList.add('mcb-dark');
    try {
      sync();
      expect(preview.style.background).not.toBe(initialBg);
    } finally {
      document.documentElement.classList.remove('mcb-dark');
    }
  });
});

describe('property: token color classification', () => {
  it('never throws, returns a valid token or null, and is deterministic for random hex colors', () => {
    const valid = new Set<string>(TOKENS);
    forAll(
      arb.hexColor(),
      (hex) => {
        const first = classifyTokenColor(hex);
        const second = classifyTokenColor(hex);
        if (first !== null && !valid.has(first)) throw new Error(`invalid token ${String(first)} for ${hex}`);
        if (second !== first)
          throw new Error(`non-deterministic result for ${hex}: ${String(first)} vs ${String(second)}`);
      },
      { runs: 500, seed: 0x51c0de },
    );
  });
});
