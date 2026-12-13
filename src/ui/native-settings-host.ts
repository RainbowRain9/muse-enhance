export interface NativeSettingsHostElements {
  dialog: HTMLElement;
  navList: HTMLElement;
  sidebarCol: HTMLElement;
  contentCol: HTMLElement;
  nativeItems: HTMLElement[];
}

const NATIVE_TAB_LABEL_RE =
  /^(通用|浏览器|连接器|钱包|安全存储|权限|消息渠道|设备|数据控制|声音和虚拟形象|帮助与支持|法律信息|general|browser|connectors?|wallet|secure storage|permissions?|channels?|devices?|data controls?|voice.*avatar|help.*support|legal(?: information)?)$/i;
const LOGOUT_LABEL_RE = /^(退出|退出登录|登出|log\s*out|sign\s*out)$/i;
const CLOSE_LABEL_RE = /^(?:关闭(?:设置|弹窗|对话框|窗口)?|(?:close|dismiss)(?: settings| dialog| modal)?|[×✕✖])$/i;
const NAV_ITEM = 'button, [role="tab"], [role="menuitem"], [role="button"], a';
const DIALOG = '[role="dialog"], [aria-modal="true"], dialog[open]';
const EXCLUDED = '#mcb-root, #mcb-native-embed, [data-mcb-gen], [role="log"], [data-message-item]';

const SPARKLES_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>
  <path d="M20 3v4"/><path d="M22 5h-4"/>
