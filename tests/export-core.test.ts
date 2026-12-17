import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SYNC_KEYS } from '../ext/storage-mirror';
import { ALL_CONFIG_KEYS, DEFAULTS, EXPORT_DEFAULTS, sanitizeConfigPatch } from '../src/config/defaults';
import { THEME_KEYS } from '../src/config/theme-bundles';
import { SHARE_KEYS } from '../src/core/share-code';
import { readSource } from '../src/features/code-block/source';
import { collectMessage, collectSnapshot } from '../src/features/export/collect';
import { discoverMessages } from '../src/features/export/discover';
import { renderJson, toJsonObject } from '../src/features/export/json';
import { renderBlock, renderMarkdown, renderMessageMarkdown } from '../src/features/export/markdown';
import { byteLength, copyText, downloadText } from '../src/features/export/output';
import { defaultFilename, imageUrl, safeUrl, sanitizeFilename } from '../src/features/export/policy';
import type { ConversationSnapshot, ExportMessage } from '../src/types/export';
import { arb, forAll } from './pbt';

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});
const setup = (html: string): void => {
  document.body.innerHTML = html;
};
const chat = (inner: string): string => `<div id="hatch-chat-scroll">${inner}</div>`;
const msg = (role: string, inner: string, attrs = ''): string =>
  `<div data-message-item data-message-role="${role}" ${attrs}>${inner}</div>`;
const snapOf = (html: string, opts: Partial<Parameters<typeof collectSnapshot>[1]> = {}): ConversationSnapshot => {
  setup(chat(html));
  const found = discoverMessages()!;
  return collectSnapshot(
    found.refs,
    {
      scope: 'loaded',
      coverage: found.coverage,
      discoveredCount: found.refs.length,
      exportedAt: '2026-12-17T10:30:00.000Z',
      ...opts,
    },
    found.warnings,
  );
};
const mdOf = (html: string): string => renderMarkdown(snapOf(html), { frontmatter: true, timestamps: false });
const bareSnap = (messages: ExportMessage[], title: string | null = null): ConversationSnapshot => ({
  schemaVersion: 1,
  title,
  exportedAt: '2026-12-17T10:30:00.000Z',
  scope: 'loaded',
  coverage: 'unverified',
  discoveredCount: messages.length,
  messages,
  warnings: [{ code: 'HISTORY_UNVERIFIED' }],
});
const bareMsg = (order: number, text: string): ExportMessage => ({
  id: `m${String(order + 1).padStart(4, '0')}`,
  order,
  role: order % 2 ? 'assistant' : 'user',
  timestamp: null,
  source: 'dom',
  streaming: null,
  blocks: [{ kind: 'paragraph', children: [{ kind: 'text', text }] }],
  warnings: [],
});

