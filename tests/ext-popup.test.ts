import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const html = readFileSync(resolve(process.cwd(), 'ext/popup.html'), 'utf8');
const body = html.match(/<body>([\s\S]*)<\/body>/)![1].replace(/<script[\s\S]*?<\/script>/, '');
const state = {
  enabled: true,
  safeMode: false,
  themeMode: 'auto',
  activeThemeId: 'claude',
  timeline: true,
  dark: false,
  accent: '#c15f3c',
  themes: [{ id: 'claude', label: 'Claude' }],
};

async function boot(reply: unknown, stateReply: unknown = state) {
  vi.resetModules();
  document.body.innerHTML = body;
  const close = vi.fn();
  vi.stubGlobal('close', close);
  const sendMessage = vi.fn(async (_id: number, msg: { type: string }) =>
    msg.type === 'getState' ? stateReply : reply,
  );
  vi.stubGlobal('chrome', {
    tabs: {
      query: async () => [{ id: 7, url: 'https://muse.ai/chat' }],
      sendMessage,
      create: vi.fn(),
    },
  });
  await import('../ext/popup');
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith(7, { type: 'getState' }));
  return { close, sendMessage };
}

describe('extension popup open-settings contract', () => {
  it('shows feedback and stays open when the page cannot open settings', async () => {
    const { close } = await boot({ ok: false, reason: 'co-install' });
    document.getElementById('open-settings')!.click();
    await vi.waitFor(() => expect(document.getElementById('error')!.textContent).toContain('油猴'));
    expect(close).not.toHaveBeenCalled();
  });
  it('closes only after the page confirms settings opened', async () => {
    const { close, sendMessage } = await boot({ ok: true });
    document.getElementById('open-settings')!.click();
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
    expect(sendMessage).toHaveBeenCalledWith(7, { type: 'openSettings' });
  });
  it('renders switches, segmented mode and accent/dark from page state', async () => {
    await boot({ ok: true });
    expect(document.querySelectorAll('input.switch')).toHaveLength(3);
    expect(document.querySelector('#mode [aria-pressed="true"]')?.textContent).toBe('跟随');
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#c15f3c');
  });
  it('shows not-connected (refresh page) when a Muse tab has no content-script reply', async () => {
    await boot(null, null);
    await vi.waitFor(() => expect(document.getElementById('empty-text')!.textContent).toContain('未连接到页面'));
    expect(document.getElementById('main')!.style.display).toBe('none');
  });
  it('warns about co-install up front when panel is owned by the userscript', async () => {
    await boot({ ok: false, reason: 'co-install' }, { ...state, coInstall: true, mounted: false });
    await vi.waitFor(() => expect(document.getElementById('error')!.textContent).toContain('油猴'));
  });
  it('content handler mounts settings before opening and never fakes success', () => {
    const main = readFileSync(resolve(process.cwd(), 'src/main.ts'), 'utf8');
    expect(main).toContain(
      "settings.open(typeof msg.tab === 'string' ? msg.tab : undefined); const el = document.getElementById('mcb-settings')",
    );
    expect(main).toContain("reason: 'not-visible'");
    expect(main).toContain('settings && !settings.isMounted()'); // host-wiped root remounts
  });
});
