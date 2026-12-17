import { isMuseUrl } from './protocol';
// Service worker: menus, command forwarding, badge. Holds no business state.
const send = async (tabId: number | undefined, msg: unknown) => {
  if (tabId == null) return;
  try {
    await chrome.tabs.sendMessage(tabId, msg);
  } catch {}
};
chrome.runtime.onInstalled.addListener(async (d) => {
  await chrome.contextMenus.removeAll().catch(() => {});
  for (const [id, title] of [
    ['open-settings', '打开美化设置'],
    ['export-conversation', '导出当前对话'],
    ['safe-mode', '安全模式：停用自定义 CSS'],
  ] as const)
    chrome.contextMenus.create({
      id,
      title,
      contexts: ['page'],
      documentUrlPatterns: ['https://muse.ai/*', 'https://museai.com/*'],
    });
  if (d.reason === 'install') await chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') }).catch(() => {});
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'open-settings') void send(tab?.id, { type: 'openSettings' });
  // 只发控制命令打开本页导出窗口，不搬运正文、不加权限（EXPORT_DESIGN §14.3）。
  if (info.menuItemId === 'export-conversation') void send(tab?.id, { type: 'openConversationExport' });
  if (info.menuItemId === 'safe-mode') void send(tab?.id, { type: 'setSafeMode', on: true });
});
chrome.commands.onCommand.addListener((cmd, tab) => {
  if (cmd === 'open-settings') void send(tab?.id, { type: 'openSettings' });
});
chrome.runtime.onMessage.addListener((msg, sender) => {
  const tabId = sender?.tab?.id;
  if (tabId == null) return;
  if (msg?.type === 'badge') {
    void chrome.action.setBadgeText({ tabId, text: msg.text || '' });
    void chrome.action.setBadgeBackgroundColor({ tabId, color: msg.color || '#4d6bfe' });
    void chrome.action.setTitle({ tabId, title: msg.title || 'Enhance for Muse' });
  } else if (msg?.type === 'approvalCount') {
    const n = Number(msg.count) || 0;
    void chrome.action.setBadgeText({ tabId, text: n ? String(Math.min(n, 99)) : '' });
    if (n) void chrome.action.setBadgeBackgroundColor({ tabId, color: '#d97706' });
  }
});
const clearIfForeign = (tabId: number, url?: string) => {
  if (!isMuseUrl(url)) {
    void chrome.action.setBadgeText({ tabId, text: '' });
    void chrome.action.setTitle({ tabId, title: 'Enhance for Muse（在 Muse 页面使用）' });
  }
};
chrome.tabs.onUpdated.addListener((id, _info, tab) => clearIfForeign(id, tab?.url));
