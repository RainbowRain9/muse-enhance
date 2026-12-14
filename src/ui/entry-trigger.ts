import { bounds, EDITOR, setVars } from '../core/dom';
import { NARROW_MAX_WIDTH } from '../config/defaults';
import { isBlockingOverlayOpen, isElementOccluded } from '../core/overlay';
import { isVisible } from '../runtime/dom-engine';
import type { EntryMode } from '../types/config';
import { SPARKLES_SVG } from './native-settings-host';
export interface EntryTriggerOptions { root: HTMLElement; getMode: () => EntryMode; onToggle: () => void }
type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;
interface AnchorScan { anchor?: DOMRect; element?: HTMLElement; peers: Box[] }
interface TriggerPlace { right: number; top: number; height: number }
const CALL_RE = /通话|电话|语音|视频|call|voice|audio|video|meeting|phone/i;
const EXCLUDED = '#mcb-root,#mcb-native-embed,[role="dialog"],[aria-modal="true"],dialog,[role="menu"],[role="listbox"],[role="tooltip"],[data-radix-popper-content-wrapper],[role="log"],[data-message-item],[data-mcb-gen]';
export const INPUTS = `${EDITOR},input[type="search"],input[type="text"],input:not([type])`;
const EDGE = 10, ICON_SIZE = 32;

/** 缓存宿主顶栏，不缓存每次布局都会变动的目录入口。 */
function scanAnchors(doc: Document, vw: number): AnchorScan {
  const peers: Box[] = [], hits: { el: HTMLElement; box: DOMRect }[] = [];
  for (const el of doc.querySelectorAll<HTMLElement>('button,[role="button"],a')) {
    if (el.closest(EXCLUDED) || !isVisible(el)) continue;
    const box = bounds(el), { width, height, top, left } = box;
    if (top < -2 || top > 160 || width < 8 || height < 8 || box.right < 0 || left >= vw) continue;
    peers.push(box);
    if (top <= 96 && height >= 24 && height <= 56 && width >= 24 && width <= 200 && left >= vw * 0.35 &&
        CALL_RE.test([el.textContent, el.getAttribute('aria-label'), el.title, el.dataset.testid].join(' '))) hits.push({ el, box });
  }
  hits.sort((a, b) => a.box.top - b.box.top || b.box.right - a.box.right);
  const anchor = hits.find(({ el }) => !isElementOccluded(el, doc));
  return { anchor: anchor?.box, peers, element: anchor?.el };
}

/** 所有候选都用最终视口坐标判断，不在 CSS 中二次平移。 */
function position(doc: Document, scan: AnchorScan, vw: number, vh: number, floating: boolean): TriggerPlace & { topbar: boolean } | null {
  const narrow = vw <= NARROW_MAX_WIDTH, { anchor } = scan;
  const cs = doc.defaultView!.getComputedStyle(doc.documentElement);
  const safe = (side: string) => narrow ? parseFloat(cs.getPropertyValue(`--mcb-safe-${side}`)) || 0 : 0;
  const minX = EDGE + safe('left'), maxX = vw - EDGE - safe('right'), minY = safe('top');
  let maxY = vh - EDGE - safe('bottom');
  const peers = scan.peers.slice(), timeline = doc.getElementById('mcb-timeline');
  if (narrow) for (const el of doc.querySelectorAll(INPUTS)) {
    if (el.closest(EXCLUDED) || !isVisible(el)) continue;
    const r = bounds(el);
    if (el.matches(EDITOR) && r.top > vh * .45 && r.left < vw && r.right > 0) maxY = Math.min(maxY, r.top - 12);
    else peers.push(r);
  }
  if (timeline && !timeline.hidden && isVisible(timeline)) peers.push(bounds(timeline));
  const free = (x: number, y: number, w: number, h: number) => x >= minX && x + w <= maxX && y >= minY && y + h <= maxY &&
    !peers.some(b => x < b.right + 2 && x + w > b.left - 2 && y < b.bottom + 2 && y + h > b.top - 2);
  if (anchor && !floating) {
    const w = narrow ? ICON_SIZE : 82, height = narrow ? ICON_SIZE : anchor.height;
    const top = Math.round(anchor.top + (anchor.height - height) / 2);
    for (const x of [Math.round(anchor.left - 8 - w), Math.round(anchor.right + 8)])
      if (top >= 4 && top + height <= 104 && free(x, top, w, height)) return { topbar: true, right: vw - x - w, top, height };
  }
  if (!narrow) return null;
  // 顶栏拥挤时沿侧边向下寻找空位，避免与后挂载的右下目录争用输入框上方。
  const first = Math.ceil(minY + EDGE), right = Math.floor(maxX - ICON_SIZE);
  for (let top = first; top + ICON_SIZE <= maxY; top = top === first ? Math.max(96, first + 40) : top + 40) {
    for (const x of top === first ? [right] : [right, Math.ceil(minX)])
      if (free(x, top, ICON_SIZE, ICON_SIZE)) return { topbar: false, right: vw - x - ICON_SIZE, top, height: ICON_SIZE };
  }
  return null;
}

