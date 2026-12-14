import { notifySave, readJsonCached, writeJson } from '../core/storage';
import type { CustomPhycatPalette, MuseConfig, PhycatFullPalette, PhycatPalettePatch, PhycatTone } from '../types/config';
import { getPhycatTheme, phycatGradient } from './presets';
import { THEME_ID_RE } from './defaults';

export const PHYCAT_PALETTE_KEY = 'muse-chat-beautify:phycat-palettes:v1';
const tones = ['light', 'dark'] as const;
type Field = keyof PhycatPalettePatch;
const names: Partial<Record<Field, string>> = { primary: 'primary-color', secondary: 'secondary-color', bold: 'light-deep' };
// Only these keys can reach CSS. The gradient itself is always rebuilt from colors.
const fields = Object.keys(getPhycatTheme().light).filter(k => k !== 'grad') as Field[];
const wire = (k: Field, tone: PhycatTone) => /^h\d$/.test(k) ? `phycat-headings@@${k}-${tone}-color` : `phycat-colors@@${names[k] ?? k}@@${tone}`;
const channel = (v: string, max: number) => /^\+?(?:\d*\.)?\d+%?$/.test(v) && parseFloat(v) <= (v.endsWith('%') ? 100 : max);
export function isPhycatColor(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 96) return false;
  const s = value.trim();
  if (/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(s)) return true;
  const fn = /^(rgb|hsl)a?\(([^()]+)\)$/i.exec(s);
  if (!fn) return false;
  const body = fn[2].trim(), comma = body.includes(',');
  const [rgb, alpha, extra] = body.split(/\s*\/\s*/);
  const parts = comma ? body.split(/\s*,\s*/) : rgb.split(/\s+/);
  const a = comma && parts.length === 4 ? parts.pop() : alpha;
  if (parts.length !== 3 || extra !== undefined || (a !== undefined && !channel(a, 1))) return false;
  if (fn[1].toLowerCase() === 'rgb') return parts.every(v => channel(v, 255) && (!comma || v.endsWith('%') === parts[0].endsWith('%')));
  return /^[+-]?(?:\d*\.)?\d+(?:deg|grad|rad|turn)?$/i.test(parts[0]) && parts.slice(1).every(v => v.endsWith('%') && channel(v, 100));
}

type Slots = Partial<Record<PhycatTone, PhycatPalettePatch>>;
export function parsePhycatJson(raw: unknown): ({ ok: true; count: number; ignored: number; invalid: number; modes: PhycatTone[] } & Slots) | { ok: false; error: string } {
  if (typeof raw === 'string' && raw.length > MAX_PHYCAT_JSON_CHARS) return { ok: false, error: `配色 JSON 过大，上限 ${MAX_PHYCAT_JSON_CHARS / 1024}KB` };
  if (typeof raw === 'string') try { raw = JSON.parse(raw.trim()); } catch { return { ok: false, error: 'JSON 格式无效' }; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: '配色应为 JSON 对象' };
  const slots: Slots = {};
  let count = 0, invalid = 0;
  for (const tone of tones) for (const k of fields) {
    const key = wire(k, tone);
    if (!Object.hasOwn(raw, key)) continue;
    const v = (raw as Record<string, unknown>)[key];
    if (!isPhycatColor(v)) { invalid++; continue; }
    (slots[tone] ??= {})[k] = v.trim(); count++;
  }
  return count ? { ok: true, ...slots, count, invalid, ignored: Object.keys(raw).length - count - invalid, modes: Object.keys(slots) as PhycatTone[] }
    : { ok: false, error: '未找到有效的 Phycat 配色' };
}
export function exportPhycatJson(palette: PhycatPalettePatch | Slots, mode: PhycatTone | 'both' = 'light') {
  const out: Record<string, string> = {};
  for (const tone of tones) if (mode === 'both' || mode === tone) {
    const p = 'light' in palette || 'dark' in palette ? palette[tone] : palette as PhycatPalettePatch;
    for (const k of fields) if (p?.[k]) out[wire(k, tone)] = p[k];
  }
  return out;
}
export const MAX_PHY_PALETTES = 20;
export const MAX_PHYCAT_JSON_CHARS = 128 * 1024;
export function sanitizeCustomPhycatPalettes(raw: unknown, limit = MAX_PHY_PALETTES): CustomPhycatPalette[] {
  const out: CustomPhycatPalette[] = [];
  if (Array.isArray(raw)) for (const r of raw) {
    if (typeof r?.id !== 'string' || !THEME_ID_RE.test(r.id) || out.some(p => p.id === r.id) || typeof r.label !== 'string') continue;
    const slots: Slots = {}, label = r.label.trim().slice(0, 24);
    for (const tone of tones) if (r[tone]) for (const k of fields) {
      const v = r[tone][k];
      if (isPhycatColor(v)) (slots[tone] ??= {})[k] = v.trim();
    }
    if (label && (slots.light || slots.dark)) {
      const rec: CustomPhycatPalette = { id: r.id, label, createdAt: typeof r.createdAt === 'string' ? r.createdAt.slice(0, 32) : new Date().toISOString(), ...slots };
      if (getPhycatTheme(r.fallbackThemeId).id === r.fallbackThemeId) rec.fallbackThemeId = r.fallbackThemeId;
      out.push(rec);
    }
    if (out.length === limit) break;
  }
  return out;
}
export const loadCustomPhycatPalettes = () => [...readJsonCached(PHYCAT_PALETTE_KEY, sanitizeCustomPhycatPalettes)];
export const getCustomPhycatPalette = (id: string) => loadCustomPhycatPalettes().find(p => p.id === id);
export function saveCustomPhycatPalettes(list: CustomPhycatPalette[]) {
  const clean = sanitizeCustomPhycatPalettes(list);
  return notifySave('Phycat 配色库', clean.length === list.length && writeJson(PHYCAT_PALETTE_KEY, clean));
}
export function upsertCustomPhycatPalette(input: Partial<CustomPhycatPalette> & { label: string }) {
  const list = loadCustomPhycatPalettes(), old = list.find(p => p.id === input.id);
  const rec: CustomPhycatPalette = { ...(old ?? { id: crypto.randomUUID(), createdAt: new Date().toISOString(), fallbackThemeId: input.fallbackThemeId }), label: input.label };
  for (const tone of tones) if (input[tone]) rec[tone] = { ...old?.[tone], ...input[tone] };
  return saveCustomPhycatPalettes([rec, ...list.filter(p => p !== old)]) ? rec : null;
}
export function resolveCustomPhycatPalette(rec: CustomPhycatPalette, tone: PhycatTone): PhycatFullPalette {
  const base = getPhycatTheme(rec.fallbackThemeId ?? (tone === 'light' ? 'sakura' : 'vampire'))[tone];
  const p = { ...base, ...rec[tone] };
  p.grad = phycatGradient(p);
  return p;
}
export function resolvePhycatPalette(cfg: Partial<MuseConfig>, dark: boolean) {
  const custom = cfg.phycatCustomId && getCustomPhycatPalette(cfg.phycatCustomId), tone = dark ? 'dark' : 'light';
  return custom ? resolveCustomPhycatPalette(custom, tone) : getPhycatTheme(cfg.phycatTheme)[tone];
}
