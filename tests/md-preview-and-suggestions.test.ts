// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS, sanitizeConfigPatch } from '../src/config/defaults';
import { codeBlockPlugin } from '../src/features/code-block';
import {
  findMarkdownPreviews,
  isMarkdownPreview,
  mdPreviewPlugin,
  syncMarkdownPreviews,
} from '../src/features/md-preview';
import { bootRuntime, type RuntimeHandle } from '../src/runtime';
import { DomEngine, findComposer } from '../src/runtime/dom-engine';
import runtimeCss from '../src/runtime/style.css?inline';
import type { MuseConfig } from '../src/types/config';
import { mountSettings } from '../src/ui/settings';
import { arb, forAll } from './pbt';

const rect = (x: number, y: number, w: number, h: number): DOMRect => new DOMRect(x, y, w, h);
const mockRect = (el: Element, r: DOMRect) => vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(r);

let activeRuntime: RuntimeHandle | null = null;

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  document.documentElement.className = '';
  document.documentElement.removeAttribute('style');
});

afterEach(() => {
  activeRuntime?.dispose();
  activeRuntime = null;
  mdPreviewPlugin.dispose?.();
  codeBlockPlugin.dispose?.();
  vi.restoreAllMocks();
});

describe('Chat suggestion buttons beautification', () => {
  it('ships theme-aware, contrast-safe, touch-friendly CSS for assistant follow-up suggestions', () => {
    expect(runtimeCss).toContain('--mcb-sa: var(--mcb-accent)');
    expect(runtimeCss).toContain('html.mcb-phycat { --mcb-sa: var(--phycat-primary); }');
    expect(runtimeCss).toContain(
      'html.mcb-sug-on #hatch-chat-scroll div.mt-3:has(button.text-text-primary.rounded-10.flex.w-full):not([data-message-role="user"] *)',
    );
    expect(runtimeCss).toContain(
      'html.mcb-sug-on #hatch-chat-scroll div.flex.flex-col:has(> div > div > button.text-text-primary.rounded-10.flex.w-full)',
    );
    expect(runtimeCss).toMatch(
      /html\.mcb-sug-on #hatch-chat-scroll button\.text-text-primary\.rounded-10\.flex\.w-full:not\(\[data-message-role="user"\] \*[^)]*\)\s*\{[^}]*background:\s*var\(--mcb-sg\) !important/,
    );
    expect(runtimeCss).toContain('inset 3px 0 0');
    expect(runtimeCss).toContain('transform: translateX(3px)');
    expect(runtimeCss).toContain('html.mcb-sug-on.mcb-sug-pill');
    expect(runtimeCss).toContain('html.mcb-sug-on.mcb-sug-soft');
    expect(runtimeCss).toContain(
      'html.mcb-sug-on:is(.mcb-msg-ai-fg,.mcb-msg-ai-transparent) #hatch-chat-scroll :is(button.text-text-primary.rounded-10.flex.w-full,button.text-text-primary.rounded-10.flex.w-full *):not([data-message-role="user"] *) { color: var(--mcb-sf) !important; }',
    );
    expect(runtimeCss).toContain(
      'html.mcb-sug-on.mcb-font-size-on #hatch-chat-scroll button.text-text-primary.rounded-10.flex.w-full { font-size: calc(var(--mcb-font-size) * .94) !important; }',
    );
    expect(runtimeCss).toMatch(
      /@media \(hover: none\), \(pointer: coarse\)[\s\S]*html\.mcb-sug-on #hatch-chat-scroll button\.text-text-primary\.rounded-10\.flex\.w-full \{ min-height: 44px; touch-action: manipulation; \}/,
    );
  });

  it('[PBT] styled suggestion buttons inside assistant messages never hijack message surfaces or action bars', () => {
    forAll(
      arb.record({
        count: arb.int(1, 5),
        btnW: arb.int(160, 620),
        btnH: arb.int(38, 60),
        insideBubble: arb.bool(),
      }),
      ({ count, btnW, btnH, insideBubble }) => {
        const cfg: MuseConfig = { ...DEFAULTS, bubbles: true, polish: true, phycat: true };
        const engine = new DomEngine(() => cfg);

        const scroll = document.createElement('div');
        scroll.id = 'hatch-chat-scroll';
        const row = document.createElement('div');
        row.dataset.messageItem = 'a1';
        row.dataset.messageRole = 'assistant';

        const bubble = document.createElement('div');
        bubble.className = 'hatch-chat-groupable-bubble rounded-22 w-full';
        bubble.style.cssText = 'border-radius:22px;background-color:#ffffff';
        bubble.innerHTML = '<div><p>这是助手的完整回复内容，下面紧跟对话建议。</p></div>';

        const sugWrap = document.createElement('div');
        sugWrap.className = 'mt-3';
        const list = document.createElement('div');
        list.className = 'flex flex-col';
        const buttons: HTMLButtonElement[] = [];

        for (let i = 0; i < count; i++) {
          const item = document.createElement('div');
          item.className = 'relative w-full max-w-full';
          const inner = document.createElement('div');
          inner.className = 'flex w-full max-w-full';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'text-text-primary rounded-10 flex w-full';
          // Simulate our own CSS painting background & border-radius onto the suggestion button.
          btn.style.cssText = 'display:flex;border-radius:12px;background-color:rgba(43,179,186,0.1)';
          btn.textContent = `发了，今晚讲 Q${16 + i}–Q${20 + i}`;
          inner.appendChild(btn);
          item.appendChild(inner);
          list.appendChild(item);
          buttons.push(btn);
        }
        sugWrap.appendChild(list);

        if (insideBubble) bubble.appendChild(sugWrap);
        row.appendChild(bubble);
        if (!insideBubble) row.appendChild(sugWrap);
        scroll.appendChild(row);
        document.body.replaceChildren(scroll);

        mockRect(row, rect(0, 0, 720, 260));
        mockRect(bubble, rect(0, 0, 640, 220));
        mockRect(sugWrap, rect(0, 80, btnW, count * (btnH + 7)));
        buttons.forEach((btn, i) => {
          mockRect(btn, rect(0, 80 + i * (btnH + 7), btnW, btnH));
        });

        engine.markActionBars([row]);
        engine.markMessageSurfaces([row]);

        expect(bubble.dataset.mcbMsgSurface).toBe('assistant');
        for (const btn of buttons) {
          expect(btn.hasAttribute('data-mcb-msg-surface')).toBe(false);
          expect(btn.closest('[data-mcb-actions]')).toBeNull();
        }
        engine.dispose();
      },
      { runs: 60, seed: 3001 },
    );
  });
});

