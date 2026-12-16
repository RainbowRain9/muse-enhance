// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// 文档同步门禁（2026-12-16 审查发现：AGENTS.md 与 ENGINEERING_SPEC 的 verify 描述
// 滞后于 package.json 实际步骤，CI 早已多跑三步扩展构建）。约束两件事：
// 1) 两份规范文档必须按顺序列出 package.json verify 的全部步骤（容忍夹注说明，不允许缺步/乱序）；
// 2) ENGINEERING_SPEC §2.4 的预算表必须与 scripts/check-budget.mjs 的上限数字一致。
// 改 verify 步骤或预算上限时，文档没跟上即红。
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> };
const verifySteps = pkg.scripts.verify.split('&&').map((s) => s.trim().replace(/^pnpm /, ''));

describe('docs stay in sync with the real gates', () => {
  it('AGENTS.md and ENGINEERING_SPEC list every pnpm verify step, in order', () => {
    expect(verifySteps.length).toBeGreaterThan(1);
    for (const file of ['AGENTS.md', 'docs/ENGINEERING_SPEC.md']) {
      const text = readFileSync(file, 'utf8').replace(/`/g, '');
      let pos = 0;
      for (const step of verifySteps) {
        const idx = text.indexOf(step, pos);
        expect(idx, `${file} 缺少或乱序的 verify 步骤: ${step}`).toBeGreaterThanOrEqual(0);
        pos = idx + step.length;
      }
    }
  });

  it('ENGINEERING_SPEC §2.4 quotes the budget caps from check-budget.mjs', () => {
    const m = readFileSync('scripts/check-budget.mjs', 'utf8').match(
      /bytes > (\d+) \|\| gzip > (\d+) \|\| lines > (\d+)/,
    );
    expect(m, 'check-budget.mjs 的上限行格式变了，同步更新本测试').toBeTruthy();
    const [, bytes, gzip, lines] = m!;
    const spec = readFileSync('docs/ENGINEERING_SPEC.md', 'utf8');
    expect(spec).toContain(`${Number(bytes) / 1000} kB`);
    expect(spec).toContain(`${Number(gzip) / 1000} kB`);
    expect(spec.replace(/,/g, '')).toContain(`${Number(lines)} 行`);
  });
});
