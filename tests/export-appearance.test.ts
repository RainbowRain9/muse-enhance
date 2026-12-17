import { describe, expect, it } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { PHYCAT_THEMES } from '../src/config/presets';
import { parseRgb, wcagContrast } from '../src/core/utils';
import {
  CALLOUT_KINDS,
  EXPORT_TEMPLATES,
  resolveExportStyle,
  type ResolvedExportStyle,
} from '../src/features/export/appearance';
import { planPng, shardHeightCap, type Measure, type PngPlan } from '../src/features/export/layout';
import { PNG_PALETTES } from '../src/features/export/png';
import type { CustomPhycatPalette } from '../src/types/config';
import type { ConversationSnapshot, ExportBlock } from '../src/types/export';
import { arb, forAll } from './pbt';

// v0.24 批次 1：统一样式解析器 + Reader 等价 + Phycat 笔记 + I17/I18 骨架。
const measure: Measure = (text, size, bold, _italic, mono) =>
  [...text].reduce((n, ch) => n + size * (mono ? 0.6 : ch === ' ' ? 0.3 : ch.charCodeAt(0) > 0x2e7f ? 1 : 0.55), 0) *
  (bold ? 1.05 : 1);
const richBlocks: ExportBlock[] = [
  { kind: 'heading', level: 1, children: [{ kind: 'text', text: '一级标题' }] },
  { kind: 'heading', level: 2, children: [{ kind: 'text', text: '二级标题' }] },
  { kind: 'heading', level: 3, children: [{ kind: 'text', text: '三级标题' }] },
  {
    kind: 'paragraph',
    children: [
      { kind: 'text', text: '正文' },
      { kind: 'strong', children: [{ kind: 'text', text: '加粗' }] },
      { kind: 'emphasis', children: [{ kind: 'text', text: '斜体' }] },
      { kind: 'highlight', color: null, children: [{ kind: 'text', text: '默认高亮' }] },
      { kind: 'highlight', color: 'blue', children: [{ kind: 'text', text: '蓝色高亮' }] },
      { kind: 'inlineCode', text: 'code()' },
    ],
  },
  {
    kind: 'callout',
    type: 'important',
    title: '',
    fold: null,
    blocks: [{ kind: 'paragraph', children: [{ kind: 'text', text: '重要正文' }] }],
  },
  {
    kind: 'callout',
    type: 'caution',
    title: '小心',
    fold: null,
    blocks: [{ kind: 'paragraph', children: [{ kind: 'text', text: '警惕正文' }] }],
  },
  { kind: 'quote', blocks: [{ kind: 'paragraph', children: [{ kind: 'text', text: '引用文' }] }] },
  {
    kind: 'list',
    ordered: false,
    start: 1,
    items: [[{ kind: 'paragraph', children: [{ kind: 'text', text: '列表项' }] }]],
  },
  { kind: 'code', language: 'ts', text: 'const a = 1;' },
  {
    kind: 'table',
    header: [[{ kind: 'text', text: '列甲' }]],
    rows: [[[{ kind: 'text', text: '值甲' }]]],
    align: [null],
  },
  { kind: 'divider' },
];
const snap: ConversationSnapshot = {
  schemaVersion: 1,
  title: '样式测试',
  exportedAt: '2026-12-17T00:00:00.000Z',
  scope: 'loaded',
  coverage: 'unverified',
  discoveredCount: 2,
  warnings: [],
  messages: [
    {
      id: 'm1',
      order: 0,
      role: 'user',
      timestamp: null,
      source: 'dom',
      streaming: false,
      blocks: [{ kind: 'paragraph', children: [{ kind: 'text', text: '问题甲' }] }],
      warnings: [],
    },
    {
      id: 'm2',
      order: 1,
      role: 'assistant',
      timestamp: null,
      source: 'dom',
      streaming: false,
      blocks: richBlocks,
      warnings: [],
    },
  ],
};
const planWith = (style: ResolvedExportStyle, width = 1080): PngPlan =>
  planPng(snap, { width, theme: style.tone, style, timestamps: false, measure });
