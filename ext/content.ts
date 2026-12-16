import '../src/main';
import { addSiteRule, markConflicts, patchApprovalRules, patchApprovalState } from '../src/core/approval-store';
import { LOG_LIMIT, newId, normalizeHost } from '../src/config/approval-rules';
import { initStorageMirror } from './storage-mirror';
initStorageMirror();
// Co-install guard: warn once if the userscript build is also active (never auto-disable it).
{
  let warned = false;
  const check = () => {
    const d = document.documentElement.dataset;
    if (!warned && d.museEnhanceUserscript && document.body) {
      warned = true;
      const n = document.createElement('div');
      n.dataset.mcbGen = '1';
      n.textContent = '检测到油猴版与扩展版同时启用，建议停用其一，避免重复渲染。';
      n.style.cssText =
        'position:fixed;z-index:2147483647;left:50%;top:16px;transform:translateX(-50%);background:#7c2d12;color:#fff;padding:10px 14px;border-radius:10px;font:14px sans-serif';
      document.body.appendChild(n);
      setTimeout(() => n.remove(), 12000);
    }
  };
  check();
  new MutationObserver(check).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-muse-enhance-userscript'],
  });
}

// ---- 阶段六一次性迁移：EXT8 审批助手的旧数据并入上游结构（设计稿 §6.2） ----
// approvalTrusted（字符串数组，前导点 = 含子域）→ 可信清单 sites；approvalAudit → 活动记录 log 行。
const APPROVAL_MIGRATED_KEY = 'muse-enhance:approval-migrated:v1';
async function migrateApprovalLegacy(): Promise<void> {
  try {
    if (localStorage.getItem(APPROVAL_MIGRATED_KEY)) return;
    const stored = await chrome.storage.local.get(['approvalTrusted', 'approvalAudit']);
    const trusted: unknown = stored.approvalTrusted;
    const audit: unknown = stored.approvalAudit;
    const entries = Array.isArray(audit) ? audit.filter((e) => e && typeof e === 'object') : [];
    if (!Array.isArray(trusted) || !trusted.length) {
      if (!entries.length) {
        localStorage.setItem(APPROVAL_MIGRATED_KEY, '1');
        return;
      }
    }
    const sites = (Array.isArray(trusted) ? trusted : [])
      .map((raw) => {
        const s = String(raw ?? '');
        const sub = s.startsWith('.');
        const host = normalizeHost(sub ? s.slice(1) : s);
        return host ? { id: newId(), host, sub, chats: [], on: true } : null;
      })
      .filter((s) => !!s);
    if (sites.length)
      void patchApprovalRules((rules) => ({
        sites: (sites as { host: string; sub: boolean }[]).reduce(
          (acc, s) => addSiteRule(acc, s.host, { sub: s.sub }),
          rules.sites,
        ),
      }));
    if (entries.length) {
      const rows = entries
        .map((e) => {
          const rec = e as Record<string, unknown>;
          const host = normalizeHost(rec.domain);
          const ts = typeof rec.seenAt === 'number' && rec.seenAt >= 0 ? Math.floor(rec.seenAt) : 0;
          return host ? { ts, key: `${host}|`, host, result: 'handled' as const } : null;
        })
        .filter((r) => !!r);
      if (rows.length)
        void patchApprovalState((data) => ({ log: markConflicts([...rows, ...data.log]).slice(0, LOG_LIMIT) }));
    }
    localStorage.setItem(APPROVAL_MIGRATED_KEY, '1');
  } catch {
    // 无 chrome.storage（油猴环境不会走到这里）或读写失败：下次再试，不置迁移标记。
  }
}

// ---- 消息桥：插件发出待决计数事件 → 转发给 Service Worker 计 badge（sw.ts 已有接收端）。 ----
document.addEventListener('mcb:aa-pending', ((e: CustomEvent) => {
  try {
    void chrome.runtime.sendMessage({ type: 'approvalCount', count: Number(e.detail?.count) || 0 });
  } catch {}
}) as EventListener);

void migrateApprovalLegacy();