const setHidden = (el: HTMLElement, hidden: boolean) => { if (el.hidden !== hidden) el.hidden = hidden; };

export class EntryTriggerController {
  private readonly doc: Document;
  private readonly win: Window;
  private readonly topbarBtn = document.createElement('button');
  private readonly fallbackBtn = document.createElement('button');
  private scan: AnchorScan | null = null;
  private activeTarget: EntryMode = 'native';
  private scanKey = '';

  constructor(private readonly opts: EntryTriggerOptions) {
    this.doc = opts.root.ownerDocument;
    this.win = this.doc.defaultView || window;
    for (const [kind, btn] of [['topbar', this.topbarBtn], ['fallback', this.fallbackBtn]] as const) {
      btn.type = 'button'; btn.hidden = true; btn.id = `mcb-trigger-${kind}`;
      btn.className = `mcb-trigger ${btn.id}`; btn.innerHTML = SPARKLES_SVG + (kind === 'topbar' ? '<span>美化</span>' : '');
      btn.title = 'Muse 美化设置 (Alt+,)'; btn.setAttribute('aria-label', '打开 Muse 美化设置 (Alt+,)');
      btn.onclick = (e) => { e.stopPropagation(); this.opts.onToggle(); };
      opts.root.appendChild(btn);
    }
  }

  setOpenState(open: boolean): void {
    for (const b of [this.topbarBtn, this.fallbackBtn]) { b.classList.toggle('is-open', open); b.setAttribute('aria-expanded', String(open)); }
  }

  /** 顶栏 DOM 新增控件时主动失效；流式刷新只复用缓存，不再全页扫按钮。 */
  invalidate(): void { this.scan = null; }

  update(force = false): void {
    const mode = this.opts.getMode(), { innerWidth: vw, innerHeight: vh, location } = this.win;
    const narrow = vw <= NARROW_MAX_WIDTH, floating = mode === 'floating';
    const key = `${mode}:${vw}:${vh}:${location.href}`;
    const blocked = (!narrow && mode === 'native') || isBlockingOverlayOpen(this.doc);
    let pos = null;
    if (!blocked && (narrow || !floating)) {
      if (force || key !== this.scanKey || !this.scan || (this.scan.element && (!this.scan.element.isConnected || !isVisible(this.scan.element)))) {
        this.scanKey = key; this.scan = scanAnchors(this.doc, vw);
      }
      pos = position(this.doc, this.scan, vw, vh, floating);
    }
    this.activeTarget = pos?.topbar ? 'topbar' : pos || (!blocked && !narrow && floating) ? 'floating' : 'native';
    setHidden(this.topbarBtn, this.activeTarget !== 'topbar'); setHidden(this.fallbackBtn, this.activeTarget !== 'floating');
    if (!pos) { if (!narrow && floating && this.fallbackBtn.hasAttribute('style')) this.fallbackBtn.removeAttribute('style'); return; }
    const el = pos.topbar ? this.topbarBtn : this.fallbackBtn;
    setVars(el, { right: `${pos.right}px`, top: `${pos.top}px`, height: `${pos.height}px`, width: narrow ? `${ICON_SIZE}px` : '' }, '');
    if (pos.topbar) setHidden(this.topbarBtn.querySelector('span')!, narrow);
  }

  getActiveTarget = (): EntryMode => this.activeTarget;
}
