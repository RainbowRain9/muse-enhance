// astra 审查 P1 回归（2026-12-17）：导入行为确认、镜像字段合并、Timeline 采集缓存、ZIP 条目一致。
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { guardImportedPatch, parseImportedConfig } from '../src/core/config-io';
import { mergeMirrorRecords, SYNC_KEYS } from '../ext/storage-mirror';
import { DomEngine } from '../src/runtime/dom-engine';
import { DEFAULTS } from '../src/config/defaults';
import { arb, forAll } from './pbt';
import { pruneHandled } from '../src/features/auto-approve';

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '';
});

describe('P1-1 导入行为字段待确认', () => {
  it('审批四键不进 patch，扣下待确认并给出变化说明', () => {
    const res = parseImportedConfig(JSON.stringify({ approvalMode: 'all', approvalActions: true, fontSize: 16 }));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.patch.approvalMode).toBeUndefined();
    expect(res.patch.approvalActions).toBeUndefined();
    expect(res.patch.fontSize).toBe(16);
    expect(res.pendingBehavior?.patch).toEqual({ approvalMode: 'all', approvalActions: true });
    expect(res.pendingBehavior?.labels.join()).toContain('全部放行');
  });

  it('仅 customCssEnabled=true 不带 CSS：扣下，不能重新启用本机 CSS', () => {
    const res = parseImportedConfig(JSON.stringify({ customCssEnabled: true, fontSize: 15 }));
    expect(res.ok && res.patch.customCssEnabled).toBeUndefined();
    expect(res.ok && res.pendingBehavior?.patch.customCssEnabled).toBe(true);
  });

  it('带 customCss 的导入不扣 enabled（设置层强制关闭的既有路径不变）', () => {
    const patch = { customCss: 'body{}', customCssEnabled: true };
    const out = guardImportedPatch(patch);
    expect(out.pendingBehavior).toBeUndefined();
    expect(patch.customCssEnabled).toBe(true);
  });

  it('属性：任意审批字段组合，未确认 patch 永不含审批键', () => {
    forAll(
      arb.record({
        mode: arb.constantFrom('off', 'trusted', 'all'),
        actions: arb.bool(),
        always: arb.bool(),
        background: arb.bool(),
        cssOn: arb.bool(),
      }),
      ({ mode, actions, always, background, cssOn }) => {
        const patch = {
          approvalMode: mode,
          approvalActions: actions,
          approvalAlways: always,
          approvalBackground: background,
          ...(cssOn ? { customCssEnabled: true } : {}),
        } as Parameters<typeof guardImportedPatch>[0];
        const out = guardImportedPatch(patch);
        for (const k of ['approvalMode', 'approvalActions', 'approvalAlways', 'approvalBackground', 'customCssEnabled'])
          expect(k in patch).toBe(false);
        expect(Object.keys(out.pendingBehavior?.patch ?? {}).length).toBeGreaterThan(0);
      },
    );
  });
});

describe('P1-2 镜像按字段归属合并', () => {
  it('本地 100 完整、云端 200 子集：本地独有字段保留，云端外观覆盖', () => {
    const local = { updatedAt: 100, cfg: { fontSize: 14, customCss: 'body{}', approvalMode: 'off' as const } };
    const sync = { updatedAt: 200, cfg: { fontSize: 18, customCss: 'evil{}', approvalMode: 'all' as const } };
    const merged = mergeMirrorRecords(sync, local)!;
    expect(merged.updatedAt).toBe(200);
    expect(merged.cfg.fontSize).toBe(18);
    expect(merged.cfg.customCss).toBe('body{}');
    expect(merged.cfg.approvalMode).toBe('off');
  });

  it('本地较新整条胜出；只有一侧时取该侧', () => {
    const local = { updatedAt: 300, cfg: { fontSize: 14 } };
    const sync = { updatedAt: 200, cfg: { fontSize: 18 } };
    expect(mergeMirrorRecords(sync, local)).toBe(local);
    expect(mergeMirrorRecords(sync, null)).toBe(sync);
    expect(mergeMirrorRecords(null, local)).toBe(local);
    expect(mergeMirrorRecords(null, null)).toBeNull();
  });

  it('属性：合并结果中非 SYNC_KEYS 字段恒来自 local', () => {
    forAll(arb.record({ syncAt: arb.int(0, 500), localAt: arb.int(0, 500) }), ({ syncAt, localAt }) => {
      const merged = mergeMirrorRecords(
        { updatedAt: syncAt, cfg: { fontSize: 20, customCss: 'sync', approvalMode: 'all' } },
        { updatedAt: localAt, cfg: { fontSize: 12, customCss: 'local', approvalMode: 'off' } },
      )!;
      expect(merged.cfg.customCss).toBe('local');
      expect(merged.cfg.approvalMode).toBe('off');
      expect(merged.cfg.fontSize).toBe(syncAt > localAt ? 20 : 12);
      expect(SYNC_KEYS).not.toContain('customCss');
    });
  });
});