describe('discover：容器、角色与身份', () => {
  it('无聊天容器返回 null，不回退 document 全扫', () => {
    setup(`<aside>${msg('user', '<p>侧栏</p>')}</aside>`);
    expect(discoverMessages()).toBeNull();
  });
  it('只取容器内消息，嵌套角色节点去重，连续同角色与 unknown 保留', () => {
    setup(
      `<aside>${msg('user', '<p>外面</p>')}</aside>` +
        chat(
          `<div data-message-item><div data-message-role="user"><p>一</p></div></div>` +
            msg('user', '<p>二</p>') +
            msg('assistant', '<p>三</p>') +
            `<div data-message-item><p>四</p></div>`,
        ),
    );
    const found = discoverMessages()!;
    expect(found.refs.map((r) => r.role)).toEqual(['user', 'user', 'assistant', 'unknown']);
    expect(found.refs.map((r) => r.preview)).toEqual(['一', '二', '三', '四']);
    expect(found.coverage).toBe('unverified');
    expect(found.warnings.map((w) => w.code)).toContain('ROLE_UNKNOWN');
  });
  it('[role=log] 可作容器；data-message-author-role 可判角色', () => {
    setup(`<div role="log"><div data-message-author-role="assistant"><p>答</p></div></div>`);
    expect(discoverMessages()!.refs[0].role).toBe('assistant');
  });
  it('同内容两条不去重；ID 冲突保留两条并警告', () => {
    setup(
      chat(msg('user', '<p>继续</p>', 'data-message-id="a1"') + msg('user', '<p>继续</p>', 'data-message-id="a1"')),
    );
    const found = discoverMessages()!;
    expect(found.refs).toHaveLength(2);
    expect(found.refs[0].key).not.toBe(found.refs[1].key);
    expect(found.warnings.map((w) => w.code)).toContain('ID_CONFLICT');
  });
  it('preview ≤120 字；timestamp 仅可验证 time[datetime]；streaming 仅明确标记', () => {
    setup(
      chat(
        msg('assistant', `<p>${'长'.repeat(500)}</p><time datetime="2026-12-17T10:00:00Z"></time>`) +
          msg('assistant', '<p>坏时间</p><time datetime="not-a-date"></time>') +
          `<div data-message-item data-message-role="assistant" aria-busy="true"><p>生成中</p></div>`,
      ),
    );
    const [a, b, c] = discoverMessages()!.refs;
    expect([...a.preview].length).toBeLessThanOrEqual(120);
    expect(a.timestamp).toBe('2026-12-17T10:00:00.000Z');
    expect(a.streaming).toBeNull();
    expect(b.timestamp).toBeNull();
    expect(c.streaming).toBe(true);
  });
  it('超过 2000 条截断并明确 truncated/partial/LIMIT_REACHED', () => {
    setup(chat(Array.from({ length: 2005 }, (_, i) => msg('user', `<p>${i}</p>`)).join('')));
    const found = discoverMessages()!;
    expect(found.refs).toHaveLength(2000);
    expect(found.truncated).toBe(true);
    expect(found.coverage).toBe('partial');
    expect(found.warnings).toContainEqual({ code: 'LIMIT_REACHED', count: 5 });
  });
});

