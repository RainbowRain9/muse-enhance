import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { collectSnapshot } from '../src/features/export/collect';
import { closeExportDialog, openExportDialog } from '../src/features/export/dialog';
import { discoverMessages } from '../src/features/export/discover';
import { exportPlugin } from '../src/features/export/index';
import { renderJson } from '../src/features/export/json';
import { renderMarkdown, renderMessageMarkdown } from '../src/features/export/markdown';
import { ExportSession } from '../src/features/export/session';
import type { ConversationSnapshot, ExportBlock, ExportMessage } from '../src/types/export';
import { arb, forAll } from './pbt';

// I12–I16 对话导出不变量（ENGINEERING_SPEC §5，文本阶段）+ EXPORT_DESIGN §17.3
// P3/P4/P6/P8/P10 与 §17.5 操作计数。P1/P2/P5/P7 与 Callout/高亮固定样例在
// export-core.test.ts，窗口/入口行为在 export-ui.test.ts，本文件不重复。
// 计数包装真实实现：discover/collect 调用次数即正文解析操作数（去墙钟）。
const counters = vi.hoisted(() => ({ discover: 0, collect: 0, collectedIds: [] as string[] }));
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
      counters.collectedIds.push(args[0].element.getAttribute('data-message-id') ?? '');
      return actual.collectMessage(...args);
    },
  };
});

const cfg = { ...DEFAULTS };
const ctx = { getConfig: () => cfg, isDark: () => false };
const marker = (i: number) => `⟦M${i}⟧`;
const msgHtml = (i: number, inner = `<p>${marker(i)} 正文${i}</p>`, actions = false) =>
  `<div data-message-item data-message-id="id${i}" data-message-role="${i % 2 ? 'assistant' : 'user'}">${inner}` +
  `${actions ? '<div data-mcb-actions><button type="button">复制</button></div>' : ''}</div>`;
const buildChat = (n: number, actions = false) => {
  document.body.innerHTML = `<div id="hatch-chat-scroll">${Array.from({ length: n }, (_, i) => msgHtml(i, undefined, actions)).join('')}</div>`;
};
const flush = async () => {
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
};

