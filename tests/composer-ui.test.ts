// @vitest-environment happy-dom
/**
 * Composer UI bugs (2026-12-15, Rain screenshots):
 * 1. Placeholder/text in the composer renders as a doubled, offset layer. Root cause in our CSS:
 *    typography overrides were asymmetric — font-size covered [contenteditable] but line-height /
 *    letter-spacing covered only textarea, and neither covered the editor's paragraph or the
 *    host placeholder pseudo-element, so the placeholder layer and the real text layer were
 *    typeset with different geometry and visibly misregistered.
 * 2. The send button (grey filled circle, up arrow, beside the mic) was never themed.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULTS } from '../src/config/defaults';
import { DomEngine } from '../src/runtime/dom-engine';
import runtimeCss from '../src/runtime/style.css?inline';
import { arb, forAll } from './pbt';

const rect = (left: number, top: number, width: number, height: number): DOMRect =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
const mockRect = (el: Element, r: DOMRect) =>
  Object.defineProperty(el, 'getBoundingClientRect', { configurable: true, value: () => r });

/** Selector text of every rule that sets `prop` from the given custom property. */
const rulesFor = (prop: string, varName: string): string =>
  runtimeCss.split('}').filter((r) => r.includes(`${prop}: var(${varName})`)).join('}');

describe('composer placeholder layer geometry', () => {
  it('typesets editor, its paragraph and placeholder pseudo with identical geometry', () => {
    for (const [prop, varName] of [
      ['font-size', '--mcb-font-size'],
      ['line-height', '--mcb-line-height'],
      ['letter-spacing', '--mcb-letter-spacing'],
    ] as const) {
      const rule = rulesFor(prop, varName);
      expect(rule, `${prop} rule exists`).toContain('[data-hatch-chat-column]');
      // Real text layer: textarea AND contenteditable (host editor is contenteditable).
      expect(rule, `${prop} covers textarea`).toContain('textarea');
      expect(rule, `${prop} covers contenteditable`).toContain('[contenteditable="true"]');
      // Placeholder layer: TipTap/ProseMirror empty-paragraph pseudo + data-placeholder pseudo.
      expect(rule, `${prop} covers placeholder pseudo`).toMatch(/::before/);
      expect(rule, `${prop} covers data-placeholder`).toContain('data-placeholder');
    }
    // Font family likewise reaches the placeholder pseudo, not just the editor box.
    const fontRule = runtimeCss.split('}').filter((r) => r.includes('font-family: var(--mcb-font-body)')).join('}');
    expect(fontRule).toMatch(/::before/);
    // Placeholder colour follows the composer foreground for contenteditable too, not only textarea.
    const phRule = runtimeCss.split('}').filter((r) => r.includes('::placeholder')).join('}');
    expect(phRule).toMatch(/\[contenteditable="true"\][^{]*::before/);
  });
});

describe('composer send button theming', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
  });

  const mount = (buttons: string) => {
    document.body.innerHTML = `
      <main data-hatch-pane-frame><div data-hatch-chat-column>
        <div id="hatch-chat-scroll" role="log"></div>
        <div data-hatch-chat-composer-anchor>
          <div id="card" style="border-radius:28px;background-color:#ffffff;opacity:1">
            <button id="plus" aria-label="添加附件"><svg></svg></button>
            <div id="editor" contenteditable="true" role="textbox"><p data-placeholder="消息"></p></div>
            ${buttons}
          </div>
        </div>
      </div></main>`;
    mockRect(document.getElementById('hatch-chat-scroll')!, rect(0, 0, 900, 640));
    mockRect(document.getElementById('card')!, rect(100, 680, 800, 56));
    mockRect(document.getElementById('editor')!, rect(160, 692, 600, 32));
    mockRect(document.getElementById('plus')!, rect(116, 692, 32, 32));
    for (const b of document.querySelectorAll('#card button:not(#plus)')) {
      const el = b as HTMLElement;
      mockRect(el, rect(Number(el.dataset.x || 820), 692, 36, 36));
    }
    return new DomEngine(() => DEFAULTS);
  };

  it('marks the labelled send button, never mic/attach/stop', () => {
    const engine = mount(`
      <button id="mic" data-x="780" aria-label="语音输入"><svg></svg></button>
      <button id="send" data-x="824" aria-label="发送消息"><svg></svg></button>`);
    engine.markFloatingChatControls();
    expect(document.getElementById('send')!.hasAttribute('data-mcb-send')).toBe(true);
    expect(document.getElementById('mic')!.hasAttribute('data-mcb-send')).toBe(false);
    expect(document.getElementById('plus')!.hasAttribute('data-mcb-send')).toBe(false);
  });

  it('falls back to the rightmost filled circle when unlabelled (screenshot shape)', () => {
    const engine = mount(`
      <button id="mic" data-x="780" aria-label="语音"><svg></svg></button>
      <button id="send" data-x="824" style="border-radius:50%;background-color:#c9c4c4;opacity:1"><svg></svg></button>`);
    engine.markFloatingChatControls();
    expect(document.getElementById('send')!.hasAttribute('data-mcb-send')).toBe(true);
    expect(document.getElementById('mic')!.hasAttribute('data-mcb-send')).toBe(false);
  });

  it('property: exactly the send candidate is marked for any label/geometry mix', () => {
    forAll(
      arb.record({
        labelled: arb.bool(), micLabelled: arb.bool(), sendX: arb.int(700, 850), micX: arb.int(600, 690),
        disabled: arb.bool(),
      }),
      ({ labelled, micLabelled, sendX, micX, disabled }) => {
        const engine = mount(`
          <button id="mic" data-x="${micX}" ${micLabelled ? 'aria-label="语音输入"' : ''}><svg></svg></button>
          <button id="send" data-x="${sendX}" ${labelled ? 'aria-label="Send message"' : ''}
            ${disabled ? 'disabled' : ''} style="border-radius:50%;background-color:#c9c4c4;opacity:1"><svg></svg></button>`);
        engine.markFloatingChatControls();
        expect(document.getElementById('send')!.hasAttribute('data-mcb-send')).toBe(true);
        expect(document.getElementById('mic')!.hasAttribute('data-mcb-send')).toBe(false);
        expect(document.querySelectorAll('[data-mcb-send]')).toHaveLength(1);
      },
    );
  });

  it('themes the marked button with accent, hover, focus and disabled states', () => {
    const rule = runtimeCss.split('}').filter((r) => r.includes('[data-mcb-send')).join('}');
    expect(rule).toContain('var(--mcb-accent)');
    expect(rule).toContain(':hover');
    expect(rule).toContain(':focus-visible');
    expect(rule).toMatch(/:disabled|\[disabled\]|aria-disabled/);
    expect(rule).toMatch(/svg/);
  });
});
