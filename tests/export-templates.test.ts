import { describe, expect, it } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { PHYCAT_THEMES } from '../src/config/presets';
import { parseRgb, wcagContrast } from '../src/core/utils';
import {
  EXPORT_LAYOUT_IDS,
  resolveExportStyle,
  resolvePdfStyle,
  type ResolvedExportStyle,
} from '../src/features/export/appearance';
import { renderJson } from '../src/features/export/json';
import { planPng, shardHeightCap, type Measure, type PngOp, type PngPlan } from '../src/features/export/layout';
import { renderMarkdown } from '../src/features/export/markdown';
import { buildPrintDocument } from '../src/features/export/print';
import type { ExportLayoutId, MuseConfig } from '../src/types/config';
import type { ConversationSnapshot, ExportBlock } from '../src/types/export';

// v0.24 批次 2：Bubble/Document/Poster/Terminal + PDF 三风格 + Markdown 三结构 + I17/I18 扩展。
const measure: Measure = (text, size, bold, _italic, mono) =>
  [...text].reduce((n, ch) => n + size * (mono ? 0.6 : ch === ' ' ? 0.3 : ch.charCodeAt(0) > 0x2e7f ? 1 : 0.55), 0) *
  (bold ? 1.05 : 1);
const para = (text: string): ExportBlock => ({ kind: 'paragraph', children: [{ kind: 'text', text }] });
const msg = (order: number, role: 'user' | 'assistant', blocks: ExportBlock[]) => ({
  id: `m${order}`,
  order,
  role,
  timestamp: null,
  source: 'dom' as const,
  streaming: false,
  blocks,
  warnings: [],
});
const snap: ConversationSnapshot = {
  schemaVersion: 1,
  title: '事件循环',
  exportedAt: '2026-12-17T00:00:00.000Z',
  scope: 'loaded',
  coverage: 'unverified',
  discoveredCount: 2,
  warnings: [],
  messages: [
    msg(0, 'user', [para('Promise 是什么？')]),
    msg(1, 'assistant', [
      { kind: 'heading', level: 2, children: [{ kind: 'text', text: '核心结论' }] },
      para('Promise 表示异步操作的最终结果，微任务先于宏任务执行。'),
      {
        kind: 'callout',
        type: 'tip',
        title: '',
        fold: null,
        blocks: [para('注意顺序。')],
      },
      { kind: 'code', language: 'ts', text: 'await Promise.resolve();' },
    ]),
  ],
};
const plan = (
  style: ResolvedExportStyle,
  width = 1080,
  s: ConversationSnapshot = snap,
  maxShardHeight?: number,
): PngPlan => planPng(s, { width, theme: style.tone, style, timestamps: false, measure, maxShardHeight });
const opsOf = (p: PngPlan): PngOp[] => p.shards.flatMap((sh) => sh.ops);
const textOf = (p: PngPlan): string =>
  opsOf(p)
    .flatMap((op) => (op.k === 'text' ? op.runs.map((r) => r.text) : []))
    .join('');
const bands = (p: PngPlan, group?: string) =>
  opsOf(p).filter(
    (op): op is Extract<PngOp, { k: 'rect' }> => op.k === 'rect' && !!op.group && (!group || op.group === group),
  );
const contrast = (a: string, b: string): number => wcagContrast(parseRgb(a)!, parseRgb(b)!);
const styleOf = (layout: ExportLayoutId, cfg: Partial<MuseConfig> = {}, tone: 'light' | 'dark' = 'light') =>
  resolveExportStyle({ ...DEFAULTS, ...cfg }, { layout, tone });

