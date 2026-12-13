import { normalizeEntryMode } from '../config/defaults';
import { isBlockingOverlayOpen, isElementOccluded } from '../core/overlay';
import { isVisible } from '../runtime/dom-engine';
import type { EntryMode } from '../types/config';
import { SPARKLES_SVG } from './native-settings-host';

export { normalizeEntryMode };
export interface TopbarAnchorResult { right: number; top: number; height: number; element: HTMLElement }
export interface EntryTriggerOptions { root: HTMLElement; getMode: () => EntryMode; onToggle: () => void }

const CALL_RE = /通话|call|voice|audio/i;

export function findTopbarCallAnchor(doc: Document = document, win: Window = window): TopbarAnchorResult | null {
  const vw = win.innerWidth;
  if (vw < 640) return null;
  const hits = [...doc.querySelectorAll<HTMLButtonElement>('button')].filter((el) => {
    if (el.closest('#mcb-root,#mcb-native-embed,[role="dialog"],[aria-modal="true"],dialog,[data-message-item]') || !isVisible(el)) return false;
    const r = el.getBoundingClientRect();
    return r.top >= 4 && r.top <= 92 && r.height >= 26 && r.height <= 48 && r.width >= 44 && r.width <= 160 && r.left >= vw * 0.35
      && CALL_RE.test(`${el.textContent || ''} ${el.getAttribute('aria-label') || ''} ${el.title || ''}`);
  }).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
  if (!hits.length) return null;
  const r = hits[0].getBoundingClientRect();
  return { right: Math.max(12, Math.round(vw - r.left + 8)), top: Math.round(r.top), height: Math.round(r.height), element: hits[0] };
}

export class EntryTriggerController {
  private readonly topbarBtn = document.createElement('button');
  private readonly fallbackBtn = document.createElement('button');
  private activeTarget: EntryMode = 'native';

  constructor(private readonly opts: EntryTriggerOptions) {
    Object.assign(this.topbarBtn, { id: 'mcb-trigger-topbar', type: 'button', className: 'mcb-trigger mcb-trigger-topbar', title: '美化设置 (Alt+,)', innerHTML: `${SPARKLES_SVG}<span>美化</span>`, hidden: true });
    Object.assign(this.fallbackBtn, { id: 'mcb-trigger-fallback', type: 'button', className: 'mcb-trigger mcb-trigger-fallback', title: 'Muse 美化设置 (Alt+,)', innerHTML: SPARKLES_SVG, hidden: true });
    for (const btn of [this.topbarBtn, this.fallbackBtn]) {
      btn.setAttribute('aria-label', '打开 Muse 美化设置 (Alt+,)');
      btn.addEventListener('click', (e) => { e.stopPropagation(); this.opts.onToggle(); });
      this.opts.root.appendChild(btn);
    }
  }

  setOpenState(open: boolean): void {
    for (const b of [this.topbarBtn, this.fallbackBtn]) { b.classList.toggle('is-open', open); b.setAttribute('aria-expanded', String(open)); }
  }

  update(): void {
    const mode = normalizeEntryMode(this.opts.getMode());
    if (mode !== 'native' && isBlockingOverlayOpen()) { this.topbarBtn.hidden = this.fallbackBtn.hidden = true; return; }
    if (mode === 'topbar') {
      const a = findTopbarCallAnchor();
      if (a && !isElementOccluded(a.element)) {
        Object.assign(this.topbarBtn.style, { right: `${a.right}px`, top: `${a.top}px`, height: `${a.height}px` });
        this.topbarBtn.hidden = false; this.fallbackBtn.hidden = true; this.activeTarget = 'topbar'; return;
      }
      this.topbarBtn.hidden = this.fallbackBtn.hidden = true; this.activeTarget = 'native'; return;
    }
    this.topbarBtn.hidden = true;
    this.fallbackBtn.hidden = mode !== 'floating';
    this.activeTarget = mode;
  }

  getActiveTarget = (): EntryMode => this.activeTarget;
}
