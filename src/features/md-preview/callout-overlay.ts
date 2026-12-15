import { enhancePhycat } from '../../runtime/phycat';
import type { MuseConfig } from '../../types/config';

// Editable (TipTap/ProseMirror) previews must never be mutated: foreign DOM inside the editor can be parsed back
// as document edits. Callouts render as a plugin-owned overlay clone (same enhance path as chat) over the original;
// editor stays byte-identical, revert = remove layer. Overlay hides while caret is inside; pointer-transparent but fold.
interface Entry { overlay: HTMLElement; preview: Element; sig: string }
const entries = new Map<HTMLElement, Entry>();
let layer: HTMLElement | null = null, abort: AbortController | null = null, raf = 0;
const isDark = () => document.documentElement.classList.contains('mcb-dark');

function reposition(): void {
  const anchor = window.getSelection()?.anchorNode;
  for (const [bq, e] of entries) {
    if (!bq.isConnected) { e.overlay.remove(); entries.delete(bq); continue; }
    const r = bq.getBoundingClientRect(), p = e.preview.getBoundingClientRect(), s = e.overlay.style;
    const h = r.height + 2; // 1px bleed covers border; height hard-capped at original rect — clone scrollHeight must never size it
    s.left = `${r.left - 1}px`; s.top = `${r.top - 1}px`; s.width = `${r.width + 2}px`; s.height = `${h}px`;
    s.clipPath = `inset(${Math.max(0, p.top - r.top + 1)}px ${Math.max(0, r.right + 1 - p.right)}px ${Math.max(0, r.top - 1 + h - p.bottom)}px ${Math.max(0, p.left - r.left + 1)}px)`;
    const editing = !!anchor && bq.contains(anchor);
    s.visibility = editing || !r.width || !r.height ? 'hidden' : 'visible';
    // Collapsed: clone hugs pill row, opaque backing blanks rest. Expanded: tint fills cap, font scales (floor 88%) if natural height exceeds it.
    const c = e.overlay.firstElementChild as HTMLElement, b = +c.dataset.fs! || 16;
    c.style.fontSize = ''; const col = c.dataset.mcbCollapsed === '1';
    c.style.height = col ? 'auto' : '100%';
    if (!col && c.scrollHeight > h) c.style.fontSize = `${Math.max(b * 0.88, b * h / c.scrollHeight)}px`;
  }
}
const ensureLayer = (): HTMLElement => {
  if (layer?.isConnected) return layer;
  layer = document.createElement('div'); layer.id = 'mcb-callout-layer'; layer.dataset.mcbGen = '1';
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147482000';
  document.body.appendChild(layer); abort = new AbortController();
  const { signal } = abort;
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; reposition(); }); };
  document.addEventListener('scroll', schedule, { signal, capture: true, passive: true });
  window.addEventListener('resize', schedule, { signal, passive: true });
  document.addEventListener('selectionchange', () => reposition(), { signal });
  return layer;
};
// Callout tints are 5-20% alpha: composite backgrounds from the preview pane outward (skipping the white editor
// card inside it, else collapsed blank area shows as a white box on the beige pane) over an opaque fallback.
function solidBase(pane: Element): string {
  let rgb = isDark() ? [17, 19, 24] : [255, 255, 255];
  const layers: number[][] = [];
  for (let el: Element | null = pane; el; el = el.parentElement) {
    const m = getComputedStyle(el).backgroundColor.match(/rgba?\(([^)]+)\)/);
    const v = m ? m[1].split(/[,\/]/).map((s) => parseFloat(s)) : [];
    if (v.length >= 3 && (v[3] ?? 1) > 0) layers.push(v);
    if ((v[3] ?? 0) >= 1) break;
  }
  for (const [r, g, b, a = 1] of layers.reverse()) rgb = [r, g, b].map((c, i) => Math.round(c * a + rgb[i] * (1 - a)));
  return `rgb(${rgb.join(',')})`;
}
// Host TipTap keeps literal "- " lines as paragraphs / <br> / text newlines, so Phycat ul/li marker styling
// never applies and body line 1 sits inline beside the pill. Rebuild clone body only into ul>li + paragraphs.
const RICH = /^(?:UL|OL|TABLE|PRE|BLOCKQUOTE|HR|H\d|FIGURE)$/, LIST_RE = /^\s*[-*+]\s+\S/;
type Line = { nodes: ChildNode[]; text: string; para: boolean };
function splitLines(nodes: ChildNode[]): ChildNode[][] {
  const lines: ChildNode[][] = [[]], push = (n: ChildNode) => lines[lines.length - 1].push(n);
  for (const n of nodes) {
    if (n.nodeType === 3) (n.nodeValue || '').split('\n').forEach((t, i) => { if (i) lines.push([]); if (t) push(document.createTextNode(t)); });
    else if ((n as Element).tagName === 'BR') lines.push([]);
    else if ((n as Element).getAttribute?.('data-mcb-callout-src') === '1') continue; // hidden [!kind] head
    else { const sub = splitLines([...n.childNodes]);
      if (sub.length === 1) push(n);
      else sub.forEach((seg, i) => { if (i) lines.push([]); if (seg.length) { const w = n.cloneNode(false) as Element; w.append(...seg); push(w as ChildNode); } }); }
  }
  return lines;
}
function listifyBody(clone: HTMLElement): void {
  const title = clone.querySelector(':scope > .mcb-callout-title'), items: (Line | HTMLElement)[] = [];
  let inline: ChildNode[] = [];
  const add = (nodes: ChildNode[], para: boolean) => items.push({ nodes, text: nodes.map((n) => n.textContent || '').join(''), para });
  const flush = () => { if (inline.length) { splitLines(inline).forEach((n) => add(n, false)); inline = []; } };
  for (const child of [...clone.childNodes]) {
    if (child === title || (child as Element).getAttribute?.('data-mcb-callout-src') === '1') continue;
    if (child.nodeType === 1 && RICH.test((child as Element).tagName)) { flush(); items.push(child as HTMLElement); }
    else if (child.nodeType === 1 && /^(P|DIV)$/.test((child as Element).tagName)) { flush(); splitLines([...child.childNodes]).forEach((n, i) => add(n, i === 0)); }
    else inline.push(child);
  }
  flush();
  const isList = (it: Line | HTMLElement) => !(it instanceof HTMLElement) && LIST_RE.test(it.text);
  const first = items.find((it) => it instanceof HTMLElement || it.text.trim());
  // Rebuild only for list lines or a bare inline body that would sit beside the pill.
  if (!items.some(isList) && !(first && !(first instanceof HTMLElement) && !first.para)) return;
  for (const child of [...clone.childNodes]) if (child !== title) child.remove();
  let ul: HTMLElement | null = null, p: HTMLElement | null = null;
  const strip = (nodes: ChildNode[]): boolean => nodes.some((n) => n.nodeType === 3
    ? /\S/.test(n.nodeValue || '') && ((n.nodeValue = (n.nodeValue || '').replace(/^\s*[-*+]\s+/, '')), true)
    : n.nodeType === 1 && /\S/.test(n.textContent || '') && strip([...n.childNodes]));
  for (const it of items) {
    if (it instanceof HTMLElement) { clone.appendChild(it); ul = p = null; continue; }
    if (!it.text.trim()) { ul = p = null; continue; } // blank line = paragraph break
    if (isList(it)) { strip(it.nodes); if (!ul) clone.appendChild(ul = document.createElement('ul'));
      const li = document.createElement('li'); li.append(...it.nodes); ul.appendChild(li); p = null; }
    else { if (!p || it.para) clone.appendChild(p = document.createElement('p')); else p.appendChild(document.createElement('br'));
      p.append(...it.nodes); ul = null; }
  }
}
function buildOverlay(cfg: MuseConfig, bq: HTMLElement, base: string): HTMLElement | null {
  const clone = bq.cloneNode(true) as HTMLElement; clone.removeAttribute('id');
  for (const el of clone.querySelectorAll('[id],[contenteditable]')) { el.removeAttribute('id'); el.removeAttribute('contenteditable'); }
  enhancePhycat(cfg, [clone]);
  if (!clone.classList.contains('mcb-callout')) return null;
  listifyBody(clone);
  const overlay = document.createElement('div'), cs = getComputedStyle(bq);
  overlay.className = 'mcb-co-overlay';
  overlay.style.cssText = 'position:fixed;pointer-events:none;overflow:hidden;'
    + `background:${base};border-radius:${cs.borderRadius || '12px'};font-family:${cs.fontFamily};font-size:${cs.fontSize};line-height:${cs.lineHeight};letter-spacing:${cs.letterSpacing};color:${cs.color}`;
  clone.style.cssText += ';margin:0;box-sizing:border-box;padding-block:4px'; // tighter spacing absorbs pill height inside the cap
  clone.dataset.fs = '' + (parseInt(cs.fontSize) || 16);
  const fold = clone.querySelector<HTMLElement>('.mcb-callout-fold[role="button"]');
  if (fold) {
    fold.style.cssText += ';pointer-events:auto;cursor:pointer';
    const refit = () => { requestAnimationFrame(reposition); setTimeout(reposition, 340); }; // after toggle + animation
    fold.onclick = fold.onkeydown = refit;
  }
  overlay.appendChild(clone); return overlay;
}
export function clearCalloutOverlays(): void {
  entries.clear(); abort?.abort(); abort = null;
  if (raf) cancelAnimationFrame(raf);
  raf = 0; layer?.remove(); layer = null;
}
export function syncCalloutOverlays(cfg: MuseConfig, previews: Iterable<Element>): void {
  if (!(cfg.mdPreview && cfg.mdPreviewPhycat && cfg.phycat && cfg.phycatCallout)) return clearCalloutOverlays();
  const seen = new Set<HTMLElement>();
  for (const preview of previews) { const base = solidBase(preview);
    for (const bq of preview.querySelectorAll<HTMLElement>('blockquote')) {
    if (!bq.closest('[contenteditable="true"]')) continue; // read-only previews enhance in place
    seen.add(bq);
    const sig = `${cfg.phycatMark}|${base}|${bq.textContent}`, prev = entries.get(bq);
    if (prev && prev.sig === sig && prev.preview === preview) continue;
    prev?.overlay.remove(); entries.delete(bq);
    const overlay = buildOverlay(cfg, bq, base);
    if (!overlay) continue;
    ensureLayer().appendChild(overlay); entries.set(bq, { overlay, preview, sig });
  } }
  for (const [bq, e] of entries) if (!seen.has(bq)) { e.overlay.remove(); entries.delete(bq); }
  if (!entries.size) return clearCalloutOverlays();
  reposition();
}
