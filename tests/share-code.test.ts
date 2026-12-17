// @vitest-environment happy-dom
/**
 * Share-code encoding / decoding and import safety.
 *
 * Covers the MUSE1 (deflate-raw) / MUSE1R (raw base64url) wire format, the
 * visual-only delta contract, hostile input handling, the custom-CSS sharing
 * policy and the settings import flow. Everything is deterministic: PBT
 * uses fixed seeds and no network / clock is involved.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ALL_CONFIG_KEYS, DEFAULTS, MAX_CUSTOM_CSS, sanitizeConfigPatch } from '../src/config/defaults';
import { BG_PRESETS, FONT_PRESETS, MONO_PRESETS, PHYCAT_THEMES } from '../src/config/presets';
import { BUILT_IN_THEMES, loadThemeBackups, resolveThemePatch, THEME_KEYS } from '../src/config/theme-bundles';
import { exportConfigToJson, parseImportedConfig } from '../src/core/config-io';
import { loadCustomPhycatPalettes, saveCustomPhycatPalettes } from '../src/config/phycat-palettes';
import {
  decodeThemeShareCode,
  encodeThemeShareCode,
  isThemeShareCode,
  MAX_SHARE_CODE_LENGTH,
  parseConfigInput,
} from '../src/core/share-code';
import { loadConfig } from '../src/core/storage';
import { CODE_THEMES } from '../src/features/code-block/theme';
import { mountSettings } from '../src/ui/settings';
import type { MuseConfig } from '../src/types/config';
import { arb, createRng, forAll, type Arb, type Rng } from './pbt';

/** Mirrors the documented share surface: visual theme keys minus machine-local wallpaper markers, plus codeTheme. */
const SHARE_KEYS = [
  ...THEME_KEYS.filter((key) => key !== 'bgHasLocal' && key !== 'bgLocalMeta' && key !== 'phycatCustomId'),
  'codeTheme',
] as const;
type ShareKey = (typeof SHARE_KEYS)[number];

const NON_VISUAL_KEYS = [
  'width',
  'activeThemeId',
  'themeMode',
  'entryMode',
  'settingsPeek',
  'customCss',
  'customCssEnabled',
  'customCssLive',
  'bgHasLocal',
  'bgLocalMeta',
  'timeline',
  'timelinePosition',
  'timelineTrigger',
  'timelineOffset',
  'timelineWidth',
  'timelineCompact',
  'codeBlocks',
  'codeMacDots',
  'codeLineNumbers',
  'codeWrap',
  'codeFoldAfter',
] as const;

const CODE_THEME_IDS: readonly string[] = ['auto', ...CODE_THEMES.map((theme) => theme.id)];
const VALID_CODE_THEMES = new Set<string>(CODE_THEME_IDS);

function makeConfig(patch: Partial<MuseConfig> = {}): MuseConfig {
  return { ...DEFAULTS, ...patch };
}

/** The exact delta the encoder is required to serialize. */
function visualDelta(cfg: MuseConfig): Partial<MuseConfig> {
  const delta: Partial<Record<ShareKey, unknown>> = {};
  for (const key of SHARE_KEYS) if (cfg[key] !== DEFAULTS[key]) delta[key] = cfg[key];
  return delta as Partial<MuseConfig>;
}

