import { CALLOUT_META, PHYCAT_THEMES } from '../config/presets';
import { resolveCalloutType } from '../core/utils';
import type { MuseConfig } from '../types/config';

const CALLOUT_HEAD_RE = /^\s*\[!([a-zA-Z0-9_-]+)\]([+-])?(?:[ \t]+([^\n]*))?/;
const MARK_SKIP_SEL = 'pre,code,kbd,samp,.katex,.MathJax,mjx-container,svg,textarea,input,select,option,button,script,style,mark,#mcb-root,#mcb-native-embed,[data-mcb-callout-src="1"],[data-mcb-mark-delim="1"]';

export function findHighlightSpans(text: string): { start: number; end: number; content: string }[] {
  const spans: { start: number; end: number; content: string }[] = [];
  let i = 0;
  while (i < text.length - 4) {
    const open = text.indexOf('==', i);
    if (open < 0) break;
    if ((open > 0 && text[open - 1] === '=') || text[open + 2] === '=' || !text[open + 2] || /\s/.test(text[open + 2])) {
      i = open + 1; while (text[i] === '=') i++; continue;
    }
    let search = open + 3, found = -1;
    while (search < text.length - 1) {
      const close = text.indexOf('==', search);
      if (close < 0 || text.slice(open + 2, close).includes('\n')) break;
      if (text[close - 1] !== '=' && !/\s/.test(text[close - 1]) && text[close + 2] !== '=') { found = close; break; }
      search = close + 1; while (text[search] === '=') search++;
    }
    if (found > open + 2) { spans.push({ start: open, end: found + 2, content: text.slice(open + 2, found) }); i = found + 2; }
    else i = open + 2;
  }
  return spans;
}

export function applyPhycatThemeVars(cfg: MuseConfig, doc: HTMLElement = document.documentElement): void {
  const on = !!cfg.phycat;
  doc.classList.toggle('mcb-phycat', on);
  doc.classList.toggle('mcb-phycat-callout', on && !!cfg.phycatCallout);
  doc.classList.toggle('mcb-phycat-mark-on', on && !!cfg.phycatMark);
  doc.classList.toggle('mcb-phycat-heading', on && !!cfg.phycatHeading);
  doc.classList.toggle('mcb-phycat-wm', on && !!cfg.phycatWatermark);
  const theme = PHYCAT_THEMES.find((t) => t.id === cfg.phycatTheme) || PHYCAT_THEMES[0];
  const pal = doc.classList.contains('mcb-dark') ? theme.dark : theme.light;
  doc.style.setProperty('--phycat-primary', pal.primary);
  doc.style.setProperty('--phycat-secondary', pal.secondary);
  doc.style.setProperty('--phycat-bold', pal.bold);
  doc.style.setProperty('--phycat-grad', pal.grad);
  doc.style.setProperty('--phycat-hl', pal.primary);
}

const wrapText = (parent: Node, node: ChildNode, attr: 'mcbCalloutSrc' | 'mcbMarkDelim', wrapFlag = false) => {
  const s = document.createElement('span');
  s.dataset[attr] = '1';
  if (wrapFlag) s.dataset.mcbCalloutWrap = '1';
  parent.insertBefore(s, node);
  s.appendChild(node);
};

export function revertCallouts(root: ParentNode = document): void {
  for (const bq of root.querySelectorAll<HTMLElement>('blockquote.mcb-callout')) {
    bq.classList.remove('mcb-callout');
    for (const a of ['data-mcb-callout', 'data-mcb-collapsed']) bq.removeAttribute(a);
    for (const v of ['--co-l', '--co-d', '--co-wm']) bq.style.removeProperty(v);
    bq.querySelector(':scope > .mcb-callout-title')?.remove();
    for (const el of bq.querySelectorAll<HTMLElement>('[data-mcb-callout-src="1"]')) {
      if (el.tagName === 'SPAN' && el.dataset.mcbCalloutWrap === '1') el.replaceWith(...el.childNodes);
      else el.removeAttribute('data-mcb-callout-src');
    }
    bq.normalize();
  }
}

