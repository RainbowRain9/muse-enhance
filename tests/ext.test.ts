import { describe, expect, it } from 'vitest';
import { isMuseUrl } from '../ext/protocol';
import { newer, pickSync, syncBytes, SYNC_KEYS } from '../ext/storage-mirror';
import { DEFAULTS } from '../src/config/defaults';
import { arb, forAll } from './pbt';

describe('extension protocol & storage mirror (EXT3/EXT5)', () => {
  it('only the two Muse hosts match', () => {
    expect(isMuseUrl('https://muse.ai/chat')).toBe(true);
    expect(isMuseUrl('https://museai.com/')).toBe(true);
    expect(isMuseUrl('https://muse.ai.evil.example/')).toBe(false);
    expect(isMuseUrl('http://muse.ai/')).toBe(false);
    expect(isMuseUrl('')).toBe(false);
  });
  it('sync subset excludes large/local-only fields and fits the 8KB item quota', () => {
    const picked = pickSync({ ...DEFAULTS, customCss: 'x'.repeat(32768), customFontUrl: 'https://e.example/f.css' });
    expect(Object.keys(picked).sort()).toEqual([...SYNC_KEYS].sort());
    expect(picked).not.toHaveProperty('customCss');
    expect(picked).not.toHaveProperty('customFontUrl');
    expect(picked).not.toHaveProperty('bgImageUrl');
    for (const key of [
      'fontWeight',
      'timelineStyle',
      'timelineFollow',
      'timelineMode',
      'timelineColor',
      'timelineColor2',
      'timelineOpacity',
      'timelineBlur',
      'timelineSaturate',
      'timelineRadius',
      'timelineBorder',
      'timelineShadow',
      'panelEnabled',
      'panelFollow',
      'panelMode',
      'panelColor',
      'panelColor2',
      'panelOpacity',
      'panelBlur',
      'panelSaturate',
      'panelRadius',
      'panelBorder',
      'panelShadow',
      'rowActive',
      'rowActiveStyle',
      'rowActiveOpacity',
    ])
      expect(picked).toHaveProperty(key);
    expect(syncBytes({ updatedAt: 1, cfg: picked })).toBeLessThan(7500);
  });
  it('newer mirror wins for arbitrary timestamps (property)', () => {
    forAll(
      arb.tuple(arb.int(-1e6, 1e6), arb.int(-1e6, 1e6)),
      ([a, b]) => {
        const ra = { updatedAt: a, cfg: {} },
          rb = { updatedAt: b, cfg: {} };
        expect(newer(ra, rb)?.updatedAt).toBe(Math.max(a, b));
        expect(newer(null, rb)).toBe(rb);
        expect(newer(ra, null)).toBe(ra);
      },
      { runs: 200 },
    );
  });
});
