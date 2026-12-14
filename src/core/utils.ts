import { CALLOUT_ALIAS, CALLOUT_META, GENERIC_FAMILIES } from '../config/presets';

export type RgbTuple = readonly [number, number, number];

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function debounce<T extends (...args: unknown[]) => void>(fn: T, ms: number): T {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return ((...args: unknown[]) => {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  }) as T;
}

export function normalizeHex(raw: string | null | undefined, fallback = '#f6f3ec'): string {
  const s = String(raw || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase();
  return fallback;
}

export function hexToRgb(hex: string | null | undefined, fallback = '#ffffff'): [number, number, number] {
  const h = normalizeHex(hex, fallback);
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

export function mixRgb(a: RgbTuple, b: RgbTuple, t: number): [number, number, number] {
  const k = clamp(t, 0, 1);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

export function rgbaStr([r, g, b]: RgbTuple, alpha: number): string {
  return `rgba(${Math.round(clamp(r, 0, 255))}, ${Math.round(clamp(g, 0, 255))}, ${Math.round(clamp(b, 0, 255))}, ${clamp(alpha, 0, 1).toFixed(2)})`;
}

/** Unified BT.709 linear-channel luminance (0..1) shared by theme polarity & surface heuristics. */
export function rgbLuminance([r, g, b]: RgbTuple): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** WCAG 2.1 gamma-decoded sRGB relative luminance (0..1) and contrast ratio (1..21). */
export function srgbRelativeLuminance([r, g, b]: RgbTuple): number {
  const lin = (c: number) => {
    const s = clamp(c, 0, 255) / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function wcagContrast(a: RgbTuple, b: RgbTuple): number {
  const l1 = srgbRelativeLuminance(a);
  const l2 = srgbRelativeLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function formatBytes(bytes: number): string {
  return bytes >= 1048576
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function formatFontFamily(raw: string | null | undefined, fallback = ''): string {
  const parts = String(raw || '').split(/[,，\n]+/).map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return '';
  let hasGeneric = false;
  const list = parts
    .map((name) => {
      const clean = name.replace(/^['"]|['"]$/g, '').trim();
      if (!clean) return '';
      if (GENERIC_FAMILIES.has(clean.toLowerCase())) { hasGeneric = true; return clean; }
      const esc = clean.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      return /[\s\u0080-\uffff]/.test(clean) || /[^a-zA-Z0-9_-]/.test(clean) ? `"${esc}"` : esc;
    })
    .filter(Boolean);
  if (!list.length) return '';
  if (!hasGeneric && fallback) list.push(fallback);
  return list.join(', ');
}

export function resolveCalloutType(raw: string | null | undefined): string {
  const key = String(raw || '').trim().toLowerCase();
  return Object.hasOwn(CALLOUT_META, key) ? key : Object.hasOwn(CALLOUT_ALIAS, key) ? CALLOUT_ALIAS[key] : 'note';
}

export function colorLuminance(colorStr: string | null | undefined): number {
  if (!colorStr) return NaN;
  const raw = colorStr.trim();
  const oklch = raw.match(/^oklch\(\s*([\d.]+)(%?)/i);
  if (oklch) {
    const val = parseFloat(oklch[1]);
    return oklch[2] === '%' ? val / 100 : val;
  }
  const rgb = parseRgb(raw);
  return rgb ? rgbLuminance(rgb) : NaN;
}

/** One parser for 3/4/6/8-digit hex, rgb()/rgba() and hsl()/hsla(); an rgb()/rgba() alpha at or below .01 counts as transparent. */
export function parseRgb(raw: string): RgbTuple | null {
  const s = raw.trim(), hex = normalizeHex(s.length === 9 ? s.slice(0, 7) : s.length === 5 ? s.slice(0, 4) : s, '');
  if (hex) return hexToRgb(hex);
  const m = s.match(/^rgba?\(\s*([+-]?[\d.]+%?)[\s,]+([+-]?[\d.]+%?)[\s,]+([+-]?[\d.]+%?)(?:[\s,/]+([\d.]+%?))?/i);
  if (m) {
    const alpha = parseFloat(m[4] || '1') / (m[4]?.endsWith('%') ? 100 : 1);
    const chan = (v: string) => clamp(Math.round(parseFloat(v) * (v.endsWith('%') ? 2.55 : 1)), 0, 255);
    return alpha <= 0.01 ? null : [chan(m[1]), chan(m[2]), chan(m[3])];
  }
  const hsl = /^hsla?\(\s*([+-]?[\d.]+)\s*(deg|grad|rad|turn)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/i.exec(s);
  if (!hsl) return null;
  const h = parseFloat(hsl[1]) * (hsl[2] ? { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 }[hsl[2].toLowerCase() as 'deg'] : 1);
  const l = clamp(parseFloat(hsl[4]) / 100, 0, 1), a = clamp(parseFloat(hsl[3]) / 100, 0, 1) * Math.min(l, 1 - l);
  // CSS spec hue → channel; k is wrapped into [0, 12) so negative hues stay correct.
  return [0, 8, 4].map((n) => { const k = ((n + h / 30) % 12 + 12) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }) as unknown as RgbTuple;
}
