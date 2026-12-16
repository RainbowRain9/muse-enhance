import { bounds, DIALOG, OWN } from '../core/dom';
import { icon as svgIcon } from '../core/icons';
import { NARROW_MAX_WIDTH } from '../config/defaults';

export interface NativeSettingsHostElements {
  dialog: HTMLElement; navList: HTMLElement; sidebarCol: HTMLElement;
  contentCol: HTMLElement | null; nativeItems: HTMLElement[]; single: boolean;
}

export const SPARKLES_SVG = svgIcon('<path d="m11 2 2.5 7.5L21 12l-7.5 2.5L11 22l-2.5-7.5L1 12l7.5-2.5zM20 2v5m-2.5-2.5h5"/>');

// Real host labels may carry suffixes/badges (e.g.「连接器 3」「通用设置」): match a known tab
// keyword inside a short label instead of demanding exact equality, which silently found no host.
const TAB_RE = /(通用|浏览器|连接器|钱包|安全存储|权限|消息渠道|设备|数据控制|声音和虚拟形象|帮助与支持|法律信息|外观|模型|通知|账户|个人资料|订阅|用量|general|browser|connectors?|wallet|secure storage|permissions?|channels?|devices?|data controls?|voice.*avatar|help.*support|legal|appearance|models?|notifications?|account|profile|subscription|usage)/i;
export const isSettingsTabLabel = (label: string): boolean => label.length > 0 && label.length <= 20 && TAB_RE.test(label);
const LOGOUT_RE = /^(退出|退出登录|登出|log\s*out|sign\s*out)$/i;
const CLOSE_RE = /^(?:关闭(?:设置|弹窗|对话框|窗口)?|(?:close|dismiss)(?: settings| dialog| modal)?|[×✕✖])$/i;
const SETTINGS_TITLE_RE = /^(?:设置|设定|settings|preferences|偏好设置)$/i;
const NAV_ITEM = 'button,[role="tab"],[role="menuitem"],[role="button"],a,[tabindex]';
const TITLE_SELECTOR = 'h1,h2,h3,h4,[role="heading"],[aria-label="设置"],[aria-label="Settings"]';
const TITLE_LEAF = `${TITLE_SELECTOR},div,span,p`, SHELL = 'main,#__next,#root,#app,[data-hatch-full-page-shell]';
const EXCL = `${OWN},[data-mcb-gen],[role="log"],[data-message-item]`;

const cleanLabel = (el: Element) => el.textContent?.replace(/\s+/g, ' ').trim() || el.getAttribute('aria-label')?.trim() || '';
const isTabish = (el: Element) => isSettingsTabLabel(cleanLabel(el)) || LOGOUT_RE.test(cleanLabel(el).replace(/^\W+/u, ''));
function navItems(root: HTMLElement): HTMLElement[] {
  const ok = (el: HTMLElement) => !el.closest(`${EXCL},[hidden],[aria-hidden="true"]`);
  const std = [...root.querySelectorAll<HTMLElement>(NAV_ITEM)].filter(ok);
  // Real nav rows may be plain divs: innermost short-label rows; matchedNav demands a >=3 cluster.
  const cand = [...root.querySelectorAll<HTMLElement>('div,span,li,p')].filter((el) => ok(el) && el.childElementCount <= 3 && isTabish(el) && !std.some((b) => el.contains(b) || b.contains(el)));
  const generic // Prefer the row (icon+label) over its label leaf.
     = cand.filter((el) => !cand.some((o) => o !== el && o.contains(el)));
  return [...std, ...generic];
}

function matchedNav(root: HTMLElement, items: HTMLElement[]): Pick<NativeSettingsHostElements, 'navList' | 'nativeItems'> | null {
  const matched = items.filter((el) => isSettingsTabLabel(cleanLabel(el)));
  if (matched.length < 3) return null;
  for (const item of matched) {
    let navList: HTMLElement | null = item.parentElement;
    while (navList && navList !== root && matched.filter((el) => navList!.contains(el)).length < 3) navList = navList.parentElement;
    const blocker = navList?.closest(NAV_ITEM);
    if (!navList || navList === root || (blocker && blocker !== root)) continue;
    const nativeItems = items.filter((el) => navList!.contains(el) && !LOGOUT_RE.test(cleanLabel(el)));
    if (nativeItems.length >= 3) return { navList, nativeItems };
  }
  return null;
}

function isOpenDialog(el: HTMLElement): boolean {
  if (!el.isConnected || el.dataset.state === 'closed' || el.closest(`${EXCL},[hidden],[aria-hidden="true"],dialog:not([open])`)) return false;
  const cs = getComputedStyle(el);
  const opacity = parseFloat(cs.opacity || '1');
  return cs.display !== 'none' && cs.visibility !== 'hidden' && (!Number.isFinite(opacity) || opacity > 0) && (!el.ownerDocument.documentElement.clientWidth || el.getClientRects().length > 0);
}

