const LANGUAGES: Record<string, string> = Object.fromEntries(
  'js/javascript:JavaScript,ts/typescript:TypeScript,jsx:JSX,tsx:TSX,py/python:Python,sh/shell:Shell,bash:Bash,zsh:Zsh,cpp:C++,csharp/cs:C#,java:Java,go:Go,rust/rs:Rust,html:HTML,css:CSS,json:JSON,yaml/yml:YAML,sql:SQL,md/markdown:Markdown,text/txt/plaintext:纯文本'
    .split(',').flatMap((e) => { const [ks, v] = e.split(':'); return ks.split('/').map((k) => [k, v]); }),
);

const formatLang = (token: string): string => {
  const name = token.trim().split(/\s/)[0].slice(0, 32);
  const key = name.toLowerCase();
  return Object.hasOwn(LANGUAGES, key) ? LANGUAGES[key] : name;
};

export function languageLabel(pre: HTMLElement, toolbar?: HTMLElement | null): string {
  const nodes: (Element | null)[] = [pre.querySelector('code'), pre];
  for (let p = pre.parentElement, d = 0; p && d < 4 && !p.matches('[data-message-item],[data-message-role],[role="log"],[data-mcb-md],.ur-sm,.prose'); p = p.parentElement, d++) {
    nodes.push(p);
  }
  for (const el of nodes) {
    if (!el) continue;
    const token = (el instanceof HTMLElement ? el.dataset.language || el.dataset.lang : '') ||
      el.getAttribute('language') || el.className.match(/(?:^|\s)(?:language|lang)-([^\s]+)/i)?.[1];
    if (token) return formatLang(token);
  }
  if (toolbar) {
    for (const el of toolbar.querySelectorAll<HTMLElement>('span,div,p,code,label')) {
      if (el.closest('.mcb-code-bar,button,[role="button"],a[download]') || el.querySelector('button,[role="button"],a[download]')) continue;
      const t = el.textContent?.trim() || '';
      if (/^[a-z0-9_+#.-]{1,24}$/i.test(t)) return formatLang(t);
    }
  }
  return '纯文本';
}

/** 保留缩进和末尾换行。逐行渲染器可能用 br 或相邻的行容器代替换行符。 */
export function readSource(source: HTMLElement): string {
  const text = source.textContent ?? '';
  if (!source.childElementCount) return text;
  const kids = [...source.children];
  if (kids.length > 1 && kids.every((el) => el.matches('.line, [data-line], div'))) {
    // 逐行容器直接按行读取，避免容器间空白换行与空行内的 <br> 重复计数；
    // 行内 <br> 是真换行（a<br>b 两行），尾随 <br> 只是空行标记，不再多算一行。
    return kids.map((line) => {
      if (!line.querySelector('br')) return (line.textContent ?? '').replace(/\r?\n/g, '');
      let out = '';
      const walker = document.createTreeWalker(line, 5);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.nodeType === 3) out += (node.nodeValue ?? '').replace(/\r?\n/g, '');
        else if (node.nodeName === 'BR') out += '\n';
      }
      return out.replace(/\n$/, '');
    }).join('\n');
  }
  if (!source.querySelector('br')) return text;
  const walker = document.createTreeWalker(source, 5); // SHOW_ELEMENT | SHOW_TEXT，兼容油猴沙箱
  let result = '';
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === 3) result += node.nodeValue;
    else if (node.nodeName === 'BR') result += '\n';
  }
  return result;
}

export function lineCount(text: string): number {
  if (!text) return 0;
  const normalized = text.replace(/\r\n?/g, '\n');
  let count = normalized.endsWith('\n') ? 0 : 1;
  for (let i = 0; i < normalized.length; i++) if (normalized[i] === '\n') count++;
  return count;
}

/** 用原始字符的排版位置给软换行留空，不拆分或改写 React 管理的高亮节点。 */
export function numberGutter(source: HTMLElement, count: number, wrap: boolean): string {
  const labels = Array.from({ length: count }, (_, i) => String(i + 1));
  if (!wrap || count < 2 || !source.clientHeight) return labels.join('\n');
  const height = parseFloat(getComputedStyle(source).lineHeight);
  if (!height || source.clientHeight <= height * count + 1) return labels.join('\n');

  const range = document.createRange();
  if (typeof range.getClientRects !== 'function') return labels.join('\n');
  const top = source.getBoundingClientRect().top + (parseFloat(getComputedStyle(source).paddingTop) || 0) - source.scrollTop;
  let last = -1;
  const mark = (i: number, rect?: DOMRect) => {
    const row = rect ? Math.round((rect.top - top) / height) : last + 1;
    if (row > last + 1) labels[i] = '\n'.repeat(row - last - 1) + labels[i];
    last = row;
  };
  if (source.children.length === count && [...source.children].every((el) => el.matches('.line, [data-line], div'))) {
    for (let i = 0; i < count; i++) mark(i, source.children[i].getClientRects()[0]);
    return labels.join('\n');
  }
  const walker = document.createTreeWalker(source, 5);
  let line = 0, atStart = true;
  for (let node = walker.nextNode(); node && line < count; node = walker.nextNode()) {
    if (node.nodeName === 'BR') { line++; atStart = true; continue; }
    if (node.nodeType !== 3) continue;
    const text = node.nodeValue || '';
    for (let start = 0; start < text.length && line < count;) {
      if (atStart) { range.setStart(node, start); range.setEnd(node, start + 1); mark(line, range.getClientRects()[0]); atStart = false; }
      const nl = text.indexOf('\n', start);
      if (nl < 0) break;
      line++; start = nl + 1; atStart = true;
    }
  }
  return labels.join('\n');
}