const planText = (plan: PngPlan): string =>
  plan.shards
    .flatMap((s) => s.ops)
    .flatMap((op) => (op.k === 'text' ? op.runs.map((r) => r.text) : []))
    .join('');
const contrast = (a: string, b: string): number => wcagContrast(parseRgb(a)!, parseRgb(b)!);

describe('模板注册表与能力矩阵（调研设计 §6.7）', () => {
  it('六模板登记，PNG 全支持、PDF 仅阅读/Phycat/极简，本批落地阅读与 Phycat', () => {
    expect(Object.keys(EXPORT_TEMPLATES)).toEqual(['reader', 'phycat', 'bubble', 'document', 'poster', 'terminal']);
    for (const def of Object.values(EXPORT_TEMPLATES)) expect(def.png, def.id).toBe(true);
    expect(
      Object.values(EXPORT_TEMPLATES)
        .filter((d) => d.pdf)
        .map((d) => d.id),
    ).toEqual(['reader', 'phycat', 'document']);
    expect(
      Object.values(EXPORT_TEMPLATES)
        .filter((d) => d.implemented)
        .map((d) => d.id),
    ).toEqual(['reader', 'phycat']);
  });
  it('未落地模板解析回退阅读长图并标记 fellBack，不抛错', () => {
    for (const layout of ['bubble', 'document', 'poster', 'terminal'] as const) {
      const style = resolveExportStyle(DEFAULTS, { layout, tone: 'light' });
      expect(style.layout).toBe('reader');
      expect(style.requestedLayout).toBe(layout);
      expect(style.fellBack).toBe(true);
    }
  });
});

describe('Reader 等价（默认视觉不变）', () => {
  it('默认解析色板与 v0.23 原值逐字一致', () => {
    expect(PNG_PALETTES.light).toMatchObject({
      bg: '#f7f5f0',
      fg: '#1f2328',
      muted: '#565f6e',
      accent: '#2f4fd0',
      userBg: '#e7ebfb',
      codeBg: '#ece9e1',
      codeFg: '#24292f',
      border: '#c6c0b2',
      calloutBg: '#edf1f7',
    });
    expect(PNG_PALETTES.dark).toMatchObject({
      bg: '#1c1e24',
      fg: '#e8eaed',
      muted: '#aeb6c2',
      accent: '#9db9ff',
      userBg: '#2b3350',
      codeBg: '#131519',
      codeFg: '#e6e8eb',
      border: '#454c5a',
      calloutBg: '#232833',
    });
  });
  it('默认样式计划与旧 theme 入口计划逐指令等价（浅/深）', () => {
    for (const tone of ['light', 'dark'] as const) {
      const viaTheme = planPng(snap, { width: 1080, theme: tone, timestamps: false, measure });
      const viaStyle = planWith(resolveExportStyle(DEFAULTS, { tone }));
      expect(viaStyle.shards).toEqual(viaTheme.shards);
      expect(viaStyle.theme).toBe(tone);
    }
  });
  it('补齐 important/caution 中文标签（旧版回退英文原名）', () => {
    const text = planText(planWith(resolveExportStyle(DEFAULTS, { tone: 'light' })));
    expect(text).toContain('重要');
    expect(text).toContain('警惕 · 小心');
  });
});