describe('File preview Markdown & Phycat beautification', () => {
  function mountFilePreview(innerHtml: string, wrapperClass = 'bg-fill-primary dark:bg-bg-primary relative') {
    const outer = document.createElement('div');
    outer.className = wrapperClass;
    const body = document.createElement('div');
    body.className = 'min-h-0 flex-1 overflow-y-auto px-6';
    body.innerHTML = innerHtml;
    outer.appendChild(body);
    document.body.appendChild(outer);
    return { outer, body };
  }

  it('extends Typography, Polish, and Phycat CSS rules to [data-mcb-md] / [data-mcb-md-phy] file preview panes', () => {
    expect(runtimeCss).toContain('html.mcb-polish :is(#hatch-chat-scroll, [data-mcb-md])');
    expect(runtimeCss).toContain('html.mcb-phycat-heading :is([data-message-item],[data-mcb-md-phy]) h1');
    expect(runtimeCss).toContain('html.mcb-phycat-heading :is([data-message-item],[data-mcb-md-phy]) h2');
    expect(runtimeCss).toContain('html.mcb-phycat-mark-on :is([data-message-item],[data-mcb-md-phy]) strong');
    expect(runtimeCss).toContain(
      'html.mcb-phycat-mark-on :is([data-message-item],[data-mcb-md-phy]) :is(mark,.mcb-phycat-mark)',
    );
    expect(runtimeCss).toContain('html.mcb-phycat :is([data-message-item],[data-mcb-md-phy]) table');
    expect(runtimeCss).toContain(
      'html.mcb-phycat :is([data-message-item],[data-mcb-md-phy]) blockquote:not(.mcb-callout)',
    );
    expect(runtimeCss).toContain(
      'html.mcb-phycat.mcb-phycat-wm :is([data-message-item],[data-mcb-md-phy]) blockquote:not(.mcb-callout)::after',
    );
    expect(runtimeCss).toContain('html.mcb-font-size-on :is([data-message-item], [data-mcb-md]');
    expect(runtimeCss).toContain(
      'html.mcb-md-width-on :is([data-mcb-md] > div[class*="max-w-"], div[class*="max-w-"]:has(> [data-mcb-md]))',
    );
  });

  it('detects Muse TipTap role="textbox" file previews, stays ProseMirror-safe when contenteditable="true", and never fools findComposer()', () => {
    const cfg: MuseConfig = { ...DEFAULTS, phycat: true, phycatCallout: true, phycatMark: true, codeBlocks: true };
    const mountTipTap = (editable: boolean) => {
      document.body.innerHTML = '';
      mdPreviewPlugin.dispose?.();
      codeBlockPlugin.dispose?.();
      return mountFilePreview(`
        <div class="mx-auto max-w-[720px]">
          <div class="text-text-primary max-w-none outline-none [&>*:first-child]:mt-0" role="textbox"${editable ? ' contenteditable="true"' : ''}>
            <h1>12-14 下午收口单（填空版，30 秒）</h1>
            <h2>14:00–17:00 只做这一件</h2>
            <ul><li>408 2022 选填计时做完，重点 ==大题动笔写完 1 道==</li></ul>
            <blockquote><p>[!tip] 错题只记题号</p><p>留给 19:00 一对一。</p></blockquote>
            <pre><code class="language-ts">const score = 40;</code></pre>
          </div>
        </div>
      `);
    };

    // Case 1: read-only TipTap preview (role="textbox", no contenteditable="true") -> full CSS + Callout/Highlight/CodeBlock
    const ro = mountTipTap(false);
    expect(syncMarkdownPreviews(cfg)).toEqual([ro.body]);
    expect(ro.body.dataset.mcbMd).toBe('1');
    expect(ro.body.dataset.mcbMdPhy).toBe('1');
    expect(ro.body.querySelector('mark.mcb-phycat-mark')?.textContent).toBe('大题动笔写完 1 道');
    expect(ro.body.querySelector('blockquote.mcb-callout')?.getAttribute('data-mcb-callout')).toBe('tip');
    expect(findComposer()).toBeNull();

    // Case 2: editable TipTap preview (role="textbox" + contenteditable="true") -> CSS attrs applied, zero ProseMirror DOM mutation
    const ed = mountTipTap(true);
    const beforeHtml = ed.body.innerHTML;
    expect(syncMarkdownPreviews(cfg)).toEqual([ed.body]);
    expect(ed.body.dataset.mcbMd).toBe('1');
    expect(ed.body.dataset.mcbMdPhy).toBe('1');
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });
    codeBlockPlugin.init!({ getConfig: () => cfg, isDark: () => false });
    raf.mockRestore();
    expect(ed.body.innerHTML).toBe(beforeHtml);
    // No Callout overlay in editable previews (removed 2026-12-15): the [!tip] prefix renders as-is.
    expect(document.querySelector('#mcb-callout-layer,.mcb-co-overlay')).toBeNull();
    expect(ed.body.querySelector('blockquote')?.textContent).toContain('[!tip] 错题只记题号');
    expect(ed.body.querySelector('blockquote.mcb-callout')).toBeNull();
    expect(ed.body.querySelector('mark.mcb-phycat-mark')).toBeNull();
    expect(ed.body.querySelector('.mcb-code-bar')).toBeNull();
    expect(findComposer()).toBeNull();

    // Toggling mdPreviewPhycat off removes data-mcb-md-phy while keeping data-mcb-md; toggling mdPreview off removes both.
    syncMarkdownPreviews({ ...cfg, mdPreviewPhycat: false });
    expect(ed.body.dataset.mcbMd).toBe('1');
    expect(ed.body.hasAttribute('data-mcb-md-phy')).toBe(false);
    syncMarkdownPreviews({ ...cfg, mdPreview: false });
    expect(ed.body.hasAttribute('data-mcb-md')).toBe(false);
    expect(ed.body.hasAttribute('data-mcb-md-phy')).toBe(false);
  });

  it('exposes Settings v2 controls for File Preview Markdown and Chat Suggestions and wires them to runtime classes/vars', () => {
    const cfg: MuseConfig = { ...DEFAULTS };
    const ctx = { getConfig: () => cfg, isDark: () => false };
    activeRuntime = bootRuntime({
      config: cfg,
      onRefresh: () => mdPreviewPlugin.onRefresh?.(ctx),
      onAppearance: () => mdPreviewPlugin.onAppearance?.(ctx),
    });
    const { body } = mountFilePreview(
      '<div class="mx-auto max-w-[720px]"><div class="text-text-primary max-w-none outline-none" role="textbox"><h1>收口单</h1><p>正文包含 ==重点== 内容。</p></div></div>',
    );
    syncMarkdownPreviews(cfg);

    const ui = mountSettings('0.14.0', cfg, undefined, () => activeRuntime?.applyAppearance(), activeRuntime);
    expect(ui).not.toBeNull();

    const doc = document.documentElement;
    expect(doc.classList.contains('mcb-md-preview')).toBe(true);
    expect(doc.classList.contains('mcb-md-width-on')).toBe(false);
    expect(doc.classList.contains('mcb-sug-on')).toBe(true);
    expect(doc.classList.contains('mcb-sug-pill')).toBe(false);
    expect(doc.classList.contains('mcb-sug-soft')).toBe(false);

    // Toggle Phycat on file preview off -> data-mcb-md-phy removed, highlight reverted
    const phyToggle = document.getElementById('mcb-md-preview-phycat') as HTMLInputElement;
    expect(phyToggle.checked).toBe(true);
    phyToggle.checked = false;
    phyToggle.dispatchEvent(new Event('change'));
    expect(cfg.mdPreviewPhycat).toBe(false);
    expect(body.hasAttribute('data-mcb-md-phy')).toBe(false);
    expect(body.querySelector('mark.mcb-phycat-mark')).toBeNull();

    // Adjust preview reading width -> sets mcb-md-width-on & --mcb-md-width
    const widthRange = document.getElementById('mcb-md-preview-width') as HTMLInputElement;
    widthRange.value = '920';
    widthRange.dispatchEvent(new Event('input'));
    expect(cfg.mdPreviewWidth).toBe(920);
    expect(doc.classList.contains('mcb-md-width-on')).toBe(true);
    expect(doc.style.getPropertyValue('--mcb-md-width')).toBe('920px');

    // Reset file preview settings
    (document.getElementById('mcb-md-preview-reset') as HTMLButtonElement).click();
    expect(cfg.mdPreview).toBe(true);
    expect(cfg.mdPreviewPhycat).toBe(true);
    expect(cfg.mdPreviewWidth).toBe(0);
    expect(doc.classList.contains('mcb-md-width-on')).toBe(false);
    expect(body.dataset.mcbMdPhy).toBe('1');

    // Disable file preview beautification -> hides sub-options & strips data-mcb-md
    const mdToggle = document.getElementById('mcb-md-preview-toggle') as HTMLInputElement;
    mdToggle.checked = false;
    mdToggle.dispatchEvent(new Event('change'));
    expect(doc.classList.contains('mcb-md-preview')).toBe(false);
    expect(document.getElementById('mcb-md-preview-options')?.hidden).toBe(true);
    expect(body.hasAttribute('data-mcb-md')).toBe(false);

    // Chat suggestion style segmented control + toggle
    const pillBtn = document.querySelector<HTMLButtonElement>('#mcb-sug-style-seg button[data-sug-style="pill"]')!;
    const softBtn = document.querySelector<HTMLButtonElement>('#mcb-sug-style-seg button[data-sug-style="soft"]')!;
    pillBtn.click();
    expect(cfg.chatSuggestionStyle).toBe('pill');
    expect(doc.classList.contains('mcb-sug-pill')).toBe(true);
    expect(doc.classList.contains('mcb-sug-soft')).toBe(false);
    softBtn.click();
    expect(cfg.chatSuggestionStyle).toBe('soft');
    expect(doc.classList.contains('mcb-sug-soft')).toBe(true);
    expect(doc.classList.contains('mcb-sug-pill')).toBe(false);

    const sugToggle = document.getElementById('mcb-sug-toggle') as HTMLInputElement;
    sugToggle.checked = false;
    sugToggle.dispatchEvent(new Event('change'));
    expect(cfg.chatSuggestions).toBe(false);
    expect(doc.classList.contains('mcb-sug-on')).toBe(false);
    expect(doc.classList.contains('mcb-sug-soft')).toBe(false);
    expect(document.getElementById('mcb-sug-style-seg')?.parentElement?.hidden).toBe(true);
  });

  it('[PBT] sanitizes mdPreviewWidth and chatSuggestionStyle idempotently across arbitrary inputs', () => {
    forAll(
      arb.record({
        mdPreviewWidth: arb.oneOf(arb.int(-200, 1600), arb.constantFrom(0, 660, 679, 680, 920, 1200)),
        chatSuggestionStyle: arb.constantFrom('rail', 'pill', 'soft', 'invalid', ''),
        mdPreview: arb.bool(),
        mdPreviewPhycat: arb.bool(),
        chatSuggestions: arb.bool(),
      }),
      (raw) => {
        const keys = [
          'mdPreview',
          'mdPreviewPhycat',
          'mdPreviewWidth',
          'chatSuggestions',
          'chatSuggestionStyle',
        ] as const;
        const first = sanitizeConfigPatch(raw, keys);
        const second = sanitizeConfigPatch(first.patch, keys);
        expect(second.patch).toEqual(first.patch);
        const w = first.patch.mdPreviewWidth!;
        expect(w === 0 || (w >= 680 && w <= 1200)).toBe(true);
        if (
          raw.chatSuggestionStyle === 'rail' ||
          raw.chatSuggestionStyle === 'pill' ||
          raw.chatSuggestionStyle === 'soft'
        ) {
          expect(first.patch.chatSuggestionStyle).toBe(raw.chatSuggestionStyle);
        } else {
          expect(first.patch.chatSuggestionStyle).toBeUndefined();
        }
      },
      { runs: 80, seed: 3003 },
    );
  });

  it('detects Muse file preview Markdown, applies Phycat Callouts/highlights & CodeBlock, and disposes losslessly', () => {
    const cfg: MuseConfig = { ...DEFAULTS, phycat: true, phycatCallout: true, phycatMark: true, codeBlocks: true };
    const { body } = mountFilePreview(`
      <div class="prose">
        <h1>周报 · 12-07 ~ 12-13 · 距考研初试 6 天</h1>
        <p>汇报人：学生 ｜ 数据来源：每日做题记录，关键点 ==全部程序核算==，不凭印象。</p>
        <h2>一、这周整体怎么样（三句话）</h2>
        <blockquote><p>[!tip]- 复盘要点</p><p>保持节奏，优先攻克高频错题。</p></blockquote>
        <pre><code class="language-ts">const score = 100;\nconsole.log(score);</code></pre>
      </div>
    `);
    const rawText = body.textContent;

    const previews = syncMarkdownPreviews(cfg);
    expect(previews).toEqual([body]);
    expect(body.dataset.mcbMd).toBe('1');
    expect(body.querySelector('mark.mcb-phycat-mark')?.textContent).toBe('全部程序核算');
    const bq = body.querySelector<HTMLElement>('blockquote.mcb-callout')!;
    expect(bq).not.toBeNull();
    expect(bq.dataset.mcbCallout).toBe('tip');
    expect(bq.dataset.mcbCollapsed).toBe('1');

    // CodeBlock plugin also enhances fenced code blocks inside [data-mcb-md="1"].
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });
    codeBlockPlugin.init!({ getConfig: () => cfg, isDark: () => false });
    raf.mockRestore();
    expect(body.querySelector('pre')?.dataset.mcbCode).toBe('1');
    expect(body.querySelector('.mcb-code-bar .mcb-code-language')?.textContent).toBe('TypeScript');

    // Disabling Phycat reverts Callouts & Highlights cleanly; disposing plugins restores original DOM text 100%.
    syncMarkdownPreviews({ ...cfg, phycat: false });
    expect(body.querySelector('blockquote.mcb-callout')).toBeNull();
    expect(body.querySelector('mark.mcb-phycat-mark')).toBeNull();

    codeBlockPlugin.dispose!();
    mdPreviewPlugin.dispose!();
    expect(body.hasAttribute('data-mcb-md')).toBe(false);
    expect(body.textContent).toBe(rawText);
  });

  it('auto-enhances dynamically opened file previews via runtime refresh, cleans up on switch to code, and stays protected from global bg raycast', async () => {
    const cfg: MuseConfig = {
      ...DEFAULTS,
      bgMode: 'color',
      bgColor: '#12141c',
      bgScope: 'global',
      phycat: true,
      phycatCallout: true,
      phycatMark: true,
    };
    const ctx = { getConfig: () => cfg, isDark: () => true };
    const rafQueue: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    const flushRaf = () => {
      while (rafQueue.length) rafQueue.shift()!(0);
    };

    activeRuntime = bootRuntime({ config: cfg, onRefresh: () => mdPreviewPlugin.onRefresh?.(ctx) });
    const { body } = mountFilePreview('<h2>周报概览</h2><p>包含 ==高亮重点== 的正文段落。</p>');
    await Promise.resolve();
    flushRaf();

    expect(body.dataset.mcbMd).toBe('1');
    expect(body.querySelector('mark.mcb-phycat-mark')?.textContent).toBe('高亮重点');

    // Global wallpaper raycast must NEVER strip background on [data-mcb-md] preview pane.
    mockRect(body, rect(739, 60, 739, 941));
    body.style.backgroundColor = '#ffffff';
    document.elementsFromPoint = () => [body];
    const engine = new DomEngine(() => cfg);
    engine.markBgContainers(true);
    expect(body.hasAttribute('data-mcb-bg-clear')).toBe(false);
    engine.dispose();

    // Switching the same preview pane to a non-Markdown code file removes data-mcb-md cleanly.
    body.innerHTML = '<pre><code>{"week":"2026-12-07"}</code></pre>';
    await Promise.resolve();
    flushRaf();
    expect(body.hasAttribute('data-mcb-md')).toBe(false);
  });

  it('[PBT] enforces antichain non-nesting, false-positive immunity, and zero steady-state attribute churn', () => {
    forAll(
      arb.record({
        kind: arb.constantFrom<
          | 'md'
          | 'tiptap'
          | 'nested-prose'
          | 'code-only'
          | 'image-only'
          | 'empty'
          | 'editor'
          | 'composer'
          | 'settings'
          | 'sidebar'
          | 'chat'
        >(
          'md',
          'tiptap',
          'nested-prose',
          'code-only',
          'image-only',
          'empty',
          'editor',
          'composer',
          'settings',
          'sidebar',
          'chat',
        ),
        useBgFill: arb.bool(),
      }),
      ({ kind, useBgFill }) => {
        document.body.innerHTML = '';
        mdPreviewPlugin.dispose?.();
        const cfg: MuseConfig = { ...DEFAULTS, phycat: true };
        const wrap = document.createElement(kind === 'sidebar' ? 'aside' : 'div');
        wrap.className = useBgFill ? 'bg-fill-primary relative' : 'relative';
        if (kind === 'chat') wrap.id = 'hatch-chat-scroll';
        if (kind === 'composer') wrap.setAttribute('data-hatch-chat-composer-anchor', '1');
        const pane = document.createElement('div');
        pane.className = 'min-h-0 flex-1 overflow-y-auto px-6';

        if (kind === 'md') {
          pane.innerHTML = '<h1>标题</h1><p>这是一段足够长的 Markdown 预览内容用于验证。</p>';
        } else if (kind === 'tiptap') {
          pane.innerHTML =
            '<div class="mx-auto max-w-[720px]"><div class="text-text-primary max-w-none outline-none" role="textbox"><h1>收口单</h1><p>这是一段 TipTap 富文本预览文档内容。</p></div></div>';
        } else if (kind === 'nested-prose') {
          pane.innerHTML =
            '<div class="prose"><div class="markdown-body"><h2>嵌套标题</h2><p>嵌套正文内容长度足够用于验证反链。</p></div></div>';
        } else if (kind === 'code-only') {
          pane.innerHTML = '<pre><code>function hello() { return "pure code file"; }</code></pre>';
        } else if (kind === 'image-only') {
          pane.innerHTML = '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="preview">';
        } else if (kind === 'empty') {
          pane.innerHTML = '<p>短</p>';
        } else if (kind === 'editor') {
          pane.innerHTML = '<h1>标题</h1><p>正文足够长但是包含编辑框</p><textarea></textarea>';
        } else if (kind === 'composer') {
          pane.innerHTML =
            '<div class="max-w-none" role="textbox" contenteditable="true"><h2>输入草稿</h2><p>聊天输入框永远不能被当成文件预览。</p></div>';
        } else if (kind === 'settings') {
          pane.innerHTML =
            '<div role="tablist"><button role="tab">通用</button></div><h2>设置标题</h2><p>这里有设置说明段落足够长。</p>';
        } else if (kind === 'sidebar' || kind === 'chat') {
          pane.innerHTML = '<h2>侧栏或聊天标题</h2><p>不应该被识别为文件预览容器的内容。</p>';
        }

        wrap.appendChild(pane);
        document.body.appendChild(wrap);

        const found = findMarkdownPreviews();
        const shouldMatch = kind === 'md' || kind === 'tiptap' || kind === 'nested-prose';
        expect(found.length > 0).toBe(shouldMatch);
        expect(isMarkdownPreview(pane)).toBe(shouldMatch);

        // Antichain: no two matched preview containers nest inside each other.
        for (const a of found) {
          for (const b of found) if (a !== b) expect(a.contains(b)).toBe(false);
        }

        // Steady-state rescan must trigger 0 attribute mutations.
        syncMarkdownPreviews(cfg);
        const setSpy = vi.spyOn(Element.prototype, 'setAttribute');
        const rmSpy = vi.spyOn(Element.prototype, 'removeAttribute');
        syncMarkdownPreviews(cfg);
        expect(setSpy.mock.calls.filter(([a]) => a === 'data-mcb-md' || a === 'data-mcb-md-phy')).toHaveLength(0);
        expect(rmSpy.mock.calls.filter(([a]) => a === 'data-mcb-md' || a === 'data-mcb-md-phy')).toHaveLength(0);
        setSpy.mockRestore();
        rmSpy.mockRestore();
      },
      { runs: 100, seed: 3002 },
    );
  });
});

