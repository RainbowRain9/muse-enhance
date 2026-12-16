import { appendAudit, classifyAction, explainApproval, type ApprovalItem } from './approval';

// EXT8 approval assistant: information layer only. It never clicks approval cards, never
// auto-allows domains, never logs in or polls a backend. The final click is always the user's.
const APPROVE_RE = /^(批准|允许|同意|确认|approve|allow|confirm)/i;
const DOMAIN_RE = /\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/i;
let panel: HTMLElement | null = null;
let lastKey = '';

async function trustedList(): Promise<string[]> {
  try {
    const v = await chrome.storage.local.get('approvalTrusted');
    return Array.isArray(v.approvalTrusted) ? v.approvalTrusted : [];
  } catch {
    return [];
  }
}
async function audit(item: ApprovalItem): Promise<void> {
  try {
    const v = await chrome.storage.local.get('approvalAudit');
    const list = appendAudit(
      Array.isArray(v.approvalAudit) ? v.approvalAudit : [],
      {
        domain: item.domain,
        category: classifyAction(item.actionText).category,
        risk: classifyAction(item.actionText).risk,
        seenAt: item.seenAt,
        decision: 'unknown' as const,
      },
      200,
    );
    await chrome.storage.local.set({ approvalAudit: list });
  } catch {}
}

function scan(): void {
  if (!document.body) return;
  const buttons = [...document.querySelectorAll<HTMLElement>('button,[role="button"]')].filter(
    (b) => APPROVE_RE.test((b.textContent || '').trim()) && !b.closest('[data-mcb-approval]'),
  );
  const items: ApprovalItem[] = [];
  for (const b of buttons) {
    const card = b.closest('[role="dialog"],[role="alertdialog"],section,article,li,div');
    const text = (card?.textContent || b.textContent || '').replace(/\s+/g, ' ').slice(0, 500);
    const domain = text.match(DOMAIN_RE)?.[0]?.toLowerCase() || '';
    if (domain) items.push({ domain, actionText: text, seenAt: Date.now() });
  }
  const key = items
    .map((i) => i.domain)
    .sort()
    .join(',');
  try {
    void chrome.runtime.sendMessage({ type: 'approvalCount', count: items.length });
  } catch {}
  if (key === lastKey) return;
  lastKey = key;
  panel?.remove();
  panel = null;
  if (!items.length) return;
  void trustedList().then((trusted) => {
    if (key !== lastKey || !document.body) return;
    panel = document.createElement('aside');
    panel.dataset.mcbApproval = '1';
    panel.dataset.mcbGen = '1';
    panel.setAttribute('aria-label', '审批助手（仅提示，不会自动批准）');
    panel.style.cssText =
      'position:fixed;z-index:2147483646;right:16px;bottom:16px;max-width:340px;background:#111827;color:#f9fafb;border:1px solid #374151;border-radius:14px;padding:14px;font:13px/1.55 sans-serif;box-shadow:0 12px 40px #0008';
    const lines = items
      .map((item) => {
        const ex = explainApproval(item, trusted);
        void audit(item);
        return `<div style="margin-top:8px"><b>${ex.domain}</b> · ${ex.actionLabel} · 风险 ${ex.risk}<br>${ex.advice}</div>`;
      })
      .join('');
    panel.innerHTML = `<b>待审批 ${items.length} 项</b><div style="opacity:.8">仅供核对，最后点击由你决定。</div>${lines}`;
    document.body.appendChild(panel);
  });
}

export function initApprovalAssistant(): void {
  if (typeof chrome === 'undefined' || !chrome.storage) return;
  const run = () => {
    try {
      scan();
    } catch {}
  };
  if (document.body) run();
  else document.addEventListener('DOMContentLoaded', run, { once: true });
  new MutationObserver(() => {
    queueMicrotask(run);
  }).observe(document.documentElement, { childList: true, subtree: true });
}
