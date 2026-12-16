import { isMuseUrl, type ExtMessage, type ExtReply, type ExtThemeMode } from './protocol';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let tabId: number | undefined;
const send = async (msg: ExtMessage): Promise<ExtReply | null> =>
  tabId == null ? null : chrome.tabs.sendMessage(tabId, msg).catch(() => null);
function render(reply: ExtReply | null, notConnected = false): void {
  // Truthy non-state replies (setEnabled's {ok:true}) keep the empty pane; the page reloads anyway.
  const s = reply && 'enabled' in reply ? reply : null;
  if (!s) {
    $('empty').style.display = 'block';
    $('main').style.display = 'none';
    // Muse tab but no content-script reply: orphaned by an extension update/reload, or not yet injected.
    if (notConnected && !reply)
      $('empty-text').textContent = '未连接到页面：请刷新 Muse 页面后重试（扩展更新或重载后，旧页面需要刷新）。';
    return;
  }
  if (s.coInstall && !s.mounted) {
    const err = $('error');
    err.textContent = '检测到油猴版同时启用，设置面板由油猴版接管：请停用其一后刷新页面。';
    err.style.display = 'block';
  }
  document.body.classList.toggle('dark', !!s.dark);
  if (s.accent) document.documentElement.style.setProperty('--accent', s.accent);
  ($('enabled') as HTMLInputElement).checked = !!s.enabled;
  ($('safe') as HTMLInputElement).checked = !!s.safeMode;
  ($('timeline') as HTMLInputElement).checked = !!s.timeline;
  const sel = $('theme') as HTMLSelectElement;
  sel.innerHTML = (s.themes || []).map((t) => `<option value="${t.id}">${t.label}</option>`).join('');
  sel.value = s.activeThemeId || 'default';
  document.querySelectorAll<HTMLButtonElement>('#mode button').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.mode === s.themeMode));
  });
  for (const id of ['safe', 'theme', 'timeline']) ($(id) as HTMLInputElement).disabled = !s.enabled;
}
void (async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab?.id;
  if (!isMuseUrl(tab?.url)) return render(null);
  render(await send({ type: 'getState' }), true);
  // 待决计数来自徽标（sw.ts 由页面的 mcb:aa-pending 事件驱动）
  try {
    const badge = tabId == null ? '' : await chrome.action.getBadgeText({ tabId });
    const n = Number(badge) || 0;
    if (n) {
      ($('pending-row') as HTMLElement).style.display = 'flex';
      $('pending-n').textContent = String(n);
      ($('pending-text') as HTMLElement).textContent = '在页面内浮层或效率增强栏处理';
    }
  } catch {}
  $('open-productivity').addEventListener('click', async () => {
    const r = await send({ type: 'openSettings', tab: 'productivity' });
    if (r && 'ok' in r && r.ok) return window.close();
    const err = $('error');
    err.textContent = '没能打开设置：请刷新 Muse 页面后重试。';
    err.style.display = 'block';
  });
  $('enabled').addEventListener('change', async (e) =>
    render(await send({ type: 'setEnabled', on: (e.target as HTMLInputElement).checked })),
  );
  $('safe').addEventListener('change', async (e) =>
    render(await send({ type: 'setSafeMode', on: (e.target as HTMLInputElement).checked })),
  );
  $('timeline').addEventListener('change', async (e) =>
    render(await send({ type: 'setTimeline', on: (e.target as HTMLInputElement).checked })),
  );
  $('theme').addEventListener('change', async (e) =>
    render(await send({ type: 'setTheme', id: (e.target as HTMLSelectElement).value })),
  );
  document.querySelectorAll<HTMLButtonElement>('#mode button').forEach((b) => {
    b.addEventListener('click', async () =>
      render(await send({ type: 'setThemeMode', mode: (b.dataset.mode || 'auto') as ExtThemeMode })),
    );
  });
  $('open-settings').addEventListener('click', async () => {
    const r = await send({ type: 'openSettings' });
    if (r && 'ok' in r && r.ok) return window.close();
    const reason = r && 'ok' in r ? r.reason : undefined;
    const err = $('error');
    err.textContent =
      reason === 'co-install'
        ? '检测到油猴版同时启用，设置面板由油猴版接管：请停用其一后刷新页面。'
        : reason === 'disabled'
          ? '扩展已停用：先打开上方「启用扩展」。'
          : !r
            ? '未连接到页面：请刷新 Muse 页面后重试（扩展更新或重载后，旧页面需要刷新）。'
            : '没能打开设置（' + (reason || 'unknown') + '）：请刷新 Muse 页面后重试，控制台有 [muse-enhance] 日志。';
    err.style.display = 'block';
  });
})();
$('open-muse').addEventListener('click', () => void chrome.tabs.create({ url: 'https://muse.ai/' }));
