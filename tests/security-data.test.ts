import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS, STORE_KEY } from '../src/config/defaults';
import { MAX_PHYCAT_JSON_CHARS, parsePhycatJson } from '../src/config/phycat-palettes';
import { exportWarnings, guardImportedPatch, MAX_IMPORT_CHARS, parseImportedConfig } from '../src/core/config-io';
import { decodeThemeShareCode, encodeThemeShareCode } from '../src/core/share-code';
import { loadConfig, onSaveError, saveConfig } from '../src/core/storage';
import { bootRuntime } from '../src/runtime';
import { mountSettings } from '../src/ui/settings';
import { arb, forAll } from './pbt';

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

describe('S1 imported external URLs are held for confirmation', () => {
  it('property: no imported URL reaches the patch; only https is confirmable', () => {
    const url = arb.constantFrom(
      'https://fonts.example.com/a.css',
      'https://img.example.com/bg.png?sig=1',
      'http://evil.example.com/x.css',
      'data:image/png;base64,AAAA',
      'javascript:alert(1)',
      '//evil.example.com/x.css',
      'not a url',
      '',
    );
    forAll(arb.tuple(arb.array(url, { maxLength: 4 }), arb.array(url, { maxLength: 3 })), ([fonts, bgs]) => {
      const patch = { customFontUrl: fonts.join('\n'), bgImageUrl: bgs.join('\n'), width: 1320 };
      const { pendingExternal, droppedExternal } = guardImportedPatch(patch);
      expect(patch.width).toBe(1320);
      expect(patch.customFontUrl ?? '').toBe('');
      expect(patch.bgImageUrl ?? '').toBe('');
      for (const p of pendingExternal) for (const u of p.urls) expect(new URL(u).protocol).toBe('https:');
      const parts = fonts.concat(bgs).filter((s) => s.trim()).length; // newline-separated; commas stay inside URLs
      expect(pendingExternal.reduce((n, p) => n + p.urls.length, 0) + droppedExternal.length).toBe(parts);
    });
  });

  it('minimal counterexample: share code and config JSON strip font/bg URLs into pending', async () => {
    const cfg = {
      ...DEFAULTS,
      bgMode: 'image' as const,
      bgImageUrl: 'https://img.example.com/bg.png',
      customFontUrl: 'https://fonts.example.com/a.css',
    };
    const decoded = await decodeThemeShareCode(await encodeThemeShareCode(cfg));
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.patch.customFontUrl).toBeUndefined();
      expect(decoded.patch.bgImageUrl).toBeUndefined();
      expect(decoded.pendingExternal?.map((p) => p.hosts)).toEqual([['fonts.example.com'], ['img.example.com']]);
    }
    const res = parseImportedConfig(
      JSON.stringify({
        schema: 'muse-chat-beautify-config',
        version: 1,
        config: { ...cfg, bgImageUrl: 'http://img.example.com/bg.png' },
      }),
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.patch.bgImageUrl).toBeUndefined();
      expect(res.pendingExternal?.map((p) => p.key)).toEqual(['customFontUrl']);
      expect(res.droppedExternal?.join()).toContain('http://img.example.com');
    }
  });
});

