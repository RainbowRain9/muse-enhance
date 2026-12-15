// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { mdPreviewPlugin, syncMarkdownPreviews } from '../src/features/md-preview';
import type { MuseConfig } from '../src/types/config';
import { arb, forAll } from './pbt';

const cfg: MuseConfig = { ...DEFAULTS, phycat: true, phycatCallout: true, phycatMark: true, mdPreview: true, mdPreviewPhycat: true };

function mountEditablePreview(quotes: string) {
  const outer = document.createElement('div');
  outer.className = 'bg-fill-primary relative';
  const body = document.createElement('div');
  body.className = 'min-h-0 flex-1 overflow-y-auto px-6';
  body.innerHTML = `<div class="mx-auto max-w-[720px]"><div class="text-text-primary max-w-none outline-none" role="textbox" contenteditable="true">
    <h1>2026-12-15 星期二</h1><p>正文段落，足够长以通过预览识别。</p>${quotes}</div></div>`;
  outer.appendChild(body);
  document.body.appendChild(outer);
  vi.spyOn(body, 'getBoundingClientRect').mockReturnValue(new DOMRect(800, 0, 700, 900));
  body.querySelectorAll('blockquote').forEach((bq, i) =>
    vi.spyOn(bq, 'getBoundingClientRect').mockReturnValue(new DOMRect(850, 100 + i * 160, 600, 140)));
  return body;
}
const overlays = () => [...document.querySelectorAll<HTMLElement>('#mcb-callout-layer .mcb-co-overlay')];
const visibleText = (el: Element): string => [...el.childNodes].map((n) =>
  n.nodeType === 3 ? n.nodeValue : (n as Element).matches('[data-mcb-callout-src="1"]') ? '' : visibleText(n as Element)).join('');

beforeEach(() => { document.body.innerHTML = ''; document.documentElement.className = 'mcb-phycat mcb-phycat-callout'; });
afterEach(() => { mdPreviewPlugin.dispose?.(); vi.restoreAllMocks(); });