describe('Phycat 笔记风格（16 套 × 明暗）', () => {
  it('全部配色解析可读：正文/次要/强调/粗体/代码/Callout 标题/高亮 ≥4.5，标题 ≥3', () => {
    expect(PHYCAT_THEMES).toHaveLength(16);
    for (const theme of PHYCAT_THEMES) {
      for (const tone of ['light', 'dark'] as const) {
        const { colors } = resolveExportStyle(DEFAULTS, {
          layout: 'phycat',
          palette: 'phycat',
          paletteId: theme.id,
          tone,
        });
        const at = `${theme.id}/${tone}`;
        for (const key of ['fg', 'muted', 'accent', 'bold', 'italic'])
          expect(contrast(colors[key], colors.bg), `${at} ${key}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(colors.fg, colors.userBg), `${at} userBg`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(colors.codeFg, colors.codeBg), `${at} code`).toBeGreaterThanOrEqual(4.5);
        for (let i = 1; i <= 6; i++)
          expect(contrast(colors[`h${i}`], colors.bg), `${at} h${i}`).toBeGreaterThanOrEqual(3);
        for (const stop of ['gradStart', 'gradMid', 'gradEnd'])
          expect(contrast(colors.h2Color, colors[stop]), `${at} h2Color/${stop}`).toBeGreaterThanOrEqual(3);
        for (const key of ['hl', 'hl-red', 'hl-orange', 'hl-yellow', 'hl-green', 'hl-blue', 'hl-purple'])
          expect(contrast(colors.fg, colors[key]), `${at} ${key}`).toBeGreaterThanOrEqual(4.5);
        for (const kind of CALLOUT_KINDS) {
          expect(
            contrast(colors[`calloutTitle:${kind}`], colors[`calloutBg:${kind}`]),
            `${at} callout ${kind}`,
          ).toBeGreaterThanOrEqual(4.5);
          expect(contrast(colors.fg, colors[`calloutBg:${kind}`]), `${at} calloutBg ${kind}`).toBeGreaterThanOrEqual(
            4.5,
          );
        }
        for (const [key, value] of Object.entries(colors))
          expect(parseRgb(value), `${at} ${key}=${value}`).not.toBeNull();
      }
    }
  });
  it('标题装饰落到绘制指令：H1 渐变下划线、H2 胶囊/双竖线、H3 圆点', () => {
    const capsule = planWith(
      resolveExportStyle({ ...DEFAULTS, phycatH2Style: 'capsule' }, { layout: 'phycat', tone: 'light' }),
    );
    const ops = capsule.shards.flatMap((s) => s.ops);
    expect(ops.some((op) => op.k === 'line' && op.grad?.join() === 'primary,secondary')).toBe(true);
    expect(ops.some((op) => op.k === 'rect' && op.grad?.length === 3 && (op.r ?? 0) > 0)).toBe(true);
    expect(ops.some((op) => op.k === 'text' && op.tone === 'h2Color')).toBe(true);
    expect(ops.some((op) => op.k === 'rect' && op.tone === 'primary' && op.w === op.h)).toBe(true); // H3 圆点
    const twin = planWith(
      resolveExportStyle({ ...DEFAULTS, phycatH2Style: 'twin' }, { layout: 'phycat', tone: 'dark' }),
    );
    const twinOps = twin.shards.flatMap((s) => s.ops);
    expect(twinOps.some((op) => op.k === 'text' && op.tone === 'h2')).toBe(true);
    expect(twinOps.some((op) => op.k === 'rect' && op.tone === 'secondary')).toBe(true);
    expect(twinOps.some((op) => op.k === 'rect' && op.grad?.length === 3)).toBe(false);
  });
  it('粗体/斜体着色、默认高亮保留 null 语义、Callout 分类色', () => {
    const plan = planWith(resolveExportStyle(DEFAULTS, { layout: 'phycat', tone: 'light' }));
    const runs = plan.shards.flatMap((s) => s.ops).flatMap((op) => (op.k === 'text' ? op.runs : []));
    expect(runs.find((r) => r.text === '加粗')?.tone).toBe('bold');
    expect(runs.find((r) => r.text === '斜体')?.tone).toBe('italic');
    expect(runs.find((r) => r.text === '默认高亮')?.hl).toBeNull();
    expect(runs.find((r) => r.text === '蓝色高亮')?.hl).toBe('blue');
    const ops = plan.shards.flatMap((s) => s.ops);
    expect(ops.some((op) => op.k === 'rect' && op.tone === 'calloutBg:important')).toBe(true);
    expect(ops.some((op) => op.k === 'text' && op.tone === 'calloutTitle:caution')).toBe(true);
  });
  it('默认配色跟随当前 Phycat（含自定义），明暗映射到对应分支', () => {
    const mint = resolveExportStyle({ ...DEFAULTS, phycatTheme: 'mint' }, { layout: 'phycat', tone: 'light' });
    const sakura = resolveExportStyle({ ...DEFAULTS, phycatTheme: 'sakura' }, { layout: 'phycat', tone: 'light' });
    expect(mint.colors.bg).not.toBe(sakura.colors.bg);
    expect(mint.paletteLabel).toBe('跟随当前 Phycat');
    const dark = resolveExportStyle({ ...DEFAULTS, phycatTheme: 'mint' }, { layout: 'phycat', tone: 'dark' });
    expect(contrast(dark.colors.fg, dark.colors.bg)).toBeGreaterThanOrEqual(4.5);
    expect(dark.colors.bg).not.toBe(mint.colors.bg);
  });
});

describe('配色来源与回退', () => {
  const custom: CustomPhycatPalette[] = [
    {
      id: 'mine',
      label: '我的配色',
      createdAt: '2026-12-17T00:00:00.000Z',
      fallbackThemeId: 'mint',
      light: {
        primary: 'hsl(280 80% 45%)',
        'bg-color': 'rgba(250, 240, 255, 0.6)',
        'text-color': '#777777',
        bold: 'transparent',
      },
      dark: { primary: '#ff00ff' },
    },
  ];
  it('自定义配色：透明/低对比字段合成并校正到可读，缺失字段回退基础配色', () => {
    const style = resolveExportStyle(DEFAULTS, {
      layout: 'phycat',
      palette: 'custom',
      paletteId: 'mine',
      tone: 'light',
      customPalettes: custom,
    });
    expect(style.paletteLabel).toBe('我的配色');
    expect(style.fellBack).toBe(false);
    expect(contrast(style.colors.fg, style.colors.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(style.colors.bold, style.colors.bg)).toBeGreaterThanOrEqual(4.5);
    for (const value of Object.values(style.colors)) expect(parseRgb(value)).not.toBeNull();
  });
  it('非法/已删配色回退模板推荐并标记 fellBack', () => {
    const badTheme = resolveExportStyle(DEFAULTS, {
      layout: 'phycat',
      palette: 'phycat',
      paletteId: 'nope',
      tone: 'light',
    });
    expect(badTheme.fellBack).toBe(true);
    expect(contrast(badTheme.colors.fg, badTheme.colors.bg)).toBeGreaterThanOrEqual(4.5);
    const deleted = resolveExportStyle(DEFAULTS, {
      layout: 'reader',
      palette: 'custom',
      paletteId: 'gone',
      tone: 'dark',
      customPalettes: custom,
    });
    expect(deleted.fellBack).toBe(true);
    expect(deleted.colors.bg).toBe(PNG_PALETTES.dark.bg);
  });
  it('跟随当前主题：Phycat 开取当前配色，关取背景/气泡派生且可读', () => {
    const on = resolveExportStyle(
      { ...DEFAULTS, phycat: true, phycatTheme: 'sky' },
      { layout: 'reader', palette: 'current', tone: 'light' },
    );
    const direct = resolveExportStyle(DEFAULTS, {
      layout: 'phycat',
      palette: 'phycat',
      paletteId: 'sky',
      tone: 'light',
    });
    expect(on.colors).toEqual(direct.colors);
    const off = resolveExportStyle(
      { ...DEFAULTS, phycat: false, bgMode: 'color', bgColor: '#20242e', msgUserColor: '#20242e' },
      { layout: 'reader', palette: 'current', tone: 'dark' },
    );
    expect(contrast(off.colors.fg, off.colors.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(off.colors.accent, off.colors.bg)).toBeGreaterThanOrEqual(4.5);
  });
  it('样式快照冻结，解析不改配置对象', () => {
    const cfg = { ...DEFAULTS };
    const before = JSON.stringify(cfg);
    const style = resolveExportStyle(cfg, { layout: 'phycat', tone: 'light' });
    expect(Object.isFrozen(style)).toBe(true);
    expect(Object.isFrozen(style.colors)).toBe(true);
    expect(JSON.stringify(cfg)).toBe(before);
  });
});

describe('I17 样式独立性 / I18 视觉安全性（骨架）', () => {
  it('I17：任意模板×配色×明暗×字体×密度组合，文本语义与顺序不变', () => {
    const baseline = planText(planWith(resolveExportStyle(DEFAULTS, { tone: 'light' })));
    for (const layout of ['reader', 'phycat'] as const)
      for (const palette of ['default', 'current', 'phycat'] as const)
        for (const tone of ['light', 'dark'] as const)
          for (const font of ['auto', 'sans', 'serif', 'mono'] as const)
            for (const density of ['compact', 'normal', 'relaxed'] as const) {
              const style = resolveExportStyle(DEFAULTS, { layout, palette, paletteId: 'prune', tone, font, density });
              expect(planText(planWith(style)), `${layout}/${palette}/${tone}/${font}/${density}`).toBe(baseline);
            }
  });
  it('I18 属性：纯排版组合绘制参数有限、非负、分片不超上限', () => {
    forAll(
      arb.tuple(
        arb.constantFrom('reader', 'phycat'),
        arb.constantFrom(...PHYCAT_THEMES.map((t) => t.id)),
        arb.constantFrom('light', 'dark'),
        arb.constantFrom('compact', 'normal', 'relaxed'),
        arb.constantFrom(720, 1080, 1440),
      ),
      ([layout, paletteId, tone, density, width]) => {
        const style = resolveExportStyle(DEFAULTS, {
          layout: layout as 'reader' | 'phycat',
          palette: 'phycat',
          paletteId,
          tone: tone as 'light' | 'dark',
          density: density as 'compact' | 'normal' | 'relaxed',
        });
        const plan = planWith(style, width);
        expect(plan.shards.length).toBeLessThanOrEqual(20);
        for (const shard of plan.shards) {
          expect(shard.height).toBeLessThanOrEqual(shardHeightCap(width));
          for (const op of shard.ops) {
            for (const v of op.k === 'text' ? [op.x, op.y] : [op.x, op.y, op.w]) {
              expect(Number.isFinite(v)).toBe(true);
              expect(v).toBeGreaterThanOrEqual(0);
            }
            if (op.k === 'rect' || op.k === 'image') {
              expect(Number.isFinite(op.h) && op.h >= 0).toBe(true);
              expect(op.y + op.h).toBeLessThanOrEqual(shard.height + 0.01);
            }
            if (op.k === 'text') for (const run of op.runs) expect(Number.isFinite(run.w) && run.w >= 0).toBe(true);
          }
        }
        expect(planText(plan)).toContain('问题甲');
        expect(planText(plan)).toContain('const a = 1;');
      },
    );
  });
  it('密度改变行距与总高，字体改变字体栈，均不改文本', () => {
    const compact = planWith(resolveExportStyle(DEFAULTS, { tone: 'light', density: 'compact' }));
    const relaxed = planWith(resolveExportStyle(DEFAULTS, { tone: 'light', density: 'relaxed' }));
    expect(relaxed.shards[0].height).toBeGreaterThan(compact.shards[0].height);
    expect(resolveExportStyle(DEFAULTS, { font: 'serif' }).fonts.body).toContain('serif');
    expect(resolveExportStyle(DEFAULTS, { font: 'mono' }).fonts.body).toContain('monospace');
  });
});
