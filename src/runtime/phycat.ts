import { OWN, setVars } from '../core/dom';
import { CALLOUT_META, getPhycatTheme } from '../config/presets';
import { resolveCalloutType } from '../core/utils';
import type { MuseConfig } from '../types/config';

const CALLOUT_HEAD_RE = /^\s*\[!([a-zA-Z0-9_-]+)\]([+-])?(?:[ \t]+([^\n]*))?/;
const MARK_SKIP_SEL = `pre,code,kbd,samp,.katex,.MathJax,mjx-container,svg,textarea,input,select,option,button,script,style,mark,[contenteditable="true"],${OWN},[data-mcb-callout-src="1"],[data-mcb-mark-delim="1"]`;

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
  for (const [s, v] of [['', 1], ['-callout', cfg.phycatCallout], ['-mark-on', cfg.phycatMark], ['-heading', cfg.phycatHeading], ['-wm', cfg.phycatWatermark]] as const) {
    doc.classList.toggle(`mcb-phycat${s}`, on && !!v);
  }
  const theme = getPhycatTheme(cfg.phycatTheme);
  const pal = doc.classList.contains('mcb-dark') ? theme.dark : theme.light;
  setVars(doc, { ...pal, hl: pal.primary }, '--phycat-');
}

const wrapText = (node: ChildNode, attr: 'mcbCalloutSrc' | 'mcbMarkDelim', wrapFlag = false) => {
  const s = document.createElement('span');
  s.dataset[attr] = '1';
  if (wrapFlag) s.dataset.mcbCalloutWrap = '1';
  node.parentNode?.insertBefore(s, node);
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

const BLOCK_TAGS = /^(?:P|DIV|UL|OL|PRE|BLOCKQUOTE|TABLE|HR|H\d)$/;

function enhanceCalloutBlock(bq: HTMLElement): void {
  if (bq.classList.contains('mcb-callout') || bq.closest(`${OWN},[contenteditable="true"]`)) return;
  let host: HTMLElement = bq;
  for (let d = 0; d < 4; d++) {
    const first = [...host.childNodes].find((n) => (n.nodeType === 3 && n.nodeValue?.trim()) || n.nodeType === 1);
    if (first?.nodeType === 1 && /^(P|DIV)$/.test((first as Element).tagName)) host = first as HTMLElement; else break;
  }
  const runNodes: ChildNode[] = [], segs: Text[] = [];
  let br: HTMLElement | null = null, nlNode: Text | null = null, nl = -1, hitBlock = false, lineText = '';
  const walk = (node: ChildNode, top: boolean): boolean => {
    if (node.nodeType === 3) {
      if (top) runNodes.push(node);
      const val = node.nodeValue || '', idx = val.indexOf('\n');
      if (idx !== -1) { nlNode = node as Text; nl = idx; lineText += val.slice(0, idx); segs.push(nlNode); return true; }
      lineText += val; segs.push(node as Text); return false;
    }
    if (node.nodeType !== 1) return false;
    const el = node as Element;
    if (el.tagName === 'BR') { br = el as HTMLElement; return true; }
    if (BLOCK_TAGS.test(el.tagName)) { hitBlock = true; return true; }
    if (top) runNodes.push(node);
    for (const ch of el.childNodes) if (walk(ch, false)) return true;
    return false;
  };
  for (const c of [...host.childNodes]) if (walk(c, true)) break;
  const m = lineText.match(CALLOUT_HEAD_RE);
  if (!m) return;

  const [, rawType, foldFlag = '', rawTitle = ''] = m;
  const canonical = resolveCalloutType(rawType), meta = CALLOUT_META[canonical] || CALLOUT_META.note;
  const title = rawTitle.trim() || (CALLOUT_META[rawType.toLowerCase()] ? meta.label : rawType[0].toUpperCase() + rawType.slice(1));
  const hideNode = (n: ChildNode) => n.nodeType === 3 ? wrapText(n, 'mcbCalloutSrc', true) : n.nodeType === 1 && ((n as HTMLElement).dataset.mcbCalloutSrc = '1');
  if (nlNode) { (nlNode as Text).splitText(nl + 1); segs.forEach(hideNode); }
  else if (!br && host !== bq && !hitBlock) host.dataset.mcbCalloutSrc = '1';
  else { runNodes.forEach(hideNode); if (br) hideNode(br); }

  const bar = document.createElement('div');
  bar.className = 'mcb-callout-title'; bar.setAttribute('role', 'button'); bar.tabIndex = 0; bar.title = '点击折叠 / 展开';
  bar.innerHTML = `<span class="mcb-callout-icon" aria-hidden="true">${meta.icon}</span><span class="mcb-callout-title-text"></span><span class="mcb-callout-fold" aria-hidden="true">▾</span>`;
  bar.children[1].textContent = title;
  const toggle = () => { const col = bq.dataset.mcbCollapsed === '1'; bq.dataset.mcbCollapsed = col ? '0' : '1'; bar.setAttribute('aria-expanded', String(col)); };
  bar.addEventListener('click', (e) => { if (!(e.target as Element)?.closest('a, button')) toggle(); });
  bar.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });

  bq.classList.add('mcb-callout');
  bq.dataset.mcbCallout = canonical;
  bq.dataset.mcbCollapsed = foldFlag === '-' ? '1' : '0';
  setVars(bq, { l: meta.light, d: meta.dark, wm: JSON.stringify(meta.wm) }, '--co-');
  bar.setAttribute('aria-expanded', String(foldFlag !== '-'));
  bq.prepend(bar);
}