describe('code block native actions stay out of message action bars', () => {
  it('does not mark code header copy/download as actions and keeps the bubble surface', () => {
    const engine = new DomEngine(() => ({ ...DEFAULTS }));
    document.body.innerHTML = `<div id="hatch-chat-scroll"><div data-message-item data-message-role="assistant">
      <div class="hatch-chat-groupable-bubble"><div class="prose">
        <div class="hatch-md-code"><div class="hatch-md-code-header"><span>ts</span><div class="hatch-md-code-actions">
          <button aria-label="复制代码" data-testid="hatch-code-block-copy">copy</button>
          <button aria-label="下载代码" data-testid="hatch-code-block-download">dl</button>
        </div></div><pre><code>const a = 1;</code></pre></div>
        <div class="rounded-18 border border-[var(--fill-divider)] bg-fill-primary p-3"><span>发布检查清单.md</span></div>
      </div></div>
      <div class="action-rail"><button aria-label="回复">reply</button></div>
    </div></div>`;
    const row = document.querySelector<HTMLElement>('[data-message-item]')!;
    const bubble = document.querySelector<HTMLElement>('.hatch-chat-groupable-bubble')!;
    const actions = document.querySelector<HTMLElement>('.hatch-md-code-actions')!;
    const codeBtns = [...actions.querySelectorAll('button')];
    const rail = document.querySelector<HTMLElement>('.action-rail')!;
    mockRect(row, rect(0, 0, 720, 260));
    mockRect(bubble, rect(0, 0, 640, 220));
    const card = bubble.querySelector<HTMLElement>('.rounded-18')!;
    mockRect(card, rect(20, 60, 320, 120));
    mockRect(actions, rect(560, 4, 56, 28));
    codeBtns.forEach((b, i) => {
      mockRect(b, rect(560 + i * 28, 4, 28, 28));
    });
    mockRect(rail, rect(650, 200, 28, 28));
    mockRect(rail.querySelector('button')!, rect(650, 200, 28, 28));
    engine.markActionBars([row]);
    engine.markMessageSurfaces([row]);
    expect(actions.hasAttribute('data-mcb-actions')).toBe(false);
    expect(codeBtns.some((b) => b.closest('[data-mcb-actions]'))).toBe(false);
    expect(bubble.dataset.mcbMsgSurface).toBe('assistant');
    engine.dispose();
  });
});
