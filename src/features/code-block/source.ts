const LANGUAGES: Record<string, string> = {
  js: 'JavaScript', javascript: 'JavaScript', ts: 'TypeScript', typescript: 'TypeScript',
  jsx: 'JSX', tsx: 'TSX', py: 'Python', python: 'Python', sh: 'Shell', shell: 'Shell',
  bash: 'Bash', zsh: 'Zsh', cpp: 'C++', csharp: 'C#', cs: 'C#', java: 'Java',
  go: 'Go', rust: 'Rust', rs: 'Rust', html: 'HTML', css: 'CSS', json: 'JSON',
  yaml: 'YAML', yml: 'YAML', sql: 'SQL', md: 'Markdown', markdown: 'Markdown',
  text: '纯文本', txt: '纯文本', plaintext: '纯文本',
};

export function languageLabel(pre: HTMLElement): string {
  const code = pre.querySelector('code');
  for (const el of [code, pre, pre.parentElement]) {
    if (!el) continue;
    const token = el.dataset.language || el.dataset.lang || el.getAttribute('language') ||
      el.className.match(/(?:^|\s)(?:language|lang)-([^\s]+)/i)?.[1];
    if (!token) continue;
    const name = token.trim().split(/\s/)[0].slice(0, 32);
    const key = name.toLowerCase();
    return Object.hasOwn(LANGUAGES, key) ? LANGUAGES[key] : name;
  }
  return '纯文本';
}

/** 保留缩进和末尾换行。逐行渲染器可能用 br 或相邻的行容器代替换行符。 */
export function readSource(source: HTMLElement): string {
  const text = source.textContent ?? '';
  if (!source.childElementCount) return text;
  const kids = [...source.children];
  if (kids.length > 1 && kids.every((el) => el.matches('.line, [data-line], div'))) {
    // 逐行容器直接按行读取，避免容器间空白换行与空行内的 <br> 重复计数。
    return kids.map((line) => (line.textContent ?? '').replace(/\r?\n/g, '')).join('\n');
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
  const walker = document.createTreeWalker(source, 5);
  const top = source.getBoundingClientRect().top + (parseFloat(getComputedStyle(source).paddingTop) || 0) - source.scrollTop;
  // Shiki 等渲染器也可能直接以行容器分行，不含换行文本。
  if (source.children.length === count && [...source.children].every((el) => el.matches('.line, [data-line], div'))) {
    let last = -1;
    for (let i = 0; i < count; i++) {
      const rect = source.children[i].getClientRects()[0];
      const row = rect ? Math.round((rect.top - top) / height) : last + 1;
      if (row > last + 1) labels[i] = '\n'.repeat(row - last - 1) + labels[i];
      last = row;
    }
    return labels.join('\n');
  }
  let line = 0;
  let previousRow = -1;
  let atStart = true;
  for (let node = walker.nextNode(); node && line < count; node = walker.nextNode()) {
    if (node.nodeName === 'BR') {
      line++;
      atStart = true;
      continue;
    }
    if (node.nodeType !== 3) continue;
    const text = node.nodeValue || '';
    let start = 0;
    while (start < text.length && line < count) {
      if (atStart) {
        range.setStart(node, start);
        range.setEnd(node, start + 1);
        const rect = range.getClientRects()[0];
        const row = rect ? Math.round((rect.top - top) / height) : previousRow + 1;
        if (row > previousRow + 1) labels[line] = '\n'.repeat(row - previousRow - 1) + labels[line];
        previousRow = row;
        atStart = false;
      }
      const newline = text.indexOf('\n', start);
      if (newline < 0) break;
      line++;
      start = newline + 1;
      atStart = true;
    }
  }
  return labels.join('\n');
}
