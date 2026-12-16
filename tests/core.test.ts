import { describe, expect, it, vi } from 'vitest';
import { DEFAULTS, STORE_KEY } from '../src/config/defaults';
import { FeatureRegistry } from '../src/core/plugin-registry';
import { loadConfig, saveConfig } from '../src/core/storage';
import {
  clamp,
  colorLuminance,
  formatBytes,
  formatFontFamily,
  normalizeHex,
  resolveCalloutType,
} from '../src/core/utils';

describe('core utils', () => {
  it('clamps numeric bounds', () => {
    expect(clamp(50, 100, 200)).toBe(100);
    expect(clamp(150, 100, 200)).toBe(150);
    expect(clamp(300, 100, 200)).toBe(200);
  });

  it('normalizes 3-digit and 6-digit hex colors', () => {
    expect(normalizeHex('#ABC')).toBe('#aabbcc');
    expect(normalizeHex('  #12AbEf ')).toBe('#12abef');
    expect(normalizeHex('invalid', '#ffffff')).toBe('#ffffff');
  });

  it('formats byte sizes cleanly', () => {
    expect(formatBytes(512)).toBe('1 KB');
    expect(formatBytes(204800)).toBe('200 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.0 MB');
  });

  it('quotes multi-word or CJK font names and appends fallback', () => {
    expect(formatFontFamily('LXGW WenKai, 得意黑', 'serif')).toBe('"LXGW WenKai", "得意黑", serif');
    expect(formatFontFamily('Inter, sans-serif', 'serif')).toBe('Inter, sans-serif');
    expect(formatFontFamily('', 'sans-serif')).toBe('');
  });

  it('resolves Phycat callout types and aliases', () => {
    expect(resolveCalloutType('TIP')).toBe('tip');
    expect(resolveCalloutType('tldr')).toBe('abstract');
    expect(resolveCalloutType('error')).toBe('danger');
    expect(resolveCalloutType('unknown-type')).toBe('note');
  });

  it('computes luminance for oklch, rgb/rgba, and hex', () => {
    expect(colorLuminance('oklch(0.18 0.02 260)')).toBeCloseTo(0.18, 2);
    expect(colorLuminance('oklch(92% 0.01 250)')).toBeCloseTo(0.92, 2);
    expect(colorLuminance('rgb(255, 255, 255)')).toBeCloseTo(1, 2);
    expect(colorLuminance('rgba(0, 0, 0, 0)')).toBeNaN();
    expect(colorLuminance('#000000')).toBeCloseTo(0, 2);
  });
});

describe('storage & config merge', () => {
  it('merges partial stored config with defaults', () => {
    localStorage.clear();
    expect(loadConfig()).toEqual(DEFAULTS);

    localStorage.setItem(STORE_KEY, JSON.stringify({ width: 1320, phycatTheme: 'sakura' }));
    const loaded = loadConfig();
    expect(loaded.width).toBe(1320);
    expect(loaded.phycatTheme).toBe('sakura');
    expect(loaded.timeline).toBe(DEFAULTS.timeline);

    saveConfig({ ...loaded, width: 1480 });
    expect(loadConfig().width).toBe(1480);
  });

  it('defaults H2 style to twin without overriding a saved choice', () => {
    localStorage.clear();
    expect(DEFAULTS.phycatH2Style).toBe('twin');
    expect(loadConfig().phycatH2Style).toBe('twin');

    localStorage.setItem(STORE_KEY, JSON.stringify({ v: 2, cfg: { phycatH2Style: 'capsule' } }));
    expect(loadConfig().phycatH2Style).toBe('capsule');

    localStorage.setItem(STORE_KEY, JSON.stringify({ v: 2, cfg: { phycatH2Style: 'plain' } }));
    expect(loadConfig().phycatH2Style).toBe('twin');
  });

  it('defaults the background scope to the whole page without overriding a saved choice', () => {
    localStorage.clear();
    expect(DEFAULTS.bgScope).toBe('global');
    expect(loadConfig().bgScope).toBe('global');

    localStorage.setItem(STORE_KEY, JSON.stringify({ v: 2, cfg: { bgScope: 'chat' } }));
    expect(loadConfig().bgScope).toBe('chat');
  });

  it('defaults the Timeline card to follow the bubble material without overriding a saved choice', () => {
    localStorage.clear();
    expect(DEFAULTS.timelineFollow).toBe(true);
    expect(loadConfig().timelineFollow).toBe(true);

    localStorage.setItem(STORE_KEY, JSON.stringify({ v: 2, cfg: { timelineFollow: false } }));
    expect(loadConfig().timelineFollow).toBe(false);
  });
});

describe('FeatureRegistry', () => {
  it('runs plugin hooks and isolates plugin errors', () => {
    const registry = new FeatureRegistry();
    const okRefresh = vi.fn();
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    registry.register({
      id: 'bad',
      name: 'Bad Plugin',
      onRefresh: () => {
        throw new Error('boom');
      },
    });
    registry.register({
      id: 'good',
      name: 'Good Plugin',
      onRefresh: okRefresh,
    });

    const ctx = { getConfig: () => DEFAULTS, isDark: () => false };
    registry.runRefresh(ctx);

    expect(okRefresh).toHaveBeenCalledTimes(1);
    expect(errSpy).toHaveBeenCalledTimes(1);
    errSpy.mockRestore();
  });
});
