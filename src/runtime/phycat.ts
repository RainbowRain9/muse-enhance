import { mountStyle, OWN, setVars } from '../core/dom';
import { CALLOUT_META, coFields } from '../config/presets';
import { resolvePhycatPalette } from '../config/phycat-palettes';
import { resolveCalloutType } from '../core/utils';
import type { MuseConfig } from '../types/config';

const CALLOUT_HEAD_RE = /^\s*\[!([a-zA-Z0-9_-]+)\]([+-])?(?:[ \t]+([^\n]*))?/;
const MARK_SKIP_SEL = `pre,code,kbd,samp,.katex,.MathJax,mjx-container,svg,textarea,input,select,option,button,script,style,mark,[contenteditable="true"],[data-mcb-gen],${OWN},[data-mcb-callout-src]`;
export type HighlightColor = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple';
export const HL_EMOJI: Record<HighlightColor, string> = { red: '🔴', orange: '🟠', yellow: '🟡', green: '🟢', blue: '🔵', purple: '🟣' };
const HL_COLORS = Object.fromEntries(Object.entries(HL_EMOJI).map(([k, v]) => [v, k])) as Record<string, HighlightColor>;
const INLINE_OPEN = new RegExp(`(?<!=)==(${Object.keys(HL_COLORS).join('|')})?$`, 'u');

interface Highlight { start: number; end: number; content: string; color?: HighlightColor }
export function findHighlightSpans(text: string): Highlight[] {
  const spans: Highlight[] = [];
  // Never cross another delimiter, an equality operator or a line break.
  for (const m of text.matchAll(/(?<!=)==(?![\s=])((?:[^=\r\n\u2028\u2029]|=(?!=))+)(?<!\s)==(?!=)/g)) {
    const content = m[1], color = HL_COLORS[content.slice(0, 2)];
    if (color && (!content[2] || /[\s=]/.test(content[2]))) continue;
    spans.push({ start: m.index!, end: m.index! + m[0].length, content, ...(color && { color }) });
  }
  return spans;
}

export function applyPhycatThemeVars(cfg: MuseConfig, doc: HTMLElement = document.documentElement): void {
  const { phycat: on, phycatHeading: heading } = cfg;
  for (const [s, v] of [['', 1], ['-callout', cfg.phycatCallout], ['-mark-on', cfg.phycatMark], ['-heading', heading], ['-wm', cfg.phycatWatermark],
    ['-h1-center', heading && cfg.phycatH1Align === 'center'], ['-h2-twin', heading && cfg.phycatH2Style === 'twin']] as const) {
    doc.classList.toggle(`mcb-phycat${s}`, on && !!v);
  }
  const p = resolvePhycatPalette(cfg, doc.classList.contains('mcb-dark'));
  const css = `:root{${Object.entries(p).map(([k,v]) => `--phycat-${k.replace(/^phycat-/, '')}:${v}`).join(';')}}`;
  const sheet = document.getElementById('mcb-phy-vars') ?? mountStyle('mcb-phy-vars');
  if (sheet.textContent !== css) sheet.textContent = css;
}

const wrapText = (node: ChildNode, attr: 'mcbCalloutSrc' | 'mcbMarkDelim', wrapFlag = false) => {
  const s = document.createElement('span');
  s.dataset.mcbGen = '1'; s.dataset[attr] = '1';
  if (wrapFlag) s.dataset.mcbCalloutWrap = '1';
  node.parentNode?.insertBefore(s, node);
  s.appendChild(node);
};

