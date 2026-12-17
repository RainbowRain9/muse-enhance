// Ported from homieyangg/muse-auto-approve (MIT License, Copyright (c) 2026 homieyangg)
// 页内浮层（设计稿 §9.2，上游 popup「等你决定」的页内形态）：有待决卡时出现在右下角，
// 列出每一项与作用范围按钮；没有待决项时不出现。购买类只有「仅此一次」。信任后立即
// 请求一次全量扫描把卡点掉（mcb:aa-scan）。解释文案并入 EXT8 的 explainApproval 语义。

import { addChatRule, grantOnceMemory, loadApprovalRules, patchApprovalRules, patchApprovalState, ruleChange } from '../../core/approval-store';
import { approvalCss as css } from '../../styles';
import { mountStyle, OWN } from '../../core/dom';
import { isPurchase, type ApprovalCardInfo } from './labels';
import type { WaitingItem } from '../../config/approval-rules';

const INTRO_KEY = 'muse-enhance:approval-intro:v1';
const PANEL_ID = 'mcb-approval-panel';
let panel: HTMLElement | null = null;
let styleEl: HTMLStyleElement | null = null;
let bound = false;

/** 上游 SCOPE_TEXT 的中文单语（§4.2：界面中文、匹配保留多语）。 */
const SCOPE_LABEL: Record<string, string> = {
  site: '此站点（任何会话）',
  siteChat: '此站点（仅此会话）',
  action: '此操作（任何会话）',
  actionChat: '此操作（仅此会话）',
  chat: '此会话的全部',
  once: '仅此一次',
};

const itemLabel = (item: WaitingItem): string => (item.site ? `上传到 ${item.site}` : item.host || item.action || item.title || '未知请求');

// 說明這張卡為什麼沒有自動按：購買卡永遠要人工決定；「全部放行」預設不含發文這類動作
function pendingReason(item: WaitingItem, mode: string, includeActions: boolean): string {
  if (isPurchase(item as ApprovalCardInfo)) return '购买 / 结账 / 支付类永不自动放行，只接受「仅此一次」。';
  if (mode === 'all' && !item.host && !item.site && !includeActions) return '「全部放行」默认不含发帖、发邮件等操作类，可开启「含操作类」或逐项信任。';
  return '';
}

// 結帳、購買的卡不會自動按，只給「仅此一次」（上游 scopeOptions）
export function scopeOptions(item: WaitingItem): string[] {
  if (isPurchase(item as ApprovalCardInfo)) return ['once'];
  const scopes: string[] = [];
  if (item.host) scopes.push('site');
  if (item.host && item.chat) scopes.push('siteChat');
  if (!item.host && item.action) scopes.push('action');
  if (!item.host && item.action && item.chat) scopes.push('actionChat');
  if (item.chat) scopes.push('chat');
  scopes.push('once');
  return scopes;
}

// 依選的範圍加進信任清單；「仅此一次」交给扫描把卡点掉，但不记住
async function allowPending(item: WaitingItem, scope: string): Promise<void> {
  if (scope === 'once') {
    // 绑具体审批实例（astra P0-1）：有 approvalId 持久化记录；无稳定 ID 只给内存授权，不跨页面恢复
    if (item.approvalId) {
      const grant = { key: item.key, approvalId: item.approvalId, ts: Date.now() };
      await patchApprovalState((data) => (data.allowOnce.some((g) => g.approvalId === grant.approvalId) ? null : { allowOnce: [...data.allowOnce, grant].slice(-64) }));
    } else grantOnceMemory(item.key);
  } else if (scope === 'chat') {
    patchApprovalRules((rules) => ({ chats: addChatRule(rules.chats, item.chat || '') }));
  } else {
    const patch = ruleChange(loadApprovalRules(), item, scope);
    if (patch) patchApprovalRules(() => patch);
  }
  document.dispatchEvent(new CustomEvent('mcb:aa-scan'));
}

