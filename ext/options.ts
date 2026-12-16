import { isMuseUrl, type ExtMessage, type ExtReply } from './protocol';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const note = (msg: string) => {
  $('status').textContent = msg;
};
type MuseTab = { id?: number; url?: string; windowId?: number };
async function museTab(): Promise<MuseTab | undefined> {
  const tabs: MuseTab[] = await chrome.tabs.query({ url: ['https://muse.ai/*', 'https://museai.com/*'] });
  return tabs.find((t) => isMuseUrl(t.url));
}
async function send(tabId: number, msg: ExtMessage): Promise<ExtReply | null> {
  return chrome.tabs.sendMessage(tabId, msg).catch(() => null);
}
async function refreshStatus(): Promise<void> {
  const tab = await museTab();
  if (!tab?.id) return note('未找到打开的 Muse 页面。点下面按钮会打开 muse.ai，页面加载后会自动打开设置。');
  const r = await send(tab.id, { type: 'getState' });
  if (!r || !('enabled' in r)) return note('Muse 页面未响应：请刷新该页面后重试（扩展更新或重载后旧页面需要刷新）。');
  note(
    r.enabled
      ? `已连接 Muse 页面：面板${r.mounted ? '已挂载' : '未挂载'}${r.coInstall ? '，检测到油猴版共装' : ''}。`
      : '扩展在页面内已停用：在 popup 里重新启用，或刷新页面。',
  );
}
async function openInPage(tab?: string): Promise<void> {
  const target = await museTab();
  if (!target?.id) {
    const created: MuseTab = await chrome.tabs.create({ url: 'https://muse.ai/' });
    note('已打开 muse.ai，等待页面加载后自动打开设置…');
    // Wait for the content script to answer, then open; bounded so a blocked page cannot hang this page.
    for (let i = 0; i < 40 && created.id; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const r = await send(created.id, { type: 'openSettings', tab });
      if (r && 'ok' in r && r.ok) return note('已在 Muse 页面打开设置。');
    }
    return note('页面已打开但设置没能自动弹出：等页面加载完后，再点一次按钮。');
  }
  await chrome.tabs.update(target.id, { active: true });
  if (target.windowId != null) await chrome.windows.update(target.windowId, { focused: true }).catch(() => {});
  const r = await send(target.id, { type: 'openSettings', tab });
  note(
    r && 'ok' in r && r.ok
      ? '已在 Muse 页面打开设置。'
      : '没能打开设置：请刷新 Muse 页面后重试；若油猴版同时启用，请停用其一。',
  );
}
void (async () => {
  $('open-settings').addEventListener('click', () => void openInPage());
  $('open-productivity').addEventListener('click', () => void openInPage('productivity'));
  $('diag').textContent = JSON.stringify(
    { version: chrome.runtime.getManifest().version, storage: 'local+sync mirror', approval: 'in-page 效率增强 tab' },
    null,
    2,
  );
  await refreshStatus();
})();
