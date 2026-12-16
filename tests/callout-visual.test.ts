// @vitest-environment happy-dom
/**
 * Callout visual alignment with the Phycat generator reference values: 16px line icon +
 * 6px gap, pill title, borderless light container, 80px grayscale watermark with elastic
 * hover, .3s elastic fold. Icons are independently drawn generic geometry.
 */
import { describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { CALLOUT_META } from '../src/config/presets';
import { enhancePhycat, revertCallouts } from '../src/runtime/phycat';
import { runtimeCss } from '../src/styles';
import { arb, forAll } from './pbt';

const cfg = { ...DEFAULTS, phycat: true };

describe('callout visual contract', () => {
  it('every kind renders a distinct 16px line SVG icon, no emoji in the title', () => {
    const paths = new Set<string>();
    for (const kind of Object.keys(CALLOUT_META)) {
      document.body.innerHTML = `<div data-message-item="1"><blockquote><p>[!${kind}] 标题</p><p>正文</p></blockquote></div>`;
      const row = document.querySelector('[data-message-item]')!;
      enhancePhycat(cfg, [row]);
      const icon = row.querySelector('svg.mcb-callout-icon')!;
      expect(icon.getAttribute('viewBox')).toBe('0 0 24 24');
      expect(icon.getAttribute('stroke')).toBe('currentColor');
      paths.add(icon.querySelector('path')!.getAttribute('d')!);
      expect(row.querySelector('.mcb-callout-title-text')!.textContent).toBe('标题');
    }
    expect(paths.size).toBe(Object.keys(CALLOUT_META).length);
  });

  it('CSS carries the reference geometry and elastic motion', () => {
    for (const frag of [
      'padding: 12px 16px !important',
      'border: none !important',
      'border-radius: 12px !important',
      'display: inline-flex',
      'gap: 6px',
      'padding: 4px 12px',
      'border-radius: 50px',
      'background: rgba(255,255,255,.6)',
      'font-size: .9em',
      'margin-bottom: 12px',
      '.mcb-callout-icon { flex: 0 0 auto; width: 16px; height: 16px; color: currentColor; }',
      'right: -10px; bottom: -15px; font-size: 80px',
      'opacity: .12',
      'filter: grayscale(100%)',
      'opacity: .25; transform: rotate(0) scale(1.1); filter: grayscale(0)',
      'cubic-bezier(0.34, 1.56, 0.64, 1)',
      'transition: transform .4s var(--co-ease, cubic-bezier(0.34, 1.56, 0.64, 1))',
    ])
      expect(runtimeCss).toContain(frag);
    // Reduced-motion blanket rule still covers callout transitions.
    expect(runtimeCss).toMatch(
      /prefers-reduced-motion: reduce\) \{[^}]*animation: none !important; transition: none !important;/,
    );
  });

  it('property: fold toggle flips state and revert restores source for every kind/marker', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    forAll(
      arb.record({
        kind: arb.constantFrom(...Object.keys(CALLOUT_META)),
        fold: arb.constantFrom('', '+', '-'),
      }),
      ({ kind, fold }) => {
        const full = `[!${kind}]${fold} 标题\n正文内容`;
        document.body.innerHTML = `<div data-message-item="1"><blockquote><p></p></blockquote></div>`;
        const row = document.querySelector('[data-message-item]')!;
        const bq = row.querySelector('blockquote')!;
        bq.querySelector('p')!.textContent = full;
        enhancePhycat(cfg, [row]);
        expect(bq.classList.contains('mcb-callout')).toBe(true);
        expect(bq.dataset.mcbCollapsed).toBe(fold === '-' ? '1' : '0');
        if (fold) {
          (bq.querySelector('.mcb-callout-fold') as HTMLElement).click();
          expect(bq.dataset.mcbCollapsed).toBe(fold === '-' ? '0' : '1');
          expect(bq.querySelector('.mcb-callout-fold')!.getAttribute('aria-expanded')).toBe(
            fold === '-' ? 'true' : 'false',
          );
        }
        revertCallouts(row);
        expect(bq.textContent).toBe(full);
        expect(bq.querySelector('svg')).toBeNull();
      },
      { runs: 45 },
    );
    vi.unstubAllGlobals();
  });
});
