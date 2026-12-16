import { normalizeDomain, summarize } from './approval';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
void (async () => {
  const v = await chrome.storage.local.get(['approvalTrusted', 'approvalAudit']);
  ($('trusted') as HTMLTextAreaElement).value = (v.approvalTrusted || []).join('\n');
  const audit = Array.isArray(v.approvalAudit) ? v.approvalAudit : [];
  const s = summarize(audit);
  $('audit-summary').textContent = `共 ${s.total} 条，涉及 ${s.distinctDomains} 个域名。`;
  $('diag').textContent = JSON.stringify(
    { version: '0.20.1', storage: 'local+sync mirror', approval: 'information only' },
    null,
    2,
  );
  $('save-trusted').addEventListener('click', async () => {
    const list = [
      ...new Set(($('trusted') as HTMLTextAreaElement).value.split(/\n+/).map(normalizeDomain).filter(Boolean)),
    ];
    await chrome.storage.local.set({ approvalTrusted: list });
    ($('trusted') as HTMLTextAreaElement).value = list.join('\n');
    $('msg').textContent = `已保存 ${list.length} 个域名`;
  });
  $('export-audit').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(audit, null, 2)], { type: 'application/json' }));
    a.download = 'approval-audit.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });
  $('clear-audit').addEventListener('click', async () => {
    await chrome.storage.local.set({ approvalAudit: [] });
    $('audit-summary').textContent = '共 0 条。';
  });
})();
