import { afterEach, describe, expect, it, vi } from 'vitest';
import { findBlockingOverlay, isBlockingOverlayOpen, isElementOccluded } from '../src/core/overlay';

function mockRect(el: Element, width: number, height: number, left = 0, top = 0): void {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(new DOMRect(left, top, width, height));
}

function appendDialog(parent: Element = document.body): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('role', 'dialog');
  parent.appendChild(el);
  return el;
}

function stubElementsFromPoint(stack: Element[] | undefined): void {
  Object.defineProperty(document, 'elementsFromPoint', {
    configurable: true,
    writable: true,
    value: stack ? () => stack : undefined,
  });
}

function stubFullscreen(el: Element | null): void {
  Object.defineProperty(document, 'fullscreenElement', {
    configurable: true,
    writable: true,
    value: el,
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'elementsFromPoint');
  Reflect.deleteProperty(document, 'fullscreenElement');
  document.body.innerHTML = '';
});

describe('findBlockingOverlay', () => {
  it('detects a fixed full-viewport role=dialog', () => {
    const dialog = appendDialog();
    dialog.style.position = 'fixed';
    mockRect(dialog, window.innerWidth, window.innerHeight);

    expect(findBlockingOverlay()).toBe(dialog);
    expect(isBlockingOverlayOpen()).toBe(true);
  });

  it('ignores dialogs smaller than 60% of the viewport', () => {
    const dialog = appendDialog();
    mockRect(dialog, window.innerWidth * 0.4, window.innerHeight * 0.4);

    expect(findBlockingOverlay()).toBeNull();
    expect(isBlockingOverlayOpen()).toBe(false);
  });

  it('ignores dialogs inside the extension roots', () => {
    const root = document.createElement('div');
    root.id = 'mcb-root';
    document.body.appendChild(root);
    const dialog = appendDialog(root);
    mockRect(dialog, window.innerWidth, window.innerHeight);

    expect(findBlockingOverlay()).toBeNull();

    const embed = document.createElement('div');
    embed.id = 'mcb-native-embed';
    document.body.appendChild(embed);
    const embedded = appendDialog(embed);
    mockRect(embedded, window.innerWidth, window.innerHeight);

    expect(findBlockingOverlay()).toBeNull();
  });

  it('detects a role-less fixed lightbox that fills the viewport', () => {
    const lightbox = document.createElement('div');
    lightbox.style.position = 'fixed';
    document.body.appendChild(lightbox);
    mockRect(lightbox, window.innerWidth, window.innerHeight);

    expect(findBlockingOverlay()).toBe(lightbox);
  });

  it('detects a role-less fixed lightbox nested inside a portal wrapper while ignoring app shells', () => {
    const app = document.createElement('div');
    app.id = '__next';
    const appChild = document.createElement('div');
    appChild.style.position = 'fixed';
    app.appendChild(appChild);
    document.body.appendChild(app);
    mockRect(appChild, window.innerWidth, window.innerHeight);
    expect(findBlockingOverlay()).toBeNull();

    const portal = document.createElement('div');
    portal.setAttribute('data-radix-portal', '');
    const lightbox = document.createElement('div');
    lightbox.style.position = 'fixed';
    portal.appendChild(lightbox);
    document.body.appendChild(portal);
    mockRect(lightbox, window.innerWidth, window.innerHeight);

    expect(findBlockingOverlay()).toBe(lightbox);
  });

  it('prefers the fullscreen element outside the extension root', () => {
    const fullscreen = document.createElement('div');
    document.body.appendChild(fullscreen);
    stubFullscreen(fullscreen);

    expect(findBlockingOverlay()).toBe(fullscreen);

    const root = document.createElement('div');
    root.id = 'mcb-root';
    document.body.appendChild(root);
    const owned = document.createElement('div');
    root.appendChild(owned);
    stubFullscreen(owned);

    expect(findBlockingOverlay()).toBeNull();
  });

  it('excludes hidden and aria-hidden dialogs', () => {
    const hidden = appendDialog();
    hidden.setAttribute('aria-hidden', 'true');
    mockRect(hidden, window.innerWidth, window.innerHeight);
    expect(findBlockingOverlay()).toBeNull();

    hidden.setAttribute('aria-hidden', 'false');
    hidden.style.display = 'none';
    expect(findBlockingOverlay()).toBeNull();

    hidden.style.display = '';
    hidden.style.opacity = '0';
    expect(findBlockingOverlay()).toBeNull();
  });

  it('returns the largest qualifying candidate', () => {
    const small = appendDialog();
    mockRect(small, window.innerWidth * 0.8, window.innerHeight * 0.8);
    const large = appendDialog();
    mockRect(large, window.innerWidth, window.innerHeight);

    expect(findBlockingOverlay()).toBe(large);
  });
});

describe('isElementOccluded', () => {
  it('returns false without throwing when elementsFromPoint is missing', () => {
    const el = document.createElement('button');
    document.body.appendChild(el);
    mockRect(el, 100, 40, 10, 10);
    stubElementsFromPoint(undefined);

    expect(() => isElementOccluded(el)).not.toThrow();
    expect(isElementOccluded(el)).toBe(false);
  });

  it('returns false when the element has no measured size', () => {
    const el = document.createElement('button');
    document.body.appendChild(el);
    mockRect(el, 0, 0);
    stubElementsFromPoint([document.body]);

    expect(isElementOccluded(el)).toBe(false);
  });

  it('compares the hit-test stack with the element and its relatives', () => {
    const parent = document.createElement('div');
    const el = document.createElement('button');
    const child = document.createElement('span');
    const cover = document.createElement('div');
    parent.appendChild(el);
    el.appendChild(child);
    document.body.append(parent, cover);
    mockRect(el, 100, 40, 10, 10);

    stubElementsFromPoint([cover, el]);
    expect(isElementOccluded(el)).toBe(true);

    stubElementsFromPoint([el, cover]);
    expect(isElementOccluded(el)).toBe(false);

    stubElementsFromPoint([parent, cover]);
    expect(isElementOccluded(el)).toBe(false);

    stubElementsFromPoint([child, cover]);
    expect(isElementOccluded(el)).toBe(false);
  });

  it('ignores own overlays above the element', () => {
    const root = document.createElement('div');
    root.id = 'mcb-root';
    const backdrop = document.createElement('div');
    backdrop.id = 'mcb-backdrop';
    root.appendChild(backdrop);
    const el = document.createElement('button');
    const cover = document.createElement('div');
    document.body.append(root, el, cover);
    mockRect(el, 100, 40, 10, 10);

    stubElementsFromPoint([backdrop, el]);
    expect(isElementOccluded(el)).toBe(false);

    stubElementsFromPoint([backdrop, cover, el]);
    expect(isElementOccluded(el)).toBe(true);
  });
});
