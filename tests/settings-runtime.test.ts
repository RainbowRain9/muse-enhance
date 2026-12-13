import { expect, it, vi } from 'vitest';
import { DEFAULTS, STORE_KEY } from '../src/config/defaults';
import { loadConfig } from '../src/core/storage';

vi.mock('$', () => ({ GM_registerMenuCommand: vi.fn() }));

it('keeps a single settings panel and its preferences across legacy shortcuts and native dialog reuse', async () => {
  localStorage.setItem(STORE_KEY, JSON.stringify({ width: 1180, entryMode: 'rail' }));
  document.body.innerHTML = `
    <div role="dialog" hidden>
      <div><h2>设置</h2><nav><button>通用</button><button>浏览器</button><button>法律信息</button></nav></div>
      <div><button aria-label="关闭">×</button><section>原生设置内容</section></div>
    </div>`;
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
  const key = (code: string, repeat = false) => document.dispatchEvent(
    new KeyboardEvent('keydown', { altKey: true, bubbles: true, cancelable: true, code, repeat }),
  );
  await import('../src/main');
  const settings = document.getElementById('mcb-settings')!;
  const button = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!;
  expect(document.getElementById('mcb-v2-style')?.textContent).toContain('#mcb-settings');
  expect(getComputedStyle(settings).display).toBe('none');
  expect(document.querySelector('#mcb-native-nav-btn, .mcb-trigger:not([hidden])')).toBeNull();
  key('Comma');
  expect(settings.hidden).toBe(false);
  expect(getComputedStyle(settings).display).toBe('flex');
  const images = document.getElementById('mcb-bg-image-wrap')!;
  expect(images.hidden).toBe(true);
  expect(images.matches('#mcb-settings [hidden]')).toBe(true);
  expect(getComputedStyle(images).display).toBe('none');
  key('Comma', true);
  expect(settings.hidden).toBe(false);
  key('Comma');
  expect(getComputedStyle(settings).display).toBe('none');

  dialog.hidden = false;
  await vi.waitFor(() => expect(button('#mcb-native-nav-btn')).toBeTruthy());
  button('#mcb-native-nav-btn').click();
  button('[data-v2-tab="general"]').click();
  button('[data-entry="floating"]').click();
  document.getElementById('mcb-v2-default-peek')!.click();
  key('KeyW');
  key('KeyT');
  expect(loadConfig()).toMatchObject({ entryMode: 'floating', settingsPeek: true, width: 1320, timeline: false });

  dialog.hidden = true;
  await vi.waitFor(() => expect(settings.parentElement?.id).toBe('mcb-root'));
  expect(settings.hidden).toBe(true);
  expect(dialog.querySelector('.mcb-native-host-active, [data-mcb-gen]')).toBeNull();
  key('Comma');
  expect(settings.parentElement?.classList.contains('mcb-v2-peek')).toBe(true);
  button('#mcb-reset').click();
  await vi.waitFor(() => expect(loadConfig()).toEqual(DEFAULTS));
  expect(button('[data-entry="native"]').getAttribute('aria-pressed')).toBe('true');
  expect(document.querySelector('.mcb-trigger:not([hidden])')).toBeNull();
});
