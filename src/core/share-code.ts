import { DEFAULTS, MAX_CUSTOM_CSS, sanitizeConfigPatch } from '../config/defaults';
import { getCustomPhycatPalette, sanitizeCustomPhycatPalettes } from '../config/phycat-palettes';
import { THEME_KEYS } from '../config/theme-bundles';
import type { CustomPhycatPalette, MuseConfig } from '../types/config';
import { guardImportedPatch, parseImportedConfig, type PendingBehavior, type PendingExternal } from './config-io';

export interface ShareCodeOptions { includeCss?: boolean; includePhycat?: boolean }
export interface ShareDecodeResult { patch: Partial<MuseConfig>; includesCss: boolean; palettes?: CustomPhycatPalette[]; pendingExternal?: PendingExternal[]; droppedExternal?: string[]; pendingBehavior?: PendingBehavior }

export const MAX_SHARE_CODE_LENGTH = Math.ceil(((MAX_CUSTOM_CSS * 2 + 8192) * 4) / 3) + 32;
const PREFIX_DEFLATE = 'MUSE1:';
const PREFIX_RAW = 'MUSE1R:';

export const SHARE_KEYS: readonly (keyof MuseConfig)[] = [
  ...THEME_KEYS.filter((k) => k !== 'bgHasLocal' && k !== 'bgLocalMeta' && k !== 'phycatCustomId'),
  'codeTheme',
];
const SHARE_IMPORT_KEYS: readonly (keyof MuseConfig)[] = [...SHARE_KEYS, 'customCss', 'phycatCustomId'];

function encodeBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(text: string): Uint8Array | null {
  const clean = text.replace(/=+$/, '');
  if (!clean || clean.length % 4 === 1 || /[^A-Za-z0-9+/_-]/.test(clean)) return null;
  try {
    const bin = atob(clean.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(bin, c => c.charCodeAt(0));
  } catch { return null; }
}

export const MAX_DECOMPRESSED_BYTES = 256 * 1024;
async function pipeRaw(bytes: Uint8Array, name: 'CompressionStream' | 'DecompressionStream'): Promise<Uint8Array> {
  const codec = new globalThis[name]('deflate-raw');
  const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(codec);
  if (name === 'CompressionStream') return new Uint8Array(await new Response(stream).arrayBuffer());
  // Stream the inflate and abort past the cap: a small code must not expand into a tab-freezing payload.
  const reader = stream.getReader(), chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_DECOMPRESSED_BYTES) { await reader.cancel().catch(() => {}); throw new Error('too-large'); }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.byteLength; }
  return out;
}

export const isThemeShareCode = (text: string): boolean => {
  const trimmed = String(text ?? '').trim();
  return trimmed.startsWith(PREFIX_DEFLATE) || trimmed.startsWith(PREFIX_RAW);
};

export async function encodeThemeShareCode(cfg: MuseConfig, opts: ShareCodeOptions = {}): Promise<string> {
  const delta: Partial<Record<keyof MuseConfig, unknown>> = {};
  for (const key of SHARE_KEYS) if (cfg[key] !== DEFAULTS[key]) delta[key] = cfg[key];
  if (!__MCB_STORE_SUBSET__ && opts.includeCss && cfg.customCss) delta.customCss = cfg.customCss;
  if (delta.bgMode === 'image' && cfg.bgHasLocal && !String(cfg.bgImageUrl || '').trim()) delta.bgMode = 'off';
  if (opts.includePhycat && cfg.phycatCustomId) {
    const rec = getCustomPhycatPalette(cfg.phycatCustomId);
    if (rec) Object.assign(delta, { phycatCustomId: rec.id, phycatPalettes: [rec] });
  }
  const bytes = new TextEncoder().encode(JSON.stringify(delta));
  let deflated: string | null = null;
  try { deflated = PREFIX_DEFLATE + encodeBase64Url(await pipeRaw(bytes, 'CompressionStream')); } catch {}
  if (deflated && deflated.length <= MAX_SHARE_CODE_LENGTH) return deflated;
  const raw = PREFIX_RAW + encodeBase64Url(bytes);
  if (raw.length > MAX_SHARE_CODE_LENGTH) {
    throw new Error(`分享码过长（${raw.length} 字符，上限 ${MAX_SHARE_CODE_LENGTH}），请减少自定义 CSS 内容`);
  }
  return raw;
}

