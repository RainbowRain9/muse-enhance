export interface NativeSettingsHostElements {
  dialog: HTMLElement; navList: HTMLElement; sidebarCol: HTMLElement; contentCol: HTMLElement; nativeItems: HTMLElement[];
}

export const SPARKLES_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4M22 5h-4"/></svg>';

const TAB_RE = /^(通用|浏览器|连接器|钱包|安全存储|权限|消息渠道|设备|数据控制|声音和虚拟形象|帮助与支持|法律信息|general|browser|connectors?|wallet|secure storage|permissions?|channels?|devices?|data controls?|voice.*avatar|help.*support|legal(?: information)?)$/i;
const LOGOUT_RE = /^(退出|退出登录|登出|log\s*out|sign\s*out)$/i;
const CLOSE_RE = /^(?:关闭(?:设置|弹窗|对话框|窗口)?|(?:close|dismiss)(?: settings| dialog| modal)?|[×✕✖])$/i;
const NAV_ITEM = 'button,[role="tab"],[role="menuitem"],[role="button"],a';
const DIALOG = '[role="dialog"],[aria-modal="true"],dialog[open]';
const EXCL = '#mcb-root,#mcb-native-embed,[data-mcb-gen],[role="log"],[data-message-item]';

const cleanLabel = (el: Element) => el.textContent?.replace(/\s+/g, ' ').trim() || el.getAttribute('aria-label')?.trim() || '';

function isOpenDialog(el: HTMLElement): boolean {
  if (!el.isConnected || el.dataset.state === 'closed' || el.closest(`${EXCL},[hidden],[aria-hidden="true"],dialog:not([open])`)) return false;
  const cs = getComputedStyle(el);
  return cs.display !== 'none' && cs.visibility !== 'hidden' && (!el.ownerDocument.documentElement.clientWidth || el.getClientRects().length > 0);
}

function findCloseButton(dialog: HTMLElement): HTMLElement | undefined {
  return [...dialog.querySelectorAll<HTMLElement>('button,[role="button"]')]
    .filter((b) => !b.closest(`${EXCL},[hidden],[disabled],[aria-hidden="true"]`))
    .find((b) => {
      const l = b.getAttribute('aria-label') || b.title || cleanLabel(b);
      return l ? CLOSE_RE.test(l.trim()) : !!b.querySelector('svg.lucide-x,[data-icon="x"],[data-icon="close"]');
    });
}

function findColumns(dialog: HTMLElement): NativeSettingsHostElements | null {
  const items = [...dialog.querySelectorAll<HTMLElement>(NAV_ITEM)].filter((el) => !el.closest(`${EXCL},[hidden],[aria-hidden="true"]`));
  const matched = items.filter((el) => TAB_RE.test(cleanLabel(el)));
  if (matched.length < 3) return null;
  for (const item of matched) {
    let navList = item.parentElement;
    while (navList && navList !== dialog && matched.filter((el) => navList!.contains(el)).length < 3) navList = navList.parentElement;
    if (!navList || navList === dialog || navList.closest(NAV_ITEM)) continue;
    const nativeItems = items.filter((el) => navList.contains(el) && !LOGOUT_RE.test(cleanLabel(el)));
    for (let side: HTMLElement | null = navList; side && side !== dialog && side.parentElement; side = side.parentElement) {
      const sr = side.getBoundingClientRect();
      const contentCol = [...side.parentElement.children].find((el): el is HTMLElement => {
        if (!(el instanceof HTMLElement) || el === side || el.matches(`${NAV_ITEM},script,style,[hidden],[data-mcb-gen]`)) return false;
        if (items.some((b) => el.contains(b) && LOGOUT_RE.test(cleanLabel(b))) || /^(?:设置|settings)$/i.test(cleanLabel(el))) return false;
        const r = el.getBoundingClientRect();
        return (!sr.width && !r.width) ? el.childElementCount > 0 : (r.width >= 240 && r.left >= sr.right - 2);
      });
      if (contentCol) return { dialog, navList, sidebarCol: side, contentCol, nativeItems };
    }
  }
  return null;
}

export function findNativeSettingsDialog(doc: Document = document): NativeSettingsHostElements | null {
  for (const d of doc.querySelectorAll<HTMLElement>(DIALOG)) {
    if (!isOpenDialog(d)) continue;
    const f = findColumns(d); if (f) return f;
  }
  for (const t of doc.querySelectorAll<HTMLElement>('h1,h2,h3,[role="heading"],[aria-label="设置"],[aria-label="Settings"]')) {
    if (t.closest(`${DIALOG},${EXCL}`) || !/^(?:设置|settings)$/i.test(cleanLabel(t))) continue;
    for (let p = t.parentElement, d = 0; p && p !== doc.body && d < 6; p = p.parentElement, d++) {
      const r = p.getBoundingClientRect();
      if (r.width >= 480 && r.height >= 320 && isOpenDialog(p)) { const f = findColumns(p); if (f) return f; }
    }
  }
  return null;
}