describe('P1-3 Timeline 采集缓存', () => {
  const setup = (n: number) => {
    document.body.innerHTML = `<div role="log">${Array.from({ length: n }, (_, i) => `<div data-message-item data-message-role="user"><p>问题${i}的完整正文内容</p></div>`).join('')}</div>`;
    return new DomEngine(() => DEFAULTS);
  };

  it('无关刷新不重复提取：第二次 getChat 零 TreeWalker', () => {
    const engine = setup(50);
    expect(engine.getChat().questions).toHaveLength(50);
    let walkers = 0;
    const orig = document.createTreeWalker.bind(document);
    document.createTreeWalker = ((...args: Parameters<typeof document.createTreeWalker>) => {
      walkers++;
      return orig(...args);
    }) as typeof document.createTreeWalker;
    try {
      expect(engine.getChat().questions).toHaveLength(50);
    } finally {
      document.createTreeWalker = orig;
    }
    expect(walkers).toBe(0);
    engine.dispose();
  });

  it('追加一条只提取新增；dirty 行失效后重提取该行', () => {
    const engine = setup(3);
    engine.getChat();
    const log = document.querySelector('[role="log"]')!;
    const row = document.createElement('div');
    row.setAttribute('data-message-item', '');
    row.setAttribute('data-message-role', 'user');
    row.innerHTML = '<p>新问题正文</p>';
    log.append(row);
    let walkers = 0;
    const orig = document.createTreeWalker.bind(document);
    document.createTreeWalker = ((...args: Parameters<typeof document.createTreeWalker>) => {
      walkers++;
      return orig(...args);
    }) as typeof document.createTreeWalker;
    try {
      const snap = engine.getChat();
      expect(snap.questions).toHaveLength(4);
      expect(snap.questions[3].searchText).toContain('新问题正文');
      expect(walkers).toBe(1);
      // 编辑第一条并失效：只重提取它
      const first = log.children[0] as HTMLElement;
      first.querySelector('p')!.textContent = '改过的问题正文';
      engine.invalidateQuestions([first]);
      walkers = 0;
      expect(engine.getChat().questions[0].searchText).toContain('改过的问题正文');
      expect(walkers).toBe(1);
    } finally {
      document.createTreeWalker = orig;
    }
    engine.dispose();
  });
});

describe('P1-5 ZIP 可重复构建（临时包替换语义）', () => {
  it('同名重建：删掉的旧文件不残留', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mcb-zip-'));
    try {
      writeFileSync(join(dir, 'a.txt'), 'a');
      writeFileSync(join(dir, 'old.txt'), 'old');
      const zip = join(dir, 'out.zip');
      const build = () => {
        const tmp = `${zip}.tmp-${process.pid}.zip`;
        rmSync(tmp, { force: true });
        execFileSync('zip', ['-qr', tmp, '.', '-x', 'out.zip*'], { cwd: dir });
        execFileSync('mv', [tmp, zip]);
      };
      build();
      rmSync(join(dir, 'old.txt'));
      build();
      const entries = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n').filter(Boolean);
      expect(entries).toEqual(['a.txt']);
      // 构建脚本与检查脚本确实采用临时包 + 条目比对
      expect(readFileSync('scripts/build-ext.mjs', 'utf8')).toContain('tmpZip');
      expect(readFileSync('scripts/check-ext.mjs', 'utf8')).toContain("unzip', ['-Z1'");
      expect(
        readdirSync(dir)
          .filter((f) => statSync(join(dir, f)).isFile())
          .sort(),
      ).toEqual(['a.txt', 'out.zip']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('P1-4 冷却回收', () => {
  it('过期条目清掉、五秒内保留、容量有界', () => {
    const ids = new Map<string, number>([
      ['fresh', 9000],
      ['stale', 1000],
    ]);
    const keys = new Map([
      ['k1', { at: 9000, surface: 'chat' }],
      ['k2', { at: 0, surface: 'chat' }],
    ]);
    pruneHandled(10000, ids, keys);
    expect([...ids.keys()]).toEqual(['fresh']);
    expect([...keys.keys()]).toEqual(['k1']);
    const many = new Map(Array.from({ length: 5000 }, (_, i) => [`id${i}`, 10000] as [string, number]));
    pruneHandled(10000, many, new Map());
    expect(many.size).toBeLessThanOrEqual(2000);
  });

  it('属性：任意时间戳，回收后无过期条目且不误删未过期', () => {
    forAll(arb.record({ now: arb.int(0, 100000), at: arb.int(0, 100000) }), ({ now, at }) => {
      const ids = new Map([['x', at]]);
      pruneHandled(now, ids, new Map());
      expect(ids.has('x')).toBe(now - at < 5000);
    });
  });
});