let downloads: { name: string; blob: Blob }[] = [];
let clipboardWrites: string[] = [];
beforeEach(() => {
  counters.discover = 0;
  counters.collect = 0;
  counters.collectedIds = [];
  downloads = [];
  clipboardWrites = [];
  history.pushState({}, '', '/');
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: vi.fn((blob: Blob) => {
      downloads.push({ name: '', blob });
      return 'blob:export-invariants';
    }),
  });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    if (downloads.length) downloads[downloads.length - 1].name = this.download;
  });
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn(async (t: string) => void clipboardWrites.push(t)) },
  });
});
afterEach(() => {
  closeExportDialog();
  exportPlugin.dispose?.();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('I12 选择守恒（P6）', () => {
  it('属性：任意子集只输出选中、原序、无重复，未选正文不进 Markdown/JSON', () => {
    forAll(
      arb.tuple(arb.int(1, 12), arb.array(arb.bool(), { minLength: 12, maxLength: 12 })),
      ([n, mask]) => {
        buildChat(n);
        const found = discoverMessages()!;
        const picked = found.refs.filter((_, i) => mask[i]);
        const snap = collectSnapshot(picked, {
          scope: 'selected',
          coverage: found.coverage,
          discoveredCount: n,
          exportedAt: '2026-12-17T10:30:00.000Z',
        });
        const out = renderMarkdown(snap, { frontmatter: true, timestamps: false }) + renderJson(snap);
        expect(snap.messages).toHaveLength(picked.length);
        expect(snap.messages.map((m) => m.role)).toEqual(picked.map((r) => r.role));
        expect(snap.messages.map((m) => m.order)).toEqual(picked.map((_, i) => i));
        expect(new Set(snap.messages.map((m) => m.id)).size).toBe(picked.length);
        for (let i = 0; i < n; i++) expect(out.includes(marker(i))).toBe(mask[i]);
        const positions = picked.map((r) => out.indexOf(marker(r.order)));
        expect(positions).toEqual([...positions].sort((a, b) => a - b));
      },
      { runs: 100 },
    );
  });

  it('窗口里逆序勾选，导出仍按原序且只含勾选条目', async () => {
    buildChat(4);
    openExportDialog(cfg);
    document.querySelector<HTMLButtonElement>('[data-scope="selected"]')!.click();
    const boxes = document.querySelectorAll<HTMLInputElement>('.mcb-export-item input');
    boxes[3].click();
    boxes[1].click();
    document.querySelector<HTMLButtonElement>('[data-act="export"]')!.click();
    await flush();
    expect(downloads).toHaveLength(1);
    const text = await downloads[0].blob.text();
    expect(text.indexOf(marker(1))).toBeGreaterThanOrEqual(0);
    expect(text.indexOf(marker(1))).toBeLessThan(text.indexOf(marker(3)));
    expect(text).not.toContain(marker(0));
    expect(text).not.toContain(marker(2));
    expect(text).toContain('message_count: 2');
  });
});

describe('I13 语义守恒（P3 受支持子集往返 / P4 增强前后等价）', () => {
  const word = arb.string({ minLength: 3, maxLength: 8, chars: 'abcXYZ019' });
  it('属性：构造块 → Markdown 关键语义不丢（独立提取校验，非序列化器自证）', () => {
    forAll(arb.tuple(word, word, word, word), ([h, s, codeWord, cell]) => {
      const codeText = `const ${codeWord} = 1;\n\`\`\`\nreturn ${codeWord};`;
      const blocks: ExportBlock[] = [
        { kind: 'heading', level: 2, children: [{ kind: 'text', text: h }] },
        {
          kind: 'paragraph',
          children: [
            { kind: 'strong', children: [{ kind: 'text', text: s }] },
            { kind: 'text', text: ' ' },
            { kind: 'emphasis', children: [{ kind: 'text', text: s }] },
            { kind: 'text', text: ' ' },
            { kind: 'inlineCode', text: `${s}()` },
            { kind: 'text', text: ' ' },
            { kind: 'link', url: 'https://example.com/x', children: [{ kind: 'text', text: s }] },
            { kind: 'text', text: ' ' },
            { kind: 'strike', children: [{ kind: 'text', text: s }] },
            { kind: 'text', text: ' ' },
            { kind: 'highlight', color: 'red', children: [{ kind: 'text', text: s }] },
          ],
        },
        {
          kind: 'list',
          ordered: true,
          start: 3,
          items: [
            [{ kind: 'paragraph', children: [{ kind: 'text', text: `甲${s}` }] }],
            [
              { kind: 'paragraph', children: [{ kind: 'text', text: `乙${s}` }] },
              {
                kind: 'list',
                ordered: false,
                start: 1,
                items: [[{ kind: 'paragraph', children: [{ kind: 'text', text: `乙一${s}` }] }]],
              },
            ],
          ],
        },
        { kind: 'quote', blocks: [{ kind: 'paragraph', children: [{ kind: 'text', text: `引${s}` }] }] },
        {
          kind: 'callout',
          type: 'warning',
          title: `题${s}`,
          fold: '-',
          blocks: [{ kind: 'paragraph', children: [{ kind: 'text', text: `体${s}` }] }],
        },
        { kind: 'code', language: 'typescript', text: codeText },
        {
          kind: 'table',
          header: [[{ kind: 'text', text: cell }]],
          rows: [[[{ kind: 'text', text: s }]]],
          align: ['center'],
        },
        { kind: 'math', tex: `${s}^2` },
        { kind: 'divider' },
      ];
      const message: ExportMessage = {
        id: 'm0001',
        order: 0,
        role: 'assistant',
        timestamp: null,
        source: 'dom',
        streaming: null,
        blocks,
        warnings: [],
      };
      const md = renderMessageMarkdown(message);
      expect(md).toContain(`## ${h}`);
      expect(md).toContain(`**${s}** *${s}* \`${s}()\` [${s}](https://example.com/x) ~~${s}~~ ==🔴${s}==`);
      expect(md).toContain(`3. 甲${s}\n4. 乙${s}`);
      expect(md).toContain(`- 乙一${s}`);
      expect(md).toContain(`> 引${s}`);
      expect(md).toContain(`> [!warning]- 题${s}\n> 体${s}`);
      // 独立参考提取：围栏长度须大于代码内最长反引号游程，围栏内逐字等于源码
      const fence = md.match(/(`{4,})typescript\n([\s\S]*?)\n\1/);
      expect(fence?.[2]).toBe(codeText);
      expect(md).toContain(`| ${cell} |\n| :---: |\n| ${s} |`);
      expect(md).toContain(`$$\n${s}^2\n$$`);
      expect(md).toContain('\n---\n');
    });
  });

  it('属性 P4：Callout 任意类型/折叠增强前后块模型等价', () => {
    forAll(
      arb.tuple(
        arb.constantFrom('note', 'tip', 'warning', 'danger', 'example'),
        arb.constantFrom<string | null>(null, '+', '-'),
        word,
      ),
      ([type, fold, w]) => {
        const head = `[!${type}]${fold ?? ''} 题${w}`;
        const collect = (inner: string) => {
          document.body.innerHTML = `<div id="hatch-chat-scroll">${msgHtml(0, inner)}</div>`;
          const found = discoverMessages()!;
          return collectSnapshot(found.refs, { scope: 'loaded', coverage: found.coverage, discoveredCount: 1 })
            .messages[0].blocks;
        };
        const enhanced = collect(
          `<blockquote class="mcb-callout" data-mcb-callout="${type}" data-mcb-callout-head="${head}" data-mcb-collapsed="1">` +
            `<div class="mcb-callout-title" data-mcb-gen="1"><span class="mcb-callout-title-text">题${w}</span><span>▾</span></div>` +
            `<p><span data-mcb-gen="1" data-mcb-callout-src="1">${head}\n</span>体${w}</p></blockquote>`,
        );
        const plain = collect(`<blockquote><p>${head}<br>体${w}</p></blockquote>`);
        expect(enhanced).toEqual(plain);
        expect(enhanced[0]).toMatchObject({ kind: 'callout', type, fold, title: `题${w}` });
      },
      { runs: 60 },
    );
  });

  it('属性 P4：高亮任意颜色增强前后块模型等价且不改原页面', () => {
    const emoji = { red: '🔴', orange: '🟠', yellow: '🟡', green: '🟢', blue: '🔵', purple: '🟣' } as const;
    forAll(arb.constantFrom(...(Object.keys(emoji) as (keyof typeof emoji)[])), (color) => {
      const collect = (inner: string) => {
        document.body.innerHTML = `<div id="hatch-chat-scroll">${msgHtml(0, inner)}</div>`;
        const found = discoverMessages()!;
        return collectSnapshot(found.refs, { scope: 'loaded', coverage: found.coverage, discoveredCount: 1 })
          .messages[0].blocks;
      };
      const enhancedHtml = `<p>前 <mark class="mcb-phycat-mark" data-mcb-gen="1" data-mcb-hl="${color}">重点</mark> 后</p>`;
      const enhanced = collect(enhancedHtml);
      expect(document.querySelector('mark.mcb-phycat-mark')?.textContent).toBe('重点'); // 导出不撤销增强
      expect(enhanced).toEqual(collect(`<p>前 ==${emoji[color]}重点== 后</p>`));
    });
  });
});

describe('I14 本地边界（P8 隐私模式）', () => {
  it('全路径零网络、零正文落盘、控制台不输出正文（窗口导出 + 单条复制）', async () => {
    const net = { fetch: 0, xhr: 0, ws: 0, beacon: 0 };
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        net.fetch++;
        return Promise.reject(new Error('blocked'));
      }),
    );
    vi.stubGlobal(
      'XMLHttpRequest',
      class {
        open() {
          net.xhr++;
        }
        send() {
          net.xhr++;
        }
      },
    );
    vi.stubGlobal(
      'WebSocket',
      class {
        constructor() {
          net.ws++;
        }
      },
    );
    Object.defineProperty(navigator, 'sendBeacon', {
      configurable: true,
      value: () => {
        net.beacon++;
        return true;
      },
    });
    const idbOpen = vi.fn();
    Object.defineProperty(window, 'indexedDB', { configurable: true, value: { open: idbOpen } });
    const storageSet = vi.spyOn(Storage.prototype, 'setItem');
    const consoleCalls: string[] = [];
    for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const)
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) =>
        consoleCalls.push(args.map(String).join(' ')),
      );

    document.body.innerHTML =
      `<div id="hatch-chat-scroll">` +
      msgHtml(0, '<p>公开内容</p><img alt="图" src="https://cdn.example.com/a.png?sig=SECRET">', true) +
      msgHtml(1, '<p>未选秘密</p>', true) +
      `</div>`;
    exportPlugin.init?.(ctx);
    openExportDialog(cfg);
    document.querySelector<HTMLButtonElement>('[data-scope="selected"]')!.click();
    document.querySelector<HTMLInputElement>('.mcb-export-item input')!.click();
    document.querySelector<HTMLButtonElement>('[data-act="export"]')!.click();
    await flush();
    if (!downloads.length) document.querySelector<HTMLButtonElement>('[data-act="export"]')!.click(); // 降级警告确认
    await flush();
    expect(downloads).toHaveLength(1);
    const text = await downloads[0].blob.text();
    expect(text).toContain('公开内容');
    expect(text).not.toContain('未选秘密');
    expect(text).not.toContain('SECRET');
    expect(text).not.toContain('!['); // 默认占位，不生成可加载图片引用
    document.querySelector<HTMLButtonElement>('[data-mcb-export-btn]')!.click();
    await flush();
    expect(clipboardWrites.join('')).toContain('公开内容');
    expect(net).toEqual({ fetch: 0, xhr: 0, ws: 0, beacon: 0 });
    expect(storageSet).not.toHaveBeenCalled();
    expect(idbOpen).not.toHaveBeenCalled();
    expect(consoleCalls.join('\n')).not.toContain('公开内容');
    expect(consoleCalls.join('\n')).not.toContain('未选秘密');
  });

  it('属性 P8：危险协议/凭据 URL 与图片 token 永不进默认导出', () => {
    const token = arb.string({ minLength: 4, maxLength: 10, chars: 'abcXYZ019' });
    forAll(arb.tuple(token, arb.int(0, 4)), ([secret, kind]) => {
      const bad = [
        `javascript:alert('${secret}')`,
        `data:text/html,${secret}`,
        `https://user:${secret}@example.com/a`,
        `https://example.com/a?access_token=${secret}`,
        `https://example.com/a.png?sig=${secret}`,
      ][kind];
      document.body.innerHTML = `<div id="hatch-chat-scroll">${msgHtml(0, `<p><a href="${bad}">链接</a></p><p><img alt="图" src="${bad}"></p>`)}</div>`;
      const found = discoverMessages()!;
      const snap = collectSnapshot(found.refs, { scope: 'loaded', coverage: found.coverage, discoveredCount: 1 });
      const out = renderMarkdown(snap, { frontmatter: true, timestamps: false }) + renderJson(snap);
      expect(out).not.toContain(secret);
      expect(out).not.toMatch(/javascript:|data:text|!\[图\]\(/);
      expect(document.querySelector('script')).toBeNull(); // 不执行消息 HTML
    });
  });

  it('源码门禁：export 目录无网络/存储/eval/console/innerHTML，不 import 审批桥', () => {
    const dir = 'src/features/export';
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(5);
    for (const file of files) {
      const src = readFileSync(`${dir}/${file}`, 'utf8');
      // 模板常量走 el(`...`) 静态字面量（逐处核对：无 ${} 插值，正文只经 textContent/value）
      expect(src, file).not.toMatch(/\binnerHTML\b|\bouterHTML\b|insertAdjacentHTML|document\.write/);
      expect(src, file).not.toMatch(/el\(`[^`]*\$\{/);
      expect(src, file).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/);
      expect(src, file).not.toMatch(/\blocalStorage\b|\bindexedDB\b|sessionStorage/);
      expect(src, file).not.toMatch(/\beval\s*\(|new Function|console\./);
      for (const line of src.split('\n').filter((l) => l.startsWith('import')))
        expect(line, `${file}: ${line}`).not.toMatch(/auto-approve|approval|bridge/);
    }
  });
});

describe('I15 资源有界（§17.5 操作计数，去墙钟）', () => {
  it('200 条未打开导出：init/onRefresh/onAppearance、新增一条、token 追加均零正文解析', async () => {
    buildChat(200, true);
    exportPlugin.init?.(ctx);
    exportPlugin.onRefresh?.(ctx);
    exportPlugin.onAppearance?.(ctx);
    expect(counters.discover).toBe(0);
    expect(counters.collect).toBe(0);
    expect(document.querySelectorAll('[data-mcb-export-btn]')).toHaveLength(200);

    const scroll = document.getElementById('hatch-chat-scroll')!;
    scroll.insertAdjacentHTML('beforeend', msgHtml(200, undefined, true));
    const actions = document.querySelectorAll('[data-mcb-actions]')[200];
    actions.removeAttribute('data-mcb-actions');
    actions.setAttribute('data-mcb-actions', 'true');
    await flush();
    expect(document.querySelectorAll('[data-mcb-export-btn]')).toHaveLength(201);
    expect(counters.discover).toBe(0);
    expect(counters.collect).toBe(0);

    // 普通 token 连续追加：导出全会话查询为 0（observer 只听 data-mcb-actions 属性）
    let sessionQueries = 0;
    const docQsa = document.querySelectorAll.bind(document);
    document.querySelectorAll = ((sel: string) => {
      if (/data-message|hatch-chat/.test(sel)) sessionQueries++;
      return docQsa(sel);
    }) as typeof document.querySelectorAll;
    const textNode = scroll.querySelectorAll('[data-message-item]')[200].querySelector('p')!.firstChild!;
    for (let i = 0; i < 50; i++) textNode.nodeValue += '词';
    await flush();
    document.querySelectorAll = docQsa;
    expect(sessionQueries).toBe(0);
    expect(counters.discover).toBe(0);
    expect(counters.collect).toBe(0);
  });

  it('单条复制只解析目标 1 条，且不随会话总量增长（200 vs 2000）', async () => {
    for (const n of [200, 2000]) {
      buildChat(n, true);
      exportPlugin.init?.(ctx);
      counters.collect = 0;
      counters.collectedIds = [];
      const buttons = document.querySelectorAll<HTMLButtonElement>('[data-mcb-export-btn]');
      buttons[n - 1].click();
      await flush();
      expect(counters.collect).toBe(1);
      expect(counters.collectedIds).toEqual([`id${n - 1}`]);
      expect(clipboardWrites.at(-1)).toContain(marker(n - 1));
      expect(clipboardWrites.at(-1)).not.toContain(marker(0));
      exportPlugin.dispose?.();
      document.head.innerHTML = '';
    }
  });

  it('200 条中选择 3 条：只对这 3 条做完整语义解析', async () => {
    buildChat(200);
    const session = new ExportSession();
    expect(session.index()).toBe(true);
    counters.collect = 0;
    counters.collectedIds = [];
    const picked = [session.refs[5], session.refs[100], session.refs[199]];
    const snap = await session.collect(picked, { scope: 'selected', title: null, imagePolicy: 'placeholder' });
    expect(snap?.messages).toHaveLength(3);
    expect(counters.collect).toBe(3);
    expect(counters.collectedIds).toEqual(['id5', 'id100', 'id199']);
    session.close();
  });

  it('稳态重复刷新零 DOM 属性写入（导出按钮幂等）', async () => {
    buildChat(20, true);
    exportPlugin.init?.(ctx);
    const records: MutationRecord[] = [];
    const observer = new MutationObserver((rs) => records.push(...rs));
    observer.observe(document.body, { attributes: true, childList: true, subtree: true });
    exportPlugin.onRefresh?.(ctx);
    exportPlugin.onAppearance?.(ctx);
    await flush();
    observer.disconnect();
    expect(records).toHaveLength(0);
    expect(counters.discover).toBe(0);
    expect(counters.collect).toBe(0);
  });

  it('导出窗口开关 20 次：自生节点/监听/Blob 无累计', async () => {
    buildChat(3);
    let keyAdds = 0;
    let keyRemoves = 0;
    const add = document.addEventListener.bind(document);
    const remove = document.removeEventListener.bind(document);
    document.addEventListener = ((type: string, ...rest: unknown[]) => {
      if (type === 'keydown') keyAdds++;
      return (add as (...a: unknown[]) => void)(type, ...rest);
    }) as typeof document.addEventListener;
    document.removeEventListener = ((type: string, ...rest: unknown[]) => {
      if (type === 'keydown') keyRemoves++;
      return (remove as (...a: unknown[]) => void)(type, ...rest);
    }) as typeof document.removeEventListener;
    for (let i = 0; i < 20; i++) {
      openExportDialog(cfg);
      expect(document.querySelectorAll('#mcb-export')).toHaveLength(1);
      closeExportDialog();
      expect(document.querySelectorAll('#mcb-export')).toHaveLength(0);
    }
    document.addEventListener = add;
    document.removeEventListener = remove;
    expect(keyAdds).toBe(20);
    expect(keyRemoves).toBe(20);
    expect(document.querySelectorAll('#mcb-export-style')).toHaveLength(1);
    expect(downloads).toHaveLength(0); // 未导出不创建 Blob
    await flush();
  });

  it('P10 取消/路由切换终止性：无快照、无下载、引用释放，旧任务不解析新会话', async () => {
    buildChat(100);
    const session = new ExportSession();
    session.index();
    const pending = session.collect(session.refs, { scope: 'loaded', title: null, imagePolicy: 'placeholder' });
    session.cancel();
    await expect(pending).resolves.toBeNull();
    expect(session.state).toBe('cancelled');
    expect(session.snapshot).toBeNull();
    expect(session.refs).toHaveLength(0);
    expect(session.selected.size).toBe(0);
    expect(downloads).toHaveLength(0);

    const session2 = new ExportSession();
    session2.index();
    const pending2 = session2.collect(session2.refs, { scope: 'loaded', title: null, imagePolicy: 'placeholder' });
    history.pushState({}, '', '/chat/other');
    await expect(pending2).resolves.toBeNull();
    expect(session2.state).toBe('stale');
    expect(session2.snapshot).toBeNull();
    expect(downloads).toHaveLength(0);
  });

  it('dispose 后零残留：按钮/样式移除，观察器不再补挂', async () => {
    buildChat(5, true);
    exportPlugin.init?.(ctx);
    expect(document.querySelectorAll('[data-mcb-export-btn]')).toHaveLength(5);
    exportPlugin.dispose?.();
    expect(document.querySelectorAll('[data-mcb-export-btn]')).toHaveLength(0);
    expect(document.getElementById('mcb-export-style')).toBeNull();
    const scroll = document.getElementById('hatch-chat-scroll')!;
    scroll.insertAdjacentHTML('beforeend', msgHtml(5, undefined, true));
    const actions = document.querySelectorAll('[data-mcb-actions]')[5];
    actions.removeAttribute('data-mcb-actions');
    actions.setAttribute('data-mcb-actions', 'true');
    await flush();
    expect(document.querySelectorAll('[data-mcb-export-btn]')).toHaveLength(0);
  });
});

describe('I16 完整性诚实', () => {
  const consistency = (snap: ConversationSnapshot) => {
    const md = renderMarkdown(snap, { frontmatter: true, timestamps: false });
    const json = JSON.parse(renderJson(snap)) as {
      coverage: string;
      messageCount: number;
      discoveredCount: number;
      warnings: { code: string }[];
    };
    expect(md).toContain(`coverage: "${snap.coverage}"`);
    expect(json.coverage).toBe(snap.coverage);
    expect(json.messageCount).toBe(snap.messages.length);
    expect(json.discoveredCount).toBe(snap.discoveredCount);
    expect(json.warnings.map((w) => w.code)).toEqual(snap.warnings.map((w) => w.code));
    return md;
  };

  it('属性：DOM 被动采集 coverage 永不 verified，frontmatter/JSON/范围说明一致', () => {
    forAll(arb.int(1, 30), (n) => {
      buildChat(n);
      const found = discoverMessages()!;
      expect(found.coverage).toBe('unverified');
      expect(found.warnings.map((w) => w.code)).toContain('HISTORY_UNVERIFIED');
      const snap = collectSnapshot(
        found.refs,
        { scope: 'loaded', coverage: found.coverage, discoveredCount: n },
        found.warnings,
      );
      expect(snap.coverage).not.toBe('verified');
      const md = consistency(snap);
      expect(md).toContain('无法确认是否包含全部历史');
      expect(md).not.toContain('已导出全部');
    });
  });

  it('总量超限截断必 partial + LIMIT_REACHED，两种格式一致明示', () => {
    document.body.innerHTML = `<div id="hatch-chat-scroll">${msgHtml(0, `<p>${'甲'.repeat(200)}</p>`)}${msgHtml(1, `<p>${'乙'.repeat(200)}</p>`)}</div>`;
    const found = discoverMessages()!;
    const snap = collectSnapshot(
      found.refs,
      { scope: 'loaded', coverage: found.coverage, discoveredCount: 2, totalLimit: 150 },
      found.warnings,
    );
    expect(snap.coverage).toBe('partial');
    expect(snap.warnings.map((w) => w.code)).toContain('LIMIT_REACHED');
    const md = consistency(snap);
    expect(md).toContain('未全部采集');
  });

  it('发现超 2000 条截断必 partial + LIMIT_REACHED（count 明示）', () => {
    buildChat(2005);
    const found = discoverMessages()!;
    expect(found.truncated).toBe(true);
    expect(found.coverage).toBe('partial');
    expect(found.warnings).toContainEqual({ code: 'LIMIT_REACHED', count: 5 });
  });

  it('源码门禁：采集路径不产出 verified（仅类型与文案分支保留该枚举）', () => {
    for (const file of ['discover.ts', 'collect.ts', 'session.ts', 'dialog.ts', 'index.ts', 'history.ts']) {
      const src = readFileSync(`src/features/export/${file}`, 'utf8');
      expect(src, file).not.toContain("'verified'");
      expect(src, file).not.toContain('"verified"');
    }
  });
});
