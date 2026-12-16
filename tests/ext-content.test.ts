import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { isSettingsTabLabel } from '../src/ui/native-settings-host';
import { mountSettings } from '../src/ui/settings';
import { arb, forAll } from './pbt';

describe('extension content-script robustness', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('data-muse-enhance-userscript');
  });

  it('native settings tab labels tolerate suffixes/badges but reject prose (property)', () => {
    for (const label of [
      '通用',
      '通用设置',
      '连接器 3',
      '浏览器',
      '外观',
      '模型',
      '通知',
      'General',
      'Connectors',
      'Legal information',
    ])
      expect(isSettingsTabLabel(label), label).toBe(true);
    forAll(
      arb.string({ minLength: 21, maxLength: 60 }),
      (label) => {
        expect(isSettingsTabLabel(label)).toBe(false);
      },
      { runs: 100 },
    );
    expect(isSettingsTabLabel('这是一条很长的聊天消息内容啊')).toBe(false);
    expect(isSettingsTabLabel('')).toBe(false);
  });

  it('no top-level `status` binding in settings (window.status swallows classic-script vars)', () => {
    // v0.21.1 real-device: ext content.js is a classic script, so Rollup hoisted the module
    // helper to `var status = …`, which assigned to the window.status string accessor;
    // status('share') then threw and the half-built panel blocked every remount.
    const src = readFileSync('src/ui/settings.ts', 'utf8');
    expect(src).not.toMatch(/^const status\b/m);
    expect(src).toContain('const ioMsg');
    const vite = readFileSync('vite.config.ts', 'utf8');
    expect(vite).toContain("'iife'");
    const options = readFileSync('ext/options.html', 'utf8');
    expect(options).toContain('id="open-settings"');
    expect(options).toContain('id="open-productivity"');
  });

  it('settings handle reports unmounted after host wipes #mcb-root, and remount recovers', () => {
    const first = mountSettings('0.0.0', { ...DEFAULTS });
    expect(first?.isMounted()).toBe(true);
    document.getElementById('mcb-root')!.remove(); // host SPA/hydration wipe
    expect(first!.isMounted()).toBe(false);
    first!.dispose();
    const second = mountSettings('0.0.0', { ...DEFAULTS });
    expect(second?.isMounted()).toBe(true);
    second!.open();
    const el = document.getElementById('mcb-settings')!;
    expect(el.isConnected && !el.hidden).toBe(true);
    second!.dispose();
  });
});
