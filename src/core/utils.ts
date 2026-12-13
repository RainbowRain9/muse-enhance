import { CALLOUT_ALIAS, CALLOUT_META, GENERIC_FAMILIES } from '../config/presets';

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
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase();
  }
  return fallback;
}

export function formatBytes(bytes: number): string {
  return bytes >= 1048576
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function formatFontFamily(raw: string | null | undefined, fallback = ''): string {
  const parts = String(raw || '')
    .split(/[,，\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!parts.length) return '';

  let hasGeneric = false;
  const list = parts
    .map((name) => {
      const clean = name.replace(/^['"]|['"]$/g, '').trim();
      if (!clean) return '';
      if (GENERIC_FAMILIES.has(clean.toLowerCase())) {
        hasGeneric = true;
        return clean;
      }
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
  if (CALLOUT_META[key]) return key;
  return CALLOUT_ALIAS[key] || 'note';
}

export function colorLuminance(colorStr: string | null | undefined): number {
  if (!colorStr) return NaN;
  const raw = colorStr.trim();

  // Tailwind v4 oklch(L C H [/ alpha])
  const oklch = raw.match(/^oklch\(\s*([\d.]+)(%?)/i);
  if (oklch) {
    const val = parseFloat(oklch[1]);
    return oklch[2] === '%' ? val / 100 : val;
  }

  // Standard rgb(r, g, b) / rgba(r, g, b, a)
  const rgb = raw.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?/i);
  if (rgb) {
    if (rgb[4] !== undefined) {
      const a = rgb[4].endsWith('%') ? parseFloat(rgb[4]) / 100 : parseFloat(rgb[4]);
      if (Number.isFinite(a) && a <= 0.01) return NaN;
    }
    const r = parseFloat(rgb[1]);
    const g = parseFloat(rgb[2]);
    const b = parseFloat(rgb[3]);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }

  // Hex #rgb / #rrggbb
  const hex = normalizeHex(raw, '');
  if (hex) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }

  return NaN;
}
