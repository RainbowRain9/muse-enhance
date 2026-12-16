import '../src/main';
import { initStorageMirror } from './storage-mirror';
import { initApprovalAssistant } from './approval-content';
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
initApprovalAssistant();
