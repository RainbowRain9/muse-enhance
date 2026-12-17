import { ALL_CONFIG_KEYS, sanitizeConfigPatch } from '../config/defaults';
import { loadCustomPhycatPalettes, MAX_PHY_PALETTES, sanitizeCustomPhycatPalettes } from '../config/phycat-palettes';
import type { CustomPhycatPalette, MuseConfig } from '../types/config';

export interface ExportedConfigBundle {
  schema: 'muse-chat-beautify-config';
  version: number;
  exportedAt: string;
  config: Partial<MuseConfig>;
  phycatPalettes?: CustomPhycatPalette[];
}

const schema = 'muse-chat-beautify-config';
export const MAX_IMPORT_CHARS = 512 * 1024;

/** External URLs held back from an import until the user confirms each host in the UI. */
export interface PendingExternal { key: 'customFontUrl' | 'bgImageUrl'; label: string; urls: string[]; hosts: string[] }
const EXT_KEYS = [['customFontUrl', '在线字体 CSS'], ['bgImageUrl', '背景图片']] as const;
/**
 * Imported external URLs get the customCss treatment: nothing is applied (or requested) until the
 * user confirms it per item. Only https URLs are confirmable; anything else is dropped for good.
 * Mutates the patch in place; returns the held-back items plus what was dropped.
 */
/** Behavior-changing fields held back from an import until the user confirms (astra P1-1). */
export interface PendingBehavior { patch: Partial<MuseConfig>; labels: string[] }
const APPROVAL_KEYS = ['approvalMode', 'approvalActions', 'approvalAlways', 'approvalBackground'] as const;
const APPROVAL_LABEL: Record<string, (v: unknown) => string> = {
  approvalMode: (v) => `自动审批模式改为「${v === 'all' ? '全部放行' : v === 'off' ? '关闭' : '只放行可信清单'}」`,
  approvalActions: (v) => `自动审批「含操作类」${v ? '开启' : '关闭'}`,
  approvalAlways: (v) => `自动审批「优先始终允许」${v ? '开启' : '关闭'}`,
  approvalBackground: (v) => `自动审批「自动展开后台审批」${v ? '开启' : '关闭'}`,
};
export function guardImportedPatch(patch: Partial<MuseConfig>): { pendingExternal: PendingExternal[]; droppedExternal: string[]; pendingBehavior?: PendingBehavior } {
  const pendingExternal: PendingExternal[] = [], droppedExternal: string[] = [];
  for (const [key, label] of EXT_KEYS) {
    const raw = patch[key];
    if (typeof raw !== 'string') continue;
    if (__MCB_STORE_SUBSET__ && key === 'customFontUrl') continue; // retained in storage, never loaded in store subset
    delete patch[key]; // whitespace-only values are removed too, never left in the patch
    if (!raw.trim()) continue;
    const urls: string[] = [], hosts: string[] = [];
    for (const part of raw.split(/\n+/)) { // newline-separated only: commas are legal inside font URLs (family=A,B)
      const u = part.trim(); if (!u) continue;
      let url: URL | null = null;
      try { url = new URL(u); } catch {}
      if (url?.protocol === 'https:') { urls.push(u); if (!hosts.includes(url.host)) hosts.push(url.host); }
      else droppedExternal.push(url ? `${label}（${url.protocol}//${url.host}）` : `${label}（无效链接）`);
    }
    if (urls.length) pendingExternal.push({ key, label, urls, hosts });
  }
  // 审批策略与「开启已有 CSS」是行为授权，不是外观：未确认前不进 patch（astra P1-1）。
  // 仅 customCssEnabled/Live=true 而不带 customCss 时同样扣下，不能借导入重新启用本机 CSS。
  const behavior: Partial<MuseConfig> = {}, labels: string[] = [];
  for (const key of APPROVAL_KEYS) {
    if (key in patch) { (behavior as Record<string, unknown>)[key] = patch[key]; labels.push(APPROVAL_LABEL[key](patch[key])); delete patch[key]; }
  }
  if (!('customCss' in patch)) {
    for (const key of ['customCssEnabled', 'customCssLive'] as const) {
      if (patch[key] === true) { behavior[key] = true; labels.push('启用本机已有的自定义 CSS'); delete patch[key]; }
    }
  }
  return { pendingExternal, droppedExternal, ...(labels.length ? { pendingBehavior: { patch: behavior, labels: [...new Set(labels)] } } : {}) };
}

/** What an export would leak: signed/query URLs and custom CSS deserve a heads-up before sharing. */
export function exportWarnings(cfg: MuseConfig, includeCss: boolean): string[] {
  const out: string[] = [];
  if ([cfg.bgImageUrl, cfg.customFontUrl].some(u => /[?#]/.test(u || ''))) out.push('含带参数的外部链接（可能带签名）');
  if (includeCss && cfg.customCss.trim()) out.push('含自定义 CSS');
  return out;
}
const TRANSIENT_KEYS = new Set(['bgHasLocal', 'bgLocalMeta']);
const fail = (error: string) => ({ ok: false as const, error });

export function exportConfigToJson(cfg: MuseConfig): string {
  const { bgHasLocal, bgLocalMeta, ...clean } = cfg;
  if (clean.bgMode === 'image' && !clean.bgImageUrl) clean.bgMode = 'off';
  const phycatPalettes = loadCustomPhycatPalettes();
  return JSON.stringify({ schema, version: 1, exportedAt: new Date().toISOString(), config: clean, ...(phycatPalettes.length ? { phycatPalettes } : {}) } satisfies ExportedConfigBundle, null, 2);
}

export function parseImportedConfig(rawText: string): { ok: true; patch: Partial<MuseConfig>; palettes?: CustomPhycatPalette[]; pendingExternal?: PendingExternal[]; droppedExternal?: string[]; pendingBehavior?: PendingBehavior } | { ok: false; error: string } {
  if (String(rawText || '').length > MAX_IMPORT_CHARS) return fail(`导入内容过大，上限 ${MAX_IMPORT_CHARS / 1024}KB`);
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return fail('请先粘贴导出的配置 JSON');
  let parsed: unknown;
  try { parsed = JSON.parse(trimmed); } catch { return fail('JSON 格式无效'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fail('配置必须是 JSON 对象');
  const obj = parsed as Record<string, unknown>;
  const isBundle = obj.schema === schema;
  const { patch, matched } = sanitizeConfigPatch(isBundle ? obj.config : obj, ALL_CONFIG_KEYS, TRANSIENT_KEYS);
  if (!matched) return fail('未找到有效配置');
  if (isBundle && patch.customCss === '') { delete patch.customCss; delete patch.customCssEnabled; delete patch.customCssLive; }
  const palettes = isBundle ? sanitizeCustomPhycatPalettes(obj.phycatPalettes, MAX_PHY_PALETTES + 1) : [];
  if (palettes.length > MAX_PHY_PALETTES) return fail(`备份内配色超过 ${MAX_PHY_PALETTES} 套，请精简后重试`);
  const { pendingExternal, droppedExternal, pendingBehavior } = guardImportedPatch(patch);
  return { ok: true, patch, ...(palettes.length ? { palettes } : {}), ...(pendingExternal.length ? { pendingExternal } : {}), ...(droppedExternal.length ? { droppedExternal } : {}), ...(pendingBehavior ? { pendingBehavior } : {}) };
}
