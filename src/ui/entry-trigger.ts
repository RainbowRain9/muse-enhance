import { normalizeEntryMode } from '../config/defaults';
import { isBlockingOverlayOpen, isElementOccluded } from '../core/overlay';
import type { EntryMode } from '../types/config';

export { normalizeEntryMode };

export interface TopbarAnchorResult {
  right: number;
  top: number;
  height: number;
  /** 命中的原生通话按钮，供遮挡检测使用。 */
  element: HTMLElement;
}

const SPARKLES_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>
  <path d="M20 3v4"/><path d="M22 5h-4"/>
</svg>`;

const CALL_LABEL_RE = /通话|call|voice|audio/i;

function isElementVisible(el: Element): boolean {
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

/**
 * 探测原版 Muse 聊天区右上角「通话」胶囊按钮，计算紧邻其左侧的快捷胶囊坐标
 */
export function findTopbarCallAnchor(doc: Document = document, win: Window = window): TopbarAnchorResult | null {
  const vw = win.innerWidth;
  if (vw < 640) return null;

  const buttons = [...doc.querySelectorAll<HTMLButtonElement>('button')].filter((el) => {
    if (el.closest('#mcb-root, #mcb-native-embed, [role="dialog"], [aria-modal="true"], dialog, [data-message-item]')) return false;
    if (!isElementVisible(el)) return false;
    const r = el.getBoundingClientRect();
    if (r.top < 4 || r.top > 92 || r.height < 26 || r.height > 48 || r.width < 44 || r.width > 160) return false;
    if (r.left < vw * 0.35) return false;
    const label = `${el.textContent || ''} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''}`;
    return CALL_LABEL_RE.test(label);
  });

  if (!buttons.length) return null;
  buttons.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
  const r = buttons[0].getBoundingClientRect();
  return {
    right: Math.max(12, Math.round(vw - r.left + 8)),
    top: Math.round(r.top),
    height: Math.round(r.height),
    element: buttons[0],
  };
}

export interface EntryTriggerOptions {
  root: HTMLElement;
  getMode: () => EntryMode;
  onToggle: () => void;
}

/**
 * 可选主界面快捷入口控制器：
 * - 默认 mode = 'native' 时完全不向主界面注入任何悬浮按钮，彻底零遮挡（入口直接融合在 Muse 原生设置左侧 Tab 栏）；
 * - 仅当用户主动在设置中勾选 'topbar' 或 'floating' 时展示对应快捷按钮。
 */
export class EntryTriggerController {
  private readonly topbarBtn: HTMLButtonElement;
  private readonly fallbackBtn: HTMLButtonElement;
  private readonly opts: EntryTriggerOptions;
  private activeTarget: 'native' | 'topbar' | 'floating' = 'native';

  constructor(opts: EntryTriggerOptions) {
    this.opts = opts;

    this.topbarBtn = document.createElement('button');
    this.topbarBtn.id = 'mcb-trigger-topbar';
    this.topbarBtn.type = 'button';
    this.topbarBtn.className = 'mcb-trigger mcb-trigger-topbar';
    this.topbarBtn.setAttribute('aria-label', '打开 Muse 美化设置 (Alt+,)');
    this.topbarBtn.title = '美化设置 (Alt+,)';
    this.topbarBtn.innerHTML = `${SPARKLES_SVG}<span>美化</span>`;
    this.topbarBtn.hidden = true;

    this.fallbackBtn = document.createElement('button');
    this.fallbackBtn.id = 'mcb-trigger-fallback';
    this.fallbackBtn.type = 'button';
    this.fallbackBtn.className = 'mcb-trigger mcb-trigger-fallback';
    this.fallbackBtn.setAttribute('aria-label', '打开 Muse 美化设置 (Alt+,)');
    this.fallbackBtn.title = 'Muse 美化设置 (Alt+,)';
    this.fallbackBtn.innerHTML = SPARKLES_SVG;
    this.fallbackBtn.hidden = true;

    for (const btn of [this.topbarBtn, this.fallbackBtn]) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.opts.onToggle();
      });
      this.opts.root.appendChild(btn);
    }
  }

  setOpenState(isOpen: boolean): void {
    for (const btn of [this.topbarBtn, this.fallbackBtn]) {
      btn.classList.toggle('is-open', isOpen);
      btn.setAttribute('aria-expanded', String(isOpen));
    }
  }

  update(): void {
    const mode = normalizeEntryMode(this.opts.getMode());

    // 灯箱 / 原生全屏等阻塞浮层打开时让出入口，不穿透在浮层之上。
    // activeTarget 保持当前模式，浮层关闭后的下一次 update 会恢复按钮。
    if (mode !== 'native' && isBlockingOverlayOpen()) {
      this.topbarBtn.hidden = true;
      this.fallbackBtn.hidden = true;
      return;
    }

    if (mode === 'native') {
      this.topbarBtn.hidden = true;
      this.fallbackBtn.hidden = true;
      this.activeTarget = 'native';
      return;
    }

    if (mode === 'topbar') {
      const topbarAnchor = findTopbarCallAnchor();
      if (topbarAnchor && !isElementOccluded(topbarAnchor.element)) {
        this.topbarBtn.style.right = `${topbarAnchor.right}px`;
        this.topbarBtn.style.top = `${topbarAnchor.top}px`;
        this.topbarBtn.style.height = `${topbarAnchor.height}px`;
        this.topbarBtn.hidden = false;
        this.fallbackBtn.hidden = true;
        this.activeTarget = 'topbar';
        return;
      }
      // 未找到通话胶囊、或它被宿主浮层遮挡时柔和回退到 native，不强行弹出遮挡按钮
      this.topbarBtn.hidden = true;
      this.fallbackBtn.hidden = true;
      this.activeTarget = 'native';
      return;
    }

    // mode === 'floating'
    this.topbarBtn.hidden = true;
    this.fallbackBtn.hidden = false;
    this.activeTarget = 'floating';
  }

  getActiveTarget(): 'native' | 'topbar' | 'floating' {
    return this.activeTarget;
  }
}