function findCloseButton(dialog: HTMLElement): HTMLElement | undefined {
  return [...dialog.querySelectorAll<HTMLElement>('button,[role="button"]')]
    .filter((b) => !b.closest(`${EXCL},[hidden],[disabled],[aria-hidden="true"]`))
    .find((b) => {
      const l = b.getAttribute('aria-label') || b.title || cleanLabel(b);
      return l ? CLOSE_RE.test(l.trim()) : !!b.querySelector('svg.lucide-x,[data-icon="x"],[data-icon="close"]');
    });
}

function closeSurface(d: HTMLElement): void {
  const close = findCloseButton(d);
  if (close) { close.click(); if (d instanceof HTMLDialogElement && d.open) d.close(); }
  else if (d instanceof HTMLDialogElement) d.close();
  else d.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
}

function findHost(dialog: HTMLElement, narrow: boolean): NativeSettingsHostElements | null {
  const items = navItems(dialog), nav = matchedNav(dialog, items);
  if (!nav) return null;
  const { navList, nativeItems } = nav;
  // Strong label cluster suffices: never drop the entry over content-column/title shape.
  const single = hasSettingsTitle(dialog) || nativeItems.length >= 5 ? { dialog, navList, nativeItems, sidebarCol: navList, contentCol: null, single: true } : null;
  if (single && narrow) return single;
  for (let side: HTMLElement | null = navList; side && side !== dialog && side.parentElement; side = side.parentElement) {
    const sr = bounds(side);
    const contentCol = [...side.parentElement.children].find((el): el is HTMLElement => {
      if (!(el instanceof HTMLElement) || el === side || el.matches(`${NAV_ITEM},script,style,[hidden],[data-mcb-gen]`)) return false;
      if (items.some((b) => el.contains(b) && LOGOUT_RE.test(cleanLabel(b))) || SETTINGS_TITLE_RE.test(cleanLabel(el))) return false;
      const r = bounds(el);
      return (!sr.width && !r.width) ? side !== navList && el.childElementCount > 0 : (r.width >= 240 && r.left >= sr.right - 2);
    });
    if (contentCol) return { dialog, navList, sidebarCol: side, contentCol, nativeItems, single: false };
  }
  return single;
}

function hasSettingsTitle(root: HTMLElement): boolean {
  if (SETTINGS_TITLE_RE.test((root.getAttribute('aria-label') || '').trim())) return true;
  for (const t of root.querySelectorAll<HTMLElement>(TITLE_LEAF))
    if (!t.closest(EXCL) && t.childElementCount === 0 && SETTINGS_TITLE_RE.test(cleanLabel(t))) return true;
  return false;
}

// Role-less host modals (plain div portals) are found only among large visible body-level
// containers, so sync never scans every div/span/p on the page.
function overlayCandidates(doc: Document, vw: number, vh: number): HTMLElement[] {
  const out: HTMLElement[] = [], walk = (el: Element, depth: number): void => {
    if (!(el instanceof HTMLElement) || depth > 3 || el.closest(EXCL) || el.matches(`${DIALOG},script,style,link,template`)) return;
    if (!depth && (el.matches(SHELL) || el.querySelector('#hatch-chat-scroll,[data-hatch-full-page-shell]'))) return;
    if (!isOpenDialog(el)) return;
    const r = bounds(el), big = !vw || !vh ? r.width >= 300 && r.height >= 280 : r.width >= vw * 0.55 && r.height >= vh * 0.45;
    if (big) { out.push(el); return; }
    if (depth < 3) for (const c of el.children) walk(c, depth + 1);
  };
  for (const c of doc.body?.children ?? []) walk(c, 0); return out;
}

let lastDiag = ''; const diag = (m: string) => { if (m !== lastDiag) console.info('[muse-enhance] native', lastDiag = m); };
export function findNativeSettingsDialog(doc: Document = document): NativeSettingsHostElements | null {
  const vw = doc.defaultView?.innerWidth || doc.documentElement.clientWidth || 0;
  const vh = doc.defaultView?.innerHeight || doc.documentElement.clientHeight || 0;
  const narrow = vw <= NARROW_MAX_WIDTH;
  for (const d of doc.querySelectorAll<HTMLElement>(DIALOG)) {
    if (!isOpenDialog(d)) continue;
    const f = findHost(d, narrow); if (f) { diag(`inject items=${f.nativeItems.length}`); return f; }
  }
  for (const p of overlayCandidates(doc, vw, vh)) {
    if (!hasSettingsTitle(p)) continue;
    const f = findHost(p, narrow); if (f) { diag(`inject items=${f.nativeItems.length}`); return f; }
  }
  return null;
}

export interface NativeSettingsHostCallbacks {
  onSelectBeautify: (embed: HTMLElement) => void;
  onDeselectBeautify: () => void;
  onOpenStandalone?: () => void;
}

