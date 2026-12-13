import { MAX_CUSTOM_CSS } from '../config/defaults';
import type { MuseConfig } from '../types/config';

export const CUSTOM_CSS_STYLE_ID = 'mcb-custom-css';
const SAFE_MODE_ATTR = 'data-mcb-safe-mode';

export const isSafeMode = (): boolean => {
  try {
    for (const [k, v] of new URLSearchParams(location.search)) if (k.toLowerCase() === 'mcb-safe' && v === '1') return true;
    const h = location.hash.toLowerCase();
    return h === '#mcb-safe' || h === '#mcb-safe=1';
  } catch { return false; }
};

function ensureSlot(): HTMLStyleElement | null {
  const found = document.getElementById(CUSTOM_CSS_STYLE_ID);
  if (found instanceof HTMLStyleElement) { if (found.dataset.mcbGen !== '1') found.dataset.mcbGen = '1'; return found; }
  found?.remove();
  const host = document.head || document.documentElement;
  if (!host) return null;
  const slot = document.createElement('style');
  slot.id = CUSTOM_CSS_STYLE_ID; slot.dataset.mcbGen = '1';
  host.appendChild(slot);
  return slot;
}

export function applyCustomCss(cfg: MuseConfig): void {
  const safeMode = isSafeMode();
  document.documentElement.toggleAttribute(SAFE_MODE_ATTR, safeMode);
  if (safeMode) document.documentElement.setAttribute(SAFE_MODE_ATTR, '1');
  const slot = ensureSlot();
  if (!slot) return;
  const raw = !safeMode && cfg.customCssEnabled && typeof cfg.customCss === 'string' ? cfg.customCss : '';
  const css = raw.length > MAX_CUSTOM_CSS ? raw.slice(0, MAX_CUSTOM_CSS) : raw;
  if (slot.textContent !== css) slot.textContent = css;
}

export function removeCustomCss(): void {
  document.getElementById(CUSTOM_CSS_STYLE_ID)?.remove();
  document.documentElement.removeAttribute(SAFE_MODE_ATTR);
}