describe('collect：黄金样例与降级', () => {
  it('标题/段落/行内/列表/引用/代码/表格结构还原', () => {
    const snap = snapOf(
      msg('user', '<p>请看 <strong>重点</strong> 与 <a href="https://example.com/a">链接</a></p>') +
        msg(
          'assistant',
          `<h2>方案</h2><p>先 <em>明确</em> <code>x=1</code> <del>旧</del></p>
           <ul><li>甲<ul><li>甲一</li></ul></li><li>乙</li></ul>
           <ol start="3"><li>第三</li><li>第四</li></ol>
           <blockquote><p>引文</p></blockquote>
           <pre><code class="language-ts">const a = 1;\n</code></pre>
           <table><thead><tr><th>功能</th><th>状态</th></tr></thead>
           <tbody><tr><td>导出</td><td>完成</td></tr></tbody></table><hr>`,
        ),
    );
    const md = renderMarkdown(snap, { frontmatter: true, timestamps: false });
    expect(md).toContain('## 用户 · 01');
    expect(md).toContain('请看 **重点** 与 [链接](https://example.com/a)');
    expect(md).toContain('## 助手 · 02');
    expect(md).toContain('## 方案');
    expect(md).toContain('先 *明确* `x=1` ~~旧~~');
    expect(md).toContain('- 甲\n  - 甲一\n- 乙');
    expect(md).toContain('3. 第三\n4. 第四');
    expect(md).toContain('> 引文');
    expect(md).toContain('```typescript\nconst a = 1;\n```');
    expect(md).toContain('| 功能 | 状态 |\n| --- | --- |\n| 导出 | 完成 |');
    expect(md).toContain('\n---\n');
    expect(md.endsWith('\n') && !md.endsWith('\n\n')).toBe(true);
    expect(md).not.toContain('\r');
  });
  it('排除 actions/code-bar/按钮/无障碍重复，保留正文', () => {
    const md = mdOf(
      msg(
        'assistant',
        `<div data-message-accessibility-surrogate>助手消息：正文</div><p>正文</p>
         <div data-mcb-actions><button>复制</button><span>操作栏文字</span></div>
         <pre><div class="mcb-code-bar">TypeScript 复制</div><code>code()</code></pre>`,
      ),
    );
    expect(md).not.toContain('操作栏文字');
    expect(md).not.toContain('助手消息');
    expect(md).toContain('正文');
    expect(md).toContain('code()');
    expect(md).not.toContain('TypeScript 复制');
  });
  it('只有无障碍替代文本时用它兜底', () => {
    expect(mdOf(msg('user', '<div data-message-accessibility-surrogate>只有这句</div>'))).toContain('只有这句');
  });
  it('Callout 增强与未增强等价（类型/折叠/标题/正文）', () => {
    const enhanced = snapOf(
      msg(
        'assistant',
        `<blockquote class="mcb-callout" data-mcb-callout="warning" data-mcb-callout-head="[!warning]- 注意事项" data-mcb-collapsed="1">
           <div class="mcb-callout-title" data-mcb-gen="1"><svg></svg><span class="mcb-callout-title-text">注意事项</span><span>▾</span></div>
           <p><span data-mcb-gen="1" data-mcb-callout-src="1">[!warning]- 注意事项\n</span>正文一</p><p>正文二</p></blockquote>`,
      ),
    );
    const plain = snapOf(
      msg('assistant', '<blockquote><p>[!warning]- 注意事项<br>正文一</p><p>正文二</p></blockquote>'),
    );
    expect(enhanced.messages[0].blocks).toEqual(plain.messages[0].blocks);
    expect(renderBlock(enhanced.messages[0].blocks[0])).toBe('> [!warning]- 注意事项\n> 正文一\n>\n> 正文二');
  });
  it('高亮增强前后等价（含颜色与跨行内元素）', () => {
    const enhanced = snapOf(
      msg(
        'assistant',
        '<p>普通 <mark class="mcb-phycat-mark" data-mcb-gen="1" data-mcb-hl="red">重点</mark> 与 ==🔵蓝色==</p>',
      ),
    );
    const plain = snapOf(msg('assistant', '<p>普通 ==🔴重点== 与 ==🔵蓝色==</p>'));
    expect(enhanced.messages[0].blocks).toEqual(plain.messages[0].blocks);
    const inlineEnhanced = snapOf(
      msg(
        'assistant',
        '<p><span data-mcb-gen="1" data-mcb-mark-delim="1">==🔴</span><strong data-mcb-mark-inline="1" data-mcb-hl="red">粗</strong><span data-mcb-gen="1" data-mcb-mark-delim="1">==</span></p>',
      ),
    );
    const inlinePlain = snapOf(msg('assistant', '<p>==🔴<strong>粗</strong>==</p>'));
    expect(inlineEnhanced.messages[0].blocks).toEqual(inlinePlain.messages[0].blocks);
    expect(renderMessageMarkdown(plain.messages[0])).toContain('==🔴重点==');
  });
  it('公式 annotation 还原且不重复视觉层；无源降级警告', () => {
    const snap = snapOf(
      msg(
        'assistant',
        `<p>行内 <span class="katex"><span class="katex-mathml"><math><annotation encoding="application/x-tex">E=mc^2</annotation></math></span><span class="katex-html">E=mc2</span></span> 公式</p>
         <div class="katex-display"><span class="katex"><math><annotation encoding="application/x-tex">\\sum_i i</annotation></math></span></div>
         <p><span class="katex"><span class="katex-html">x+y</span></span></p>`,
      ),
    );
    const md = renderMessageMarkdown(snap.messages[0]);
    expect(md).toContain('$E=mc^2$');
    expect(md).toContain('$$\n\\sum_i i\n$$');
    expect(md).not.toContain('E=mc2');
    expect(snap.messages[0].warnings.map((w) => w.code)).toContain('MATH_FALLBACK');
  });
  it('图片默认占位，link 模式仅 https 无签名', () => {
    const html = msg('user', '<p><img alt="架构图" src="https://cdn.example.com/a.png"></p>');
    const def = snapOf(html);
    expect(def.messages[0].blocks).toEqual([{ kind: 'image', alt: '架构图', url: null }]);
    expect(def.messages[0].warnings.map((w) => w.code)).toContain('IMAGE_OMITTED');
    expect(renderMessageMarkdown(def.messages[0])).toContain('[图片：架构图，未嵌入]');
    const linked = snapOf(html, { imagePolicy: 'link' });
    expect(renderMessageMarkdown(linked.messages[0])).toContain('![架构图](https://cdn.example.com/a.png)');
    const signed = snapOf(msg('user', '<p><img alt="图" src="https://cdn.example.com/a.png?sig=abc"></p>'), {
      imagePolicy: 'link',
    });
    expect(signed.messages[0].blocks).toEqual([{ kind: 'image', alt: '图', url: null }]);
  });
  it('文件卡只取元数据、工具卡只取摘要、审批卡不读内部文本', () => {
    const snap = snapOf(
      msg(
        'user',
        `<div data-mcb-file-card="1"><span>设计文档.pdf</span><span>PDF</span><span>1.2 MB</span><p>${'预览全文'.repeat(30)}</p></div>`,
      ) +
        msg(
          'assistant',
          `<div data-tool-name="网页搜索"><span>已完成</span><pre>secret-param</pre></div>
           <div data-testid="hatch-inline-approval-card"><p>approval-secret-id</p><button>允许</button></div>
           <video aria-label="演示"></video>`,
        ),
    );
    const md = renderMarkdown(snap, { frontmatter: false, timestamps: false });
    expect(md).toContain('[附件：设计文档.pdf，1.2 MB]');
    expect(md).not.toContain('预览全文');
    expect(md).toContain('[工具调用：网页搜索，已完成]');
    expect(md).toContain('[审批请求]');
    expect(md).not.toContain('secret');
    expect(md).toContain('[不支持的内容：视频：演示]');
  });
  it('合并单元格表格降级 TABLE_FALLBACK；无表头生成空表头', () => {
    const snap = snapOf(
      msg('assistant', '<table><tr><td colspan="2">合并</td></tr><tr><td>a</td><td>b</td></tr></table>'),
    );
    expect(snap.messages[0].warnings.map((w) => w.code)).toContain('TABLE_FALLBACK');
    const noHead = mdOf(msg('assistant', '<table><tr><td>a</td><td>b</td></tr></table>'));
    expect(noHead).toContain('|  |  |\n| --- | --- |\n| a | b |');
  });
  it('选择守恒：只处理传入 refs，未选正文不进输出', () => {
    setup(chat(msg('user', '<p>公开一</p>') + msg('user', '<p>秘密二</p>') + msg('assistant', '<p>公开三</p>')));
    const found = discoverMessages()!;
    const snap = collectSnapshot([found.refs[0], found.refs[2]], {
      scope: 'selected',
      coverage: 'unverified',
      discoveredCount: 3,
    });
    const out = renderMarkdown(snap, { frontmatter: true, timestamps: false }) + renderJson(snap);
    expect(out).toContain('公开一');
    expect(out).toContain('公开三');
    expect(out).not.toContain('秘密二');
    expect(snap.messages.map((m) => m.id)).toEqual(['m0001', 'm0002']);
  });
  it('总量超限截断并警告、覆盖度 partial', () => {
    setup(chat(msg('user', `<p>${'甲'.repeat(100)}</p>`) + msg('user', `<p>${'乙'.repeat(100)}</p>`)));
    const found = discoverMessages()!;
    const snap = collectSnapshot(found.refs, {
      scope: 'loaded',
      coverage: 'unverified',
      discoveredCount: 2,
      totalLimit: 120,
    });
    expect(snap.coverage).toBe('partial');
    expect(snap.warnings.map((w) => w.code)).toContain('LIMIT_REACHED');
  });
});