/** Craft the raw (uncompressed) wire format so decoder-only guards can be exercised directly. */
function rawShareCode(payload: unknown): string {
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const bytes = new TextEncoder().encode(text);
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return `MUSE1R:${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

// ---------------------------------------------------------------------------
// Deterministic sample corpus
// ---------------------------------------------------------------------------

const candidates = new Map<ShareKey, unknown[]>();
function addCandidate(key: ShareKey, ...values: unknown[]): void {
  const list = candidates.get(key) ?? [];
  for (const value of values) if (!list.includes(value)) list.push(value);
  candidates.set(key, list);
}

// Every value that appears in the shipped defaults or in any built-in theme is valid.
for (const key of SHARE_KEYS) addCandidate(key, DEFAULTS[key]);
for (const theme of BUILT_IN_THEMES) {
  for (const tone of ['light', 'dark'] as const) {
    const patch = resolveThemePatch(theme, tone) as unknown as Record<string, unknown>;
    for (const key of SHARE_KEYS) if (key in patch) addCandidate(key, patch[key]);
  }
}

const VALID_ENUMS: Partial<Record<ShareKey, readonly string[]>> = {
  bgMode: ['off', 'preset', 'color', 'image'],
  bgPreset: BG_PRESETS.map((preset) => preset.id),
  bgScope: ['chat', 'global'],
  bgOverlayTone: ['auto', 'light', 'dark'],
  bgFit: ['cover', 'contain', 'tile'],
  bgPos: ['center', 'top', 'bottom'],
  msgPreset: ['auto', 'frosted', 'crystal', 'tinted', 'paper', 'minimal', 'custom'],
  msgAiMode: ['auto', 'color', 'gradient', 'transparent'],
  msgUserMode: ['auto', 'color', 'gradient', 'native'],
  msgBorder: ['none', 'subtle', 'luminous'],
  msgShadow: ['none', 'soft', 'float'],
  phycatTheme: PHYCAT_THEMES.map((theme) => theme.id),
  fontPreset: FONT_PRESETS.map((preset) => preset.id),
  monoPreset: MONO_PRESETS.map((preset) => preset.id),
  fontScope: ['chat', 'global'],
  timelineStyle: ['glass', 'solid'],
  timelineMode: ['auto', 'color', 'gradient', 'transparent'],
  timelineBorder: ['none', 'subtle', 'luminous'],
  timelineShadow: ['none', 'soft', 'float'],
  panelMode: ['auto', 'color', 'gradient', 'transparent'],
  panelBorder: ['none', 'subtle', 'luminous'],
  panelShadow: ['none', 'soft', 'float'],
  codeTheme: CODE_THEME_IDS,
};
for (const [key, values] of Object.entries(VALID_ENUMS)) addCandidate(key as ShareKey, ...(values ?? []));

const NUMERIC_EDGES: Partial<Record<ShareKey, readonly number[]>> = {
  bgOverlay: [0, 45, 90],
  bgToneOverlay: [0, 45, 90],
  bgBlur: [0, 12, 24],
  msgAiOpacity: [0, 64, 100],
  msgUserOpacity: [10, 22, 100],
  msgBlur: [0, 16, 32],
  msgSaturate: [100, 145, 200],
  msgRadius: [6, 16, 26],
  fontSize: [0, 13, 15.5, 20],
  fontWeight: [300, 400, 650, 700],
  lineHeight: [0, 1.4, 1.78, 2.1],
  letterSpacing: [0, 0.005, 0.08],
  timelineOpacity: [0, 40, 70, 100],
  timelineBlur: [0, 12, 26, 32],
  timelineSaturate: [100, 145, 160, 200],
  timelineRadius: [6, 16, 20, 26],
  panelOpacity: [0, 40, 70, 100],
  panelBlur: [0, 12, 26, 32],
  panelSaturate: [100, 145, 160, 200],
  panelRadius: [6, 16, 20, 26],
};
for (const [key, values] of Object.entries(NUMERIC_EDGES)) addCandidate(key as ShareKey, ...(values ?? []));

addCandidate('customFont', 'LXGW WenKai', 'PingFang SC, serif', '自定义字体名');
addCandidate('customMono', 'JetBrains Mono', 'Fira Code');
addCandidate('customFontUrl', 'https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap');
addCandidate('bgImageUrl', 'https://example.com/wallpaper.webp?x=1&y=2');
for (const key of [
  'bgColor',
  'msgAiColor',
  'msgAiColor2',
  'msgUserColor',
  'msgUserColor2',
  'timelineColor',
  'timelineColor2',
  'panelColor',
  'panelColor2',
] as const) {
  addCandidate(key, '#ffffff', '#000000', '#aabbcc', '#123456');
}

const COLOR_KEYS = new Set<ShareKey>([
  'bgColor',
  'msgAiColor',
  'msgAiColor2',
  'msgUserColor',
  'msgUserColor2',
  'timelineColor',
  'timelineColor2',
  'panelColor',
  'panelColor2',
]);
const TEXT_KEYS = new Set<ShareKey>(['customFont', 'customMono', 'customFontUrl', 'bgImageUrl']);
const TEXT_ARB = arb.string({ maxLength: 24 });
const KEY_ARB = arb.constantFrom(...SHARE_KEYS);

/** Seeded generator for sanitized visual patches (all values valid & canonical). */
function generateVisualPatch(rng: Rng): Partial<MuseConfig> {
  const raw: Record<string, unknown> = {};
  for (const key of SHARE_KEYS) {
    if (rng.bool()) continue;
    let value: unknown;
    if (COLOR_KEYS.has(key) && rng.bool()) value = arb.hexColor().generate(rng);
    else if (TEXT_KEYS.has(key) && rng.bool()) value = TEXT_ARB.generate(rng);
    else {
      const values = candidates.get(key)!;
      value = values[rng.int(0, values.length - 1)];
    }
    raw[key] = value;
  }
  // Always exercise at least one key.
  if (Object.keys(raw).length === 0) {
    const key = KEY_ARB.generate(rng);
    const values = candidates.get(key)!;
    raw[key] = values[rng.int(0, values.length - 1)];
  }
  return sanitizeConfigPatch(raw, SHARE_KEYS).patch as Partial<MuseConfig>;
}

const visualPatchArb: Arb<Partial<MuseConfig>> = {
  generate: generateVisualPatch,
  shrink: () => [],
};

/** One explicit config with every visual key set to a non-default value. */
function kitchenSinkConfig(): MuseConfig {
  const visual = sanitizeConfigPatch(
    {
      bubbles: false,
      polish: false,
      bgMode: 'image',
      bgPreset: 'forest-ink',
      bgColor: '#123456',
      bgImageUrl: 'https://example.com/wall.webp',
      bgScope: 'chat',
      bgOverlay: 90,
      bgToneOverlay: 90,
      bgOverlayTone: 'dark',
      bgBlur: 24,
      bgFit: 'tile',
      bgPos: 'bottom',
      bgGlass: false,
      msgPreset: 'custom',
      msgAiMode: 'gradient',
      msgAiColor: '#123456',
      msgAiColor2: '#abcdef',
      msgAiOpacity: 0,
      msgUserMode: 'native',
      msgUserColor: '#000000',
      msgUserColor2: '#ffffff',
      msgUserOpacity: 100,
      msgBlur: 32,
      msgSaturate: 200,
      msgRadius: 26,
      msgBorder: 'none',
      msgShadow: 'float',
      msgSyncComposer: false,
      phycat: false,
      phycatTheme: 'terracotta',
      phycatH1Align: 'center',
      phycatH2Style: 'capsule',
      phycatCallout: false,
      phycatMark: false,
      phycatHeading: false,
      phycatWatermark: false,
      fontPreset: 'custom',
      customFont: 'Test Font',
      monoPreset: 'custom',
      customMono: 'Test Mono',
      fontScope: 'chat',
      fontSize: 20,
      fontWeight: 650,
      lineHeight: 2.1,
      letterSpacing: 0.08,
      loadWebFont: false,
      customFontUrl: 'https://example.com/font.css',
      timelineStyle: 'solid',
      timelineFollow: false,
      timelineMode: 'gradient',
      timelineColor: '#123456',
      timelineColor2: '#abcdef',
      timelineOpacity: 40,
      timelineBlur: 12,
      timelineSaturate: 160,
      timelineRadius: 20,
      timelineBorder: 'luminous',
      timelineShadow: 'float',
      panelEnabled: false,
      panelFollow: false,
      panelMode: 'gradient',
      panelColor: '#123456',
      panelColor2: '#abcdef',
      panelOpacity: 40,
      panelBlur: 12,
      panelSaturate: 160,
      panelRadius: 20,
      panelBorder: 'luminous',
      panelShadow: 'float',
      rowActive: false,
      rowActiveStyle: 'bar',
      rowActiveOpacity: 40,
      codeTheme: 'catppuccin-latte',
    },
    SHARE_KEYS,
  ).patch as Partial<MuseConfig>;

  return makeConfig({
    ...visual,
    // Non-visual fields must never leak into a share code.
    width: 1320,
    activeThemeId: 'claude',
    themeMode: 'dark',
    entryMode: 'topbar',
    settingsPeek: true,
    customCss: '.private { color: red; }',
    customCssEnabled: true,
    customCssLive: true,
    bgHasLocal: true,
    bgLocalMeta: 'wall.png · 1.2 MB',
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.replaceChildren();
  document.head.replaceChildren();
});

// ---------------------------------------------------------------------------
// 1. Round-trip equivalence
// ---------------------------------------------------------------------------

describe('share code round-trip', () => {
  it('round-trips every built-in theme, a kitchen-sink config and seeded random visual configs', async () => {
    const configs: MuseConfig[] = [makeConfig(), kitchenSinkConfig()];
    for (const theme of BUILT_IN_THEMES) {
      for (const tone of ['light', 'dark'] as const) {
        const cfg = makeConfig();
        Object.assign(cfg, resolveThemePatch(theme, tone));
        configs.push(cfg);
      }
    }

    const rng = createRng(0x5a4e1234);
    for (let i = 0; i < 24; i++) configs.push(makeConfig(generateVisualPatch(rng)));

    for (const cfg of configs) {
      const expected = visualDelta(cfg);
      const code = await encodeThemeShareCode(cfg);
      const decoded = await decodeThemeShareCode(code);

      expect(decoded.ok).toBe(true);
      if (!decoded.ok) continue;
      expect(decoded.includesCss).toBe(false);
      // External URLs round-trip through the pending-confirmation list, never straight into the patch.
      const { customFontUrl, bgImageUrl, ...expectedPatch } = expected;
      expect(decoded.patch).toEqual(expectedPatch);
      const pendingUrls = (decoded.pendingExternal ?? []).flatMap((p) => p.urls);
      for (const u of [customFontUrl, bgImageUrl]) if (u?.startsWith('https://')) expect(pendingUrls).toContain(u);
      expect(decoded.patch).not.toHaveProperty('bgHasLocal');
      expect(decoded.patch).not.toHaveProperty('bgLocalMeta');
      for (const key of NON_VISUAL_KEYS) expect(decoded.patch).not.toHaveProperty(key);
    }

    // The kitchen-sink sample must actually exercise every visual key.
    const sinkDelta = visualDelta(kitchenSinkConfig());
    expect(Object.keys(sinkDelta).sort()).toEqual([...SHARE_KEYS].sort());
  });

  it('synchronously extracts only changed visual keys for arbitrary patches (PBT)', () => {
    const assertDeltaExtraction = (patch: Partial<MuseConfig>): void => {
      const cfg = makeConfig(patch);
      const delta = visualDelta(cfg);

      for (const key of SHARE_KEYS) {
        const present = Object.hasOwn(delta, key);
        if (present !== (cfg[key] !== DEFAULTS[key])) throw new Error(`delta mismatch for ${key}`);
      }
      for (const key of Object.keys(delta)) {
        if (!(SHARE_KEYS as readonly string[]).includes(key)) throw new Error(`non-share key leaked: ${key}`);
      }
      for (const key of NON_VISUAL_KEYS) {
        if (Object.hasOwn(delta, key)) throw new Error(`non-visual key leaked: ${key}`);
      }

      const rebuilt = makeConfig(delta);
      for (const key of SHARE_KEYS) {
        if (rebuilt[key] !== cfg[key]) throw new Error(`rebuilt mismatch for ${key}`);
      }
      if (JSON.stringify(JSON.parse(JSON.stringify(delta))) !== JSON.stringify(delta)) {
        throw new Error('delta is not JSON-stable');
      }
    };

    // Deterministic seeded corpus via createRng ...
    const rng = createRng(0x5a4e0003);
    for (let i = 0; i < 64; i++) assertDeltaExtraction(generateVisualPatch(rng));
    // ... plus the shrinking-aware forAll property using the same arb generator.
    forAll(visualPatchArb, assertDeltaExtraction, { runs: 200, seed: 0x5a4e0001 });
  });
});

// ---------------------------------------------------------------------------
// 2. Delta-only payloads
// ---------------------------------------------------------------------------

describe('share code only carries visual deltas', () => {
  it('encodes the default config as an empty patch', async () => {
    const decoded = await decodeThemeShareCode(await encodeThemeShareCode(DEFAULTS));
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.patch).toEqual({});
      expect(decoded.includesCss).toBe(false);
    }
  });

  it('drops width, activeThemeId, themeMode, entryMode, local wallpaper flags and CSS by default', async () => {
    const cfg = makeConfig({
      width: 1320,
      activeThemeId: 'claude',
      themeMode: 'dark',
      entryMode: 'topbar',
      settingsPeek: true,
      customCss: '.private { color: red; }',
      customCssEnabled: true,
      customCssLive: true,
      bgHasLocal: true,
      bgLocalMeta: 'wall.png · 1.2 MB',
    });
    const decoded = await decodeThemeShareCode(await encodeThemeShareCode(cfg));
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;

    expect(decoded.patch).toEqual({});
    for (const key of NON_VISUAL_KEYS) expect(decoded.patch).not.toHaveProperty(key);
  });

  it('degrades a local-only wallpaper instead of sharing an image mode without a source', async () => {
    const decoded = await decodeThemeShareCode(
      await encodeThemeShareCode(makeConfig({ bgMode: 'image', bgHasLocal: true, bgImageUrl: '' })),
    );
    expect(decoded.ok).toBe(true);
    if (decoded.ok) expect(decoded.patch).toEqual({ bgMode: 'off' });
  });

  it('keeps a minimal patch when only visual keys differ', async () => {
    const decoded = await decodeThemeShareCode(
      await encodeThemeShareCode(makeConfig({ bubbles: false, codeTheme: 'nord' })),
    );
    expect(decoded.ok).toBe(true);
    if (decoded.ok) expect(decoded.patch).toEqual({ bubbles: false, codeTheme: 'nord' });
  });
});

// ---------------------------------------------------------------------------
// 3. Prefix and compression fallback
// ---------------------------------------------------------------------------

describe('share code prefix and compression fallback', () => {
  it('uses MUSE1: with CompressionStream, MUSE1R: without it, and both decode identically', async () => {
    const cfg = makeConfig({ bgMode: 'preset', bgPreset: 'deep-ocean', codeTheme: 'tokyo-night', msgRadius: 22 });
    const expected = visualDelta(cfg);

    expect(typeof globalThis.CompressionStream).toBe('function');
    const deflated = await encodeThemeShareCode(cfg);
    expect(deflated.startsWith('MUSE1:')).toBe(true);

    let raw = '';
    vi.stubGlobal('CompressionStream', undefined);
    try {
      expect(typeof globalThis.CompressionStream).toBe('undefined');
      raw = await encodeThemeShareCode(cfg);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(raw.startsWith('MUSE1R:')).toBe(true);

    const [fromDeflate, fromRaw] = await Promise.all([decodeThemeShareCode(deflated), decodeThemeShareCode(raw)]);
    for (const result of [fromDeflate, fromRaw]) {
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.patch).toEqual(expected);
    }

    // Compression availability only affects encoding; a deflated code still decodes without CompressionStream.
    vi.stubGlobal('CompressionStream', undefined);
    try {
      const stillDecodes = await decodeThemeShareCode(deflated);
      expect(stillDecodes.ok).toBe(true);
      if (stillDecodes.ok) expect(stillDecodes.patch).toEqual(expected);
    } finally {
      vi.unstubAllGlobals();
    }

    expect(isThemeShareCode(`  ${deflated}  `)).toBe(true);
    expect(isThemeShareCode(raw)).toBe(true);
    expect(isThemeShareCode('')).toBe(false);
    expect(isThemeShareCode('MUSE2:abc')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 4. Malformed input
// ---------------------------------------------------------------------------

describe('malformed input is rejected without throwing', () => {
  const rng = createRng(0xbadc0de);
  const randomChars = 'abcdefghijklmnopqrstuvwxyz0123456789:/{}[] ';
  const randomText = Array.from({ length: 96 }, () => randomChars[rng.int(0, randomChars.length - 1)]).join('');

  const cases: readonly (readonly [string, string])[] = [
    ['empty string', ''],
    ['whitespace only', '   \n\t '],
    ['random string', randomText],
    ['prefix without payload', 'MUSE1:   '],
    ['invalid base64 payload', 'MUSE1:!!!!not-base64!!!!'],
    ['oversized share code', `MUSE1R:${'A'.repeat(MAX_SHARE_CODE_LENGTH)}`],
    ['oversized garbage', 'x'.repeat(MAX_SHARE_CODE_LENGTH * 2)],
    ['JSON array', '[{"bubbles":false}]'],
    ['JSON null fields', '{"bubbles":null,"width":null,"codeTheme":null}'],
    ['JSON primitive', '42'],
  ];

  for (const [name, text] of cases) {
    it(`rejects ${name} with ok:false`, async () => {
      await expect(decodeThemeShareCode(text)).resolves.toMatchObject({ ok: false });
      await expect(parseConfigInput(text)).resolves.toMatchObject({ ok: false });
    });
  }

  it('rejects a structurally valid share code whose fields are all null', async () => {
    const code = await encodeThemeShareCode({
      ...DEFAULTS,
      bubbles: null as unknown as boolean,
      codeTheme: null as unknown as MuseConfig['codeTheme'],
    });
    await expect(decodeThemeShareCode(code)).resolves.toMatchObject({ ok: false });
    await expect(parseConfigInput(code)).resolves.toMatchObject({ ok: false });
  });

  it('rejects share-code payloads that are arrays, null-only, unknown-only or non-JSON', async () => {
    // encodeThemeShareCode only serializes whitelisted keys, so craft the raw wire format directly.
    const payloads = [
      '[{"bubbles":false}]',
      '{"bubbles":null,"width":null,"codeTheme":null}',
      '{"__museUnknown":"nope"}',
      'this is not json',
    ];
    for (const payload of payloads) {
      await expect(decodeThemeShareCode(rawShareCode(payload))).resolves.toMatchObject({ ok: false });
    }
  });
});

// ---------------------------------------------------------------------------
// 5. Custom CSS safety policy
// ---------------------------------------------------------------------------

describe('custom CSS sharing policy', () => {
  const css = '.shared { color: #123456; }';

  it('does not include custom CSS by default', async () => {
    const cfg = makeConfig({ customCss: css, customCssEnabled: true, customCssLive: true });
    const decoded = await decodeThemeShareCode(await encodeThemeShareCode(cfg));
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;

    expect(decoded.includesCss).toBe(false);
    expect(decoded.patch).not.toHaveProperty('customCss');
    expect(decoded.patch).not.toHaveProperty('customCssEnabled');
    expect(decoded.patch).not.toHaveProperty('customCssLive');
  });

  it('includes CSS only with includeCss and forces it off by default', async () => {
    const cfg = makeConfig({ customCss: css, customCssEnabled: true, customCssLive: true });
    const decoded = await decodeThemeShareCode(await encodeThemeShareCode(cfg, { includeCss: true }));
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;

    expect(decoded.includesCss).toBe(true);
    expect(decoded.patch.customCss).toBe(css);
    expect(decoded.patch.customCssEnabled).toBe(false);
    expect(decoded.patch.customCssLive).toBe(false);
  });

  it('treats an explicit empty customCss as CSS-bearing on share and JSON imports', async () => {
    const decoded = await decodeThemeShareCode(rawShareCode({ customCss: '' }));
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.includesCss).toBe(true);
    expect(decoded.patch.customCss).toBe('');
    expect(decoded.patch.customCssEnabled).toBe(false);
    expect(decoded.patch.customCssLive).toBe(false);

    const json = await parseConfigInput(JSON.stringify({ bubbles: false, customCss: '' }));
    expect(json.ok).toBe(true);
    if (json.ok) {
      expect(json.via).toBe('json');
      expect(json.includesCss).toBe(true);
      expect(json.patch.customCss).toBe('');
    }
  });

  it('truncates customCss beyond MAX_CUSTOM_CSS on every import path', async () => {
    const oversized = 'a'.repeat(MAX_CUSTOM_CSS + 4096);

    const direct = sanitizeConfigPatch({ customCss: oversized }, ['customCss']);
    expect(direct.patch.customCss).toHaveLength(MAX_CUSTOM_CSS);

    const json = parseImportedConfig(JSON.stringify({ bubbles: false, customCss: oversized }));
    expect(json.ok).toBe(true);
    if (json.ok) expect(json.patch.customCss).toHaveLength(MAX_CUSTOM_CSS);

    // Highly compressible CSS keeps the deflated share code under MAX_SHARE_CODE_LENGTH.
    const code = await encodeThemeShareCode(makeConfig({ customCss: oversized }), { includeCss: true });
    expect(code.length).toBeLessThan(MAX_SHARE_CODE_LENGTH);
    const decoded = await decodeThemeShareCode(code);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.includesCss).toBe(true);
    expect(decoded.patch.customCss).toHaveLength(MAX_CUSTOM_CSS);
    expect(decoded.patch.customCssEnabled).toBe(false);
    expect(decoded.patch.customCssLive).toBe(false);
  });

  it('keeps a max-length incompressible CSS share code importable', async () => {
    const rng = createRng(0x5a4e0c55);
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let css = '';
    for (let i = 0; i < MAX_CUSTOM_CSS; i++) css += chars[rng.int(0, chars.length - 1)];

    const code = await encodeThemeShareCode(makeConfig({ customCss: css }), { includeCss: true });
    expect(code.length).toBeLessThanOrEqual(MAX_SHARE_CODE_LENGTH);
    const decoded = await decodeThemeShareCode(code);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) expect(decoded.patch.customCss).toBe(css);
  });
});

// ---------------------------------------------------------------------------
// 6. Sanitizer idempotence for the new fields
// ---------------------------------------------------------------------------

describe('sanitize idempotence with codeTheme and custom CSS', () => {
  it('is idempotent on arbitrary patches and never accepts an invalid codeTheme (PBT)', () => {
    const hostile = arb.record({
      codeTheme: arb.jsonValue(1),
      customCss: arb.jsonValue(1),
      customCssEnabled: arb.jsonValue(1),
      customCssLive: arb.jsonValue(1),
      bubbles: arb.jsonValue(1),
      bgMode: arb.jsonValue(1),
      width: arb.jsonValue(1),
      msgRadius: arb.jsonValue(1),
    });

    forAll(
      hostile,
      (raw) => {
        const first = sanitizeConfigPatch(raw, ALL_CONFIG_KEYS);
        const second = sanitizeConfigPatch(first.patch, ALL_CONFIG_KEYS);

        expect(second.patch).toEqual(first.patch);
        expect(second.matched).toBe(first.matched);
        const codeTheme = first.patch.codeTheme;
        if (codeTheme !== undefined && !VALID_CODE_THEMES.has(codeTheme)) {
          throw new Error(`invalid codeTheme accepted: ${String(codeTheme)}`);
        }
      },
      { runs: 300, seed: 0x5a4e0002 },
    );
  });

  it('ignores illegal codeTheme values and accepts every valid id', () => {
    for (const bad of ['solarized-dark', 'nord ', '', 'Auto', 42, null, true, [], {}]) {
      expect(sanitizeConfigPatch({ codeTheme: bad }, ['codeTheme'])).toEqual({ patch: {}, matched: 0 });
    }
    for (const id of CODE_THEME_IDS) {
      expect(sanitizeConfigPatch({ codeTheme: id }, ['codeTheme'])).toEqual({
        patch: { codeTheme: id },
        matched: 1,
      });
    }
  });
});

// ---------------------------------------------------------------------------
// 7. parseConfigInput auto-detection and settings import flow
// ---------------------------------------------------------------------------

describe('parseConfigInput auto-detection', () => {
  it('recognises share codes, bundles and bare JSON, reporting via and includesCss', async () => {
    const cfg = makeConfig({ bgMode: 'preset', bgPreset: 'deep-ocean', codeTheme: 'nord' });

    const share = await parseConfigInput(await encodeThemeShareCode(cfg));
    expect(share.ok).toBe(true);
    if (share.ok) {
      expect(share.via).toBe('share');
      expect(share.includesCss).toBe(false);
      expect(share.patch).toMatchObject({ bgMode: 'preset', bgPreset: 'deep-ocean', codeTheme: 'nord' });
    }

    const shareWithCss = await parseConfigInput(
      await encodeThemeShareCode(makeConfig({ customCss: '.x { color: red; }' }), { includeCss: true }),
    );
    expect(shareWithCss.ok).toBe(true);
    if (shareWithCss.ok) {
      expect(shareWithCss.via).toBe('share');
      expect(shareWithCss.includesCss).toBe(true);
      expect(shareWithCss.patch.customCss).toBe('.x { color: red; }');
      expect(shareWithCss.patch.customCssEnabled).toBe(false);
      expect(shareWithCss.patch.customCssLive).toBe(false);
    }

    const bundle = await parseConfigInput(exportConfigToJson(makeConfig({ width: 1320, bgColor: '#aabbcc' })));
    expect(bundle.ok).toBe(true);
    if (bundle.ok) {
      expect(bundle.via).toBe('json');
      expect(bundle.includesCss).toBe(false);
      expect(bundle.patch.width).toBe(1320);
      expect(bundle.patch.bgColor).toBe('#aabbcc');
    }

    const bare = await parseConfigInput(JSON.stringify({ bubbles: false, codeTheme: 'nord' }));
    expect(bare.ok).toBe(true);
    if (bare.ok) {
      expect(bare.via).toBe('json');
      expect(bare.patch).toEqual({ bubbles: false, codeTheme: 'nord' });
    }

    const jsonWithCss = await parseConfigInput(JSON.stringify({ bubbles: false, customCss: '.j { color: red; }' }));
    expect(jsonWithCss.ok).toBe(true);
    if (jsonWithCss.ok) {
      expect(jsonWithCss.via).toBe('json');
      expect(jsonWithCss.includesCss).toBe(true);
    }

    const padded = await parseConfigInput(`  ${await encodeThemeShareCode(cfg)}  `);
    expect(padded.ok).toBe(true);
    if (padded.ok) expect(padded.via).toBe('share');
  });
});

describe('settings import flow', () => {
  it('reports overflow after ID deduplication and leaves config, palettes and backups intact', async () => {
    localStorage.clear();
    document.body.replaceChildren();
    const rows = Array.from({ length: 21 }, (_, i) => ({
      id: `p${i}`,
      label: `配色 ${i}`,
      createdAt: '2026-12-14',
      light: { primary: '#abc' },
    }));
    const local = rows.slice(0, 18),
      target = makeConfig({ msgRadius: 23 });
    expect(saveCustomPhycatPalettes(local)).toBe(true);
    const ui = mountSettings('test', target)!;
    ui.open('general');
    const apply = async (phycatPalettes: typeof rows) => {
      document.querySelector<HTMLTextAreaElement>('#mcb-v2-import-text')!.value = JSON.stringify({
        schema: 'muse-chat-beautify-config',
        config: { msgRadius: 12 },
        phycatPalettes,
      });
      const btn = document.querySelector<HTMLButtonElement>('#mcb-v2-import-apply')!;
      await btn.onclick!.call(btn, new PointerEvent('click'));
    };
    await apply(rows);
    expect(document.querySelector('#mcb-v2-io-msg')!.textContent).toContain('超过 20 套');
    await apply(rows.slice(18));
    expect(document.querySelector('#mcb-v2-io-msg')!.textContent).toMatch(/20 套.*超出 1 套/);
    expect(target.msgRadius).toBe(23);
    expect(loadCustomPhycatPalettes()).toEqual(local);
    expect(loadThemeBackups()).toHaveLength(0);
    await apply([{ ...rows[17], label: '更新同 ID' }, rows[18], rows[19]]);
    expect(target.msgRadius).toBe(12);
    expect(loadCustomPhycatPalettes()).toHaveLength(20);
    expect(loadCustomPhycatPalettes().find((p) => p.id === 'p17')!.label).toBe('更新同 ID');
    ui.close();
  });

  it('imports a CSS-bearing share code without reloading and tells the user CSS stays off', async () => {
    localStorage.clear();
    document.head.replaceChildren();
    document.body.innerHTML = '<div id="mcb-root"></div>';

    const css = '.imported { color: #123456; }';
    const code = await encodeThemeShareCode(
      makeConfig({ customCss: css, customCssEnabled: true, customCssLive: true }),
      { includeCss: true },
    );
    const target = makeConfig();
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {});

    const handle = mountSettings('0.15.0', target);
    expect(handle).not.toBeNull();
    handle!.open('general');

    document.getElementById('mcb-v2-import-toggle')!.click();
    expect((document.getElementById('mcb-v2-import-box') as HTMLElement).hidden).toBe(false);
    (document.getElementById('mcb-v2-import-text') as HTMLTextAreaElement).value = code;
    document.getElementById('mcb-v2-import-apply')!.click();

    await vi.waitFor(() => {
      expect(document.getElementById('mcb-v2-io-msg')?.textContent ?? '').toContain('已从分享码导入');
    });

    const message = document.getElementById('mcb-v2-io-msg')?.textContent ?? '';
    expect(message).toContain('默认关闭');
    expect(message).toContain('高级自定义');
    expect(reload).not.toHaveBeenCalled();

    expect(target.customCss).toBe(css);
    expect(target.customCssEnabled).toBe(false);
    expect(target.customCssLive).toBe(false);
    expect(loadConfig()).toMatchObject({ customCss: css, customCssEnabled: false, customCssLive: false });
  });

  it.each(['share', 'json'])(
    '[review] restores the first %s import immediately through the live button',
    async (via) => {
      localStorage.clear();
      document.body.replaceChildren();
      const cfg = makeConfig({ msgRadius: 23 }),
        ui = mountSettings('test', cfg)!;
      const restore = document.querySelector<HTMLButtonElement>('#mcb-theme-restore')!;
      expect(restore.disabled).toBe(true);
      ui.open('general');
      const text = document.querySelector<HTMLTextAreaElement>('#mcb-v2-import-text')!;
      text.value = via === 'json' ? '{"msgRadius":12}' : await encodeThemeShareCode(makeConfig({ msgRadius: 12 }));
      document.getElementById('mcb-v2-import-apply')!.click();
      await vi.waitFor(() => expect(cfg.msgRadius).toBe(12));
      expect(loadThemeBackups()).toHaveLength(1);
      ui.switchTab('appearance');
      expect(restore.disabled).toBe(false);
      expect(restore.title).toContain('导入');
      restore.click();
      expect(cfg.msgRadius).toBe(23);
      expect(restore.disabled).toBe(true);
      ui.close();
    },
  );

  it('backs up the local custom CSS before a CSS-bearing import overwrites it', async () => {
    localStorage.clear();
    document.head.replaceChildren();
    document.body.innerHTML = '<div id="mcb-root"></div>';

    const localCss = '.local { color: #111; }';
    const importedCss = '.imported { color: #222; }';
    const code = await encodeThemeShareCode(makeConfig({ customCss: importedCss }), { includeCss: true });
    const target = makeConfig({ customCss: localCss, customCssEnabled: true, customCssLive: true });

    const handle = mountSettings('0.15.0', target);
    expect(handle).not.toBeNull();
    handle!.open('general');

    document.getElementById('mcb-v2-import-toggle')!.click();
    (document.getElementById('mcb-v2-import-text') as HTMLTextAreaElement).value = code;
    document.getElementById('mcb-v2-import-apply')!.click();

    await vi.waitFor(() => {
      expect(document.getElementById('mcb-v2-io-msg')?.textContent ?? '').toContain('已从分享码导入');
    });

    expect(target.customCss).toBe(importedCss);
    expect(loadThemeBackups()[0]).toMatchObject({ customCss: localCss, customCssEnabled: true, customCssLive: true });
  });

  it('resets omitted visual keys on delta share-code import and keeps local CSS intact on default JSON bundle import', async () => {
    localStorage.clear();
    document.head.replaceChildren();
    document.body.innerHTML = '<div id="mcb-root"></div>';

    const target = makeConfig({
      bgMode: 'preset',
      bgPreset: 'deep-ocean',
      bgBlur: 12,
      bgHasLocal: true,
      bgLocalMeta: 'old.png',
      codeTheme: 'nord',
      activeThemeId: 'tokyo-night',
      themeOriginId: 'tokyo-night',
      width: 1480,
      customCss: '.keep-me { opacity: 1; }',
      customCssEnabled: true,
      customCssLive: true,
    });
    const handle = mountSettings('0.15.0', target);
    handle!.open('general');
    document.getElementById('mcb-v2-import-toggle')!.click();
    const importText = document.getElementById('mcb-v2-import-text') as HTMLTextAreaElement;
    const applyImport = async (text: string, via: string) => {
      importText.value = text;
      document.getElementById('mcb-v2-import-apply')!.click();
      await vi.waitFor(() => {
        expect(document.getElementById('mcb-v2-io-msg')?.textContent ?? '').toContain(`已从${via}导入`);
      });
    };

    // 分享码只含 bgColor（其它视觉键均为 DEFAULTS）：导入后必须把旧主题残留的 codeTheme / bgBlur / bgHasLocal / activeThemeId / 来源主题清干净，同时保留 width 与本机 CSS。
    const shareCode = await encodeThemeShareCode(makeConfig({ bgMode: 'color', bgColor: '#faf9f5' }));
    await applyImport(shareCode, '分享码');
    expect(target).toMatchObject({
      bgMode: 'color',
      bgColor: '#faf9f5',
      bgBlur: DEFAULTS.bgBlur,
      bgHasLocal: false,
      bgLocalMeta: '',
      codeTheme: DEFAULTS.codeTheme,
      activeThemeId: '',
      themeOriginId: '',
      width: 1480,
      customCss: '.keep-me { opacity: 1; }',
      customCssEnabled: true,
      customCssLive: true,
    });

    // 旧版 JSON 没有来源字段：改了外观键时退回它绑定的主题，另存才不会无故掉回「原版增强」。
    await applyImport(JSON.stringify({ bgColor: '#eef3fa', activeThemeId: 'gemini' }), '配置 JSON');
    expect(target).toMatchObject({ bgColor: '#eef3fa', themeOriginId: 'gemini' });

    // 完整配置 JSON 原样带回来源；携带默认空 CSS 时，导入不应静默关闭或清空本机已启用的自定义 CSS。
    await applyImport(exportConfigToJson(makeConfig({ width: 1320, themeOriginId: 'claude' })), '配置 JSON');
    expect(target).toMatchObject({
      width: 1320,
      themeOriginId: 'claude',
      customCss: '.keep-me { opacity: 1; }',
      customCssEnabled: true,
      customCssLive: true,
    });
  });
});