function enhanceCalloutBlock(bq: HTMLElement): void {
  if (bq.classList.contains('mcb-callout') || bq.closest('#mcb-root, #mcb-native-embed')) return;
  const firstEl = bq.firstElementChild as HTMLElement | null;
  if (!firstEl || !/^(P|DIV)$/.test(firstEl.tagName)) return;
  let firstText: Text | null = null;
  for (const n of firstEl.childNodes) {
    if (n.nodeType === 3 && n.nodeValue?.trim()) { firstText = n as Text; break; }
    if (n.nodeType === 1) break;
  }
  if (!firstText) return;
  const raw = firstText.nodeValue || '', m = raw.match(CALLOUT_HEAD_RE);
  if (!m) return;

  const [, rawType, foldFlag = ''] = m;
  const canonical = resolveCalloutType(rawType), meta = CALLOUT_META[canonical] || CALLOUT_META.note;
  const titleFrag = document.createDocumentFragment(), nl = raw.indexOf('\n');
  if (nl !== -1) {
    const t = raw.slice(0, nl).replace(CALLOUT_HEAD_RE, (_, _t, _f, ttl) => ttl || '').trim();
    if (t) titleFrag.appendChild(document.createTextNode(t));
    firstText.splitText(nl + 1);
    wrapText(firstEl, firstText, 'mcbCalloutSrc', true);
  } else {
    const beforeBr: ChildNode[] = [];
    let br: HTMLElement | null = null;
    for (const c of [...firstEl.childNodes]) { if (c.nodeType === 1 && (c as Element).tagName === 'BR') { br = c as HTMLElement; break; } beforeBr.push(c); }
    for (const c of beforeBr) {
      if (c === firstText) { const cl = (c.nodeValue || '').replace(/^\s*\[![a-zA-Z0-9_-]+\][+-]?[ \t]*/, ''); if (cl) titleFrag.appendChild(document.createTextNode(cl)); }
      else titleFrag.appendChild(c.cloneNode(true));
    }
    if (br) {
      for (const c of beforeBr) { if (c.nodeType === 3) wrapText(firstEl, c, 'mcbCalloutSrc', true); else if (c.nodeType === 1) (c as HTMLElement).dataset.mcbCalloutSrc = '1'; }
      br.dataset.mcbCalloutSrc = '1';
    } else firstEl.dataset.mcbCalloutSrc = '1';
  }
  if (!titleFrag.textContent?.trim()) titleFrag.appendChild(document.createTextNode(CALLOUT_META[rawType.toLowerCase()] ? meta.label : rawType[0].toUpperCase() + rawType.slice(1)));

  const bar = document.createElement('div');
  bar.className = 'mcb-callout-title'; bar.setAttribute('role', 'button'); bar.tabIndex = 0; bar.title = '点击折叠 / 展开';
  bar.innerHTML = `<span class="mcb-callout-icon" aria-hidden="true">${meta.icon}</span><span class="mcb-callout-title-text"></span><span class="mcb-callout-fold" aria-hidden="true">▾</span>`;
  bar.querySelector('.mcb-callout-title-text')!.appendChild(titleFrag);
  const toggle = () => { const col = bq.dataset.mcbCollapsed === '1'; bq.dataset.mcbCollapsed = col ? '0' : '1'; bar.setAttribute('aria-expanded', String(col)); };
  bar.addEventListener('click', (e) => { if (!(e.target as Element)?.closest('a, button')) toggle(); });
  bar.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });

  bq.classList.add('mcb-callout');
  bq.dataset.mcbCallout = canonical;
  bq.dataset.mcbCollapsed = foldFlag === '-' ? '1' : '0';
  bq.style.setProperty('--co-l', meta.light);
  bq.style.setProperty('--co-d', meta.dark);
  bq.style.setProperty('--co-wm', JSON.stringify(meta.wm));
  bar.setAttribute('aria-expanded', String(foldFlag !== '-'));
  bq.prepend(bar);
}

export function revertHighlights(root: ParentNode = document): void {
  for (const m of root.querySelectorAll<HTMLElement>('mark.mcb-phycat-mark[data-mcb-gen="1"]')) {
    const p = m.parentNode; if (!p) continue;
    m.replaceWith(document.createTextNode(`==${m.textContent ?? ''}==`)); p.normalize();
  }
  for (const d of root.querySelectorAll<HTMLElement>('[data-mcb-mark-delim="1"]')) {
    const p = d.parentNode; if (!p) continue;
    d.replaceWith(document.createTextNode(d.textContent ?? '')); p.normalize();
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-mcb-mark-inline="1"]')) { el.classList.remove('mcb-phycat-mark'); el.removeAttribute('data-mcb-mark-inline'); }
}

function enhanceHighlightsInMessage(msg: Element): void {
  if (msg.closest('#mcb-root, #mcb-native-embed')) return;
  for (const el of msg.querySelectorAll<HTMLElement>('strong, em, b, i')) {
    if (el.dataset.mcbMarkInline === '1' || el.closest(MARK_SKIP_SEL)) continue;
    const prev = el.previousSibling, next = el.nextSibling;
    if (prev?.nodeType === 3 && next?.nodeType === 3 && /(?:^|[^=])==$/.test(prev.nodeValue || '') && /^==(?:$|[^=])/.test(next.nodeValue || '')) {
      wrapText(prev.parentNode!, (prev as Text).splitText((prev.nodeValue || '').length - 2), 'mcbMarkDelim');
      (next as Text).splitText(2);
      wrapText(next.parentNode!, next, 'mcbMarkDelim');
      el.classList.add('mcb-phycat-mark'); el.dataset.mcbMarkInline = '1';
    }
  }
  const nodes: Text[] = [];
  const walk = (n: Node) => {
    for (let c = n.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) { if (c.nodeValue?.includes('==')) nodes.push(c as Text); }
      else if (c.nodeType === 1 && !(c as Element).matches(MARK_SKIP_SEL)) walk(c);
    }
  };
  walk(msg);
  for (const node of nodes) {
    const text = node.nodeValue || '', spans = findHighlightSpans(text);
    if (!spans.length) continue;
    const frag = document.createDocumentFragment();
    let last = 0;
    for (const sp of spans) {
      if (sp.start > last) frag.appendChild(document.createTextNode(text.slice(last, sp.start)));
      const mark = document.createElement('mark'); mark.className = 'mcb-phycat-mark'; mark.dataset.mcbGen = '1'; mark.textContent = sp.content;
      frag.appendChild(mark); last = sp.end;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    node.parentNode?.replaceChild(frag, node);
  }
}

export function enhancePhycat(cfg: MuseConfig, rows?: Iterable<Element>): void {
  const msgs = rows ? [...rows] : [...document.querySelectorAll('#hatch-chat-scroll [data-message-item]')];
  if (!cfg.phycat || !cfg.phycatCallout) revertCallouts();
  else for (const msg of msgs) for (const bq of msg.querySelectorAll<HTMLElement>('blockquote')) enhanceCalloutBlock(bq);
  if (!cfg.phycat || !cfg.phycatMark) revertHighlights();
  else for (const msg of msgs) enhanceHighlightsInMessage(msg);
}