describe('markdown 序列化', () => {
  it('frontmatter 开关、范围 callout、时间开关', () => {
    const snap = bareSnap([{ ...bareMsg(0, '你好'), timestamp: '2026-12-17T10:00:00.000Z' }], '标题');
    const withFm = renderMarkdown(snap, { frontmatter: true, timestamps: true });
    expect(withFm).toContain('title: "标题"');
    expect(withFm).toContain('message_count: 1');
    expect(withFm).toContain('> [!info] 导出范围\n> 已导出当前加载的 1 条消息，无法确认是否包含全部历史。');
    expect(withFm).toContain('## 用户 · 01 · 2026-12-17T10:00:00.000Z');
    const noFm = renderMarkdown(snap, { frontmatter: false, timestamps: false });
    expect(noFm.startsWith('# 标题')).toBe(true);
    expect(noFm).not.toContain('2026-12-17T10:00');
  });
  it('单条复制仅正文，无 frontmatter 与角色标题', () => {
    const out = renderMessageMarkdown(bareMsg(1, '正文'));
    expect(out).toBe('正文\n');
  });
  it('普通文本中的 HTML 与 markdown 特殊字符按文本转义；表格竖线转义', () => {
    const md = mdOf(msg('assistant', '<p>&lt;script&gt;alert(1)&lt;/script&gt; **不是粗体**</p>'));
    expect(md).toContain('\\<script\\>');
    expect(md).not.toContain('<script>');
    const table = renderBlock({
      kind: 'table',
      header: [[{ kind: 'text', text: 'a|b' }]],
      rows: [],
      align: [null],
    });
    expect(table).toContain('| a\\|b |');
  });
  it('P2 代码换行守恒：逐行容器与 readSource 一致', () => {
    setup(
      chat(
        msg(
          'assistant',
          '<pre><code><div class="line">a</div><div class="line"><br></div><div class="line">b</div></code></pre>',
        ),
      ),
    );
    const code = document.querySelector('code') as HTMLElement;
    const found = discoverMessages()!;
    const collected = collectMessage(found.refs[0], 0, 'placeholder', { remaining: 1 << 20 });
    expect(collected.blocks[0]).toEqual({ kind: 'code', language: null, text: readSource(code) });
    expect(readSource(code)).toBe('a\n\nb');
  });
  it('P1 属性：围栏长度恒大于代码内最长反引号游程', () => {
    forAll(arb.string({ minLength: 0, maxLength: 40, chars: '`ab\n ' }), (text) => {
      const out = renderBlock({ kind: 'code', language: null, text });
      const fence = out.split('\n')[0].length;
      const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((r) => r.length));
      expect(fence).toBeGreaterThan(longest);
      expect(out.endsWith('`'.repeat(fence))).toBe(true);
    });
  });
  it('属性：frontmatter 标题注入不产生新 YAML 键或文档边界', () => {
    forAll(arb.string({ minLength: 0, maxLength: 30, chars: 'ab"\\n:-#[]{} \u2028' }), (title) => {
      const md = renderMarkdown(bareSnap([bareMsg(0, 'x')], title), { frontmatter: true, timestamps: false });
      const fm = md.split('\n\n')[0].split('\n');
      expect(fm).toHaveLength(13);
      expect(fm[0]).toBe('---');
      expect(fm[1].startsWith('title: "')).toBe(true);
      expect(fm[12]).toBe('---');
    });
  });
});