</svg>`;

function cleanLabel(el: Element): string {
  return el.textContent?.replace(/\s+/g, ' ').trim() || el.getAttribute('aria-label')?.trim() || '';
}

function isOpenDialog(el: HTMLElement): boolean {
  if (!el.isConnected || el.closest(`${EXCLUDED}, [hidden], [aria-hidden="true"], dialog:not([open])`)) return false;
  if (el.dataset.state === 'closed') return false;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden') return false;
  // 入场动画可能从 opacity: 0 开始；只检查是否参与排版。
  return !el.ownerDocument.documentElement.clientWidth || el.getClientRects().length > 0;
}

function findCloseButton(dialog: HTMLElement): HTMLElement | undefined {
  const buttons = [...dialog.querySelectorAll<HTMLElement>('button, [role="button"]')].filter(
    (btn) => !btn.closest(`${EXCLUDED}, [hidden], [disabled], [aria-hidden="true"]`),
  );
  // 只接受明确的关闭操作，不能误点「关闭通知」或其他无标签的工具按钮。
  return buttons.find((btn) => {
    const label = btn.getAttribute('aria-label') || btn.title || cleanLabel(btn);
    return label ? CLOSE_LABEL_RE.test(label.trim()) : !!btn.querySelector('svg.lucide-x, [data-icon="x"], [data-icon="close"]');
  });
}

/** 从同一组设置项出发找双栏，避免把侧栏的标题、退出区或右栏的同名按钮当成内容列。 */
function findColumns(dialog: HTMLElement): NativeSettingsHostElements | null {
  const items = [...dialog.querySelectorAll<HTMLElement>(NAV_ITEM)].filter(
    (el) => !el.closest(`${EXCLUDED}, [hidden], [aria-hidden="true"]`),
  );
  const matched = items.filter((el) => NATIVE_TAB_LABEL_RE.test(cleanLabel(el)));
  if (matched.length < 3) return null;

  for (const item of matched) {
    let navList = item.parentElement;
    while (navList && navList !== dialog && matched.filter((el) => navList!.contains(el)).length < 3) {
      navList = navList.parentElement;
    }
    if (!navList || navList === dialog || navList.closest(NAV_ITEM)) continue;
    const nativeItems = items.filter((el) => navList.contains(el) && !LOGOUT_LABEL_RE.test(cleanLabel(el)));
    for (let side: HTMLElement | null = navList; side && side !== dialog; side = side.parentElement) {
      if (!side.parentElement) break;
      const candidates = [...side.parentElement.children].filter((el): el is HTMLElement =>
        el instanceof HTMLElement && el !== side && !el.matches(`${NAV_ITEM}, script, style, [hidden], [data-mcb-gen]`) &&
        !items.some((btn) => el.contains(btn) && LOGOUT_LABEL_RE.test(cleanLabel(btn))) &&
        !/^(?:设置|settings)$/i.test(cleanLabel(el)),
      );
      const sideRect = side.getBoundingClientRect();
      const contentCol = candidates.find((el) => {
        const r = el.getBoundingClientRect();
        if (!sideRect.width && !r.width) return el.childElementCount > 0;
        return r.width >= 240 && r.left >= sideRect.right - 2;
      });
      if (contentCol) return { dialog, navList, sidebarCol: side, contentCol, nativeItems };
    }
  }
  return null;
}

export function findNativeSettingsDialog(doc: Document = document): NativeSettingsHostElements | null {
  for (const dialog of doc.querySelectorAll<HTMLElement>(DIALOG)) {
    if (!isOpenDialog(dialog)) continue;
    const found = findColumns(dialog);
    if (found) return found;
  }

  // 非 ARIA 弹窗须有明确的设置标题，不能通过聊天记录里的几个同名链接接管页面。
  const titles = doc.querySelectorAll<HTMLElement>('h1, h2, h3, [role="heading"], [aria-label="设置"], [aria-label="Settings"]');
  for (const title of titles) {
    if (title.closest(`${DIALOG}, ${EXCLUDED}`) || !/^(?:设置|settings)$/i.test(cleanLabel(title))) continue;
    let parent = title.parentElement;
    for (let depth = 0; parent && parent !== doc.body && depth < 6; depth++, parent = parent.parentElement) {
      const r = parent.getBoundingClientRect();
      if (r.width < 480 || r.height < 320 || !isOpenDialog(parent)) continue;
      const found = findColumns(parent);
      if (found) return found;
    }
  }
  return null;
}

export interface NativeSettingsHostCallbacks {
  onSelectBeautify: (embedContainer: HTMLElement) => void;
  onDeselectBeautify: () => void;
}

/** 只增删脚本自己的两个节点，原生面板由 CSS 切换，保留 React 事件和表单状态。 */
export class NativeSettingsHost {
  private current: NativeSettingsHostElements | null = null;
  private readonly navBtn = document.createElement('button');
  private readonly embed = document.createElement('div');
  private active = false;
  private readonly callbacks: NativeSettingsHostCallbacks;

  constructor(callbacks: NativeSettingsHostCallbacks) {
    this.callbacks = callbacks;
    const btn = this.navBtn;
    btn.type = 'button';
    btn.id = 'mcb-native-nav-btn';
    btn.className = 'mcb-native-nav-btn';
    btn.dataset.mcbGen = '1';
    btn.dataset.mcbNativeNav = '1';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', 'false');
    btn.setAttribute('aria-controls', 'mcb-native-embed');
    btn.innerHTML = `${SPARKLES_SVG}<span>美化设置</span>`;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.activateBeautify();
    });
    this.embed.id = 'mcb-native-embed';
    this.embed.className = 'mcb-native-embed';
    this.embed.dataset.mcbGen = '1';
    this.embed.setAttribute('role', 'tabpanel');
    this.embed.setAttribute('aria-labelledby', btn.id);
    this.embed.hidden = true;
  }

  private readonly onSidebarClick = (event: Event) => {
    const target = event.target instanceof Element ? event.target.closest(NAV_ITEM) : null;
    if (target && target !== this.navBtn) this.deactivateBeautify();
  };

  isDialogOpen(): boolean {
    return !!this.current && isOpenDialog(this.current.dialog);
  }

  isBeautifyActive(): boolean {
    return this.active && this.isDialogOpen();
  }

  sync(): boolean {
    const found = findNativeSettingsDialog();
    if (!found) {
      this.cleanup();
      return false;
    }
    const old = this.current;
    if (old && old.dialog !== found.dialog) this.cleanup();
    else if (old && (old.sidebarCol !== found.sidebarCol || old.navList !== found.navList || old.contentCol !== found.contentCol)) {
      // React 可能仅替换一列，仍应保留打开的面板及滚动位置。
      this.releaseColumns(old);
    }
    this.current = found;
    found.sidebarCol.addEventListener('click', this.onSidebarClick, true);
    for (const item of found.nativeItems) {
      if (!item.dataset.mcbNativeItem) item.dataset.mcbNativeItem = '1';
    }

    // 有些版本把退出项和法律信息放在同一个列表，不能直接 append 到退出下方。
    let last = found.nativeItems.find((el) => /^(法律信息|legal(?: information)?)$/i.test(cleanLabel(el)))
      ?? found.nativeItems.at(-1)!;
    while (last.parentElement && last.parentElement !== found.navList) last = last.parentElement;
    if (last.nextElementSibling !== this.navBtn) last.after(this.navBtn);
    if (this.embed.parentElement !== found.contentCol) found.contentCol.appendChild(this.embed);
    if (this.active) this.setSelected(true);
    return true;
  }

  private setSelected(selected: boolean): void {
    this.active = selected;
    this.current?.navList.classList.toggle('mcb-native-beautify-selected', selected);
    this.current?.contentCol.classList.toggle('mcb-native-host-active', selected);
    this.navBtn.classList.toggle('is-active', selected);
    this.navBtn.setAttribute('aria-selected', String(selected));
    this.embed.hidden = !selected;
  }

  activateBeautify(): boolean {
    if (!this.isDialogOpen() && !this.sync()) return false;
    this.setSelected(true);
    this.callbacks.onSelectBeautify(this.embed);
    return true;
  }

  deactivateBeautify(): void {
    if (!this.active) return;
    this.setSelected(false);
    this.callbacks.onDeselectBeautify();
  }

  closeNativeDialog(): void {
    const dialog = this.current?.dialog;
    this.deactivateBeautify();
    if (!dialog?.isConnected) return;
    // 退出嵌入态后再找关闭按钮，避免使用重绘前的引用或误点脚本自己的关闭按钮。
    const close = findCloseButton(dialog);
    if (close) close.click();
    else if (dialog instanceof HTMLDialogElement) dialog.close();
    else dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
  }

  private releaseColumns(host: NativeSettingsHostElements): void {
    host.sidebarCol.removeEventListener('click', this.onSidebarClick, true);
    host.navList.classList.remove('mcb-native-beautify-selected');
    host.contentCol.classList.remove('mcb-native-host-active');
    for (const item of host.nativeItems) delete item.dataset.mcbNativeItem;
  }

  cleanup(): void {
    if (!this.current) return;
    this.deactivateBeautify();
    this.releaseColumns(this.current);
    this.navBtn.remove();
    this.embed.remove();
    this.current = null;
  }
}
