import { ALL_CONFIG_KEYS, sanitizeConfigPatch } from '../config/defaults';
import type { MuseConfig } from '../types/config';

export interface ExportedConfigBundle {
  schema: 'muse-chat-beautify-config';
  version: number;
  exportedAt: string;
  config: Partial<MuseConfig>;
}

const TRANSIENT_KEYS = new Set(['bgHasLocal', 'bgLocalMeta']);

/** 序列化当前配置为可分享 JSON（剥离本机 IndexedDB 图片标记）。 */
export function exportConfigToJson(cfg: MuseConfig): string {
  const clean: Partial<MuseConfig> = { ...cfg };
  delete clean.bgHasLocal;
  delete clean.bgLocalMeta;
  if (clean.bgMode === 'image' && !clean.bgImageUrl) clean.bgMode = 'off';
  const bundle: ExportedConfigBundle = {
    schema: 'muse-chat-beautify-config',
    version: 1,
    exportedAt: new Date().toISOString(),
    config: clean,
  };
  return JSON.stringify(bundle, null, 2);
}

/** 解析并校验导入的配置 JSON（支持完整 bundle 或裸配置对象）。 */
export function parseImportedConfig(rawText: string): { ok: true; patch: Partial<MuseConfig> } | { ok: false; error: string } {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return { ok: false, error: '请先粘贴导出的配置 JSON' };

  let parsed: unknown;
  try { parsed = JSON.parse(trimmed); }
  catch { return { ok: false, error: 'JSON 格式无效，请检查是否完整粘贴' }; }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '配置根节点必须是 JSON 对象' };
  }

  const obj = parsed as Record<string, unknown>;
  const isBundle = obj.schema === 'muse-chat-beautify-config' && !!obj.config && typeof obj.config === 'object' && !Array.isArray(obj.config);
  const source = isBundle ? (obj.config as Record<string, unknown>) : obj;

  const { patch, matched } = sanitizeConfigPatch(source, ALL_CONFIG_KEYS, TRANSIENT_KEYS);
  if (matched === 0) return { ok: false, error: '未识别到有效的 Muse 美化配置字段' };
  // 完整导出总是携带默认空 CSS；导入时不应清空或关闭本机既有自定义 CSS。
  if (isBundle && patch.customCss === '') {
    delete patch.customCss;
    delete patch.customCssEnabled;
    delete patch.customCssLive;
  }
  return { ok: true, patch };
}