export class NativeSettingsHost {
  private current: NativeSettingsHostElements | null = null;
  private readonly navBtn = document.createElement('button');
  private readonly embed = document.createElement('div');
  private active = false;

  constructor(private readonly callbacks: NativeSettingsHostCallbacks) {
    const { navBtn, embed } = this;
    navBtn.type = 'button'; navBtn.id = navBtn.className = 'mcb-native-nav-btn';
    navBtn.innerHTML = `<span class="mcb-native-nav-ic">${SPARKLES_SVG}</span><span>美化设置</span>`;
    navBtn.dataset.mcbGen = embed.dataset.mcbGen = '1';
    embed.id = embed.className = 'mcb-native-embed'; embed.hidden = true;
    navBtn.setAttribute('role', 'tab'); navBtn.setAttribute('aria-selected', 'false'); navBtn.setAttribute('aria-controls', embed.id);
    navBtn.onclick = e => { e.preventDefault(); e.stopPropagation(); this.activateBeautify(); };
    embed.setAttribute('role', 'tabpanel'); embed.setAttribute('aria-labelledby', navBtn.id);
  }

  private readonly onSidebarClick = (e: Event) => {
    const t = e.target instanceof Element ? e.target.closest(NAV_ITEM) : null;
    if (t && t !== this.navBtn) this.deactivateBeautify();
  };

  isDialogOpen = (): boolean => !!this.current && isOpenDialog(this.current.dialog);
  isBeautifyActive = (): boolean => this.active && !this.current?.single && this.isDialogOpen();

  sync(): boolean {
    const found = findNativeSettingsDialog();
    if (!found) { this.cleanup(); return false; }
    const old = this.current;
    if (old && old.dialog !== found.dialog) this.cleanup();
    else if (old && (old.navList !== found.navList || old.sidebarCol !== found.sidebarCol || old.contentCol !== found.contentCol || old.single !== found.single)) this.releaseColumns(old);
    if (old && old.dialog === found.dialog && this.active && found.single) this.deactivateBeautify();
    this.current = found;
    if (!found.single) {
      found.sidebarCol.addEventListener('click', this.onSidebarClick, true);
      for (const item of found.nativeItems) if (!item.dataset.mcbNativeItem) item.dataset.mcbNativeItem = '1';
    }
    let last = found.nativeItems.find((el) => /^(法律信息|legal(?: information)?)$/i.test(cleanLabel(el))) ?? found.nativeItems.at(-1)!;
    while (last.parentElement && last.parentElement !== found.navList) last = last.parentElement;
    if (last.nextElementSibling !== this.navBtn) last.after(this.navBtn);
    if (found.single) {
      if (this.embed.parentElement) this.embed.remove();
    } else if (found.contentCol && this.embed.parentElement !== found.contentCol) found.contentCol.appendChild(this.embed);
    if (this.active && !found.single) this.setSelected(true);
    return true;
  }

  private setSelected(on: boolean): void {
    this.active = on;
    this.current?.navList.classList.toggle('mcb-native-beautify-selected', on);
    this.current?.contentCol?.classList.toggle('mcb-native-host-active', on);
    this.navBtn.classList.toggle('is-active', on);
    this.navBtn.setAttribute('aria-selected', String(on));
    this.embed.hidden = !on;
  }

  /** 单栏/全屏设置不强行塞进右侧内容区：先关闭原生层，再打开同一个独立抽屉。 */
  private openStandalone(): void {
    const d = this.current?.dialog;
    this.cleanup();
    if (d?.isConnected) closeSurface(d);
    this.callbacks.onOpenStandalone?.();
  }

  activateBeautify(): boolean {
    if (!this.isDialogOpen() && !this.sync()) return false;
    if (this.current?.single) { this.openStandalone(); return true; }
    this.setSelected(true); this.callbacks.onSelectBeautify(this.embed); return true;
  }
  deactivateBeautify(): void { if (!this.active) return; this.setSelected(false); this.callbacks.onDeselectBeautify(); }

  closeNativeDialog(): void {
    const d = this.current?.dialog;
    this.deactivateBeautify();
    if (d?.isConnected) closeSurface(d);
  }

  private releaseColumns(h: NativeSettingsHostElements): void {
    h.sidebarCol.removeEventListener('click', this.onSidebarClick, true);
    h.navList.classList.remove('mcb-native-beautify-selected');
    h.contentCol?.classList.remove('mcb-native-host-active');
    for (const i of h.nativeItems) delete i.dataset.mcbNativeItem;
  }

  cleanup(): void {
    const cur = this.current;
    if (cur) { this.deactivateBeautify(); this.releaseColumns(cur); }
    this.navBtn.remove(); this.embed.remove(); this.current = null; this.active = false;
  }
}