export interface NativeSettingsHostCallbacks { onSelectBeautify: (embed: HTMLElement) => void; onDeselectBeautify: () => void }

export class NativeSettingsHost {
  private current: NativeSettingsHostElements | null = null;
  private readonly navBtn = document.createElement('button');
  private readonly embed = document.createElement('div');
  private active = false;

  constructor(private readonly callbacks: NativeSettingsHostCallbacks) {
    Object.assign(this.navBtn, { type: 'button', id: 'mcb-native-nav-btn', className: 'mcb-native-nav-btn', innerHTML: `${SPARKLES_SVG}<span>美化设置</span>` });
    Object.assign(this.navBtn.dataset, { mcbGen: '1', mcbNativeNav: '1' });
    this.navBtn.setAttribute('role', 'tab'); this.navBtn.setAttribute('aria-selected', 'false'); this.navBtn.setAttribute('aria-controls', 'mcb-native-embed');
    this.navBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); this.activateBeautify(); });
    Object.assign(this.embed, { id: 'mcb-native-embed', className: 'mcb-native-embed', hidden: true });
    this.embed.dataset.mcbGen = '1';
    this.embed.setAttribute('role', 'tabpanel'); this.embed.setAttribute('aria-labelledby', this.navBtn.id);
  }

  private readonly onSidebarClick = (e: Event) => {
    const t = e.target instanceof Element ? e.target.closest(NAV_ITEM) : null;
    if (t && t !== this.navBtn) this.deactivateBeautify();
  };

  isDialogOpen = (): boolean => !!this.current && isOpenDialog(this.current.dialog);
  isBeautifyActive = (): boolean => this.active && this.isDialogOpen();

  sync(): boolean {
    const found = findNativeSettingsDialog();
    if (!found) { this.cleanup(); return false; }
    const old = this.current;
    if (old && old.dialog !== found.dialog) this.cleanup();
    else if (old && (old.sidebarCol !== found.sidebarCol || old.navList !== found.navList || old.contentCol !== found.contentCol)) this.releaseColumns(old);
    this.current = found;
    found.sidebarCol.addEventListener('click', this.onSidebarClick, true);
    for (const item of found.nativeItems) if (!item.dataset.mcbNativeItem) item.dataset.mcbNativeItem = '1';
    let last = found.nativeItems.find((el) => /^(法律信息|legal(?: information)?)$/i.test(cleanLabel(el))) ?? found.nativeItems.at(-1)!;
    while (last.parentElement && last.parentElement !== found.navList) last = last.parentElement;
    if (last.nextElementSibling !== this.navBtn) last.after(this.navBtn);
    if (this.embed.parentElement !== found.contentCol) found.contentCol.appendChild(this.embed);
    if (this.active) this.setSelected(true);
    return true;
  }

  private setSelected(on: boolean): void {
    this.active = on;
    this.current?.navList.classList.toggle('mcb-native-beautify-selected', on);
    this.current?.contentCol.classList.toggle('mcb-native-host-active', on);
    this.navBtn.classList.toggle('is-active', on);
    this.navBtn.setAttribute('aria-selected', String(on));
    this.embed.hidden = !on;
  }

  activateBeautify(): boolean {
    if (!this.isDialogOpen() && !this.sync()) return false;
    this.setSelected(true); this.callbacks.onSelectBeautify(this.embed); return true;
  }
  deactivateBeautify(): void { if (!this.active) return; this.setSelected(false); this.callbacks.onDeselectBeautify(); }

  closeNativeDialog(): void {
    const d = this.current?.dialog;
    this.deactivateBeautify();
    if (!d?.isConnected) return;
    const close = findCloseButton(d);
    if (close) close.click();
    else if (d instanceof HTMLDialogElement) d.close();
    else d.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
  }

  private releaseColumns(h: NativeSettingsHostElements): void {
    h.sidebarCol.removeEventListener('click', this.onSidebarClick, true);
    h.navList.classList.remove('mcb-native-beautify-selected');
    h.contentCol.classList.remove('mcb-native-host-active');
    for (const i of h.nativeItems) delete i.dataset.mcbNativeItem;
  }

  cleanup(): void {
    if (!this.current) return;
    this.deactivateBeautify(); this.releaseColumns(this.current);
    this.navBtn.remove(); this.embed.remove(); this.current = null;
  }
}