function revertCallout(bq: HTMLElement): void {
  bq.classList.remove('mcb-callout');
  for (const a of ['data-mcb-callout', 'data-mcb-collapsed', 'data-mcb-callout-head']) bq.removeAttribute(a);
  for (const v of ['--co-wm', ...coFields.map(k => '--co-' + k)]) bq.style.removeProperty(v);
  bq.querySelector(':scope > .mcb-callout-title')?.remove();
  if (bq.dataset.mcbCalloutId) { bq.removeAttribute('id'); delete bq.dataset.mcbCalloutId; }
  for (const el of bq.querySelectorAll<HTMLElement>('[data-mcb-callout-src="1"]')) {
    if (el.tagName === 'SPAN' && el.dataset.mcbCalloutWrap === '1') el.replaceWith(...el.childNodes);
    else el.removeAttribute('data-mcb-callout-src');
  }
  for (const attr of ['class','style']) if (!bq.getAttribute(attr)) bq.removeAttribute(attr);
  bq.normalize();
}
export function revertCallouts(root: ParentNode = document): void {
  for (const bq of root.querySelectorAll<HTMLElement>('blockquote.mcb-callout')) revertCallout(bq);
}

// Independently drawn generic line icons (16px, currentColor), one path per Callout kind.
const CO_ICONS: Record<string, string> = {
  note: 'M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6 M9 16h6',
  abstract: 'M8 6h13 M8 12h13 M8 18h13 M3.5 6h.01 M3.5 12h.01 M3.5 18h.01',
  info: 'M12 11v5 M12 8h.01',
  todo: 'M5 4h14v16H5z M8.5 12.5l2.5 2.5 5-5.5',
  tip: 'M9 18h6 M10 21h4 M12 3a6 6 0 0 1 3.5 10.9c-.7.5-1 1-1 2.1h-5c0-1.1-.3-1.6-1-2.1A6 6 0 0 1 12 3z',
  important: 'M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6L3.2 9.4l6.1-.8z',
  success: 'M8.5 12.5l2.5 2.5 4.5-5',
  question: 'M9.5 9.5A2.5 2.5 0 1 1 12 12v1.5 M12 17h.01',
  warning: 'M12 4L2.5 20h19z M12 10v4.5 M12 17.5h.01',
  caution: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z',
  failure: 'M3 7l6 6 4-4 8 8 M21 12v5h-5',
  danger: 'M13 2L4 14h6l-1 8 9-12h-6z',
  bug: 'M8 9a4 4 0 0 1 8 0v7a4 4 0 0 1-8 0z M12 9v11 M9 6L7 3.5 M15 6l2-2.5 M8 13H3 M8 17l-4 3 M16 13h5 M16 17l4 3',
  example: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
  quote: 'M5 17c-1 0-2-1-2-2V9c0-3 2-5 5-6l.5 2C6.8 5.6 6 6.5 6 8h3v7H5z M15 17c-1 0-2-1-2-2V9c0-3 2-5 5-6l.5 2c-1.7.6-2.5 1.5-2.5 3h3v7h-4z',
};
const coIcon = (kind: string) => `<svg class="mcb-callout-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${['info','success','question'].includes(kind) ? '<circle cx="12" cy="12" r="9"/>' : ''}<path d="${CO_ICONS[kind] ?? CO_ICONS.note}"/></svg>`;

const BLOCK_TAGS = /^(?:P|DIV|UL|OL|PRE|BLOCKQUOTE|TABLE|HR|H\d)$/;

