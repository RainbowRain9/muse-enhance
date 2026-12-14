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
    // Caps: 360 kB raw, 103 kB gzip, 6,000 source lines, 450 effective lines per file (500 for the two core files).
    expect(measure('x'.repeat(360000), '\n'.repeat(6000), 0).lines).toBe(6000);
    expect(measure('x'.repeat(360001), '', 1).bytes).toBe(360001);
    // Incompressible payload: past the retired 100 kB gzip cap, still inside the 103 kB one.
    expect(measure(randomBytes(102500), '', 0).gzip).toBeGreaterThan(100000);
    expect(measure(randomBytes(108000), '', 1).gzip).toBeGreaterThan(103000);
    expect(measure('x', '\n'.repeat(6001), 1).lines).toBe(6001);
    expect(measure('x', 'x();\n'.repeat(451), 1).tooLong).toEqual(['feature.ts']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
