import { ALL_CONFIG_KEYS, sanitizeConfigPatch } from '../config/defaults';
import { loadCustomPhycatPalettes, sanitizeCustomPhycatPalettes } from '../config/phycat-palettes';
import type { CustomPhycatPalette, MuseConfig } from '../types/config';

export interface ExportedConfigBundle {
  schema: 'muse-chat-beautify-config';
  version: number;
  exportedAt: string;
  config: Partial<MuseConfig>;
  phycatPalettes?: CustomPhycatPalette[];
}

const schema = 'muse-chat-beautify-config';
const TRANSIENT_KEYS = new Set(['bgHasLocal', 'bgLocalMeta']);
const fail = (error: string) => ({ ok: false as const, error });

export function exportConfigToJson(cfg: MuseConfig): string {
  const clean: Partial<MuseConfig> = { ...cfg };
  delete clean.bgHasLocal; delete clean.bgLocalMeta;
  if (clean.bgMode === 'image' && !clean.bgImageUrl) clean.bgMode = 'off';
  const phycatPalettes = loadCustomPhycatPalettes();
  return JSON.stringify({ schema, version: 1, exportedAt: new Date().toISOString(), config: clean, ...(phycatPalettes.length ? { phycatPalettes } : {}) } satisfies ExportedConfigBundle, null, 2);
}

export function parseImportedConfig(rawText: string): { ok: true; patch: Partial<MuseConfig>; palettes?: CustomPhycatPalette[] } | { ok: false; error: string } {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return fail('请先粘贴导出的配置 JSON');
  let parsed: unknown;
  try { parsed = JSON.parse(trimmed); } catch { return fail('JSON 格式无效'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fail('配置必须是 JSON 对象');
  const obj = parsed as Record<string, unknown>;
  const isBundle = obj.schema === schema && !!obj.config && typeof obj.config === 'object' && !Array.isArray(obj.config);
  const { patch, matched } = sanitizeConfigPatch(isBundle ? obj.config : obj, ALL_CONFIG_KEYS, TRANSIENT_KEYS);
  if (!matched) return fail('未找到有效配置');
  if (isBundle && patch.customCss === '') { delete patch.customCss; delete patch.customCssEnabled; delete patch.customCssLive; }
  const palettes = isBundle ? sanitizeCustomPhycatPalettes(obj.phycatPalettes) : [];
  return { ok: true, patch, ...(palettes.length ? { palettes } : {}) };
}