function enhanceCalloutBlock(bq: HTMLElement, keep?: string): void {
  // Own UI is never dressed up, except the live sample inside the settings preview card.
  if (bq.classList.contains('mcb-callout') || (bq.closest(`${OWN},[contenteditable="true"]`) && !bq.closest('[data-mcb-md-phy="preview"]'))) return;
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
  const title = rawTitle.trim() || rawType[0].toUpperCase() + rawType.slice(1);
  const hideNode = (n: ChildNode) => n.nodeType === 3 ? wrapText(n, 'mcbCalloutSrc', true) : n.nodeType === 1 && ((n as HTMLElement).dataset.mcbCalloutSrc = '1');
  if (nlNode) { (nlNode as Text).splitText(nl + 1); segs.forEach(hideNode); }
  else if (!br && host !== bq && !hitBlock) host.dataset.mcbCalloutSrc = '1';
  else { runNodes.forEach(hideNode); if (br) hideNode(br); }

  const bar = document.createElement('div');
  bar.dataset.mcbGen = '1'; bar.className = 'mcb-callout-title';
  bar.innerHTML = `${coIcon(canonical)}<span class="mcb-callout-title-text"></span><span class="mcb-callout-fold" aria-hidden="true">▾</span>`;
  bar.children[1].textContent = title;
  // Only an explicit +/- fold marker is focusable/operable; plain titles never enter the tab order.
  const fold = bar.children[2] as HTMLElement;
  const toggle = () => {
    const col = bq.dataset.mcbCollapsed === '1';
    bq.dataset.mcbCollapsed = col ? '0' : '1'; fold.setAttribute('aria-expanded', String(col));
    // Height transition on body blocks (.3s elastic in CSS); reduced-motion / no-layout = instant.
    const body = [...bq.children].filter((c) => c !== bar && c.getAttribute('data-mcb-callout-src') !== '1') as HTMLElement[];
    if (!body.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    bq.dataset.mcbAnimating = '1';
    for (const el of body) { el.style.overflow = 'hidden'; el.style.height = col ? '0px' : `${el.scrollHeight}px`; }
    requestAnimationFrame(() => { for (const el of body) el.style.height = col ? `${el.scrollHeight}px` : '0px'; });
    setTimeout(() => { delete bq.dataset.mcbAnimating; for (const el of body) { el.style.height = ''; el.style.overflow = ''; } }, 320);
  };
  if (foldFlag) {
    if (!bq.id) { bq.id = `mcb-callout-${Math.random().toString(36).slice(2, 9)}`; bq.dataset.mcbCalloutId = '1'; }
    fold.removeAttribute('aria-hidden'); fold.setAttribute('role', 'button'); fold.tabIndex = 0;
    fold.setAttribute('aria-label', foldFlag === '-' ? '展开提示框' : '折叠提示框'); fold.setAttribute('aria-controls', bq.id);
    fold.title = '点击折叠 / 展开';
    fold.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
    fold.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
    bar.addEventListener('click', (e) => { if (!(e.target as Element)?.closest('a, button, .mcb-callout-fold')) toggle(); });
  }

  bq.classList.add('mcb-callout');
  bq.dataset.mcbCallout = canonical;
  bq.dataset.mcbCollapsed = keep ?? (foldFlag === '-' ? '1' : '0');
  bq.dataset.mcbCalloutHead = lineText;
  setVars(bq, { wm: JSON.stringify(meta.wm), ...Object.fromEntries(coFields.map(k => [k, `var(--phycat-callout-${canonical}-${k})`])) }, '--co-');
  if (foldFlag) fold.setAttribute('aria-expanded', String(bq.dataset.mcbCollapsed !== '1'));
  bq.prepend(bar);
}

// Partial-header streaming can trap later text in the hidden source; rebuild on mismatch.
function repairCallout(bq: HTMLElement): boolean {
  if (!bq.classList.contains('mcb-callout')) return false;
  const src = [...bq.querySelectorAll('[data-mcb-callout-src="1"]')].map(e => e.textContent).join(''), head = src.split('\n')[0];
  if (bq.querySelector(':scope > .mcb-callout-title') && head === bq.dataset.mcbCalloutHead && !/\n\s*\S/.test(src)) return true;
  const body = src.split('\n').slice(1).join('\n'), fold = (h?: string) => h?.match(CALLOUT_HEAD_RE)?.[2] ?? '';
  for (const el of bq.querySelectorAll('[data-mcb-callout-wrap="1"]')) { const n = el.nextSibling; if (n?.nodeType === 3 && n.nodeValue && body.startsWith(n.nodeValue)) n.remove(); }
  const keep = fold(head) === fold(bq.dataset.mcbCalloutHead) ? bq.dataset.mcbCollapsed : undefined;
  revertCallout(bq); enhanceCalloutBlock(bq, keep);
  return true;
}

export function revertHighlights(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLElement>('mark.mcb-phycat-mark[data-mcb-gen="1"], [data-mcb-mark-delim="1"]')) {
    const p = el.parentNode; if (!p) continue;
    const emoji = el.tagName === 'MARK' && el.dataset.mcbHl ? HL_EMOJI[el.dataset.mcbHl as HighlightColor] : '';
    el.replaceWith(el.tagName === 'MARK' ? `==${emoji}${el.textContent ?? ''}==` : el.textContent ?? ''); p.normalize();
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-mcb-mark-inline="1"]')) { el.removeAttribute('data-mcb-mark-inline'); delete el.dataset.mcbHl; }
}

