import { isMuseUrl } from './protocol';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let tabId: number | undefined;
const send = async (msg: unknown): Promise<any> => tabId == null ? null : chrome.tabs.sendMessage(tabId, msg).catch(() => null);
function render(s: any): void {
  if (!s) { $('empty').style.display = 'block'; $('main').style.display = 'none'; return; }
  ($('enabled') as HTMLInputElement).checked = !!s.enabled;
  ($('safe') as HTMLInputElement).checked = !!s.safeMode;
  ($('timeline') as HTMLInputElement).checked = !!s.timeline;
  const sel = $('theme') as HTMLSelectElement;
  sel.innerHTML = (s.themes || []).map((t: any) => `<option value="${t.id}">${t.label}</option>`).join('');
  sel.value = s.activeThemeId || 'default';
  document.querySelectorAll<HTMLButtonElement>('#mode button').forEach((b) =>
    b.setAttribute('aria-pressed', String(b.dataset.mode === s.themeMode)));
  for (const id of ['safe', 'theme', 'timeline']) ($(id) as HTMLInputElement).disabled = !s.enabled;
}
void (async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab?.id;
  if (!isMuseUrl(tab?.url)) return render(null);
  render(await send({ type: 'getState' }));
  $('enabled').addEventListener('change', async (e) => render(await send({ type: 'setEnabled', on: (e.target as HTMLInputElement).checked })));
  $('safe').addEventListener('change', async (e) => render(await send({ type: 'setSafeMode', on: (e.target as HTMLInputElement).checked })));
  $('timeline').addEventListener('change', async (e) => render(await send({ type: 'setTimeline', on: (e.target as HTMLInputElement).checked })));
  $('theme').addEventListener('change', async (e) => render(await send({ type: 'setTheme', id: (e.target as HTMLSelectElement).value })));
  document.querySelectorAll<HTMLButtonElement>('#mode button').forEach((b) =>
    b.addEventListener('click', async () => render(await send({ type: 'setThemeMode', mode: b.dataset.mode }))));
  $('open-settings').addEventListener('click', async () => { await send({ type: 'openSettings' }); window.close(); });
})();
$('open-muse').addEventListener('click', () => void chrome.tabs.create({ url: 'https://muse.ai/' }));