describe('S3 decompression and import size caps', () => {
  const b64 = (bytes: Uint8Array) => {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  it('rejects a high-ratio share code past the decompressed cap', async () => {
    const payload = new TextEncoder().encode(JSON.stringify({ width: 1320, pad: 'a'.repeat(300_000) }));
    const stream = new Blob([payload]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const deflated = new Uint8Array(await new Response(stream).arrayBuffer());
    expect(deflated.byteLength).toBeLessThan(4096);
    const res = await decodeThemeShareCode('MUSE1:' + b64(deflated));
    expect(res).toMatchObject({ ok: false });
    if (!res.ok) expect(res.error).toContain('上限');
    const raw = await decodeThemeShareCode('MUSE1R:' + b64(payload));
    expect(raw.ok).toBe(false);
  });
  it('rejects oversized config and Phycat JSON', () => {
    expect(parseImportedConfig(' '.repeat(MAX_IMPORT_CHARS + 1))).toMatchObject({ ok: false });
    expect(parsePhycatJson(' '.repeat(MAX_PHYCAT_JSON_CHARS + 1))).toMatchObject({ ok: false });
  });
});

describe('U2 envelope storage, unknown keys, corruption, save failure', () => {
  it('property: unknown keys survive a load/save round trip inside the v2 envelope', () => {
    forAll(
      arb.array(arb.tuple(arb.string({ minLength: 1, maxLength: 8, chars: 'abcdefghij' }), arb.jsonValue(1)), {
        minLength: 1,
        maxLength: 4,
      }),
      (entries) => {
        localStorage.clear();
        const unknown: Record<string, unknown> = {};
        for (const [k, v] of entries) unknown[`future-${k}`] = v;
        localStorage.setItem(STORE_KEY, JSON.stringify({ width: 1320, ...unknown }));
        expect(loadConfig().width).toBe(1320);
        expect(saveConfig({ ...loadConfig(), width: 1480 })).toBe(true);
        const stored = JSON.parse(localStorage.getItem(STORE_KEY)!);
        expect(stored.v).toBe(2);
        for (const [k, v] of Object.entries(unknown)) expect(stored.cfg[k]).toEqual(v);
        expect(loadConfig().width).toBe(1480);
      },
    );
  });
  it('quarantines corrupt payloads once and falls back to defaults', () => {
    localStorage.setItem(STORE_KEY, '{broken json');
    expect(loadConfig()).toEqual(DEFAULTS);
    const keys = Object.keys(localStorage).filter((k) => k.startsWith(`${STORE_KEY}:corrupt:`));
    expect(keys).toHaveLength(1);
    expect(localStorage.getItem(keys[0])).toBe('{broken json');
    loadConfig();
    expect(Object.keys(localStorage).filter((k) => k.startsWith(`${STORE_KEY}:corrupt:`))).toHaveLength(1);
    expect(saveConfig({ ...DEFAULTS, width: 1320 })).toBe(true);
    expect(localStorage.getItem(keys[0])).toBe('{broken json');
    expect(loadConfig().width).toBe(1320);
  });
  it('reports save failure and recovery', () => {
    const seen: (string | null)[] = [];
    const off = onSaveError((l) => seen.push(l));
    const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(saveConfig({ ...DEFAULTS })).toBe(false);
    spy.mockRestore();
    expect(saveConfig({ ...DEFAULTS })).toBe(true);
    off();
    expect(seen).toEqual(['配置', null]);
  });
  it('export warnings name signed URLs and custom CSS only when present', () => {
    expect(exportWarnings({ ...DEFAULTS }, true)).toEqual([]);
    expect(
      exportWarnings({ ...DEFAULTS, bgImageUrl: 'https://i.example.com/a.png?sig=1', customCss: 'x{}' }, true),
    ).toHaveLength(2);
    expect(exportWarnings({ ...DEFAULTS, customCss: 'x{}' }, false)).toEqual([]);
  });
});

describe('settings panel: shortcuts, pending confirmation, save status, storage sync', () => {
  const altOn = (target: EventTarget, code: string, extra: KeyboardEventInit = {}) => {
    const e = new KeyboardEvent('keydown', { altKey: true, code, bubbles: true, cancelable: true, ...extra });
    target.dispatchEvent(e);
    return e;
  };
  it('U1: Alt+ chords are left to editors; Alt+, still toggles; repeat/shift/composing never fire', () => {
    document.body.innerHTML =
      '<textarea id="chat"></textarea><input id="plain"><div id="rich" contenteditable="true"></div>';
    const handle = mountSettings('0.19.3')!;
    const panel = document.getElementById('mcb-settings')!;
    for (const id of ['chat', 'plain', 'rich']) {
      const e = altOn(document.getElementById(id)!, 'KeyB');
      expect(e.defaultPrevented).toBe(false);
      expect(panel.hidden).toBe(true);
    }
    for (const extra of [{ shiftKey: true }, { repeat: true }, { isComposing: true }]) {
      expect(altOn(document, 'KeyB', extra).defaultPrevented).toBe(false);
      expect(panel.hidden).toBe(true);
    }
    altOn(document, 'KeyB');
    expect(panel.hidden).toBe(false);
    expect(handle.getActiveTab()).toBe('appearance');
    // Alt+, from inside the panel's own import textarea still closes it.
    altOn(document.getElementById('mcb-v2-import-text')!, 'Comma');
    expect(panel.hidden).toBe(true);
  });

  it('S1/U2: import holds external URLs until confirmed; save failure shows in role=status', async () => {
    mountSettings('0.19.3');
    const text = document.getElementById('mcb-v2-import-text') as HTMLTextAreaElement;
    text.value = JSON.stringify({
      schema: 'muse-chat-beautify-config',
      version: 1,
      config: {
        width: 1320,
        customFontUrl: 'https://fonts.example.com/a.css',
        bgMode: 'image',
        bgImageUrl: 'https://img.example.com/bg.png',
      },
    });
    document.getElementById('mcb-v2-import-apply')!.click();
    await vi.waitFor(() => expect(document.querySelectorAll('.mcb-v2-pending-ext')).toHaveLength(2));
    expect(loadConfig().customFontUrl).toBe('');
    expect(loadConfig().bgImageUrl).toBe('');
    expect(document.getElementById('mcb-v2-pending-ext')!.textContent).toContain('fonts.example.com');
    const enable = [...document.querySelectorAll<HTMLButtonElement>('.mcb-v2-pending-ext button')].find(
      (b) => b.textContent === '启用',
    )!;
    enable.click();
    expect(loadConfig().customFontUrl).toBe('https://fonts.example.com/a.css');
    expect(loadConfig().bgImageUrl).toBe('');
    const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    document.getElementById('mcb-bubbles-toggle')!.click();
    spy.mockRestore();
    const msg = document.getElementById('mcb-v2-save-msg')!;
    expect(msg.getAttribute('role')).toBe('status');
    expect(msg.textContent).toContain('保存失败');
  });

  it('U6: a storage event hot-syncs config and controls without writing back', async () => {
    vi.resetModules();
    document.body.innerHTML = '';
    document.head.innerHTML = '';
    const fresh = await import('../src/ui/settings');
    const cfg = { ...DEFAULTS };
    fresh.mountSettings('0.19.3', cfg);
    const before = JSON.stringify({ v: 2, cfg: { ...DEFAULTS } });
    localStorage.setItem(STORE_KEY, before);
    const next = JSON.stringify({ v: 2, cfg: { ...DEFAULTS, width: 1480, bubbles: false } });
    window.dispatchEvent(new StorageEvent('storage', { key: STORE_KEY, newValue: next }));
    expect(cfg.width).toBe(1480);
    expect(cfg.bubbles).toBe(false);
    expect((document.getElementById('mcb-width-range') as HTMLInputElement).value).toBe('1480');
    expect(localStorage.getItem(STORE_KEY)).toBe(before);
  });
});

describe('S2 diagnostics redaction, font referrerpolicy, upload cap', () => {
  it('no window diagnostics global; copy payload excludes secrets; font links send no referrer', async () => {
    const cfg = {
      ...DEFAULTS,
      customFontUrl: 'https://fonts.example.com/a.css?token=secret',
      bgMode: 'image' as const,
      bgImageUrl: 'https://img.example.com/bg.png?sig=secret',
      customCss: '/* secret-css */',
      customCssEnabled: true,
    };
    const runtime = bootRuntime({ config: cfg });
    expect((window as unknown as Record<string, unknown>).__MUSE_BEAUTIFY_DEBUG__).toBeUndefined();
    const diag = JSON.stringify(runtime.getDiagnostics());
    expect(diag).not.toContain('secret');
    expect(diag).toContain('fonts.example.com');
    const link = document.head.querySelector<HTMLLinkElement>('link[data-mcb-font-link*="fonts.example.com"]')!;
    expect(link.referrerPolicy).toBe('no-referrer');
    const big = new File(['<svg/>'], 'big.svg', { type: 'image/svg+xml' });
    Object.defineProperty(big, 'size', { value: 13 * 1024 * 1024 });
    const res = await runtime.uploadLocalBg(big);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('上限');
    runtime.dispose();
  });
});
