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
const TRANSIENT_KEYS = new Set(['bgHasLocal', 'bgLocalMeta']);
const fail = (error: string) => ({ ok: false as const, error });

export function exportConfigToJson(cfg: MuseConfig): string {
  const { bgHasLocal, bgLocalMeta, ...clean } = cfg;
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
  const isBundle = obj.schema === schema;
  const { patch, matched } = sanitizeConfigPatch(isBundle ? obj.config : obj, ALL_CONFIG_KEYS, TRANSIENT_KEYS);
  if (!matched) return fail('未找到有效配置');
  if (isBundle && patch.customCss === '') { delete patch.customCss; delete patch.customCssEnabled; delete patch.customCssLive; }
  const palettes = isBundle ? sanitizeCustomPhycatPalettes(obj.phycatPalettes, MAX_PHY_PALETTES + 1) : [];
  if (palettes.length > MAX_PHY_PALETTES) return fail(`备份内配色超过 ${MAX_PHY_PALETTES} 套，请精简后重试`);
  return { ok: true, patch, ...(palettes.length ? { palettes } : {}) };
}
