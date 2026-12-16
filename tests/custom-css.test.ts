import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS, MAX_CUSTOM_CSS } from '../src/config/defaults';
import { bootRuntime, type RuntimeHandle } from '../src/runtime';
import { applyCustomCss, CUSTOM_CSS_STYLE_ID, isSafeMode, removeCustomCss } from '../src/runtime/custom-css';
import type { MuseConfig } from '../src/types/config';
import { arb, forAll } from './pbt';

const SAFE_MODE_ATTR = 'data-mcb-safe-mode';
const cleanups: Array<() => void> = [];

function makeConfig(patch: Partial<MuseConfig> = {}): MuseConfig {
  return { ...DEFAULTS, ...patch };
}

function boot(cfg: MuseConfig): RuntimeHandle {
  const runtime = bootRuntime({ config: cfg });
  cleanups.push(() => runtime.dispose());
  return runtime;
}

function customSlot(): HTMLStyleElement | null {
  const el = document.getElementById(CUSTOM_CSS_STYLE_ID);
  return el instanceof HTMLStyleElement ? el : null;
}

afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
  history.replaceState(null, '', '/');
  removeCustomCss();
  document.getElementById('mcb-style')?.remove();
  document.getElementById('mcb-bg-layer')?.remove();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('custom CSS injection slot', () => {
  it('injects customCss synchronously after #mcb-style at document-start when enabled outside safe mode', () => {
    const css = 'body { color: #123456; }\n.mcb-test::before { content: "<ok>"; }';
    boot(makeConfig({ customCssEnabled: true, customCss: css }));

    const runtimeStyle = document.getElementById('mcb-style');
    const slot = customSlot();
    expect(runtimeStyle).not.toBeNull();
    expect(slot).not.toBeNull();
    expect(slot!.textContent).toBe(css);

    // #mcb-custom-css 必须排在运行时样式表之后，保证用户 CSS 可覆盖默认样式。
    const styles = [...document.head.querySelectorAll('style')];
    expect(styles.indexOf(runtimeStyle as HTMLStyleElement)).toBeGreaterThanOrEqual(0);
    expect(styles.indexOf(runtimeStyle as HTMLStyleElement)).toBeLessThan(styles.indexOf(slot!));
    expect(runtimeStyle!.compareDocumentPosition(slot!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('clears textContent but keeps the style element and config source when disabled', () => {
    const css = '.disabled { color: red; }';
    const cfg = makeConfig({ customCssEnabled: true, customCss: css });
    boot(cfg);

    const slot = customSlot()!;
    expect(slot.textContent).toBe(css);

    cfg.customCssEnabled = false;
    applyCustomCss(cfg);

    expect(customSlot()).toBe(slot);
    expect(slot.isConnected).toBe(true);
    expect(slot.textContent).toBe('');
    // 关闭开关只清空注入槽，绝不能清空用户配置中的源码。
    expect(cfg.customCss).toBe(css);

    cfg.customCssEnabled = true;
    applyCustomCss(cfg);
    expect(slot.textContent).toBe(css);
  });

  it('removes #mcb-custom-css on dispose', () => {
    const runtime = boot(makeConfig({ customCssEnabled: true, customCss: '.bye { color: blue; }' }));
    expect(customSlot()).not.toBeNull();

    runtime.dispose();
    expect(customSlot()).toBeNull();
  });

  it('truncates oversized customCss to MAX_CUSTOM_CSS without throwing at runtime', () => {
    const oversized = `/*${'x'.repeat(MAX_CUSTOM_CSS + 4096)}*/`;
    expect(oversized.length).toBeGreaterThan(MAX_CUSTOM_CSS);
    const cfg = makeConfig({ customCssEnabled: true, customCss: oversized });

    let runtime!: RuntimeHandle;
    expect(() => {
      runtime = boot(cfg);
    }).not.toThrow();

    const slot = customSlot();
    expect(slot).not.toBeNull();
    expect(slot!.textContent).toBe(oversized.slice(0, MAX_CUSTOM_CSS));
    expect(slot!.textContent!.length).toBe(MAX_CUSTOM_CSS);

    // 运行时兜底截断不得走 safe() 的错误分支。
    const errors = runtime.getDiagnostics().lastErrors as string[];
    expect(errors.filter((e) => e.startsWith('customCss:'))).toEqual([]);
  });

  it('is idempotent: re-applying identical CSS does not rewrite textContent', () => {
    const css = '.same { color: blue; }';
    const cfg = makeConfig({ customCssEnabled: true, customCss: css });
    boot(cfg);

    const slot = customSlot()!;
    const textNode = slot.firstChild;
    expect(textNode).not.toBeNull();

    // happy-dom 在 Element.prototype 上覆盖了 textContent，必须 spy 这一层才能拦截 <style> 写入。
    const setSpy = vi.spyOn(Element.prototype, 'textContent', 'set');
    applyCustomCss(cfg);
    applyCustomCss(cfg);

    expect(setSpy.mock.calls).toHaveLength(0);
    expect(slot.textContent).toBe(css);
    expect(slot.firstChild).toBe(textNode);

    // 正向对照：内容真正变化时 setter 必须被调用，证明上面的零调用不是 spy 失效。
    cfg.customCss = '.changed { color: red; }';
    applyCustomCss(cfg);
    expect(setSpy.mock.calls.length).toBeGreaterThan(0);
    expect(slot.textContent).toBe(cfg.customCss);
  });
});

describe('custom CSS safe mode', () => {
  const safeUrls = ['/?mcb-safe=1', '#mcb-safe', '#mcb-safe=1'] as const;

  for (const url of safeUrls) {
    it(`detects ${url}, injects nothing and marks documentElement`, () => {
      history.replaceState(null, '', url);
      expect(isSafeMode()).toBe(true);

      boot(makeConfig({ customCssEnabled: true, customCss: 'html { --unsafe: 1; }' }));

      const slot = customSlot();
      expect(slot).not.toBeNull();
      expect(slot!.textContent).toBe('');
      expect(document.documentElement.getAttribute(SAFE_MODE_ATTR)).toBe('1');
    });
  }

  it('leaves a normal URL unmarked and injects customCss', () => {
    history.replaceState(null, '', '/');
    expect(isSafeMode()).toBe(false);

    const css = '.normal { color: green; }';
    boot(makeConfig({ customCssEnabled: true, customCss: css }));

    expect(document.documentElement.hasAttribute(SAFE_MODE_ATTR)).toBe(false);
    expect(customSlot()?.textContent).toBe(css);
  });
});

describe('custom CSS textContent safety (PBT)', () => {
  it('round-trips arbitrary CSS text exactly without creating extra DOM nodes', () => {
    removeCustomCss();
    const headBefore = document.head.childElementCount;
    const bodyBefore = document.body.childElementCount;
    const chars = 'abcXYZ019 <>"\'{}\n\t;:&/*\\=-_!@#%()[]`~+,.中文';

    forAll(
      arb.string({ maxLength: 180, chars }),
      (css) => {
        applyCustomCss(makeConfig({ customCssEnabled: true, customCss: css }));
        const slot = customSlot();
        if (!slot) throw new Error('custom CSS slot missing');
        if (slot.textContent !== css) {
          throw new Error(`textContent mismatch: ${JSON.stringify(slot.textContent)} !== ${JSON.stringify(css)}`);
        }
        // 只允许复用同一个 <style>，文本绝不解析为子元素或扩散到 body/head。
        if (document.head.childElementCount !== headBefore + 1) throw new Error('extra nodes created in <head>');
        if (document.body.childElementCount !== bodyBefore) throw new Error('extra nodes created in <body>');
        if (slot.children.length !== 0) throw new Error('CSS text was parsed into child elements');
        if (slot.childNodes.length !== (css ? 1 : 0))
          throw new Error(`unexpected childNodes: ${slot.childNodes.length}`);
        return true;
      },
      { runs: 150, seed: 0xc55c55 },
    );

    expect(document.querySelectorAll('style')).toHaveLength(1);
  });
});