describe('json Schema v1', () => {
  it('字段、计数、id/order 连续，不含宿主 ID', () => {
    const snap = snapOf(msg('user', '<p>问</p>', 'data-message-id="host-secret-1"') + msg('assistant', '<p>答</p>'));
    const text = renderJson(snap);
    const obj = JSON.parse(text) as Record<string, unknown>;
    expect(obj.format).toBe('muse-enhance.conversation');
    expect(obj.schemaVersion).toBe(1);
    expect(obj.messageCount).toBe(2);
    const messages = obj.messages as Record<string, unknown>[];
    expect(messages.map((m) => m.id)).toEqual(['m0001', 'm0002']);
    expect(messages.map((m) => m.order)).toEqual([0, 1]);
    expect(text).not.toContain('host-secret-1');
    expect(text.endsWith('\n')).toBe(true);
    const schema = JSON.parse(readFileSync('docs/design/conversation-export.schema.json', 'utf8')) as {
      properties: Record<string, { const?: unknown }>;
      required: string[];
    };
    expect(schema.properties.format.const).toBe('muse-enhance.conversation');
    for (const key of schema.required) expect(obj).toHaveProperty(key);
    expect(Object.keys(obj).sort()).toEqual([...schema.required].sort());
  });
  it('P7 属性：messageCount 恒等于消息数、order 连续', () => {
    forAll(arb.int(0, 20), (n) => {
      const snap = bareSnap(Array.from({ length: n }, (_, i) => bareMsg(i, `t${i}`)));
      const obj = toJsonObject(snap) as { messageCount: number; messages: { order: number }[] };
      expect(obj.messageCount).toBe(n);
      expect(obj.messages.map((m) => m.order)).toEqual(Array.from({ length: n }, (_, i) => i));
    });
  });
});

