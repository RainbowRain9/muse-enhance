import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { closeExportDialog, openExportDialog } from '../src/features/export/dialog';
import { exportPlugin } from '../src/features/export/index';
import {
  buildPrintDocument,
  cancelActivePrint,
  isPrintActive,
  PrintError,
  printSnapshot,
} from '../src/features/export/print';
import {
  applySelectionToggle,
  enterInlineSelection,
  exitInlineSelection,
  isInlineSelecting,
} from '../src/features/export/selection';
import type { MuseConfig } from '../src/types/config';
import type { ConversationSnapshot, ExportBlock } from '../src/types/export';
import { arb, forAll } from './pbt';

// 计数包装真实实现：验证未启用原位勾选/打印时零正文解析（I15）。
const counters = vi.hoisted(() => ({ discover: 0, collect: 0 }));
vi.mock('../src/features/export/discover', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/features/export/discover')>();
  return {
    ...actual,
    discoverMessages: (...args: Parameters<typeof actual.discoverMessages>) => {
      counters.discover++;
      return actual.discoverMessages(...args);
    },
  };
});
vi.mock('../src/features/export/collect', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/features/export/collect')>();
  return {
    ...actual,
    collectMessage: (...args: Parameters<typeof actual.collectMessage>) => {
      counters.collect++;
      return actual.collectMessage(...args);
    },
  };
});

const cfg = (patch: Partial<MuseConfig> = {}): MuseConfig => ({ ...DEFAULTS, ...patch });
const ctxOf = (config: MuseConfig) => ({ getConfig: () => config, isDark: () => false });
const msg = (id: string, role: string, inner: string) =>
  `<div data-message-item data-message-id="${id}" data-message-role="${role}">${inner}<div data-mcb-actions></div></div>`;
const chat = (n: number) => {
  document.body.innerHTML = `<div id="hatch-chat-scroll">${Array.from({ length: n }, (_, i) =>
    msg(`m${i}`, i % 2 ? 'assistant' : 'user', `<p>消息 ${i}</p>`),
  ).join('')}</div>`;
};
const flush = async () => {
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
};
const q = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const qa = <T extends HTMLElement = HTMLElement>(sel: string) => [...document.querySelectorAll<T>(sel)];

const snapOf = (blocks: ExportBlock[][], patch: Partial<ConversationSnapshot> = {}): ConversationSnapshot => ({
  schemaVersion: 1,
  title: '测试对话',
  exportedAt: '2026-12-17T10:00:00.000Z',
  scope: 'loaded',
  coverage: 'unverified',
  discoveredCount: blocks.length,
  messages: blocks.map((b, i) => ({
    id: `id-${i}`,
    order: i,
    role: i % 2 ? 'assistant' : 'user',
    timestamp: null,
    source: 'dom',
    streaming: null,
    blocks: b,
    warnings: [],
  })),
  warnings: [{ code: 'HISTORY_UNVERIFIED' }],
  ...patch,
});
const printDoc = (snap: ConversationSnapshot, theme: 'light' | 'dark' = 'light') => {
  const doc = document.implementation.createHTMLDocument('');
  buildPrintDocument(doc, snap, { theme, timestamps: false, title: '标题', docTitle: 'Muse-20261217' });
  return doc;
};

