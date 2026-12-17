// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// 文档同步门禁（2026-12-16 审查发现：AGENTS.md 与 ENGINEERING_SPEC 的 verify 描述
// 滞后于 package.json 实际步骤，CI 早已多跑三步扩展构建）。约束三件事：
// 1) 两份规范文档必须按顺序列出 package.json verify 的全部步骤（容忍夹注说明，不允许缺步/乱序）；
// 2) ENGINEERING_SPEC §2.4 的预算表必须与 scripts/check-budget.mjs 的上限数字一致；
// 3) §5 不变量条数（I1–I18）与 AGENTS.md 一致，对话导出在 README/USER_GUIDE/ROADMAP/
//    EXPORT_DESIGN 的状态表述一致（v0.22 文本双格式已实现、v0.23 视觉与历史补采已实现待发版）。
// 改 verify 步骤、预算上限或不变量条数时，文档没跟上即红。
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

  it('ENGINEERING_SPEC §5 lists I1–I18 and AGENTS.md agrees on the count', () => {
    const spec = readFileSync('docs/ENGINEERING_SPEC.md', 'utf8');
    expect(spec).toContain('18 条隐式不变量');
    for (let i = 1; i <= 18; i++) expect(spec).toContain(`**I${i} `);
    expect(spec).toContain('tests/export-invariants.test.ts');
    expect(spec).toContain('tests/export-appearance.test.ts');
    expect(readFileSync('AGENTS.md', 'utf8')).toContain('18 条核心不变量');
  });

  it('conversation export status agrees across README, guide, roadmap and design', () => {
    expect(readFileSync('README.md', 'utf8')).toContain('对话导出成文件');
    const guide = readFileSync('docs/USER_GUIDE.md', 'utf8');
    expect(guide).toContain('## 18. 对话导出（效率增强）');
    expect(guide).toContain('无法确认是否包含全部历史');
    const roadmap = readFileSync('docs/ROADMAP.md', 'utf8');
    expect(roadmap).toContain('v0.22 已实现（文本双格式）');
    expect(roadmap).toContain('v0.23 已实现待发版（视觉双格式 + 选择增强 + 历史补采）');
    expect(guide).toContain('允许自动滚动加载更早消息');
    expect(readFileSync('README.md', 'utf8')).toContain('显式勾选授权后可尝试自动滚动补采');
    const design = readFileSync('docs/design/EXPORT_DESIGN.md', 'utf8');
    expect(design).toContain('v0.22 文本双格式已实现');
    expect(design).toContain('ID_CONFLICT');
    expect(design).toContain('批次 3 历史补采条件交付已实现');
    expect(readFileSync('CHANGELOG.md', 'utf8')).toMatch(/## \[(未发布|0\.22\.0)\]/);
  });
});
