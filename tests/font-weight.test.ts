import { describe, expect, it } from 'vitest';
import { ALL_CONFIG_KEYS, DEFAULTS, sanitizeConfigPatch } from '../src/config/defaults';
import { decodeThemeShareCode, encodeThemeShareCode } from '../src/core/share-code';
import { runtimeCss, settingsCss } from '../src/styles';
import { arb, forAll } from './pbt';

describe('font weight + scope defaults', () => {
  it('defaults: weight 400 (normal reading), scope global', () => {
    expect(DEFAULTS.fontWeight).toBe(400);
    expect(DEFAULTS.fontScope).toBe('global');
  });

  it('saved choices are not overridden; missing keys take new defaults', () => {
    const saved = sanitizeConfigPatch({ fontScope: 'chat', fontWeight: 600 }, ALL_CONFIG_KEYS).patch;
    expect(saved).toMatchObject({ fontScope: 'chat', fontWeight: 600 });
    const merged = { ...DEFAULTS, ...sanitizeConfigPatch({}, ALL_CONFIG_KEYS).patch };
    expect(merged.fontScope).toBe('global');
    expect(merged.fontWeight).toBe(400);
  });

  it('sanitize clamps/snaps any numeric weight into 300–700 step 50, idempotent', () => {
    forAll(arb.int(-1000, 2000), (n) => {
      const once = sanitizeConfigPatch({ fontWeight: n }, ALL_CONFIG_KEYS).patch.fontWeight!;
      expect(once).toBeGreaterThanOrEqual(300);
      expect(once).toBeLessThanOrEqual(700);
      expect(once % 50).toBe(0);
      expect(sanitizeConfigPatch({ fontWeight: once }, ALL_CONFIG_KEYS).patch.fontWeight).toBe(once);
    });
    expect(sanitizeConfigPatch({ fontWeight: 'bold' }, ALL_CONFIG_KEYS).patch.fontWeight).toBeUndefined();
  });

  it('weight round-trips through share codes', async () => {
    const code = await encodeThemeShareCode({ ...DEFAULTS, fontWeight: 350, fontScope: 'chat' });
    const back = await decodeThemeShareCode(code);
    expect(back.ok && back.patch.fontWeight).toBe(350);
    expect(back.ok && back.patch.fontScope).toBe('chat');
  });

  it('runtime CSS applies weight to body text only, headings/strong untouched', () => {
    expect(runtimeCss).toContain('html.mcb-font-weight-on.mcb-font-scope-global body,');
    expect(runtimeCss).toContain(
      ':is(p,li,blockquote,td,th,dd,dt,.whitespace-pre-wrap), html.mcb-font-weight-on [data-hatch-chat-column]',
    );
    expect(runtimeCss).not.toMatch(/mcb-font-weight-on[^}]*:is\([^)]*h1/);
  });

  it('slider track is thin with padded hit area, incl. coarse pointers', () => {
    expect(settingsCss).toContain('height: 4px;');
    expect(settingsCss).toContain('background-clip: content-box');
    expect(settingsCss).toContain('::-moz-range-track { height: 4px;');
    expect(settingsCss).toContain('min-height: 44px; padding: 20px 0; background-clip: content-box;');
    expect(settingsCss).not.toContain('input[type="range"] { min-height: 44px; background-clip: content-box; }');
  });

  it('tab subtitle, subnotes and preview sample get wider line-height', () => {
    expect(settingsCss).toContain('.mcb-v2-tab-sub { margin: 9px 2px 2px; line-height: 1.75; }');
    expect(settingsCss).toContain('.mcb-v2-subnote { margin: 7px 4px 0; line-height: 1.75; }');
    expect(settingsCss).toContain(
      '.mcb-preview { background: var(--mcb-input-bg); padding: 11px 13px; line-height: 1.8; }',
    );
    expect(settingsCss).toContain('#mcb-preview-text { font-weight: var(--mcb-fw, 400); }');
  });
});
