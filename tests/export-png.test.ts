import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hexToRgb, wcagContrast } from '../src/core/utils';
import { closeExportDialog, openExportDialog } from '../src/features/export/dialog';
import { planPng, PngLimitError, shardHeightCap, wrapRuns, type Measure } from '../src/features/export/layout';
import { generatePng, harvestImages, PNG_PALETTES } from '../src/features/export/png';
import { pngShardFilename, sanitizeFilename } from '../src/features/export/policy';
import { DEFAULTS } from '../src/config/defaults';
import type { ConversationSnapshot, ExportBlock, MessageRef } from '../src/types/export';
import { arb, forAll } from './pbt';

// 确定性假测量：CJK 全角、ASCII 半角、等宽 0.6em（与机器/字体无关）。
const measure: Measure = (text, size, bold, _italic, mono) =>
  [...text].reduce((n, ch) => n + size * (mono ? 0.6 : ch === ' ' ? 0.3 : ch.charCodeAt(0) > 0x2e7f ? 1 : 0.55), 0) *
  (bold ? 1.05 : 1);
const snapOf = (blocks: ExportBlock[], role: 'user' | 'assistant' = 'assistant'): ConversationSnapshot => ({
  schemaVersion: 1,
  title: '测试对话',
  exportedAt: '2026-12-17T00:00:00.000Z',
  scope: 'loaded',
  coverage: 'unverified',
  discoveredCount: 1,
  warnings: [],
  messages: [{ id: 'm0001', order: 0, role, timestamp: null, source: 'dom', streaming: false, blocks, warnings: [] }],
});
const allText = (snap: ConversationSnapshot, width = 1080, extra = {}): string =>
  planPng(snap, { width, theme: 'light', timestamps: false, measure, ...extra })
    .shards.flatMap((s) => s.ops)
    .flatMap((op) => (op.k === 'text' ? op.runs.map((r) => r.text) : []))
    .join('');

