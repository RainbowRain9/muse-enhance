// @vitest-environment happy-dom
/**
 * v0.21 performance batch: token settle without O(rows) rescan, and raw-string-keyed
 * parse caches for custom palettes/themes. Operation counts, not wall-clock thresholds.
 * Wall-clock bench (happy-dom, Node 24, median): applyAppearance at 200 rows ~945ms vs
 * settle path ~1-4ms; resolvePhycatPalette with 20 stored palettes 108us -> ~1us cached.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { loadCustomPhycatPalettes, PHYCAT_PALETTE_KEY, saveCustomPhycatPalettes } from '../src/config/phycat-palettes';
import { loadCustomThemes } from '../src/config/theme-bundles';
import { bootRuntime, type RuntimeHandle } from '../src/runtime';
import type { MuseConfig } from '../src/types/config';
import { arb, forAll } from './pbt';
import { rect } from './helpers';

let rt: RuntimeHandle | undefined;

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  document.documentElement.className = '';
  document.documentElement.removeAttribute('style');
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
});
afterEach(() => {
  rt?.dispose();
  rt = undefined;
});

function fixture(rows: number, cfg: MuseConfig) {
  const row = (i: number) => `<div data-message-item="${i}" data-message-role="${i % 2 ? 'user' : 'assistant'}">
    <div style="border-radius:14px;background-color:#ffffff"><p>${'流式正文内容，含 ==重点== 与普通文本。'.repeat(6)}</p></div>
    <div style="display:none"><button aria-label="回复">↩</button></div></div>`;
  document.body.innerHTML = `<main><div id="hatch-chat-scroll" role="log">${Array.from({ length: rows }, (_, i) => row(i)).join('')}</div><textarea id="composer"></textarea></main>`;
  rect(document.getElementById('hatch-chat-scroll')!, 0, 0, 1000, 800);
  rect(document.getElementById('composer')!, 0, 680, 700, 60);
  document.querySelectorAll('[data-message-item]').forEach((el, i) => {
    rect(el, 0, i * 100, 800, 90);
  });
  rt = bootRuntime({ config: cfg });
  rt.refreshNow();
}

function countQueries(fn: () => void): number {
  let n = 0;
  const elQsa = Element.prototype.querySelectorAll,
    docQsa = document.querySelectorAll;
  const elQs = Element.prototype.querySelector,
    docQs = document.querySelector;
  Element.prototype.querySelectorAll = function (this: Element, s: string) {
    n++;
    return elQsa.call(this, s);
  } as typeof elQsa;
  Element.prototype.querySelector = function (this: Element, s: string) {
    n++;
    return elQs.call(this, s);
  } as typeof elQs;
  document.querySelectorAll = ((s: string) => {
    n++;
    return docQsa.call(document, s);
  }) as typeof docQsa;
  document.querySelector = ((s: string) => {
    n++;
    return docQs.call(document, s);
  }) as typeof docQs;
  try {
    fn();
  } finally {
    Element.prototype.querySelectorAll = elQsa;
    Element.prototype.querySelector = elQs;
    document.querySelectorAll = docQsa;
    document.querySelector = docQs;
  }
  return n;
}

describe('v0.21 token settle', () => {
  it('settle does O(1) DOM queries where full apply does O(rows) (200 rows)', () => {
    const cfg: MuseConfig = { ...DEFAULTS, bubbles: true, phycat: true };
    fixture(200, cfg);
    cfg.msgBlur = 18;
    cfg.width = 900;
    const settleQ = countQueries(() => rt!.settleTokens());
    const fullQ = countQueries(() => rt!.applyAppearance());
    expect(settleQ).toBeLessThan(60);
    expect(fullQ).toBeGreaterThan(settleQ * 20); // >20x fewer queries; wall-clock gap is larger
  });

  it('property: settle resting state equals full apply for random token values', () => {
    const cfg: MuseConfig = { ...DEFAULTS, bubbles: true, phycat: true };
    fixture(12, cfg);
    const snapshot = () =>
      [
        document.documentElement.className,
        document.documentElement.getAttribute('style'),
        document.querySelectorAll('[data-mcb-msg-surface]').length,
        document.querySelectorAll('[data-mcb-actions]').length,
        document.querySelectorAll('.mcb-phycat-mark').length,
      ].join('|');
    forAll(
      arb.record({
        msgBlur: arb.int(0, 24),
        width: arb.int(640, 1400),
        fontSize: arb.int(13, 22),
        msgAiOpacity: arb.int(0, 100),
        bgBlur: arb.int(0, 24),
      }),
      (patch) => {
        Object.assign(cfg, patch);
        rt!.settleTokens();
        const settled = snapshot();
        rt!.applyAppearance();
        expect(snapshot()).toBe(settled);
      },
      { runs: 12 },
    );
  });
});

describe('v0.21 parse caches', () => {
  it('custom palettes: cached records reused until the raw string changes', () => {
    const list = Array.from({ length: 20 }, (_, i) => ({
      id: `custom-${i}`,
      label: `配色${i}`,
      createdAt: '2026-01-01',
      light: { primary: '#112233' },
    }));
    expect(saveCustomPhycatPalettes(list as never)).toBe(true);
    const a = loadCustomPhycatPalettes(),
      b = loadCustomPhycatPalettes();
    expect(a).toHaveLength(20);
    expect(b[0]).toBe(a[0]); // same record identity: no re-sanitize
    expect(b).not.toBe(a); // array copy: caller mutation cannot poison the cache
    b.pop();
    expect(loadCustomPhycatPalettes()).toHaveLength(20);
    localStorage.setItem(PHYCAT_PALETTE_KEY, '[]');
    expect(loadCustomPhycatPalettes()).toEqual([]); // raw change invalidates
  });

  it('custom themes: cached until raw changes, corrupt raw yields empty', () => {
    localStorage.setItem(
      'muse-chat-beautify:themes:v1',
      JSON.stringify([{ id: 'mine', label: '我的', light: { msgAiColor: '#123456' } }]),
    );
    const a = loadCustomThemes();
    expect(a).toHaveLength(1);
    expect(loadCustomThemes()[0]).toBe(a[0]);
    localStorage.setItem('muse-chat-beautify:themes:v1', '{broken');
    expect(loadCustomThemes()).toEqual([]);
  });
});
