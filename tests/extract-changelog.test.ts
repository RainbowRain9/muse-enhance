// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SAMPLE = `# 更新日志

## [未发布]

### 新增

- 未发布的新功能。

## [0.20.2] - 2026-12-15

### 新增

- 扩展版。

### 修复

- Callout 不再锁死。

## [0.20.1] - 2026-12-15

### 修复

- 对比度内点。
`;

function run(version: string, changelog = SAMPLE, extra: string[] = []) {
  const dir = mkdtempSync(join(tmpdir(), 'extract-changelog-'));
  const file = join(dir, 'CHANGELOG.md');
  writeFileSync(file, changelog);
  const out = join(dir, 'notes.md');
  const res = spawnSync(
    process.execPath,
    ['scripts/extract-changelog.mjs', version, file, ...extra.map((a) => (a === '@OUT' ? out : a))],
    { encoding: 'utf8' },
  );
  return { ...res, out };
}

describe('extract-changelog (Release notes 自动截取)', () => {
  it('extracts exactly the requested version section, with or without v prefix', () => {
    for (const v of ['0.20.2', 'v0.20.2']) {
      const res = run(v);
      expect(res.status).toBe(0);
      expect(res.stdout).toContain('### 新增');
      expect(res.stdout).toContain('- 扩展版。');
      expect(res.stdout).toContain('- Callout 不再锁死。');
      // 多段不串：不含相邻版本与未发布段内容，也不含版本标题行本身。
      expect(res.stdout).not.toContain('对比度内点');
      expect(res.stdout).not.toContain('未发布的新功能');
      expect(res.stdout).not.toContain('[0.20.2]');
    }
  });

  it('extracts the 未发布 section when asked explicitly', () => {
    const res = run('未发布');
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('- 未发布的新功能。');
    expect(res.stdout).not.toContain('扩展版');
  });

  it('fails (non-zero, no output file) when the version section is missing', () => {
    const res = run('v9.9.9', SAMPLE, ['--out', '@OUT']);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('[9.9.9]');
    expect(existsSync(res.out)).toBe(false);
  });

  it('fails when the section exists but is empty, and on duplicate sections', () => {
    const empty = SAMPLE.replace('### 修复\n\n- 对比度内点。', '');
    expect(run('0.20.1', empty).status).toBe(1);
    const dup = `${SAMPLE}\n## [0.20.2] - 2026-12-16\n\n- 重复段。\n`;
    const res = run('0.20.2', dup);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('重复');
  });

  it('writes notes to --out file identical to stdout form', () => {
    const res = run('v0.20.1', SAMPLE, ['--out', '@OUT']);
    expect(res.status).toBe(0);
    expect(readFileSync(res.out, 'utf8')).toBe('### 修复\n\n- 对比度内点。\n');
  });

  it('extracts the current package version from the real CHANGELOG', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    const res = spawnSync(process.execPath, ['scripts/extract-changelog.mjs', `v${pkg.version}`], {
      encoding: 'utf8',
    });
    expect(res.status).toBe(0);
    expect(res.stdout.trim().length).toBeGreaterThan(50);
    expect(res.stdout).toContain('###');
  });
});
