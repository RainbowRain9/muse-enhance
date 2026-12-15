import { enhancePhycat } from '../../runtime/phycat';
import type { MuseConfig } from '../../types/config';

/**
 * Editable (TipTap/ProseMirror) previews must never be mutated: foreign DOM inside the editor
 * can be parsed back as document edits. Callouts there render as a plugin-owned overlay clone,
 * enhanced by the same code path as chat Callouts and positioned over the original blockquote;
 * the editor stays byte-identical, so revert is removing the layer. The overlay hides while
 * the caret/selection is inside its blockquote and is pointer-transparent except the fold toggle.
 */
interface Entry { overlay: HTMLElement; preview: Element; sig: string }
const entries = new Map<HTMLElement, Entry>();
let layer: HTMLElement | null = null, abort: AbortController | null = null, raf = 0;

function reposition(): void {
  const anchor = window.getSelection()?.anchorNode;
  for (const [bq, e] of entries) {
    if (!bq.isConnected) { e.overlay.remove(); entries.delete(bq); continue; }
    const r = bq.getBoundingClientRect(), p = e.preview.getBoundingClientRect(), s = e.overlay.style;
    s.left = `${r.left}px`; s.top = `${r.top}px`; s.width = `${r.width}px`; s.height = `${r.height}px`;
    // Clip to the preview pane so internal scrolling never leaves a floating clone behind.
    s.clipPath = `inset(${Math.max(0, p.top - r.top)}px ${Math.max(0, r.right - p.right)}px ${Math.max(0, r.bottom - p.bottom)}px ${Math.max(0, p.left - r.left)}px)`;
    const editing = !!anchor && bq.contains(anchor.nodeType === 3 ? anchor.parentNode : anchor);
    s.visibility = editing || !r.width || !r.height ? 'hidden' : 'visible';
  }
}

const ensureLayer = (): HTMLElement => {
  if (layer?.isConnected) return layer;
  layer = document.createElement('div');
  layer.id = 'mcb-callout-layer'; layer.dataset.mcbGen = '1';
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147482000';
  document.body.appendChild(layer);
  abort = new AbortController();
  const { signal } = abort;
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; reposition(); }); };
  document.addEventListener('scroll', schedule, { signal, capture: true, passive: true });
  window.addEventListener('resize', schedule, { signal, passive: true });
  document.addEventListener('selectionchange', () => reposition(), { signal });
  return layer;
};

function buildOverlay(cfg: MuseConfig, bq: HTMLElement): HTMLElement | null {
  const clone = bq.cloneNode(true) as HTMLElement;
  clone.removeAttribute('id');
  for (const el of clone.querySelectorAll('[id],[contenteditable]')) { el.removeAttribute('id'); el.removeAttribute('contenteditable'); }
  enhancePhycat(cfg, [clone]);
  if (!clone.classList.contains('mcb-callout')) return null;
  const overlay = document.createElement('div'), cs = getComputedStyle(bq);
  overlay.className = 'mcb-co-overlay'; overlay.dataset.mcbGen = '1';
  overlay.style.cssText = 'position:fixed;pointer-events:none;overflow:hidden;border-radius:12px;'
    + `background:var(--phycat-callout-${clone.dataset.mcbCallout ?? 'note'}-background);`
    + `font-family:${cs.fontFamily};font-size:${cs.fontSize};line-height:${cs.lineHeight};color:${cs.color}`;
  clone.style.cssText += ';margin:0;height:100%;box-sizing:border-box';
  const fold = clone.querySelector<HTMLElement>('.mcb-callout-fold[role="button"]');
  if (fold) { fold.style.pointerEvents = 'auto'; fold.style.cursor = 'pointer'; }
  overlay.appendChild(clone);
  return overlay;
}

export function clearCalloutOverlays(): void {
  entries.clear(); abort?.abort(); abort = null;
  if (raf) cancelAnimationFrame(raf);
  raf = 0; layer?.remove(); layer = null;
}

export function syncCalloutOverlays(cfg: MuseConfig, previews: Iterable<Element>): void {
  if (!(cfg.mdPreview && cfg.mdPreviewPhycat && cfg.phycat && cfg.phycatCallout)) return clearCalloutOverlays();
  const seen = new Set<HTMLElement>();
  for (const preview of previews) for (const bq of preview.querySelectorAll<HTMLElement>('blockquote')) {
    if (!bq.closest('[contenteditable="true"]')) continue; // read-only previews enhance in place
    seen.add(bq);
    const sig = `${cfg.phycatMark}|${bq.textContent}`, prev = entries.get(bq);
    if (prev && prev.sig === sig && prev.preview === preview) continue;
    prev?.overlay.remove(); entries.delete(bq);
    const overlay = buildOverlay(cfg, bq);
    if (!overlay) continue;
    ensureLayer().appendChild(overlay);
    entries.set(bq, { overlay, preview, sig });
  }
  for (const [bq, e] of entries) if (!seen.has(bq)) { e.overlay.remove(); entries.delete(bq); }
  if (!entries.size) return clearCalloutOverlays();
  reposition();
}