export function revertHighlights(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLElement>('mark.mcb-phycat-mark[data-mcb-gen="1"], [data-mcb-mark-delim="1"]')) {
    const p = el.parentNode; if (!p) continue;
    el.replaceWith(el.tagName === 'MARK' ? `==${el.textContent ?? ''}==` : el.textContent ?? ''); p.normalize();
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-mcb-mark-inline="1"]')) { el.classList.remove('mcb-phycat-mark'); el.removeAttribute('data-mcb-mark-inline'); }
}

function enhanceHighlightsInMessage(msg: Element): void {
  if (msg.closest(OWN)) return;
  for (const el of msg.querySelectorAll<HTMLElement>('strong, em, b, i')) {
    if (el.dataset.mcbMarkInline === '1' || el.closest(MARK_SKIP_SEL)) continue;
    const prev = el.previousSibling, next = el.nextSibling;
    if (prev?.nodeType === 3 && next?.nodeType === 3 && /(?:^|[^=])==$/.test(prev.nodeValue || '') && /^==(?:$|[^=])/.test(next.nodeValue || '')) {
      wrapText((prev as Text).splitText((prev.nodeValue || '').length - 2), 'mcbMarkDelim');
      (next as Text).splitText(2);
      wrapText(next, 'mcbMarkDelim');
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
      if (sp.start > last) frag.append(text.slice(last, sp.start));
      const mark = document.createElement('mark'); mark.className = 'mcb-phycat-mark'; mark.dataset.mcbGen = '1'; mark.textContent = sp.content;
      frag.append(mark); last = sp.end;
    }
    if (last < text.length) frag.append(text.slice(last));
    node.parentNode?.replaceChild(frag, node);
  }
}

export function enhancePhycat(cfg: MuseConfig, rows?: Iterable<Element>): void {
  const msgs = rows ? [...rows] : [...document.querySelectorAll('#hatch-chat-scroll [data-message-item],[data-mcb-md-phy="1"]')];
  if (!cfg.phycat || !cfg.phycatCallout) revertCallouts();
  else for (const msg of msgs) for (const bq of msg.querySelectorAll<HTMLElement>('blockquote')) enhanceCalloutBlock(bq);
  if (!cfg.phycat || !cfg.phycatMark) revertHighlights();
  else for (const msg of msgs) enhanceHighlightsInMessage(msg);
}