describe('editable file-preview Callout overlay', () => {
  it('recognizes warning/question/tip-/note+ in the editable preview without mutating the editor DOM', () => {
    const body = mountEditablePreview(`
      <blockquote><p>[!warning] 倒计时里程碑</p><p>🔴 今天上午数学错题重做</p><p>🟠 明天复习</p></blockquote>
      <blockquote><p>[!question] 待回（一句话就行）</p><p>三科粗估分还没报。</p></blockquote>
      <blockquote><p>[!tip]- 折叠提示</p><p>藏起来的正文。</p></blockquote>
      <blockquote><p>[!note]+ 展开笔记</p><p>笔记正文。</p></blockquote>
      <blockquote><p>普通引用，没有前缀。</p></blockquote>`);
    const editorHtml = body.innerHTML;
    syncMarkdownPreviews(cfg);
    expect(body.innerHTML).toBe(editorHtml); // ProseMirror document untouched
    expect(body.querySelector('blockquote.mcb-callout')).toBeNull();
    const kinds = overlays().map((o) => o.querySelector('blockquote.mcb-callout')?.getAttribute('data-mcb-callout'));
    expect(kinds).toEqual(['warning', 'question', 'tip', 'note']);
    const [warn, , tip] = overlays();
    expect(warn.querySelector('.mcb-callout-title-text')?.textContent).toBe('倒计时里程碑');
    expect(warn.querySelector('.mcb-callout-icon')).not.toBeNull();
    expect(visibleText(warn)).not.toContain('[!warning]');
    expect(visibleText(warn)).toContain('今天上午数学错题重做');
    expect(tip.querySelector('blockquote')?.getAttribute('data-mcb-collapsed')).toBe('1');
    expect(warn.style.left).toBe('849px'); // 1px bleed covers the original border
    expect(warn.style.width).toBe('602px');
    // Idempotent: a second sync reuses overlays instead of stacking new ones.
    const first = overlays();
    syncMarkdownPreviews(cfg);
    expect(overlays()).toEqual(first);
    // Turning Phycat preview off removes overlays and leaves the editor verbatim (revert).
    syncMarkdownPreviews({ ...cfg, mdPreviewPhycat: false });
    expect(overlays()).toHaveLength(0);
    expect(body.innerHTML).toBe(editorHtml);
  });

  it('hides the overlay while the caret/selection is inside that callout, restores after', () => {
    const body = mountEditablePreview('<blockquote><p>[!warning] 标题</p><p>正文内容在这里。</p></blockquote>');
    syncMarkdownPreviews(cfg);
    const [ov] = overlays();
    expect(ov.style.visibility).not.toBe('hidden');
    const p = body.querySelector('blockquote p:last-child')!;
    const sel = window.getSelection()!;
    sel.setBaseAndExtent(p.firstChild!, 1, p.firstChild!, 1);
    document.dispatchEvent(new Event('selectionchange'));
    expect(ov.style.visibility).toBe('hidden');
    sel.removeAllRanges();
    document.dispatchEvent(new Event('selectionchange'));
    expect(ov.style.visibility).not.toBe('hidden');
  });

  it('paints an opaque backing so the original text cannot show through, copying editor geometry', () => {
    const body = mountEditablePreview('<blockquote><p>[!warning] 倒计时里程碑</p><p>正文一行。</p></blockquote>');
    const outer = body.parentElement!;
    outer.style.backgroundColor = 'rgb(255, 247, 250)'; // preview pane surface
    const bq = body.querySelector('blockquote')!;
    bq.style.letterSpacing = '0.02em';
    const editorHtml = body.innerHTML;
    syncMarkdownPreviews(cfg);
    const [ov] = overlays();
    // Callout tints are ~5-20% alpha hex; the overlay backing itself must be fully opaque,
    // with the clone's tint painted over the pane surface colour.
    expect(ov.style.backgroundColor).toBe('rgb(255, 247, 250)');
    expect(ov.style.background).not.toContain('--phycat-callout');
    expect(ov.style.letterSpacing).toBe('0.32px'); // computed 0.02em at 16px, copied verbatim
    expect(body.innerHTML).toBe(editorHtml);
  });

  it('never expands past the original height when editing below the callout', () => {
    const body = mountEditablePreview(
      '<blockquote><p>[!warning] 倒计时里程碑</p><p>🔴 今天上午数学错题重做</p><p>🟠 明天复习</p></blockquote><p>下方正文，点这里编辑。</p>');
    const editorHtml = body.innerHTML;
    syncMarkdownPreviews(cfg);
    const [ov] = overlays();
    expect(ov.style.height).toBe('142px'); // original 140 + 1px bleed each side, hard cap
    // Clone natural height can exceed the original (title pill, narrow wrap, height:100% feedback);
    // it must never ratchet the overlay downward over following content.
    const clone = ov.firstElementChild as HTMLElement;
    Object.defineProperty(clone, 'scrollHeight', { configurable: true, get: () => 5000 });
    const below = [...body.querySelectorAll('p')].at(-1)!;
    const sel = window.getSelection()!;
    sel.setBaseAndExtent(below.firstChild!, 1, below.firstChild!, 1);
    document.dispatchEvent(new Event('selectionchange'));
    expect(ov.style.height).toBe('142px');
    expect(ov.style.visibility).not.toBe('hidden'); // editing below keeps overlay, geometry unchanged
    expect(ov.style.overflow).toBe('hidden');
    expect(body.innerHTML).toBe(editorHtml);
  });

  it('collapsed clone hugs the title pill (no tinted empty box); expanding refits within the cap', () => {
    const body = mountEditablePreview('<blockquote><p>[!tip]- 要点</p><p>藏起来的正文。</p><p>第二段。</p></blockquote>');
    const editorHtml = body.innerHTML;
    syncMarkdownPreviews(cfg);
    const [ov] = overlays(), clone = ov.firstElementChild as HTMLElement;
    expect(clone.dataset.mcbCollapsed).toBe('1');
    expect(clone.style.height).toBe('auto'); // tint wraps pill row only; rest is opaque pane backing
    expect(ov.style.height).toBe('142px'); // overlay still covers (hides) the full original
    expect(ov.style.backgroundColor).toBe('rgb(255, 255, 255)');
    // Expanded content taller than the cap: clone font scales down so the last line is not cropped.
    Object.defineProperty(clone, 'scrollHeight', { configurable: true, get: () => 160 });
    clone.querySelector<HTMLElement>('.mcb-callout-fold')!.click();
    expect(clone.dataset.mcbCollapsed).toBe('0');
    document.dispatchEvent(new Event('selectionchange')); // reposition refits
    expect(clone.style.height).toBe('100%');
    expect(parseFloat(clone.style.fontSize)).toBeLessThan(16);
    expect(parseFloat(clone.style.fontSize)).toBeGreaterThanOrEqual(14); // imperceptible floor
    expect(ov.style.height).toBe('142px');
    expect(body.innerHTML).toBe(editorHtml);
  });

  it('collapsed backing matches the pane colour, not the white editor card; no clipped watermark', () => {
    const body = mountEditablePreview('<blockquote><p>[!tip]- 要点</p><p>藏起来的正文。</p></blockquote>');
    body.parentElement!.style.backgroundColor = 'rgb(245, 240, 230)'; // beige preview pane
    (body.firstElementChild as HTMLElement).style.backgroundColor = 'rgb(255, 255, 255)'; // white card inside pane
    body.querySelector<HTMLElement>('[contenteditable]')!.style.backgroundColor = 'rgb(255, 255, 255)';
    const editorHtml = body.innerHTML;
    syncMarkdownPreviews(cfg);
    const [ov] = overlays(), clone = ov.firstElementChild as HTMLElement;
    expect(clone.dataset.mcbCollapsed).toBe('1');
    expect(ov.style.backgroundColor).toBe('rgb(245, 240, 230)'); // blank area seamless with pane, no white box
    expect(body.innerHTML).toBe(editorHtml);
    // Watermark ::after is anchored to the clone's bottom-right; collapsed clone is pill-height,
    // so it must be suppressed there (expanded keeps it) instead of showing a clipped half icon.
    const css = readFileSync(resolve(process.cwd(), 'src/runtime/style.css'), 'utf8');
    expect(css).toMatch(/\.mcb-co-overlay \.mcb-callout\.mcb-callout\[data-mcb-collapsed="1"\]::after \{ content: none !important; \}/);
  });

  it('[PBT] any kind x fold x dark: collapsed clone auto-height, expanded fits cap', () => {
    const kinds = ['note', 'tip', 'warning', 'question'];
    forAll(arb.record({ kind: arb.constantFrom(...kinds), fold: arb.constantFrom('-', '+'), dark: arb.bool(), paras: arb.int(1, 8) }),
      ({ kind, fold, dark, paras }) => {
        document.body.innerHTML = '';
        mdPreviewPlugin.dispose?.();
        document.documentElement.className = `mcb-phycat mcb-phycat-callout${dark ? ' mcb-dark' : ''}`;
        const body = mountEditablePreview(
          `<blockquote><p>[!${kind}]${fold} 标题</p>${'<p>正文一段。</p>'.repeat(paras)}</blockquote>`);
        const editorHtml = body.innerHTML;
        syncMarkdownPreviews(cfg);
        const [ov] = overlays(), clone = ov.firstElementChild as HTMLElement;
        if (fold === '-') expect(clone.style.height).toBe('auto');
        else {
          Object.defineProperty(clone, 'scrollHeight', { configurable: true, get: () => 142 + paras * 10 });
          document.dispatchEvent(new Event('selectionchange'));
          expect(clone.style.height).toBe('100%');
          const fs = parseFloat(clone.style.fontSize || '16');
          expect(fs).toBeLessThanOrEqual(16);
          expect(fs).toBeGreaterThanOrEqual(14);
        }
        expect(parseFloat(ov.style.height)).toBeLessThanOrEqual(142);
        expect(body.innerHTML).toBe(editorHtml);
      });
  });

  it('[PBT] any kind x body length x dark: overlay height never exceeds original + 2px', () => {
    const kinds = ['note', 'tip', 'warning', 'danger', 'question', 'failure'];
    forAll(arb.record({ kind: arb.constantFrom(...kinds), dark: arb.bool(), paras: arb.int(1, 12) }),
      ({ kind, dark, paras }) => {
        document.body.innerHTML = '';
        mdPreviewPlugin.dispose?.();
        document.documentElement.className = `mcb-phycat mcb-phycat-callout${dark ? ' mcb-dark' : ''}`;
        const body = mountEditablePreview(
          `<blockquote><p>[!${kind}] 标题</p>${'<p>正文一段，足够长以触发换行与克隆自然高度增长。</p>'.repeat(paras)}</blockquote>`);
        const editorHtml = body.innerHTML;
        syncMarkdownPreviews(cfg);
        const [ov] = overlays();
        Object.defineProperty(ov.firstElementChild as HTMLElement, 'scrollHeight',
          { configurable: true, get: () => 400 + paras * 300 });
        document.dispatchEvent(new Event('selectionchange'));
        expect(parseFloat(ov.style.height)).toBeLessThanOrEqual(142);
        expect(body.innerHTML).toBe(editorHtml);
      });
  });

  it('[PBT] any kind x light/dark: overlay backing alpha is 1 even over translucent ancestors', () => {
    const kinds = ['note', 'tip', 'warning', 'danger', 'question', 'failure'];
    forAll(arb.record({ kind: arb.constantFrom(...kinds), dark: arb.bool(), tinted: arb.bool() }), ({ kind, dark, tinted }) => {
      document.body.innerHTML = '';
      mdPreviewPlugin.dispose?.();
      document.documentElement.className = `mcb-phycat mcb-phycat-callout${dark ? ' mcb-dark' : ''}`;
      const body = mountEditablePreview(`<blockquote><p>[!${kind}] 标题</p><p>正文。</p></blockquote>`);
      const pane = dark ? 'rgb(30, 32, 38)' : 'rgb(245, 240, 230)';
      body.parentElement!.style.backgroundColor = tinted ? 'rgba(200, 30, 40, 0.35)' : pane;
      (body.firstElementChild as HTMLElement).style.backgroundColor = dark ? 'rgb(0, 0, 0)' : 'rgb(255, 255, 255)';
      syncMarkdownPreviews(cfg);
      const [ov] = overlays();
      const m = ov.style.backgroundColor.match(/rgba?\(([^)]+)\)/);
      expect(m, `backing for ${kind}`).toBeTruthy();
      const alpha = m![1].split(',').map((s) => s.trim())[3];
      expect(alpha === undefined ? 1 : Number(alpha)).toBe(1);
      if (!tinted) expect(ov.style.backgroundColor).toBe(pane); // pane colour wins over inner card, both modes
    });
  });

  it('[PBT] any kind x fold marker x title presence: overlay kind correct, prefix hidden, editor verbatim', () => {
    const kinds = ['note', 'abstract', 'info', 'todo', 'tip', 'success', 'question', 'warning', 'important', 'caution', 'danger', 'bug', 'example', 'quote', 'failure', 'summary', 'error', 'wat'];
    forAll(
      arb.record({ kind: arb.constantFrom(...kinds), fold: arb.constantFrom('', '-', '+'), titled: arb.bool(), upper: arb.bool() }),
      ({ kind, fold, titled, upper }) => {
        document.body.innerHTML = '';
        mdPreviewPlugin.dispose?.();
        const raw = upper ? kind.toUpperCase() : kind;
        const body = mountEditablePreview(
          `<blockquote><p>[!${raw}]${fold}${titled ? ' 自定义标题' : ''}</p><p>正文一段，含 ==高亮==。</p></blockquote>`);
        const editorHtml = body.innerHTML;
        syncMarkdownPreviews(cfg);
        const [ov] = overlays();
        expect(ov, `overlay for ${raw}`).toBeTruthy();
        const clone = ov.querySelector('blockquote.mcb-callout')!;
        const canonical = { summary: 'abstract', error: 'danger', wat: 'note' }[kind] ?? kind;
        expect(clone.getAttribute('data-mcb-callout')).toBe(canonical);
        expect(clone.getAttribute('data-mcb-collapsed')).toBe(fold === '-' ? '1' : '0');
        expect(visibleText(ov)).not.toContain(`[!${raw}]`);
        expect(ov.querySelector('.mcb-callout-title-text')?.textContent)
          .toBe(titled ? '自定义标题' : raw[0].toUpperCase() + raw.slice(1));
        expect(body.innerHTML).toBe(editorHtml);
        syncMarkdownPreviews({ ...cfg, mdPreview: false });
        expect(overlays()).toHaveLength(0);
        expect(body.innerHTML).toBe(editorHtml);
      },
    );
  });

  it('renders literal "- " body lines as a bulleted list below the pill (multi-p, p+br, text-newline)', () => {
    const body = mountEditablePreview(`
      <blockquote><p>[!tip]- 要点</p><p>- 可见：栈指针</p><p>- 判据：汇编可读写</p><p>普通段落收尾。</p></blockquote>
      <blockquote><p>[!note] 标题<br>- 甲项<br>* 乙项<br>+ 丙项<br>段落一行<br>段落二行</p></blockquote>
      <blockquote>[!warning] 标题\n- 第一项\n- 第二项\n收尾段落</blockquote>`);
    const editorHtml = body.innerHTML;
    syncMarkdownPreviews(cfg);
    const ovs = overlays();
    expect(ovs).toHaveLength(3);
    for (const ov of ovs) {
      const clone = ov.querySelector('blockquote.mcb-callout')!;
      // Body starts on its own block line under the pill, never inline beside it.
      const firstBody = [...clone.children].find((c) => !c.classList.contains('mcb-callout-title')
        && c.getAttribute('data-mcb-callout-src') !== '1')!;
      expect(['UL', 'P']).toContain(firstBody.tagName);
      expect(visibleText(ov)).not.toMatch(/(^|\n)\s*[-*+]\s/);
      expect(visibleText(ov)).not.toContain('- ');
      expect(parseFloat(ov.style.height)).toBeLessThanOrEqual(142);
    }
    expect(ovs[0].querySelectorAll('ul > li')).toHaveLength(2);
    expect([...ovs[0].querySelectorAll('li')].map((li) => li.textContent)).toEqual(['可见：栈指针', '判据：汇编可读写']);
    expect(ovs[0].querySelector('p')?.textContent).toBe('普通段落收尾。');
    expect([...ovs[1].querySelectorAll('li')].map((li) => li.textContent)).toEqual(['甲项', '乙项', '丙项']);
    expect(ovs[1].querySelectorAll('ul')).toHaveLength(1); // consecutive items merge into one list
    const tail = ovs[1].querySelector('p')!;
    expect(tail.innerHTML).toContain('段落一行<br>段落二行'); // paragraph line breaks preserved
    expect([...ovs[2].querySelectorAll('li')].map((li) => li.textContent)).toEqual(['第一项', '第二项']);
    expect(body.innerHTML).toBe(editorHtml); // editor untouched
    // Marker styling contract: overlay lists get the Phycat marker colour + hanging indent.
    const css = readFileSync(resolve(process.cwd(), 'src/runtime/style.css'), 'utf8');
    expect(css).toMatch(/\.mcb-co-overlay ul \{[^}]*padding-left/);
    expect(css).toMatch(/\.mcb-co-overlay li::marker \{ color: var\(--phycat-primary\)/);
  });

  it('[PBT] any mix of list/paragraph lines: markers become li, text preserved, editor verbatim', () => {
    forAll(arb.array(arb.record({ list: arb.bool(), mark: arb.constantFrom('-', '*', '+') }), { minLength: 1, maxLength: 8 }), (lines) => {
      document.body.innerHTML = '';
      mdPreviewPlugin.dispose?.();
      document.documentElement.className = 'mcb-phycat mcb-phycat-callout';
      const inner = lines.map((l, i) => `<p>${l.list ? `${l.mark} ` : ''}第${i}行内容</p>`).join('');
      const body = mountEditablePreview(`<blockquote><p>[!note]+ 标题</p>${inner}</blockquote>`);
      const editorHtml = body.innerHTML;
      syncMarkdownPreviews(cfg);
      const [ov] = overlays();
      const items = [...ov.querySelectorAll('li')];
      expect(items.map((li) => li.textContent))
        .toEqual(lines.flatMap((l, i) => (l.list ? [`第${i}行内容`] : [])));
      for (let i = 0; i < lines.length; i++) expect(visibleText(ov)).toContain(`第${i}行内容`);
      expect(visibleText(ov)).not.toMatch(/[-*+] 第/);
      expect(parseFloat(ov.style.height)).toBeLessThanOrEqual(142);
      expect(body.innerHTML).toBe(editorHtml);
    });
  });
});