beforeEach(() => {
  counters.discover = 0;
  counters.collect = 0;
  history.pushState({}, '', '/');
});
afterEach(() => {
  exitInlineSelection();
  cancelActivePrint();
  closeExportDialog();
  exportPlugin.dispose?.();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('PDF 打印文档（§11/§15.5）', () => {
  it('块模型全渲染：标题/代码/表格/Callout/列表/引用/公式/附件/分隔线，覆盖度与页眉页脚文案齐全', () => {
    const doc = printDoc(
      snapOf([
        [{ kind: 'paragraph', children: [{ kind: 'text', text: '问题' }] }],
        [
          { kind: 'heading', level: 2, children: [{ kind: 'text', text: '小节' }] },
          { kind: 'code', language: 'ts', text: 'const a = 1 < 2;' },
          {
            kind: 'table',
            header: [[{ kind: 'text', text: '列' }]],
            rows: [[[{ kind: 'text', text: '值' }]]],
            align: ['center'],
          },
          {
            kind: 'callout',
            type: 'warning',
            title: '注意',
            fold: null,
            blocks: [{ kind: 'paragraph', children: [{ kind: 'text', text: '小心' }] }],
          },
          {
            kind: 'list',
            ordered: true,
            start: 3,
            items: [[{ kind: 'paragraph', children: [{ kind: 'text', text: '第一项' }] }]],
          },
          { kind: 'quote', blocks: [{ kind: 'paragraph', children: [{ kind: 'text', text: '引文' }] }] },
          { kind: 'math', tex: 'x^2' },
          { kind: 'file', name: 'a.pdf', size: '1 MB' },
          { kind: 'tool', label: '审批操作', status: null },
          { kind: 'divider' },
          { kind: 'image', alt: '示意图', url: null },
        ],
      ]),
    );
    expect(doc.title).toBe('Muse-20261217');
    expect(doc.querySelector('h1')?.textContent).toBe('测试对话');
    expect(doc.body.textContent).toContain('无法确认是否包含全部历史');
    expect(doc.body.textContent).toContain('由 Muse Enhance 在本地生成，未上传');
    expect(doc.querySelector('h2.msg-head')?.textContent).toContain('用户 · 01');
    expect(doc.querySelector('h3')?.textContent).toBe('小节');
    expect(doc.querySelector('pre code')?.textContent).toBe('const a = 1 < 2;');
    expect(doc.querySelector('pre')?.dataset.lang).toBe('ts');
    expect(doc.querySelector('thead th')?.textContent).toBe('列');
    expect(doc.querySelector('tbody td')?.textContent).toBe('值');
    expect(doc.querySelector('.callout-title')?.textContent).toBe('注意');
    expect(doc.querySelector('ol')?.getAttribute('start')).toBe('3');
    expect(doc.querySelector('blockquote')?.textContent).toContain('引文');
    expect(doc.querySelector('.math')?.textContent).toContain('x^2');
    expect(doc.body.textContent).toContain('[附件：a.pdf，1 MB]');
    expect(doc.body.textContent).toContain('[审批操作]');
    expect(doc.querySelector('hr')).not.toBeNull();
    expect(doc.body.textContent).toContain('[图片：示意图，未嵌入]');
    const css = doc.querySelector('style')?.textContent ?? '';
    expect(css).toContain('@page');
    expect(css).toContain('counter(page)');
    expect(css).not.toMatch(/url\(|@import|https?:/);
    expect(doc.documentElement.className).toBe('');
    expect(printDoc(snapOf([[]]), 'dark').documentElement.className).toBe('print-dark');
  });

  it('XSS 属性：任意恶意文本/链接/图片只作纯文本，危险协议与令牌链接不进打印文档', () => {
    const evil = arb.string({ minLength: 1, maxLength: 40, chars: 'abcXYZ019<>"\'/=:;()[]{}!$&|\\ \n\t' });
    const token = arb.string({ minLength: 4, maxLength: 10, chars: 'abcXYZ019' });
    forAll(arb.tuple(evil, token, arb.int(0, 5)), ([text, secret, kind]) => {
      const badUrl = [
        `javascript:alert('${secret}')`,
        `data:text/html,${secret}`,
        `vbscript:${secret}`,
        `https://user:${secret}@example.com/a`,
        `https://example.com/a?access_token=${secret}`,
        `//example.com/${secret}`,
      ][kind];
      const doc = printDoc(
        snapOf(
          [
            [
              {
                kind: 'paragraph',
                children: [
                  { kind: 'text', text },
                  { kind: 'link', url: badUrl, children: [{ kind: 'text', text: '链接' }] },
                  { kind: 'image', alt: text, url: badUrl },
                ],
              },
              { kind: 'code', language: text, text },
              { kind: 'callout', type: text, title: text, fold: null, blocks: [] },
              { kind: 'image', alt: text, url: badUrl },
              { kind: 'file', name: text, size: text },
            ],
          ],
          { title: text },
        ),
      );
      expect(doc.querySelector('script,iframe,object,embed,form,base,meta[http-equiv]')).toBeNull();
      for (const el of doc.querySelectorAll('*')) {
        for (const attr of el.attributes) {
          expect(attr.name.toLowerCase().startsWith('on')).toBe(false);
          expect(attr.value).not.toMatch(/^\s*(javascript|vbscript|data):/i);
        }
      }
      for (const a of doc.querySelectorAll('a')) {
        expect(a.getAttribute('href')).toMatch(/^https?:\/\//);
        expect(a.getAttribute('href')).not.toContain(secret);
      }
      for (const img of doc.querySelectorAll('img')) {
        expect(img.getAttribute('src')).toMatch(/^https:\/\//);
        expect(img.getAttribute('src')).not.toContain(secret);
      }
      expect(doc.body.textContent).toContain('链接');
    });
  });

  it('合法链接保留且带 rel；已确认的 https 图片嵌入，未确认只占位', () => {
    const doc = printDoc(
      snapOf([
        [
          {
            kind: 'paragraph',
            children: [{ kind: 'link', url: 'https://example.com/doc', children: [{ kind: 'text', text: '文档' }] }],
          },
          { kind: 'image', alt: '图', url: 'https://example.com/x.png' },
        ],
      ]),
    );
    const a = doc.querySelector('a')!;
    expect(a.getAttribute('href')).toBe('https://example.com/doc');
    expect(a.getAttribute('rel')).toContain('noopener');
    expect(doc.querySelector('figure img')?.getAttribute('src')).toBe('https://example.com/x.png');
  });

  it('超限明确中止：正文字符超 PRINT_LIMITS 抛 PrintError，不产出半成品由调用方清理', () => {
    const doc = document.implementation.createHTMLDocument('');
    const snap = snapOf([[{ kind: 'code', language: null, text: 'x'.repeat(8 * 1024 * 1024 + 1) }]]);
    expect(() =>
      buildPrintDocument(doc, snap, { theme: 'light', timestamps: false, title: 't', docTitle: 't' }),
    ).toThrow(PrintError);
  });

  it('printSnapshot：静态空 srcdoc、构建后调用打印、afterprint 清理 iframe', async () => {
    let printed: Window | null = null;
    await printSnapshot(
      snapOf([[{ kind: 'paragraph', children: [{ kind: 'text', text: '你好' }] }]]),
      { theme: 'light', timestamps: false, title: '标题', docTitle: 'Muse-x' },
      (win) => {
        printed = win;
      },
    );
    expect(printed).not.toBeNull();
    const frame = q<HTMLIFrameElement>('iframe[data-mcb-gen]');
    expect(frame.srcdoc).not.toContain('你好');
    expect(frame.contentDocument?.body.textContent).toContain('你好');
    expect(isPrintActive()).toBe(true);
    printed!.dispatchEvent(new Event('afterprint'));
    expect(document.querySelector('iframe[data-mcb-gen]')).toBeNull();
    expect(isPrintActive()).toBe(false);
  });

  it('取消清理：cancelActivePrint 立即移除；打印被拒抛错且零残留', async () => {
    await printSnapshot(snapOf([[]]), { theme: 'dark', timestamps: true, title: 't', docTitle: 't' }, () => {});
    expect(document.querySelector('iframe[data-mcb-gen]')).not.toBeNull();
    cancelActivePrint();
    expect(document.querySelector('iframe[data-mcb-gen]')).toBeNull();
    await expect(
      printSnapshot(snapOf([[]]), { theme: 'light', timestamps: false, title: 't', docTitle: 't' }, () => {
        throw new Error('blocked');
      }),
    ).rejects.toThrow(PrintError);
    expect(document.querySelector('iframe[data-mcb-gen]')).toBeNull();
    expect(isPrintActive()).toBe(false);
  });
});

describe('勾选状态与范围选择（§12.5）', () => {
  it('applySelectionToggle 属性：任意操作序列与参考实现一致，不带出区间外消息', () => {
    const keys = Array.from({ length: 8 }, (_, i) => `k${i}`);
    const op = arb.tuple(arb.int(0, 7), arb.bool());
    forAll(arb.array(op, { minLength: 1, maxLength: 12 }), (ops) => {
      const selected = new Set<string>();
      const ref = new Set<string>();
      let anchor: number | null = null;
      let refAnchor: number | null = null;
      for (const [index, range] of ops) {
        anchor = applySelectionToggle(selected, keys, anchor, index, range);
        const target = !ref.has(keys[index]);
        if (range && refAnchor !== null) {
          const [lo, hi] = refAnchor < index ? [refAnchor, index] : [index, refAnchor];
          for (let i = lo; i <= hi; i++) {
            if (target) ref.add(keys[i]);
            else ref.delete(keys[i]);
          }
        } else {
          if (target) ref.add(keys[index]);
          else ref.delete(keys[index]);
          refAnchor = index;
        }
        expect([...selected].sort()).toEqual([...ref].sort());
        expect(anchor).toBe(refAnchor);
      }
    });
  });

  it('原位勾选：单选/Shift 范围/全选/清空/反选，导出回调只带所选，退出零残留', () => {
    chat(5);
    const onExport = vi.fn();
    expect(enterInlineSelection({ onExport })).toBe(true);
    expect(isInlineSelecting()).toBe(true);
    const checks = qa<HTMLButtonElement>('[data-mcb-export-check]');
    expect(checks).toHaveLength(5);
    expect(q('.mcb-export-select-count').textContent).toBe('已选 0 条');
    expect(q<HTMLButtonElement>('#mcb-export-select [data-act="export"]').disabled).toBe(true);
    checks[1].click();
    expect(checks[1].getAttribute('aria-checked')).toBe('true');
    expect(qa('[data-mcb-export-selected]')).toHaveLength(1);
    checks[3].dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    expect(q('.mcb-export-select-count').textContent).toBe('已选 3 条'); // 1..3 区间
    q('#mcb-export-select [data-act="invert"]').click();
    expect(q('.mcb-export-select-count').textContent).toBe('已选 2 条');
    q('#mcb-export-select [data-act="all"]').click();
    expect(q('.mcb-export-select-count').textContent).toBe('已选 5 条');
    q('#mcb-export-select [data-act="none"]').click();
    expect(q('.mcb-export-select-count').textContent).toBe('已选 0 条');
    checks[0].click();
    checks[4].click();
    q('#mcb-export-select [data-act="export"]').click();
    expect(onExport).toHaveBeenCalledWith(new Set(['id-m0', 'id-m4']));
    expect(isInlineSelecting()).toBe(false);
    expect(qa('[data-mcb-export-check]')).toHaveLength(0);
    expect(document.getElementById('mcb-export-select')).toBeNull();
    expect(qa('[data-mcb-export-selected]')).toHaveLength(0);
  });

  it('长按范围选择（手机无 Shift）；Esc 退出撤销全部临时标记', () => {
    chat(4);
    enterInlineSelection({ onExport: vi.fn() });
    const checks = qa<HTMLButtonElement>('[data-mcb-export-check]');
    checks[0].click();
    const realNow = Date.now;
    let now = realNow();
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    checks[2].dispatchEvent(new Event('pointerdown', { bubbles: true }));
    now += 600;
    checks[2].click();
    vi.restoreAllMocks();
    expect(q('.mcb-export-select-count').textContent).toBe('已选 3 条');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(isInlineSelecting()).toBe(false);
    expect(qa('[data-mcb-export-check]')).toHaveLength(0);
    expect(document.getElementById('mcb-export-select')).toBeNull();
    expect(qa('[data-mcb-export-selected]')).toHaveLength(0);
    for (const el of qa('[data-message-item]')) expect(el.style.position).toBe('');
  });

  it('新消息默认未选并补挂复选框；路由切换自动退出清理', async () => {
    chat(2);
    enterInlineSelection({ onExport: vi.fn() });
    qa<HTMLButtonElement>('[data-mcb-export-check]')[0].click();
    document.getElementById('hatch-chat-scroll')!.insertAdjacentHTML('beforeend', msg('m2', 'user', '<p>新消息</p>'));
    await flush();
    const checks = qa<HTMLButtonElement>('[data-mcb-export-check]');
    expect(checks).toHaveLength(3);
    expect(checks[2].getAttribute('aria-checked')).toBe('false');
    expect(q('.mcb-export-select-count').textContent).toBe('已选 1 条');
    history.pushState({}, '', '/chat/other');
    exportPlugin.onRefresh?.(ctxOf(cfg()));
    expect(isInlineSelecting()).toBe(false);
    expect(qa('[data-mcb-export-check]')).toHaveLength(0);
    expect(document.getElementById('mcb-export-select')).toBeNull();
  });

  it('未启用零成本：init/onRefresh/onAppearance 不发现/不采集/无勾选与打印节点', async () => {
    chat(3);
    const config = cfg();
    exportPlugin.init?.(ctxOf(config));
    exportPlugin.onRefresh?.(ctxOf(config));
    exportPlugin.onAppearance?.(ctxOf(config));
    await flush();
    expect(counters.discover).toBe(0);
    expect(counters.collect).toBe(0);
    expect(qa('[data-mcb-export-check]')).toHaveLength(0);
    expect(document.getElementById('mcb-export-select')).toBeNull();
    expect(document.querySelector('iframe[data-mcb-gen]')).toBeNull();
    // 消息操作栏「选」按钮进入原位勾选并预选该条
    qa<HTMLButtonElement>('[data-mcb-export-pick]')[1].click();
    expect(isInlineSelecting()).toBe(true);
    expect(q('.mcb-export-select-count').textContent).toBe('已选 1 条');
    expect(counters.collect).toBe(0); // 勾选本身不解析正文
  });
});

describe('导出窗口 PDF 与勾选互通', () => {
  it('格式含 Markdown/JSON/PNG/PDF；PDF 显示打印说明与样式选择器、隐藏宽度，扩展名 .pdf', () => {
    chat(2);
    openExportDialog(cfg({ exportFormat: 'pdf' }));
    expect(qa('[data-format]').map((b) => b.dataset.format)).toEqual(['markdown', 'json', 'png', 'pdf']);
    expect(q('[data-ext]').textContent).toBe('.pdf');
    expect(q('[data-pdf-note]').hidden).toBe(false);
    expect(q('[data-pdf-note]').textContent).toContain('另存为 PDF');
    expect(q('[data-visual]').hidden).toBe(false);
    expect(q('[data-num="pngWidth"]').hidden).toBe(true);
    expect(q('[data-act="export"]').textContent).toContain('打印 / 保存 PDF');
    q('[data-format="png"]').click();
    expect(q('[data-num="pngWidth"]').hidden).toBe(false);
    expect(q('[data-pdf-note]').hidden).toBe(true);
  });

  it('窗口勾选 Shift 范围与反选；切到原位勾选带选择，导出所选回窗口互通', () => {
    chat(4);
    openExportDialog(cfg());
    q('[data-scope="selected"]').click();
    const boxes = qa<HTMLInputElement>('.mcb-export-item input');
    boxes[0].click();
    boxes[2].dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    expect(q('[data-pick-count]').textContent).toBe('已选择 3 / 4');
    q('[data-act="invert"]').click();
    expect(q('[data-pick-count]').textContent).toBe('已选择 1 / 4');
    q('[data-act="inplace"]').click();
    expect(document.getElementById('mcb-export')).toBeNull();
    expect(isInlineSelecting()).toBe(true);
    expect(q('.mcb-export-select-count').textContent).toBe('已选 1 条');
    qa<HTMLButtonElement>('[data-mcb-export-check]')[1].click();
    q('#mcb-export-select [data-act="export"]').click();
    expect(isInlineSelecting()).toBe(false);
    expect(document.getElementById('mcb-export')).not.toBeNull();
    expect(q('[data-pick-count]').textContent).toBe('已选择 2 / 4');
    expect(q('[data-act="export"]').textContent).toBe('导出 2 条');
  });

  it('PDF 导出走打印 iframe 并关窗，不下载文件、不提示已保存', async () => {
    chat(2);
    openExportDialog(cfg({ exportFormat: 'pdf' }));
    q('[data-act="export"]').click();
    await flush();
    await flush();
    const frame = document.querySelector<HTMLIFrameElement>('iframe[data-mcb-gen]');
    // happy-dom 的 contentWindow.print 不存在：走 PrintError 路径时窗口保留并明示改用其他格式；
    // 真浏览器中打印窗口打开后关窗。两条路径都不产生下载、不留半成品状态。
    if (frame) {
      expect(frame.contentDocument?.body.textContent).toContain('消息 0');
      expect(document.getElementById('mcb-export')).toBeNull();
      cancelActivePrint();
    } else {
      expect(document.getElementById('mcb-export')).not.toBeNull();
      expect(q('.mcb-export-status').textContent).toContain('打印');
    }
  });
});