/** 待决项节点（浮层与「效率增强」栏共用）：标签、来源、原因与作用范围按钮。onAllowed 在写入后调用。 */
export function buildPendingItem(item: WaitingItem, mode: string, includeActions: boolean, onAllow?: () => void): HTMLElement {
  const card = document.createElement('div');
  card.className = 'aa-item';
  const head = document.createElement('div');
  head.className = 'aa-item-head';
  const label = document.createElement('b');
  label.textContent = itemLabel(item);
  const meta = document.createElement('small');
  meta.textContent = item.chat ? `来自 ${item.chat}` : '来源未知';
  head.append(label, meta);
  const reason = pendingReason(item, mode, includeActions);
  card.append(head);
  if (reason) {
    const note = document.createElement('small');
    note.className = 'aa-reason';
    note.textContent = reason;
    card.append(note);
  }
  const scopes = document.createElement('div');
  scopes.className = 'aa-scopes';
  for (const scope of scopeOptions(item)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = SCOPE_LABEL[scope] ?? scope;
    btn.addEventListener('click', () => {
      void allowPending(item, scope);
      onAllow?.();
    });
    scopes.append(btn);
  }
  card.append(scopes);
  return card;
}

function itemNode(item: WaitingItem, mode: string, includeActions: boolean): HTMLElement {
  return buildPendingItem(item, mode, includeActions, () => itemNodeRemove(item));
}
let itemNodeRemove = (_item: WaitingItem) => {};

// 首次出现审批卡时的一次性说明（上游欢迎页的对应物，默认值相同）
function introNode(): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'aa-intro';
  const b = document.createElement('b');
  b.textContent = '自动审批已启用';
  const text = document.createElement('small');
  text.textContent = '默认「只放行可信清单」：下方卡在没有命中规则前不会被点。按作用范围信任它，或保持手动。购买 / 结账 / 支付类永不自动放行。可随时在设置的「效率增强」栏关闭。';
  wrap.append(b, document.createElement('br'), text);
  return wrap;
}

itemNodeRemove = () => render(lastDetail);
let lastDetail: { count: number; items: WaitingItem[]; mode?: string; includeActions?: boolean } = { count: 0, items: [] };

function render(detail: { count: number; items: WaitingItem[]; mode?: string; includeActions?: boolean }): void {
  lastDetail = detail;
  if (!detail.count || !detail.items.length) {
    panel?.remove();
    panel = null;
    return;
  }
  if (!styleEl?.isConnected) styleEl = mountStyle('mcb-approval-style', css);
  if (!panel?.isConnected) {
    panel?.remove();
    panel = document.createElement('aside');
    panel.dataset.mcbApproval = '1';
    panel.dataset.mcbGen = '1';
    panel.id = PANEL_ID;
    panel.setAttribute('role', 'status');
    panel.setAttribute('aria-label', '等你决定的审批');
    document.body.appendChild(panel);
  }
  panel.replaceChildren();
  const title = document.createElement('b');
  title.textContent = `等你决定 · ${detail.count} 项`;
  panel.append(title);
  try {
    if (!localStorage.getItem(INTRO_KEY)) {
      panel.append(introNode());
      localStorage.setItem(INTRO_KEY, '1');
    }
  } catch {}
  const mode = detail.mode ?? 'trusted';
  const includeActions = detail.includeActions ?? false;
  for (const item of detail.items) panel.append(itemNode(item, mode, includeActions));
}

/** 挂载浮层：监听 mcb:aa-pending 与样式生命周期；返回清理函数。 */
export function initApprovalPanel(): () => void {
  if (bound) return () => {};
  bound = true;
  const listener = (e: Event) => render((e as CustomEvent).detail ?? { count: 0, items: [] });
  document.addEventListener('mcb:aa-pending', listener);
  return () => {
    document.removeEventListener('mcb:aa-pending', listener);
    panel?.remove();
    panel = null;
    styleEl?.remove();
    styleEl = null;
    bound = false;
  };
}

/** 浮层当前 DOM（测试与设置栏状态行用）。 */
export const approvalPanelNode = (): HTMLElement | null => panel;
/** 自生节点标记集合（prefilter 已按 [data-mcb-gen] 忽略，这里供测试断言）。 */
export const PANEL_OWN = OWN;
