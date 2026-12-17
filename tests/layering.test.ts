// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { describe, expect, it } from 'vitest';

// 跨层 import 白名单（astra P2-2，2026-12-17）：冻结既有例外，禁止新增反向边。
// 允许方向：types ← config/core（config↔core 为既有环，见 ENGINEERING_SPEC §1）
// ← runtime/features/ui；styles 只聚合 CSS；main.ts 为薄入口可装配各层。
// 例外（逐条冻结，新增须改本表并同步规范 §1）：
// - features/*/settings.ts、export/picker.ts、export/dialog.ts → ui/controls（控件工厂 el/fields）
// - features/md-preview、export/blocks、export/markdown → runtime/phycat（首帧/流式增强归 runtime）
// - features/export/appearance → runtime/tokens（导出配色复用首帧 Token 解析）
// - ui/settings.ts → features/*/settings + export/dialog（面板装配）；ui → runtime（句柄/Token）
const FEATURE_UI = new Set([
  'src/features/auto-approve/settings.ts',
  'src/features/code-block/settings.ts',
  'src/features/export/dialog.ts',
  'src/features/export/picker.ts',
  'src/features/export/settings.ts',
  'src/features/md-preview/settings.ts',
  'src/features/panel/settings.ts',
  'src/features/timeline/settings.ts',
]);
const FEATURE_RUNTIME = new Set([
  'src/features/export/appearance.ts',
  'src/features/export/blocks.ts',
  'src/features/export/markdown.ts',
  'src/features/md-preview/index.ts',
]);

const layer = (p: string) => (p === 'src/main.ts' ? 'main' : (p.split('/')[1] ?? p));

function edges(): [string, string][] {
  const out: [string, string][] = [];
  for (const rel of readdirSync('src', { recursive: true }) as string[]) {
    if (!rel.endsWith('.ts')) continue;
    const file = join('src', rel).replaceAll('\\', '/');
    for (const m of readFileSync(file, 'utf8').matchAll(/from '(\.[^']+)'/g)) {
      const target = normalize(join(dirname(file), m[1])).replaceAll('\\', '/');
      if (target.startsWith('src/')) out.push([file, target]);
    }
  }
  return out;
}

function allowed(from: string, to: string): boolean {
  const a = layer(from);
  const b = layer(to);
  if (a === b || a === 'main' || b === 'types' || b === 'styles') return true;
  if (a === 'styles') return to.endsWith('.css?inline');
  if (a === 'types') return false;
  if (a === 'config' || a === 'core') return b === 'config' || b === 'core';
  if (a === 'runtime') return b === 'config' || b === 'core';
  if (a === 'features') {
    if (b === 'config' || b === 'core') return true;
    if (b === 'ui') return FEATURE_UI.has(from) && to === 'src/ui/controls';
    if (b === 'runtime') return FEATURE_RUNTIME.has(from);
    return false;
  }
  if (a === 'ui')
    return b === 'config' || b === 'core' || b === 'runtime' || (b === 'features' && from === 'src/ui/settings.ts');
  return false;
}

describe('跨层 import 白名单（P2-2）', () => {
  it('全部跨层边都在白名单内，无新增反向依赖', () => {
    const bad = edges().filter(([from, to]) => !allowed(from, to));
    expect(bad).toEqual([]);
  });

  it('trapTab 归 core/dom，features 不再为焦点约束依赖 ui', () => {
    expect(readFileSync('src/core/dom.ts', 'utf8')).toContain('export function trapTab');
    expect(readFileSync('src/ui/controls.ts', 'utf8')).not.toContain('trapTab');
    expect(readFileSync('src/features/timeline/view.ts', 'utf8')).not.toContain('ui/controls');
  });
});
