// @vitest-environment node
import { it, expect } from 'vitest';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

it('checks the built asset before either release path and blocks every budget independently', () => {
  const workflow = readFileSync('.github/workflows/release.yml', 'utf8');
  // 顺序契约：tag 断言 → verify（含 web 冒烟）→ budget → sha256 → 覆盖确认守卫 → upload / create。
  expect(workflow).toMatch(
    /Assert tag matches package version[\s\S]+run: pnpm verify[\s\S]+run: pnpm check:budget[\s\S]+sha256sum muse-enhance\.user\.js[\s\S]+OVERWRITE_EXISTING[\s\S]+gh release upload[\s\S]+gh release create/,
  );
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  expect(pkg.scripts.verify).toBe(
    'pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm check:meta && pnpm build:web && pnpm check:web && pnpm build:ext && pnpm build:ext:store && pnpm check:ext',
  );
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
    // Caps: 490 kB raw, 138.5 kB gzip, 9,600 source lines (stage-6 revised raise + AA7 gzip bump), 450
    // effective lines per file (500 for the two core files).
    expect(measure('x'.repeat(490000), '\n'.repeat(9600), 0).lines).toBe(9600);
    expect(measure('x'.repeat(490001), '', 1).bytes).toBe(490001);
    // Incompressible payload: past the retired 106 kB gzip cap, still inside the 138.5 kB one.
    expect(measure(randomBytes(108000), '', 0).gzip).toBeGreaterThan(106000);
    expect(measure(randomBytes(139500), '', 1).gzip).toBeGreaterThan(138500);
    expect(measure('x', '\n'.repeat(9601), 1).lines).toBe(9601);
    expect(measure('x', 'x();\n'.repeat(451), 1).tooLong).toEqual(['feature.ts']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