describe('Bubble 聊天气泡（材质映射与跨片圆角）', () => {
  it('用户靠右收缩、助手靠左更宽，角色标签在气泡外', () => {
    const p = plan(styleOf('bubble'));
    const [user, ai] = [bands(p, 'msg0')[0], bands(p, 'msg1')[0]];
    expect(user).toBeTruthy();
    expect(ai).toBeTruthy();
    expect(user.x + user.w).toBeGreaterThan(1080 * 0.9);
    expect(ai.x).toBeLessThan(1080 * 0.1);
    expect(user.w).toBeLessThan(ai.w); // 短问题收缩，长回答更宽
    expect(user.w).toBeLessThanOrEqual(1080 * 0.78);
    expect(ai.w).toBeLessThanOrEqual(1080 * 0.92);
    expect(user.capTop && user.capBottom && (user.r ?? 0) > 0).toBe(true);
    expect(textOf(p)).toContain('用户 · 01');
    expect(textOf(p)).toContain('Promise 是什么？');
  });

  it('材质从 cfg 映射：minimal AI 无框、paper 实卡、crystal 高光、渐变与圆角/边框/阴影', () => {
    const minimal = styleOf('bubble', {
      msgPreset: 'minimal',
      msgAiMode: 'transparent',
      msgAiOpacity: 0,
      msgShadow: 'none',
    });
    expect(minimal.bubble.aiFrameless).toBe(true);
    expect(bands(plan(minimal), 'msg1')).toHaveLength(0); // AI 连续正文
    expect(bands(plan(minimal), 'msg0')).toHaveLength(1); // 用户胶囊保留

    const crystal = styleOf('bubble', {
      msgPreset: 'crystal',
      msgAiMode: 'gradient',
      msgAiColor: '#dbeafe',
      msgAiColor2: '#ede9fe',
      msgUserMode: 'gradient',
      msgUserColor: '#4d6bfe',
      msgUserColor2: '#8b5cf6',
      msgRadius: 26,
      msgBorder: 'luminous',
      msgShadow: 'float',
    });
    expect(crystal.bubble).toMatchObject({
      material: 'crystal',
      radius: 26,
      border: true,
      shadow: true,
      highlight: true,
    });
    const userBand = bands(plan(crystal), 'msg0')[0];
    expect(userBand.grad).toEqual(['bubbleUser', 'bubbleUser2']);
    expect(userBand.strokeTone).toBe('bubbleBorder');
    expect(userBand.shadow).toBe(true);
    expect(userBand.hi).toBe(true);
    // 渐变表面墨色全程可读
    for (const stop of [crystal.colors.bubbleUser, crystal.colors.bubbleUser2])
      expect(contrast(crystal.colors.bubbleUserFg, stop)).toBeGreaterThanOrEqual(4.5);
    for (const stop of [crystal.colors.bubbleAi, crystal.colors.bubbleAi2])
      expect(contrast(crystal.colors.bubbleAiFg, stop)).toBeGreaterThanOrEqual(4.5);

    const paper = styleOf('bubble', {
      msgPreset: 'paper',
      msgAiMode: 'color',
      msgAiColor: '#fff7ed',
      msgAiOpacity: 30,
    });
    expect(paper.bubble.aiFrameless).toBe(false);
    expect(contrast(paper.colors.bubbleAiFg, paper.colors.bubbleAi)).toBeGreaterThanOrEqual(4.5);
    const noBorder = styleOf('bubble', { msgBorder: 'none', msgShadow: 'none' });
    expect(bands(plan(noBorder), 'msg0')[0].strokeTone).toBeUndefined();
    expect(bands(plan(noBorder), 'msg0')[0].shadow).toBeUndefined();
  });

  it('跨片气泡：续段直角衔接、真首尾圆角，不逐行胶囊', () => {
    const long: ConversationSnapshot = {
      ...snap,
      messages: [msg(0, 'assistant', [para('长回答。'.repeat(400))])],
    };
    const p = plan(styleOf('bubble'), 720, long, 900);
    expect(p.shards.length).toBeGreaterThan(1);
    const segs = bands(p, 'msg0');
    expect(segs.length).toBe(p.shards.length);
    expect(segs[0].capTop).toBe(true);
    expect(segs[0].capBottom).toBe(false);
    expect(segs[segs.length - 1].capTop).toBe(false);
    expect(segs[segs.length - 1].capBottom).toBe(true);
    for (const seg of segs.slice(1, -1)) expect(seg.capTop || seg.capBottom).toBe(false);
  });
});