describe('policy：URL、文件名、配置', () => {
  it('URL 矩阵', () => {
    expect(safeUrl('https://example.com/a?x=1')).toBe('https://example.com/a?x=1');
    expect(safeUrl('http://example.com/a')).toBe('http://example.com/a');
    for (const bad of [
      'javascript:alert(1)',
      'vbscript:x',
      'file:///etc/passwd',
      'blob:https://example.com/1',
      'data:text/html,x',
      'ftp://example.com/a',
      'https://user:pass@example.com/a',
      'https://example.com/a?access_token=abc',
      'https://example.com/a?sig=abc',
      'https://example.com/a?X-Amz-Signature=abc',
      '',
      null,
      undefined,
    ])
      expect(safeUrl(bad)).toBeNull();
    expect(imageUrl('https://example.com/a.png', 'placeholder')).toBeNull();
    expect(imageUrl('https://example.com/a.png', 'link')).toBe('https://example.com/a.png');
    expect(imageUrl('http://example.com/a.png', 'link')).toBeNull();
  });
  it('属性：safeUrl 输出恒为无凭据 http/https', () => {
    forAll(arb.string({ maxLength: 40, chars: 'htpsjvafile:/.?&=token_sig-' }), (raw) => {
      const out = safeUrl(raw, 'https://example.com/');
      if (out !== null) {
        const u = new URL(out);
        expect(['http:', 'https:']).toContain(u.protocol);
        expect(u.username).toBe('');
        expect(u.password).toBe('');
      }
    });
  });
  it('文件名清洗与默认名', () => {
    expect(sanitizeFilename('a/b\\c:d*e', 'markdown')).toBe('a-b-c-d-e.md');
    expect(sanitizeFilename('CON', 'json')).toBe('_CON.json');
    expect(sanitizeFilename('...', 'markdown')).toBe('Muse.md');
    expect(sanitizeFilename('报告.md', 'markdown')).toBe('报告.md');
    expect(sanitizeFilename('报告', 'json')).toBe('报告.json');
    expect(defaultFilename('markdown', new Date(2026, 11, 17, 10, 30, 5))).toBe('Muse-20261217-103005.md');
  });
  it('P5 属性：文件名清洗幂等、无路径穿越、长度有界、扩展名由格式决定', () => {
    forAll(
      arb.tuple(arb.string({ maxLength: 60, chars: 'ab/\\:*?"<>| ._-CONcon\u202e\u0001报' }), arb.bool()),
      ([raw, isJson]) => {
        const format = isJson ? 'json' : 'markdown';
        const once = sanitizeFilename(raw, format);
        expect(sanitizeFilename(once, format)).toBe(once);
        // biome-ignore lint/suspicious/noControlCharactersInRegex: 断言的正是无控制字符
        expect(once).not.toMatch(/[/\\:*?"<>|\u0000-\u001f\u202a-\u202e]/);
        expect(once.endsWith(isJson ? '.json' : '.md')).toBe(true);
        expect([...once].length).toBeLessThanOrEqual(99);
        expect(once.length).toBeGreaterThan(3);
      },
    );
  });
  it('配置默认值、枚举清洗幂等，且不进主题/分享/同步键集', () => {
    expect(EXPORT_DEFAULTS).toEqual({
      exportFormat: 'markdown',
      exportFrontmatter: true,
      exportTimestamps: false,
      exportMessageActions: true,
      exportLayout: 'reader',
      exportPalette: 'default',
      exportPaletteId: '',
      exportTone: 'auto',
      exportFont: 'auto',
      exportFontSize: 0,
      exportLineHeight: 0,
      exportPngWidth: 1080,
      exportPdfPaper: 'a4',
      exportPdfMargin: 14,
      exportDensity: 'normal',
      exportMdStyle: 'standard',
      exportRememberStyle: true,
    });
    expect(DEFAULTS.exportFormat).toBe('markdown');
    const once = sanitizeConfigPatch(
      { exportFormat: 'json', exportFrontmatter: false, exportTimestamps: 'yes', exportMessageActions: 1 },
      ALL_CONFIG_KEYS,
    ).patch;
    expect(once.exportFormat).toBe('json');
    expect(once.exportFrontmatter).toBe(false);
    expect(once.exportTimestamps).toBeUndefined();
    expect(once.exportMessageActions).toBeUndefined();
    expect(sanitizeConfigPatch({ exportFormat: 'png' }, ALL_CONFIG_KEYS).patch.exportFormat).toBe('png');
    expect(sanitizeConfigPatch({ exportFormat: 'pdf' }, ALL_CONFIG_KEYS).patch.exportFormat).toBe('pdf');
    expect(sanitizeConfigPatch({ exportFormat: 'docx' }, ALL_CONFIG_KEYS).patch.exportFormat).toBeUndefined();
    expect(sanitizeConfigPatch(once, ALL_CONFIG_KEYS).patch).toEqual(once);
    // v0.24 样式字段：枚举白名单 + 配色 ID 形状校验，非法值丢弃不抛错、清洗幂等。
    const style = sanitizeConfigPatch(
      {
        exportLayout: 'phycat',
        exportPalette: 'custom',
        exportPaletteId: 'my-palette_1',
        exportTone: 'dark',
        exportFont: 'serif',
        exportDensity: 'compact',
        exportMdStyle: 'note',
        exportRememberStyle: false,
      },
      ALL_CONFIG_KEYS,
    ).patch;
    expect(style).toMatchObject({
      exportLayout: 'phycat',
      exportPaletteId: 'my-palette_1',
      exportRememberStyle: false,
    });
    expect(sanitizeConfigPatch(style, ALL_CONFIG_KEYS).patch).toEqual(style);
    const bad = sanitizeConfigPatch(
      {
        exportLayout: 'fancy',
        exportPalette: 'rainbow',
        exportPaletteId: 'a/b c',
        exportTone: 'sepia',
        exportDensity: 3,
      },
      ALL_CONFIG_KEYS,
    ).patch;
    expect(bad.exportLayout).toBeUndefined();
    expect(bad.exportPalette).toBeUndefined();
    expect(bad.exportPaletteId).toBeUndefined();
    expect(bad.exportTone).toBeUndefined();
    expect(bad.exportDensity).toBeUndefined();
    for (const key of Object.keys(EXPORT_DEFAULTS)) {
      expect(THEME_KEYS as readonly string[]).not.toContain(key);
      expect(SHARE_KEYS as readonly string[]).not.toContain(key);
      expect(SYNC_KEYS as readonly string[]).not.toContain(key);
    }
  });
});

describe('output', () => {
  it('byteLength 按 UTF-8 计', () => {
    expect(byteLength('a报')).toBe(4);
  });
  it('copyText 成功 true、不可用/被拒 false', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    await expect(copyText('x')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('x');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    await expect(copyText('x')).resolves.toBe(false);
  });
  it('downloadText 走 Blob + a[download] 并延迟 revoke', () => {
    vi.useFakeTimers();
    const create = vi.fn(() => 'blob:mock');
    const revoke = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    downloadText('Muse-20261217-103000.md', '# hi');
    expect(create).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
    expect(revoke).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith('blob:mock');
    vi.useRealTimers();
  });
});
