import { describe, expect, it } from 'vitest';
import { DEFAULTS, sanitizeConfigPatch, ALL_CONFIG_KEYS } from '../src/config/defaults';
import {
  clampExportFontSize,
  clampExportLineHeight,
  clampPngWidth,
  EXPORT_FONT_OPTIONS,
  resolveExportStyle,
} from '../src/features/export/appearance';
import { planPng, shardHeightCap, type Measure } from '../src/features/export/layout';
import { buildPrintDocument } from '../src/features/export/print';
import { createStylePicker, applyStyleSel, selFromConfig } from '../src/features/export/picker';
import type { ExportFontPref, MuseConfig } from '../src/types/config';
import type { ConversationSnapshot } from '../src/types/export';
import { arb, forAll } from './pbt';

// v0.24 追加：字体族/字号/行高/宽度/纸张/边距自定义（I17/I18 扩展到新维度）。
const measure: Measure = (text, size, bold, _i, mono) =>
  [...text].reduce((n, ch) => n + size * (mono ? 0.6 : ch.charCodeAt(0) > 0x2e7f ? 1 : 0.55), 0) * (bold ? 1.05 : 1);
const snap: ConversationSnapshot = {
  schemaVersion: 1,
  title: '字号测试',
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
      warnings: [],
      blocks: [{ kind: 'paragraph', children: [{ kind: 'text', text: '问题甲乙丙丁' }] }],
    },
    {
      id: 'm2',
      order: 1,
      role: 'assistant',
      timestamp: null,
      source: 'dom',
      streaming: false,
      warnings: [],
      blocks: [
        { kind: 'paragraph', children: [{ kind: 'text', text: '回复正文'.repeat(30) }] },
        { kind: 'code', language: 'ts', text: 'const a = 1;' },
      ],
    },
  ],
};
const cfg = (patch: Partial<MuseConfig> = {}): MuseConfig => ({ ...DEFAULTS, ...patch });
const planText = (width: number, style = resolveExportStyle(cfg())): string =>
  planPng(snap, { width, theme: style.tone, style, timestamps: false, measure })
    .shards.flatMap((s) => s.ops)
    .flatMap((op) => (op.k === 'text' ? op.runs.map((r) => r.text) : []))
    .join('');

