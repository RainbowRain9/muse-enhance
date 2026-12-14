// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const version = JSON.parse(readFileSync('package.json', 'utf8')).version as string;

const header = (overrides: Record<string, string[]> = {}): string => {
  const fields: Record<string, string[]> = {
    name: ['Muse Enhance — Muse 对话美化与效率增强'],
    namespace: ['https://github.com/RainbowRain9/muse-enhance'],
    version: [version],
    match: ['https://muse.ai/*', 'https://museai.com/*'],
    grant: ['GM_registerMenuCommand', 'unsafeWindow', 'window.onurlchange'],
    'run-at': ['document-start'],
    noframes: [''],
    ...overrides,
  };
  const lines = ['// ==UserScript=='];
  for (const [tag, values] of Object.entries(fields)) {
    for (const value of values) lines.push(value ? `// @${tag} ${value}` : `// @${tag}`);
  }
  lines.push('// ==/UserScript==', '(() => {})();', '');
  return lines.join('\n');
};

const runCheck = (code: string) => {
  const dir = mkdtempSync(join(tmpdir(), 'muse-meta-'));
  try {
    const file = join(dir, 'muse-enhance.user.js');
    writeFileSync(file, code);
    return spawnSync(process.execPath, ['scripts/check.mjs', file], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

describe('userscript metadata exact assertions (scripts/check.mjs)', () => {
  it('accepts the exact production header', () => {
    const { status, stdout } = runCheck(header());
    expect(status).toBe(0);
    expect(stdout).toContain('ok ');
  });

  // 逐字段篡改：通用检查对其中多项只 warn，精确断言必须全部升级为失败。
  const tampered: Array<[string, Record<string, string[]>]> = [
    ['@name changed', { name: ['Muse Enhance'] }],
    ['@name missing', { name: [] }],
    ['@namespace changed', { namespace: ['https://example.com/other'] }],
    ['@namespace missing', { namespace: [] }],
    ['@version not package.json', { version: ['0.0.0'] }],
    ['@version missing', { version: [] }],
    ['@run-at not document-start', { 'run-at': ['document-end'] }],
    ['@run-at missing', { 'run-at': [] }],
    ['@match http', { match: ['http://muse.ai/*', 'https://museai.com/*'] }],
    ['@match extra subdomain', { match: ['https://muse.ai/*', 'https://museai.com/*', 'https://*.muse.ai/*'] }],
    ['@match single domain', { match: ['https://muse.ai/*'] }],
    ['@include added', { include: ['https://muse.ai/*'] }],
    ['@grant extra', { grant: ['GM_registerMenuCommand', 'unsafeWindow', 'window.onurlchange', 'GM_getValue'] }],
    ['@grant missing one', { grant: ['GM_registerMenuCommand', 'window.onurlchange'] }],
    ['@grant none', { grant: ['none'] }],
    ['@noframes missing', { noframes: [] }],
    ['@noframes with value', { noframes: ['true'] }],
  ];
  for (const [label, overrides] of tampered) {
    it(`rejects ${label}`, () => {
      const { status, stdout } = runCheck(header(overrides));
      expect(status).toBe(1);
      expect(stdout).toContain('meta-exact');
    });
  }
});
