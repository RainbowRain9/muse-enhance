// 导出安全策略（EXPORT_DESIGN §15.3/§15.4/§16.5）：URL、图片、文件名与总量上限的唯一归口。
import type { ImagePolicy } from '../../types/export';

export const EXPORT_LIMITS = { messages: 2000, totalBytes: 8 * 1024 * 1024, messageBytes: 1024 * 1024, depth: 64 } as const;

// 疑似签名/令牌参数名：命中即整条 URL 不导出（宁可降级纯文本，不带出临时凭据）。
const TOKEN_PARAM = /^(?:access[_-]?token|auth|authorization|api[_-]?key|apikey|key|token|secret|password|passwd|session|sid|signature|sig|expires?|expiry|policy|credential|awsaccesskeyid|x-amz-[a-z-]+|x-goog-[a-z-]+|ossaccesskeyid|security-token)$/i;
const hasTokenParam = (u: URL): boolean => [...u.searchParams.keys()].some((k) => TOKEN_PARAM.test(k)) || /(?:^|[?&#;])(?:access[_-]?token|token|signature|sig|api[_-]?key)=/i.test(u.hash);

/** 普通链接策略：仅 http/https、无 userinfo、无疑似 token/签名参数；相对链接按页面地址解析后同检。 */
export function safeUrl(raw: string | null | undefined, base?: string): string | null {
  const s = (raw ?? '').trim();
  // biome-ignore lint/suspicious/noControlCharactersInRegex: 控制字符正是要拒绝的对象
  if (!s || /[\u0000-\u0020\u007f]/.test(s)) return null;
  let u: URL;
  try { u = new URL(s, base ?? (typeof location !== 'undefined' ? location.href : undefined)); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password || hasTokenParam(u)) return null;
  return u.href;
}

/** 图片策略：placeholder 恒不给 URL；link 仅 https 且过 safeUrl（无凭据/签名）。 */
export function imageUrl(raw: string | null | undefined, policy: ImagePolicy, base?: string): string | null {
  if (policy !== 'link') return null;
  const u = safeUrl(raw, base);
  return u?.startsWith('https:') ? u : null;
}

const RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
/** 文件名清洗（§15.4）：NFC、去控制/双向符、非法字符与路径分隔替换、保留名、≤96 码点、空回退；扩展名由格式追加。 */
export type ExportFileFormat = 'markdown' | 'json' | 'png' | 'pdf';
export function sanitizeFilename(raw: string, format: ExportFileFormat, fallback = 'Muse'): string {
  const ext = format === 'json' ? '.json' : format === 'png' ? '.png' : format === 'pdf' ? '.pdf' : '.md';
  let name = (raw ?? '').normalize('NFC')
    // biome-ignore lint/suspicious/noControlCharactersInRegex: 控制/双向符正是要清除的对象
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, '')
    .replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').replace(/^[. ]+/, '');
  if (name.toLowerCase().endsWith(ext)) name = name.slice(0, -ext.length).replace(/[. ]+$/, '').replace(/^[. ]+/, '');
  if (RESERVED.test(name)) name = `_${name}`;
  name = [...name].slice(0, 96).join('').replace(/[. ]+$/, '');
  if (!name || /^-+$/.test(name)) name = fallback;
  if (RESERVED.test(name)) name = `_${name}`;
  return name + ext;
}

/** 默认文件名时间戳 Muse-YYYYMMDD-HHmmss（本地时区，不含会话标题，R8）。 */
export function defaultFilename(format: ExportFileFormat, now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  return sanitizeFilename(`Muse-${stamp}`, format);
}

/** PNG 分片命名（§10.5）：单张不带序号，多张 Muse-…-01-of-03.png。 */
export function pngShardFilename(raw: string, index: number, total: number): string {
  const base = sanitizeFilename(raw, 'png').replace(/\.png$/, '');
  return total > 1 ? `${base}-${String(index + 1).padStart(2, '0')}-of-${String(total).padStart(2, '0')}.png` : `${base}.png`;
}