describe('字体族自定义', () => {
  it('具名字体取现有预设族名栈，不含 URL；跟随聊天字体取聊天预设/自定义名', () => {
    expect(resolveExportStyle(cfg(), { font: 'noto-serif' }).fonts.body).toContain('Source Han Serif SC');
    expect(resolveExportStyle(cfg(), { font: 'noto-sans' }).fonts.body).toContain('Source Han Sans SC');
    expect(resolveExportStyle(cfg(), { font: 'wenkai' }).fonts.body).toContain('LXGW WenKai');
    for (const [id] of EXPORT_FONT_OPTIONS) {
      const fam = resolveExportStyle(cfg(), { font: id }).fonts.body;
      expect(fam, id).not.toMatch(/https?:|url\(/);
    }
    expect(resolveExportStyle(cfg({ fontPreset: 'noto-serif' }), { font: 'chat' }).fonts.body).toContain(
      'Source Han Serif SC',
    );
    expect(
      resolveExportStyle(cfg({ fontPreset: 'custom', customFont: 'My Font' }), { font: 'chat' }).fonts.body,
    ).toContain('My Font');
    expect(resolveExportStyle(cfg({ fontPreset: 'default' }), { font: 'chat' }).fonts.body).toContain('PingFang SC');
  });
  it('自动保持模板默认（终端等宽/文档衬线），显式字体覆盖', () => {
    expect(resolveExportStyle(cfg(), { layout: 'terminal' }).fonts.body).toContain('monospace');
    expect(resolveExportStyle(cfg(), { layout: 'terminal', font: 'noto-sans' }).fonts.body).toContain(
      'Source Han Sans SC',
    );
    expect(resolveExportStyle(cfg(), { layout: 'document' }).fonts.body).toContain('serif');
  });
});

describe('字号/行高/宽度钳制与清洗', () => {
  it('0=自动哨兵，非零钳制吸附，清洗幂等且进完整配置键集', () => {
    expect(clampExportFontSize(0)).toBe(0);
    expect(clampExportFontSize(9)).toBe(13);
    expect(clampExportFontSize(99)).toBe(20);
    expect(clampExportFontSize(15.3)).toBe(15.5);
    expect(clampExportLineHeight(0)).toBe(0);
    expect(clampExportLineHeight(1)).toBe(1.4);
    expect(clampExportLineHeight(3)).toBe(2);
    expect(clampPngWidth(100)).toBe(480);
    expect(clampPngWidth(9999)).toBe(1920);
    expect(clampPngWidth(1001)).toBe(1000);
    expect(clampPngWidth(Number.NaN)).toBe(1080);
    const once = sanitizeConfigPatch(
      {
        exportFont: 'wenkai',
        exportFontSize: 99,
        exportLineHeight: 0.5,
        exportPngWidth: 1001,
        exportPdfPaper: 'letter',
        exportPdfMargin: 99,
      },
      ALL_CONFIG_KEYS,
    ).patch;
    expect(once).toMatchObject({
      exportFont: 'wenkai',
      exportFontSize: 20,
      exportLineHeight: 1.4,
      exportPngWidth: 1000,
      exportPdfPaper: 'letter',
      exportPdfMargin: 28,
    });
    expect(sanitizeConfigPatch(once, ALL_CONFIG_KEYS).patch).toEqual(once);
    expect(sanitizeConfigPatch({ exportFontSize: 0, exportLineHeight: 0 }, ALL_CONFIG_KEYS).patch).toEqual({
      exportFontSize: 0,
      exportLineHeight: 0,
    });
    expect(sanitizeConfigPatch({ exportFont: 'comic', exportPdfPaper: 'a3' }, ALL_CONFIG_KEYS).patch).toEqual({});
  });
  it('字号以 1080 基准换算 bodyPx，行高覆盖密度，自动保持模板默认', () => {
    const auto = resolveExportStyle(cfg(), { layout: 'document', density: 'compact' });
    expect(auto.metrics.bodyPx).toBe(29);
    expect(auto.metrics.line).toBe(1.45);
    const custom = resolveExportStyle(cfg(), { layout: 'document', density: 'compact', fontSize: 18, lineHeight: 1.9 });
    expect(custom.metrics.bodyPx).toBe(36);
    expect(custom.metrics.line).toBe(1.9);
    expect(custom.fontSize).toBe(18);
    // cfg 持久化值同样生效，opts 覆盖优先
    expect(resolveExportStyle(cfg({ exportFontSize: 13 })).metrics.bodyPx).toBe(26);
    expect(resolveExportStyle(cfg({ exportFontSize: 13 }), { fontSize: 20 }).metrics.bodyPx).toBe(40);
  });
});

describe('I17/I18 新维度属性', () => {
  it('任意合法字体/字号/行高/宽度组合：内容语义不变、尺寸有限、分片合规', () => {
    const fonts = EXPORT_FONT_OPTIONS.map(([id]) => id);
    forAll(
      arb.record({
        font: arb.constantFrom(...fonts),
        fontSize: arb.constantFrom(0, 13, 14.5, 15, 17.5, 20),
        lineHeight: arb.constantFrom(0, 1.4, 1.6, 1.85, 2),
        width: arb.constantFrom(480, 720, 1000, 1080, 1440, 1920),
      }),
      ({ font, fontSize, lineHeight, width }) => {
        const style = resolveExportStyle(cfg(), { font: font as ExportFontPref, fontSize, lineHeight });
        const plan = planPng(snap, { width, theme: style.tone, style, timestamps: false, measure });
        expect(plan.width).toBe(width);
        for (const shard of plan.shards) {
          expect(Number.isFinite(shard.height)).toBe(true);
          expect(shard.height).toBeLessThanOrEqual(shardHeightCap(width));
          for (const op of shard.ops) {
            expect(Number.isFinite(op.x) && Number.isFinite(op.y)).toBe(true);
            if (op.k === 'text') expect(op.size).toBeGreaterThan(0);
          }
        }
        const text = planText(width, style);
        expect(text).toContain('问题甲乙丙丁');
        expect(text).toContain('const a = 1;');
        return true;
      },
      { runs: 60 },
    );
  });
  it('宽度越界在排版层钳制吸附，不产生超限画布', () => {
    expect(planPng(snap, { width: 99999, theme: 'light', timestamps: false, measure }).width).toBe(1920);
    expect(planPng(snap, { width: 10, theme: 'light', timestamps: false, measure }).width).toBe(480);
  });
});

describe('PDF 纸张/边距/字号', () => {
  it('Letter+边距+字号/行高进打印 CSS，非法值钳制，字体注入被拒', () => {
    const doc = document.implementation.createHTMLDocument('t');
    const style = resolveExportStyle(cfg(), { font: 'noto-serif', fontSize: 16, lineHeight: 1.8 });
    buildPrintDocument(doc, snap, {
      theme: 'light',
      timestamps: false,
      title: 't',
      docTitle: 't',
      style,
      paper: 'letter',
      margin: 99,
    });
    const css = doc.querySelector('style')!.textContent!;
    expect(css).toContain('size: Letter');
    expect(css).toContain('margin: 30mm 28mm');
    expect(css).toContain('--font-size:12.00pt');
    expect(css).toContain('--line-height:1.8');
    expect(css).toContain('Source Han Serif SC');
    const evil = resolveExportStyle(cfg({ fontPreset: 'custom', customFont: 'x; } body{display:none' }), {
      font: 'chat',
    });
    const doc2 = document.implementation.createHTMLDocument('t');
    buildPrintDocument(doc2, snap, { theme: 'light', timestamps: false, title: 't', docTitle: 't', style: evil });
    expect(doc2.querySelector('style')!.textContent).not.toContain('display:none');
  });
});

describe('选择器数值行与记忆', () => {
  it('滑杆/数字/自动按钮更新 sel，记住开落盘、关不落盘', () => {
    document.body.innerHTML = '';
    const config = cfg();
    let changes = 0;
    const picker = createStylePicker(config, () => {
      changes++;
    });
    document.body.appendChild(picker.root);
    picker.sync('png');
    const widthRange = picker.root.querySelector<HTMLInputElement>('[data-num="pngWidth"] input[type="range"]')!;
    const widthNum = picker.root.querySelector<HTMLInputElement>('[data-num="pngWidth"] input[type="number"]')!;
    widthNum.value = '1001';
    widthNum.dispatchEvent(new Event('change'));
    expect(picker.sel.pngWidth).toBe(1000);
    expect(widthRange.value).toBe('1000');
    const sizeRange = picker.root.querySelector<HTMLInputElement>('[data-num="fontSize"] input[type="range"]')!;
    sizeRange.value = '18';
    sizeRange.dispatchEvent(new Event('input'));
    expect(picker.sel.fontSize).toBe(18);
    sizeRange.dispatchEvent(new Event('change'));
    picker.root.querySelector<HTMLButtonElement>('[data-num="fontSize"] [data-auto]')!.click();
    expect(picker.sel.fontSize).toBe(0);
    const fontSelect = picker.root.querySelector<HTMLSelectElement>('[aria-label="导出字体"]')!;
    fontSelect.value = 'wenkai';
    fontSelect.dispatchEvent(new Event('change'));
    expect(picker.sel.font).toBe('wenkai');
    expect(changes).toBeGreaterThan(0);
    // 纸张/边距仅 PDF 可见，宽度仅 PNG
    expect(picker.root.querySelector<HTMLElement>('[data-num="pngWidth"]')!.hidden).toBe(false);
    expect(picker.root.querySelector<HTMLElement>('[data-num="pdfMargin"]')!.hidden).toBe(true);
    picker.sync('pdf');
    expect(picker.root.querySelector<HTMLElement>('[data-num="pngWidth"]')!.hidden).toBe(true);
    expect(picker.root.querySelector<HTMLElement>('[data-num="pdfMargin"]')!.hidden).toBe(false);
    picker.sel.pngWidth = 1440;
    picker.sel.fontSize = 17;
    applyStyleSel(config, picker.sel);
    expect(config.exportPngWidth).toBe(1440);
    expect(config.exportFontSize).toBe(17);
    expect(selFromConfig(config).pngWidth).toBe(1440);
    picker.sel.remember = false;
    picker.sel.pngWidth = 720;
    applyStyleSel(config, picker.sel);
    expect(config.exportPngWidth).toBe(1440);
    expect(config.exportRememberStyle).toBe(false);
  });
});