function enhanceHighlightsInMessage(msg: Element): void {
  if (msg.closest(OWN)) return;
  for (const el of msg.querySelectorAll<HTMLElement>('strong, em, b, i')) {
    if (el.dataset.mcbMarkInline === '1' || el.closest(MARK_SKIP_SEL)) continue;
    const prev = el.previousSibling, next = el.nextSibling;
    const open = prev?.nodeType === 3 && INLINE_OPEN.exec(prev.nodeValue!);
    if (open && next?.nodeType === 3 && /^==(?!=)/.test(next.nodeValue!) && /^[^\s=](?:.*[^\s=])?$/.test(el.textContent ?? '')) {
      const color = HL_COLORS[open[1]];
      wrapText((prev as Text).splitText(open.index), 'mcbMarkDelim');
      (next as Text).splitText(2);
      wrapText(next, 'mcbMarkDelim');
      el.dataset.mcbMarkInline = '1';
      if (color) el.dataset.mcbHl = color;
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
      const mark = document.createElement('mark'); mark.className = 'mcb-phycat-mark'; mark.dataset.mcbGen = '1'; mark.textContent = sp.color ? sp.content.slice(2) : sp.content;
      if (sp.color) mark.dataset.mcbHl = sp.color;
      frag.append(mark); last = sp.end;
    }
    if (last < text.length) frag.append(text.slice(last));
    node.parentNode?.replaceChild(frag, node);
  }
}

// Record affected blocks; unlocalizable changes mark the row full (block scope = row scope).
export function phyScope(map: Map<HTMLElement, Set<HTMLElement>>, full: Set<HTMLElement>, row: HTMLElement, t: Element, m: MutationRecord): void {
  const b = t.closest<HTMLElement>('p,li,td,th,figcaption,blockquote');
  const sc = b && b !== row ? [b]
    : m.type !== 'childList' ? (t !== row ? [t as HTMLElement] : [])
    : [...m.addedNodes].filter((n): n is HTMLElement => n instanceof HTMLElement);
  if (!sc.length) { full.add(row); return; }
  map.set(row, new Set([...map.get(row) ?? [], ...sc]));
}
export function enhancePhycat(cfg: MuseConfig, rows?: Iterable<Element>, scopes?: Map<Element, Iterable<Element>>): void {
  const msgs = rows ?? document.querySelectorAll('#hatch-chat-scroll [data-message-item],[data-mcb-md-phy="1"]');
  const callout = cfg.phycat && cfg.phycatCallout, mark = cfg.phycat && cfg.phycatMark;
  const pass = (root: Element) => {
    if (callout) {
      const bqs = [...root.querySelectorAll<HTMLElement>('blockquote')];
      if (root.tagName === 'BLOCKQUOTE') bqs.push(root as HTMLElement);
      for (const bq of bqs) if (!repairCallout(bq)) enhanceCalloutBlock(bq);
    } else revertCallouts(root);
    if (mark) enhanceHighlightsInMessage(root); else revertHighlights(root);
  };
  for (const msg of msgs) {
    const scoped = (callout || mark ? [...(scopes?.get(msg) ?? [])] : [])
      .filter((s) => s !== msg && msg.contains(s)).map((s) => s.closest<HTMLElement>('blockquote') ?? s);
    const blocks = scoped.filter((s, i) => !scoped.some((o, j) => j !== i && o.contains(s)));
    (blocks.length ? blocks : [msg]).forEach(pass);
  }
}
