import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { CODE_BLOCK_DEFAULTS } from '../src/config/defaults';
import { CodeBlock } from '../src/features/code-block/block';

function mount(markup: string) {
  document.body.innerHTML = `<article data-message-item>${markup}</article>`;
  const pre = document.querySelector('pre')!;
  const block = new CodeBlock(pre, CODE_BLOCK_DEFAULTS);
  block.update(CODE_BLOCK_DEFAULTS);
  return { pre, block };
}

afterEach(() => document.body.replaceChildren());

it('uses one bar and keeps both native actions intact across updates and disposal', () => {
  const { pre, block } = mount(`
    <div><header><div><button aria-label="复制代码"></button><button title="下载"></button></div></header>
    <div><pre><code>a\n\nb</code></pre></div></div>`);
  const header = document.querySelector('header')!;
  const download = header.querySelector<HTMLButtonElement>('[title="下载"]')!;
  const click = vi.fn();
  download.addEventListener('click', click);
  block.update(CODE_BLOCK_DEFAULTS);
  expect(header.querySelectorAll('.mcb-code-bar')).toHaveLength(1);
  expect(document.querySelector('.mcb-code-copy')).toBeNull();
  expect(pre.previousElementSibling).toBeNull();
  expect(pre.textContent).toBe('a\n\nb');
  header.querySelector<HTMLButtonElement>('.mcb-code-fold')!.click();
  expect(pre.dataset.mcbFolded).toBe('true');
  download.click();
  expect(click).toHaveBeenCalledOnce();
  block.dispose();
  expect(header.hasAttribute('data-mcb-code-toolbar')).toBe(false);
  expect(header.querySelectorAll('button')).toHaveLength(2);
  expect(download.isConnected).toBe(true);
});

it('switches between standalone and icon-only native bars without duplication', () => {
  const { pre, block } = mount('<div><pre>hello</pre></div>');
  const bar = pre.previousElementSibling!;
  expect(bar.querySelector('.mcb-code-copy')).not.toBeNull();
  const actions = document.createElement('div');
  actions.innerHTML = '<button><svg></svg></button><button><svg></svg></button>';
  bar.before(actions);
  block.update(CODE_BLOCK_DEFAULTS);
  expect(bar.parentElement).toBe(actions);
  expect(bar.querySelector('.mcb-code-copy')).toBeNull();
  actions.remove();
  block.update(CODE_BLOCK_DEFAULTS);
  expect(pre.previousElementSibling).toBe(bar);
  expect(bar.querySelectorAll('.mcb-code-copy')).toHaveLength(1);
  block.dispose();
});

it('leaves unrelated message controls alone', () => {
  const { pre, block } = mount(`
    <div><button title="复制"><svg></svg></button><button title="回复"><svg></svg></button></div>
    <pre>hello</pre>`);
  expect(document.querySelector('[data-mcb-code-toolbar]')).toBeNull();
  expect(pre.previousElementSibling?.querySelector('.mcb-code-copy')).not.toBeNull();
  block.dispose();
});

it('merges deeply wrapped .hatch-md-code json header, keeps JSON label, and strips wrapper chrome', () => {
  const { pre, block } = mount(`
    <div class="ur-sm mb-6 flex">
      <div class="hatch-md-code">
        <div class="hatch-code-head">
          <span>json</span>
          <div>
            <button aria-label="复制代码"><svg></svg></button>
            <button aria-label="导出 JSON"><svg></svg></button>
          </div>
        </div>
        <div class="body-wrap"><div class="scroll"><div class="inner"><pre><code>{"ok":true}</code></pre></div></div></div>
      </div>
    </div>`);
  const head = document.querySelector('.hatch-code-head')!;
  expect(head.getAttribute('data-mcb-code-toolbar')).toBe('1');
  expect(head.querySelector('.mcb-code-bar .mcb-code-language')?.textContent).toBe('JSON');
  expect(head.querySelector('.mcb-code-copy')).toBeNull();
  expect(pre.getAttribute('data-mcb-code')).toBe('native');
  const css = readFileSync(resolve(process.cwd(), 'src/features/code-block/style.css'), 'utf8');
  expect(css).toContain('.hatch-md-code:has(pre[data-mcb-code])');
  expect(css).toContain('[data-mcb-code-toolbar] :is(span,div,p,code,label):not(');
  block.dispose();
});
