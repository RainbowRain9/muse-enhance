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
function buildOverlay(cfg: MuseConfig, bq: HTMLElement, base: string): HTMLElement | null {
  const clone = bq.cloneNode(true) as HTMLElement; clone.removeAttribute('id');
  for (const el of clone.querySelectorAll('[id],[contenteditable]')) { el.removeAttribute('id'); el.removeAttribute('contenteditable'); }
  enhancePhycat(cfg, [clone]);
  if (!clone.classList.contains('mcb-callout')) return null;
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
