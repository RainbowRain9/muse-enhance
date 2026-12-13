import { DEFAULTS, MAX_CUSTOM_CSS, sanitizeConfigPatch } from '../config/defaults';
import { THEME_KEYS } from '../config/theme-bundles';
import type { MuseConfig } from '../types/config';
import { parseImportedConfig } from './config-io';

export interface ShareCodeOptions { includeCss?: boolean }
export interface ShareDecodeResult { patch: Partial<MuseConfig>; includesCss: boolean }

/**
 * 解码上限必须覆盖 MAX_CUSTOM_CSS 的 JSON 转义与 Base64 膨胀，否则编码器能生成
 * 自己拒绝导入的分享码。2x 覆盖引号/反斜杠转义，编码端对更极端的控制字符仍会显式报错。
 */
export const MAX_SHARE_CODE_LENGTH = Math.ceil(((MAX_CUSTOM_CSS * 2 + 8192) * 4) / 3) + 32;
const PREFIX_DEFLATE = 'MUSE1:';
const PREFIX_RAW = 'MUSE1R:';

/** 分享键：主题键去掉本机壁纸标记，再加代码主题；不含 activeThemeId / themeMode / width 等非视觉字段。 */
export const SHARE_KEYS: readonly (keyof MuseConfig)[] = [
  ...THEME_KEYS.filter((k) => k !== 'bgHasLocal' && k !== 'bgLocalMeta'),
  'codeTheme',
];
const SHARE_IMPORT_KEYS: readonly (keyof MuseConfig)[] = [...SHARE_KEYS, 'customCss'];

function encodeBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(text: string): Uint8Array | null {
  const clean = text.replace(/=+$/, '');
  if (!clean || clean.length % 4 === 1 || /[^A-Za-z0-9+/_-]/.test(clean)) return null;
  try {
    const b64 = clean.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch { return null; }
}

type RawStreamCtor<T> = new (format: 'deflate-raw') => T;
const streamCtor = <T,>(name: 'CompressionStream' | 'DecompressionStream'): RawStreamCtor<T> | null => {
  const ctor = (globalThis as Record<string, unknown>)[name];
  if (typeof ctor !== 'function') return null;
  try { new (ctor as RawStreamCtor<T>)('deflate-raw'); return ctor as RawStreamCtor<T>; }
  catch { return null; }
};

async function pipeRaw(bytes: Uint8Array, name: 'CompressionStream' | 'DecompressionStream'): Promise<Uint8Array> {
  const Ctor = streamCtor<TransformStream<Uint8Array, Uint8Array>>(name);
  if (!Ctor) throw new Error('deflate-raw unsupported');
  const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new Ctor('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export const isThemeShareCode = (text: string): boolean => {
  const trimmed = String(text ?? '').trim();
  return trimmed.startsWith(PREFIX_DEFLATE) || trimmed.startsWith(PREFIX_RAW);
};

/** 只序列化与 DEFAULTS 的差量；CSS 默认不随分享码外泄。 */
export async function encodeThemeShareCode(cfg: MuseConfig, opts: ShareCodeOptions = {}): Promise<string> {
  const delta: Partial<Record<keyof MuseConfig, unknown>> = {};
  for (const key of SHARE_KEYS) if (cfg[key] !== DEFAULTS[key]) delta[key] = cfg[key];
  if (opts.includeCss && cfg.customCss) delta.customCss = cfg.customCss;
  // 本机壁纸没有可移植的图片源，分享时退化为关闭背景，避免接收方得到空图。
  if (delta.bgMode === 'image' && cfg.bgHasLocal && !String(cfg.bgImageUrl || '').trim()) delta.bgMode = 'off';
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
    if (!deflated && !trimmed.startsWith(PREFIX_RAW)) return fail('无法识别的分享码格式，应以 MUSE1: 或 MUSE1R: 开头');
    const payload = trimmed.slice(deflated ? 6 : 7).replace(/\s+/g, '');
    if (!payload) return fail('分享码内容为空');
    const bytes = decodeBase64Url(payload);
    if (!bytes) return fail('分享码不是有效的 Base64URL 文本');
    let jsonBytes = bytes;
    if (deflated) {
      if (!streamCtor('DecompressionStream')) return fail('当前环境不支持解压该分享码');
      try { jsonBytes = await pipeRaw(bytes, 'DecompressionStream'); } catch { return fail('分享码解压失败，可能已损坏'); }
    }
    const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(jsonBytes));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fail('分享码内容必须是配置对象');
    const { patch, matched } = sanitizeConfigPatch(parsed, SHARE_IMPORT_KEYS);
    if (!matched && Object.keys(parsed as Record<string, unknown>).length > 0) return fail('分享码中未识别到有效的主题字段');
    const includesCss = Object.prototype.hasOwnProperty.call(patch, 'customCss');
    if (includesCss) { patch.customCssEnabled = false; patch.customCssLive = false; }
    return { ok: true, patch, includesCss };
  } catch {
    return fail('分享码解析失败，请确认内容完整');
  }
}

export async function parseConfigInput(
  text: string,
): Promise<
  { ok: true; patch: Partial<MuseConfig>; via: 'share' | 'json'; includesCss: boolean } | { ok: false; error: string }
> {
  if (isThemeShareCode(text)) {
    const res = await decodeThemeShareCode(text);
    if (!res.ok) return res;
    return { ok: true, patch: res.patch, via: 'share', includesCss: res.includesCss };
  }
  const res = parseImportedConfig(text);
  if (!res.ok) return res;
  const includesCss = Object.prototype.hasOwnProperty.call(res.patch, 'customCss');
  return { ok: true, patch: res.patch, via: 'json', includesCss };
}