describe('Document / Poster / Terminal', () => {
  it('极简文档：编号角色头 + 细线、无用户底色、Callout 无大面积底、衬线默认', () => {
    const style = styleOf('document');
    expect(style.colors.bg).toBe('#ffffff');
    expect(style.fonts.body).toContain('serif');
    const p = plan(style);
    expect(textOf(p)).toContain('01  用户');
    expect(opsOf(p).some((op) => op.k === 'rect' && op.tone === 'userBg')).toBe(false);
    expect(opsOf(p).some((op) => op.k === 'rect' && op.tone.startsWith('calloutBg'))).toBe(false);
    expect(opsOf(p).some((op) => op.k === 'line' && op.tone === 'border')).toBe(true);
    expect(contrast(style.colors.fg, style.colors.bg)).toBeGreaterThanOrEqual(4.5);
    const dark = styleOf('document', {}, 'dark');
    expect(contrast(dark.colors.fg, dark.colors.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('分享海报：外层渐变 + 内层卡 + 大标题，自适应长图无固定比例', () => {
    const style = styleOf('poster');
    const p = plan(style);
    expect(p.backdrop?.grad).toEqual(['posterOuter', 'posterOuter2']);
    const card = bands(p, 'card');
    expect(card).toHaveLength(1);
    expect(card[0].tone).toBe('cardBg');
    expect(card[0].shadow).toBe(true);
    const title = opsOf(p).find((op) => op.k === 'text' && op.runs.some((r) => r.text === '事件循环'));
    expect(title?.k === 'text' && title.tone).toBe('posterTitle');
    expect(title?.k === 'text' && title.size).toBeGreaterThan(55);
    for (const stop of [style.colors.posterOuter, style.colors.posterOuter2])
      expect(contrast(style.colors.posterTitle, stop)).toBeGreaterThanOrEqual(4.5);
    // 内容变长高度随之增长（S11 不做固定 3:4/9:16）
    const longer = plan(style, 1080, {
      ...snap,
      messages: [...snap.messages, msg(2, 'user', [para('再举个例子。'.repeat(30))])],
    });
    expect(longer.shards[0].height).toBeGreaterThan(p.shards[0].height);
  });

  it('海报卡跨片续段直角、外底每片保留', () => {
    const long: ConversationSnapshot = { ...snap, messages: [msg(0, 'assistant', [para('海报长文。'.repeat(400))])] };
    const p = plan(styleOf('poster'), 720, long, 900);
    expect(p.shards.length).toBeGreaterThan(1);
    const segs = bands(p, 'card');
    expect(segs[0].capTop).toBe(true);
    expect(segs[0].capBottom).toBe(false);
    expect(segs[segs.length - 1].capBottom).toBe(true);
    expect(p.backdrop).toBeTruthy();
  });

  it('开发者终端：默认深色、窗口卡与圆点、提示符角色、等宽字体、代码框描边', () => {
    const style = resolveExportStyle(DEFAULTS, { layout: 'terminal' });
    expect(style.tone).toBe('dark');
    expect(style.fonts.body).toContain('monospace');
    const p = plan(style);
    expect(bands(p, 'window')).toHaveLength(1);
    const text = textOf(p);
    expect(text).toContain('> user:01');
    expect(text).toContain('< assistant:02');
    expect(text).toContain('# 已导出当前加载的 2 条消息');
    expect(opsOf(p).some((op) => op.k === 'rect' && op.group?.startsWith('code') && op.strokeTone === 'border')).toBe(
      true,
    );
    expect(contrast(style.colors.fg, style.colors.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(style.colors.accent, style.colors.cardBg)).toBeGreaterThanOrEqual(4.5);
    const light = styleOf('terminal', {}, 'light');
    expect(contrast(light.colors.fg, light.colors.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('六模板视觉可区分：同一快照计划互不相同', () => {
    const plans = EXPORT_LAYOUT_IDS.map((layout) => JSON.stringify(plan(styleOf(layout)).shards));
    expect(new Set(plans).size).toBe(6);
  });
});

describe('576 组纯排版组合（6 模板 × 16 Phycat × 2 明暗 × 3 宽度）', () => {
  it('全部有限、非负、分片不超上限且内容不丢', () => {
    let count = 0;
    for (const layout of EXPORT_LAYOUT_IDS)
      for (const theme of PHYCAT_THEMES)
        for (const tone of ['light', 'dark'] as const)
          for (const width of [720, 1080, 1440]) {
            count++;
            const style = resolveExportStyle(DEFAULTS, { layout, palette: 'phycat', paletteId: theme.id, tone });
            const p = plan(style, width);
            const at = `${layout}/${theme.id}/${tone}/${width}`;
            expect(p.shards.length, at).toBeLessThanOrEqual(20);
            for (const shard of p.shards) {
              expect(shard.height, at).toBeLessThanOrEqual(shardHeightCap(width));
              for (const op of shard.ops) {
                expect(Number.isFinite(op.x) && op.x >= 0, at).toBe(true);
                expect(Number.isFinite(op.y) && op.y >= 0, at).toBe(true);
                if (op.k === 'rect' || op.k === 'image') {
                  expect(op.w >= 0 && op.h >= 0, at).toBe(true);
                  expect(op.y + op.h, at).toBeLessThanOrEqual(shard.height + 0.01);
                }
                if (op.k === 'text')
                  for (const run of op.runs) expect(Number.isFinite(run.w) && run.w >= 0, at).toBe(true);
              }
            }
            const text = textOf(p);
            expect(text, at).toContain('Promise 是什么？');
            expect(text, at).toContain('await Promise.resolve();');
            // 表面墨色与高亮可读（I18）
            expect(contrast(style.colors.bubbleUserFg, style.colors.bubbleUser), at).toBeGreaterThanOrEqual(4.5);
            expect(contrast(style.colors.bubbleAiFg, style.colors.bubbleAi), at).toBeGreaterThanOrEqual(4.5);
            expect(contrast(style.colors.posterTitle, style.colors.posterOuter), at).toBeGreaterThanOrEqual(4.5);
            expect(contrast(style.colors.posterTitle, style.colors.posterOuter2), at).toBeGreaterThanOrEqual(4.5);
            expect(contrast(style.colors.bubbleUserFg, style.colors.bubbleUser2), at).toBeGreaterThanOrEqual(4.5);
            expect(contrast(style.colors.bubbleAiFg, style.colors.bubbleAi2), at).toBeGreaterThanOrEqual(4.5);
            if (layout === 'terminal') {
              expect(contrast(style.colors.accent, style.colors.cardBg), at).toBeGreaterThanOrEqual(4.5);
              expect(contrast(style.colors.secondary, style.colors.cardBg), at).toBeGreaterThanOrEqual(4.5);
              expect(contrast(style.colors.muted, style.colors.cardBg), at).toBeGreaterThanOrEqual(4.5);
            }
            expect(contrast(style.colors.fg, style.colors.hl), at).toBeGreaterThanOrEqual(4.5);
            expect(contrast(style.colors.fg, style.colors.cardBg), at).toBeGreaterThanOrEqual(4.5);
          }
    expect(count).toBe(576);
  });
});

describe('PDF 三风格（Reader/Phycat/Document）', () => {
  const printDoc = (style?: ResolvedExportStyle) => {
    const doc = document.implementation.createHTMLDocument('');
    buildPrintDocument(doc, snap, {
      theme: style?.tone ?? 'light',
      timestamps: false,
      title: 't',
      docTitle: 't',
      style,
    });
    return doc;
  };
  it('三风格注入 CSS 变量与模板标识，覆盖度页眉页脚保留', () => {
    for (const layout of ['reader', 'phycat', 'document'] as const) {
      const style = resolveExportStyle(DEFAULTS, { layout, palette: 'phycat', paletteId: 'sakura', tone: 'light' });
      const doc = printDoc(style);
      expect(doc.documentElement.dataset.exportLayout).toBe(layout);
      const css = doc.querySelector('style')?.textContent ?? '';
      expect(css).toContain('--bg:');
      expect(css).toContain(style.colors.bg);
      expect(css).toContain('@page');
      expect(css).toContain('counter(page)');
      expect(css).not.toMatch(/url\(|@import|https?:/);
      expect(doc.body.textContent).toContain('无法确认是否包含全部历史');
      expect(doc.body.textContent).toContain('由 Muse Enhance 在本地生成，未上传');
      expect(doc.querySelector('.callout')?.getAttribute('data-kind')).toBe('tip');
    }
    const phycat = printDoc(resolveExportStyle(DEFAULTS, { layout: 'phycat', tone: 'dark' }));
    expect(phycat.documentElement.className).toBe('print-dark');
    expect(phycat.querySelector('style')?.textContent).toContain('[data-export-layout="phycat"]');
    const docStyle = printDoc(styleOf('document'));
    expect(docStyle.querySelector('style')?.textContent).toContain('serif');
  });

  it('其余模板选 PDF 回退阅读版式保留配色并标记 fellBack', () => {
    for (const layout of ['bubble', 'poster', 'terminal'] as const) {
      const style = resolvePdfStyle(DEFAULTS, { layout, palette: 'phycat', paletteId: 'sky', tone: 'light' });
      expect(style.layout).toBe('reader');
      expect(style.requestedLayout).toBe(layout);
      expect(style.fellBack).toBe(true);
      expect(style.paletteLabel).toBe('晴空蓝');
      expect(printDoc(style).documentElement.dataset.exportLayout).toBe('reader');
    }
    // 直接把不支持的 style 传给打印层也安全回退（不注入其变量）
    const direct = printDoc(styleOf('bubble'));
    expect(direct.documentElement.dataset.exportLayout).toBe('reader');
  });

  it('打印安全不回归：恶意文本只作纯文本，危险链接不进文档', () => {
    const evil: ConversationSnapshot = {
      ...snap,
      title: '<script>alert(1)</script>',
      messages: [
        msg(0, 'user', [
          {
            kind: 'paragraph',
            children: [
              { kind: 'text', text: '<img src=x onerror=alert(1)>' },
              { kind: 'link', url: 'javascript:alert(1)', children: [{ kind: 'text', text: '点我' }] },
            ],
          },
        ]),
      ],
    };
    const doc = document.implementation.createHTMLDocument('');
    buildPrintDocument(doc, evil, {
      theme: 'light',
      timestamps: false,
      title: 't',
      docTitle: 't',
      style: resolveExportStyle(DEFAULTS, { layout: 'phycat', tone: 'light' }),
    });
    expect(doc.querySelector('script')).toBeNull();
    expect(doc.querySelector('img')).toBeNull();
    expect(doc.querySelector('a')).toBeNull();
    expect(doc.body.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});

describe('Markdown 三结构与 I17 独立性', () => {
  const md = (style: 'standard' | 'note' | 'compact', frontmatter = true) =>
    renderMarkdown(snap, { frontmatter, timestamps: false, style });
  it('标准归档与缺省输出逐字一致', () => {
    expect(md('standard')).toBe(renderMarkdown(snap, { frontmatter: true, timestamps: false }));
    expect(md('standard')).toContain('## 用户 · 01');
    expect(md('standard')).toContain('> [!info] 导出范围');
  });
  it('笔记模式：粗体提问/回答标签不占大纲，Callout 与代码语义保留', () => {
    const out = md('note');
    expect(out).toContain('**提问 · 01**');
    expect(out).toContain('**回答 · 02**');
    expect(out).not.toContain('## 用户');
    expect(out).toContain('## 核心结论');
    expect(out).toContain('> [!tip]');
    expect(out).toContain('```ts');
    expect(out.startsWith('---\n')).toBe(true);
    expect(md('note', false).startsWith('---')).toBe(false); // frontmatter 独立开关
  });
  it('紧凑对话：普通引用范围、粗体角色、消息间分隔线', () => {
    const out = md('compact', false);
    expect(out).toContain('> 已导出当前加载的 2 条消息');
    expect(out).not.toContain('[!info]');
    expect(out).toContain('**用户 · 01**');
    expect(out).toContain('\n\n---\n\n**助手 · 02**');
    expect(out).toContain('无法确认是否包含全部历史');
  });
  it('I17：切视觉风格/MD 结构不改 JSON 与默认 MD，六模板内容顺序不变', () => {
    const json = renderJson(snap);
    const mdDefault = renderMarkdown(snap, { frontmatter: true, timestamps: false });
    for (const layout of EXPORT_LAYOUT_IDS)
      for (const tone of ['light', 'dark'] as const) {
        resolveExportStyle(DEFAULTS, { layout, tone, palette: 'phycat', paletteId: 'mauve' });
        expect(renderJson(snap)).toBe(json);
        expect(renderMarkdown(snap, { frontmatter: true, timestamps: false })).toBe(mdDefault);
        const text = textOf(plan(styleOf(layout, {}, tone)));
        const order = ['Promise 是什么？', '核心结论', '微任务先于宏任务', '注意顺序', 'await Promise.resolve();'].map(
          (t) => text.indexOf(t),
        );
        expect(
          order.every((v) => v >= 0),
          `${layout}/${tone}`,
        ).toBe(true);
        expect([...order].sort((a, b) => a - b)).toEqual(order);
      }
    for (const _style of ['standard', 'note', 'compact'] as const) expect(renderJson(snap)).toBe(json);
    expect(json).not.toContain('exportLayout');
  });
});
