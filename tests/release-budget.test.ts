// @vitest-environment node
import { it, expect } from 'vitest';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

it('checks the built asset before either release path and blocks every budget independently', () => {
  const workflow = readFileSync('.github/workflows/release.yml', 'utf8');
  expect(workflow).toMatch(/run: pnpm verify[\s\S]+run: pnpm check:budget[\s\S]+gh release upload[\s\S]+gh release create/);
  const dir = mkdtempSync(join(tmpdir(), 'muse-budget-'));
  try {
    for (const sub of ['scripts', 'src', 'dist']) mkdirSync(join(dir, sub));
    const script = join(dir, 'scripts/check-budget.mjs');
    cpSync('scripts/check-budget.mjs', script);
    const measure = (bundle: string | Uint8Array, source: string, expected: number) => {
      writeFileSync(join(dir, 'dist/muse-enhance.user.js'), bundle);
      writeFileSync(join(dir, 'src/feature.ts'), source);
      const { status, stdout } = spawnSync(process.execPath, [script], { encoding: 'utf8' });
      expect(status).toBe(expected);
      return JSON.parse(stdout);
    };
    expect(measure('x'.repeat(320000), '\n'.repeat(5500), 0).lines).toBe(5500);
    expect(measure('x'.repeat(320001), '', 1).bytes).toBe(320001);
    expect(measure(randomBytes(95000), '', 1).gzip).toBeGreaterThan(90000);
    expect(measure('x', '\n'.repeat(5501), 1).lines).toBe(5501);
    expect(measure('x', 'x();\n'.repeat(451), 1).tooLong).toEqual(['feature.ts']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