const fail = (error: string) => ({ ok: false as const, error });

export async function decodeThemeShareCode(
  text: string,
): Promise<({ ok: true } & ShareDecodeResult) | { ok: false; error: string }> {
  try {
    const trimmed = String(text ?? '').trim();
    if (!trimmed) return fail('请先粘贴主题分享码');
    if (trimmed.length > MAX_SHARE_CODE_LENGTH) return fail(`分享码过长，上限为 ${MAX_SHARE_CODE_LENGTH} 字符`);
    const deflated = trimmed.startsWith(PREFIX_DEFLATE);
    if (!deflated && !trimmed.startsWith(PREFIX_RAW)) return fail('分享码须以 MUSE1: 或 MUSE1R: 开头');
    const payload = trimmed.slice(deflated ? 6 : 7).replace(/\s+/g, '');
    if (!payload) return fail('分享码内容为空');
    const bytes = decodeBase64Url(payload);
    if (!bytes) return fail('分享码 Base64URL 无效');
    let jsonBytes = bytes;
    if (deflated) {
      if (typeof DecompressionStream !== 'function') return fail('浏览器不支持解压');
      try { jsonBytes = await pipeRaw(bytes, 'DecompressionStream'); } catch (e) { return fail(e instanceof Error && e.message === 'too-large' ? `分享码解压后超过 ${MAX_DECOMPRESSED_BYTES / 1024}KB 上限，已拒绝` : '分享码解压失败'); }
    }
    if (jsonBytes.byteLength > MAX_DECOMPRESSED_BYTES) return fail(`分享码内容超过 ${MAX_DECOMPRESSED_BYTES / 1024}KB 上限，已拒绝`);
    const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(jsonBytes));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fail('分享码需为配置对象');
    const { patch, matched } = sanitizeConfigPatch(parsed, SHARE_IMPORT_KEYS);
    if (!matched && Object.keys(parsed as Record<string, unknown>).length > 0) return fail('未找到主题字段');
    const includesCss = Object.hasOwn(patch, 'customCss');
    if (includesCss) { patch.customCssEnabled = false; patch.customCssLive = false; }
    const palettes = sanitizeCustomPhycatPalettes(parsed.phycatPalettes).filter(p => p.id === patch.phycatCustomId);
    if (!palettes.length) delete patch.phycatCustomId;
    const { pendingExternal, droppedExternal, pendingBehavior } = guardImportedPatch(patch);
    return { ok: true, patch, includesCss, ...(palettes.length ? { palettes } : {}), ...(pendingExternal.length ? { pendingExternal } : {}), ...(droppedExternal.length ? { droppedExternal } : {}), ...(pendingBehavior ? { pendingBehavior } : {}) };
  } catch {
    return fail('分享码不完整或无效');
  }
}

export async function parseConfigInput(
  text: string,
): Promise<
  { ok: true; patch: Partial<MuseConfig>; via: 'share' | 'json'; includesCss: boolean; palettes?: CustomPhycatPalette[]; pendingExternal?: PendingExternal[]; droppedExternal?: string[]; pendingBehavior?: PendingBehavior } | { ok: false; error: string }
> {
  const share = isThemeShareCode(text);
  const res = share ? await decodeThemeShareCode(text) : parseImportedConfig(text);
  if (!res.ok) return res;
  return { ...res, via: share ? 'share' : 'json', includesCss: Object.hasOwn(res.patch, 'customCss') };
}