describe('PNG 排版计划（§10.2/§10.3）', () => {
  it('全部块类型可读呈现，不丢正文', () => {
    const snap = snapOf([
      { kind: 'heading', level: 2, children: [{ kind: 'text', text: '标题甲' }] },
      {
        kind: 'paragraph',
        children: [
          { kind: 'text', text: '正文' },
          { kind: 'strong', children: [{ kind: 'text', text: '加粗' }] },
          { kind: 'highlight', color: 'yellow', children: [{ kind: 'text', text: '高亮' }] },
          { kind: 'link', url: 'https://example.com/a', children: [{ kind: 'text', text: '链接' }] },
          { kind: 'inlineMath', tex: 'x^2' },
        ],
      },
      {
        kind: 'list',
        ordered: true,
        start: 3,
        items: [
          [{ kind: 'paragraph', children: [{ kind: 'text', text: '第一项' }] }],
          [{ kind: 'paragraph', children: [{ kind: 'text', text: '第二项' }] }],
        ],
      },
      { kind: 'code', language: 'ts', text: 'const a = 1;\n  return a;' },
      { kind: 'quote', blocks: [{ kind: 'paragraph', children: [{ kind: 'text', text: '引用文' }] }] },
      {
        kind: 'callout',
        type: 'warning',
        title: '小心',
        fold: null,
        blocks: [{ kind: 'paragraph', children: [{ kind: 'text', text: '警告正文' }] }],
      },
      {
        kind: 'table',
        header: [[{ kind: 'text', text: '列甲' }], [{ kind: 'text', text: '列乙' }]],
        rows: [[[{ kind: 'text', text: '值甲' }], [{ kind: 'text', text: '值乙' }]]],
        align: [null, null],
      },
      { kind: 'math', tex: '\\int_0^1 x dx' },
      { kind: 'image', alt: '示意图', url: null },
      { kind: 'file', name: 'a.pdf', size: '1 MB' },
      { kind: 'divider' },
    ]);
    const text = allText(snap);
    for (const s of [
      '测试对话',
      '无法确认是否包含全部历史',
      '标题甲',
      '正文',
      '加粗',
      '高亮',
      '链接',
      'https://example.com/a',
      '$x^2$',
      '3.',
      '第一项',
      '第二项',
      'ts',
      'const a = 1;',
      'return a;',
      '引用文',
      '注意 · 小心',
      '警告正文',
      '列甲',
      '值乙',
      '\\int_0^1 x dx',
      '图片：示意图（未嵌入）',
      '附件：a.pdf',
    ])
      expect(text, s).toContain(s);
  });

  it('过宽表格降级键值行、图片有宽高比时绘制占位变图片指令', () => {
    const cols = Array.from({ length: 12 }, (_, i) => [{ kind: 'text' as const, text: `列${i}` }]);
    const rows = [Array.from({ length: 12 }, (_, i) => [{ kind: 'text' as const, text: `值${i}` }])];
    const text = allText(snapOf([{ kind: 'table', header: cols, rows, align: cols.map(() => null) }]), 720);
    expect(text).toContain('列0：');
    expect(text).toContain('值11');
    const plan = planPng(snapOf([{ kind: 'image', alt: '图', url: null }]), {
      width: 1080,
      theme: 'dark',
      timestamps: false,
      measure,
      imageAspects: new Map([[0, 2]]),
    });
    const img = plan.shards[0].ops.find((op) => op.k === 'image');
    expect(img).toMatchObject({ k: 'image', ord: 0 });
    if (img?.k === 'image') expect(img.w / img.h).toBeCloseTo(2, 5);
  });

  it('双主题正文/次要/代码对比度 ≥ 4.5:1（R10）', () => {
    for (const theme of ['light', 'dark'] as const) {
      const p = PNG_PALETTES[theme];
      expect(wcagContrast(hexToRgb(p.fg), hexToRgb(p.bg)), theme).toBeGreaterThanOrEqual(4.5);
      expect(wcagContrast(hexToRgb(p.muted), hexToRgb(p.bg)), theme).toBeGreaterThanOrEqual(4.5);
      expect(wcagContrast(hexToRgb(p.codeFg), hexToRgb(p.codeBg)), theme).toBeGreaterThanOrEqual(4.5);
      expect(wcagContrast(hexToRgb(p.fg), hexToRgb(p.userBg)), theme).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('换行属性：不丢非空白字符、行宽不超可用宽（forAll）', () => {
    const chars = '中文测试abcXYZ019 _-./:=😀';
    forAll(arb.tuple(arb.string({ minLength: 0, maxLength: 120, chars }), arb.int(60, 600)), ([text, avail]) => {
      const lines = wrapRuns({ measure }, [{ text }], 30, avail);
      const joined = lines.flatMap((l) => l.map((r) => r.text)).join('');
      expect(joined.replace(/\s/g, '')).toBe(text.replace(/\s/g, ''));
      for (const line of lines) {
        const w = line.reduce((n, r) => n + r.w, 0);
        if (line.some((r) => [...r.text].length > 1) || line.length > 1) expect(w).toBeLessThanOrEqual(avail + 0.01);
      }
    });
  });

  it('分片属性：每片不超上限、指令不越界、文本守恒（forAll）', () => {
    forAll(arb.tuple(arb.int(1, 60), arb.constantFrom(720, 1080, 1440)), ([n, width]) => {
      const blocks: ExportBlock[] = Array.from({ length: n }, (_, i) => ({
        kind: 'paragraph',
        children: [{ kind: 'text', text: `第${i}段${'内容'.repeat(20)}` }],
      }));
      const plan = planPng(snapOf(blocks), {
        width,
        theme: 'light',
        timestamps: false,
        measure,
        maxShardHeight: 900,
        maxShards: 200,
      });
      const cap = shardHeightCap(width);
      expect(cap).toBe(Math.min(8192, Math.floor(8_000_000 / width)));
      for (const shard of plan.shards) {
        expect(shard.height).toBeLessThanOrEqual(900);
        for (const op of shard.ops) {
          expect(op.y).toBeGreaterThanOrEqual(0);
          expect(op.y).toBeLessThanOrEqual(shard.height);
          if (op.k === 'rect' || op.k === 'image') expect(op.y + op.h).toBeLessThanOrEqual(shard.height + 0.01);
        }
      }
      const text = plan.shards
        .flatMap((s) => s.ops)
        .flatMap((op) => (op.k === 'text' ? op.runs.map((r) => r.text) : []))
        .join('');
      for (let i = 0; i < n; i++) expect(text).toContain(`第${i}段`);
    });
  });

  it('超分片数明确抛错不静默截断；文件名分片序号', () => {
    const blocks: ExportBlock[] = Array.from({ length: 120 }, () => ({
      kind: 'paragraph',
      children: [{ kind: 'text', text: '长'.repeat(200) }],
    }));
    expect(() =>
      planPng(snapOf(blocks), { width: 1080, theme: 'light', timestamps: false, measure, maxShards: 2 }),
    ).toThrow(PngLimitError);
    expect(pngShardFilename('Muse-20261217-103000', 1, 3)).toBe('Muse-20261217-103000-02-of-03.png');
    expect(pngShardFilename('单张', 0, 1)).toBe('单张.png');
    expect(sanitizeFilename('a/b', 'png')).toBe('a-b.png');
  });

  it('测量操作计数随正文线性（去墙钟）', () => {
    let calls = 0;
    const counting: Measure = (t, s, b, i, m) => {
      calls++;
      return measure(t, s, b, i, m);
    };
    const text = '中文 English 混合排版测试。'.repeat(50);
    planPng(snapOf([{ kind: 'paragraph', children: [{ kind: 'text', text }] }]), {
      width: 1080,
      theme: 'light',
      timestamps: false,
      measure: counting,
    });
    expect(calls).toBeLessThan(text.length * 2);
    expect(calls).toBeGreaterThan(0);
  });
});

// ---- Canvas 假实现 ----
interface FakeCtx {
  font: string;
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  textBaseline: string;
  scale: () => void;
  fillRect: () => void;
  strokeRect: () => void;
  beginPath: () => void;
  rect: () => void;
  roundRect: () => void;
  fill: () => void;
  createLinearGradient: () => { addColorStop: () => void };
  moveTo: () => void;
  lineTo: () => void;
  stroke: () => void;
  fillText: () => void;
  drawImage: (img: HTMLImageElement) => void;
  getImageData: () => void;
  measureText: (t: string) => { width: number };
}
let drawnAlt = '';
let toBlobImpl: (cb: (b: Blob | null) => void, canvas: HTMLCanvasElement) => void;
const canvasSizes: [number, number][] = [];
beforeEach(() => {
  canvasSizes.length = 0;
  toBlobImpl = (cb) => cb(new Blob(['png'], { type: 'image/png' }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    const ctx: FakeCtx = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      textBaseline: '',
      scale: () => {},
      fillRect: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      rect: () => {},
      roundRect: () => {},
      fill: () => {},
      createLinearGradient: () => ({ addColorStop: () => {} }),
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      fillText: () => {},
      drawImage: (img) => {
        drawnAlt = img.alt;
      },
      getImageData: () => {
        if (drawnAlt === '污染图') throw new Error('tainted');
      },
      measureText: (t) => {
        const size = Number(/(\d+(?:\.\d+)?)px/.exec(ctx.font)?.[1] ?? 30);
        return {
          width: measure(
            t,
            size,
            ctx.font.includes('700'),
            ctx.font.includes('italic'),
            ctx.font.includes('monospace'),
          ),
        };
      },
    };
    return ctx;
  } as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
    this: HTMLCanvasElement,
    cb: (b: Blob | null) => void,
  ) {
    canvasSizes.push([this.width, this.height]);
    toBlobImpl(cb, this);
  } as never);
});
afterEach(() => {
  closeExportDialog();
  document.body.innerHTML = '';
  document.documentElement.classList.remove('mcb-dark');
  vi.restoreAllMocks();
});

describe('PNG 绘制编码与图片策略（§10.4/§10.5）', () => {
  it('逐片编码、Canvas 释放、取消零产出', async () => {
    const snap = snapOf([{ kind: 'paragraph', children: [{ kind: 'text', text: '你好长图' }] }]);
    const { blobs, error } = await generatePng(snap, { width: 720, theme: 'light', timestamps: false });
    expect(error).toBeNull();
    expect(blobs).toHaveLength(1);
    expect(canvasSizes[0][0]).toBe(720);
    const ac = new AbortController();
    ac.abort();
    await expect(generatePng(snap, { width: 720, theme: 'light', timestamps: false }, ac.signal)).rejects.toMatchObject(
      { name: 'AbortError' },
    );
  });

  it('编码失败降尺寸重试一次；累计 Blob 超限明确中止', async () => {
    const snap = snapOf([{ kind: 'paragraph', children: [{ kind: 'text', text: '重试' }] }]);
    let calls = 0;
    toBlobImpl = (cb) => cb(++calls === 1 ? null : new Blob(['png'], { type: 'image/png' }));
    const { blobs } = await generatePng(snap, { width: 1080, theme: 'dark', timestamps: false });
    expect(blobs).toHaveLength(1);
    expect(canvasSizes.map(([w]) => w)).toEqual([1080, 810]);
    toBlobImpl = (cb) => {
      const b = new Blob(['x']);
      Object.defineProperty(b, 'size', { value: 40 * 1024 * 1024 });
      cb(b);
    };
    await expect(generatePng(snap, { width: 1080, theme: 'dark', timestamps: false })).rejects.toThrow(PngLimitError);
  });

  it('图片探测：可读绘制、污染/SVG/未加载占位，不发请求', () => {
    document.body.innerHTML = `<div id="m">
      <img alt="好图" src="https://example.com/a.png"><img alt="污染图" src="https://cdn.example.com/b.png">
      <img alt="矢量图" src="https://example.com/c.svg"><img alt="未加载" src="https://example.com/d.png"></div>`;
    const imgs = [...document.querySelectorAll('img')];
    imgs.forEach((img, i) => {
      Object.defineProperty(img, 'complete', { value: i < 3 });
      Object.defineProperty(img, 'naturalWidth', { value: 800 });
      Object.defineProperty(img, 'naturalHeight', { value: 400 });
    });
    const snap = snapOf(
      ['好图', '污染图', '矢量图', '未加载'].map((alt) => ({ kind: 'image' as const, alt, url: null })),
    );
    const ref = { element: document.getElementById('m') } as MessageRef;
    const { bitmaps, aspects } = harvestImages([ref], snap);
    expect([...bitmaps.keys()]).toEqual([0]);
    expect(aspects.get(0)).toBe(2);
  });

  it('窗口 PNG 流程：选格式/主题/宽度后生成并下载单张，关闭无残留', async () => {
    document.documentElement.classList.add('mcb-dark');
    document.body.innerHTML = `<div id="hatch-chat-scroll">
      <div data-message-item data-message-id="a" data-message-role="user"><p>问题甲</p></div>
      <div data-message-item data-message-id="b" data-message-role="assistant"><p>回答乙</p></div></div>`;
    const downloads: string[] = [];
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:png-test') });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push(this.download);
    });
    openExportDialog({ ...DEFAULTS });
    document.querySelector<HTMLButtonElement>('[data-format="png"]')!.click();
    expect(document.querySelector('[data-ext]')!.textContent).toBe('.png');
    expect(document.querySelector('[data-visual]')!.hasAttribute('hidden')).toBe(false);
    // 明暗默认跟随（mcb-dark → 深色），可切浅色与宽度
    expect(document.querySelector('[data-seg="tone"][data-value="auto"]')!.classList.contains('is-on')).toBe(true);
    document.querySelector<HTMLButtonElement>('[data-seg="tone"][data-value="light"]')!.click();
    const widthNum = document.querySelector<HTMLInputElement>('[data-num="pngWidth"] input[type="number"]')!;
    widthNum.value = '720';
    widthNum.dispatchEvent(new Event('change'));
    document.querySelector<HTMLButtonElement>('[data-act="export"]')!.click();
    await vi.waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0]).toMatch(/\.png$/);
    expect(canvasSizes[0][0]).toBe(720);
    expect(document.querySelector('#mcb-export')).toBeNull(); // 单张下载后关闭，零残留
  });
});
