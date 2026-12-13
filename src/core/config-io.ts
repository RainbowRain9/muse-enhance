import { DEFAULTS, MAX_WIDTH, MIN_WIDTH, normalizeCodeFoldAfter, normalizeEntryMode, normalizeTimelineSize } from '../config/defaults';
import { PHYCAT_THEMES } from '../config/presets';
import type { MuseConfig } from '../types/config';
import { clamp, normalizeHex } from './utils';

export interface ExportedConfigBundle {
  schema: 'muse-chat-beautify-config';
  version: number;
  exportedAt: string;
  config: Partial<MuseConfig>;
}

const VALID_ENTRY_MODES = new Set(['native', 'topbar', 'floating', 'rail', 'both']);
const VALID_BG_MODES = new Set(['off', 'preset', 'color', 'image']);
const VALID_SCOPES = new Set(['chat', 'global']);
const VALID_PHYCAT_THEMES = new Set<string>(PHYCAT_THEMES.map((theme) => theme.id));

/**
 * 序列化当前配置为可分享 JSON（自动剥离本机 IndexedDB 图片标记，避免导入到其他设备出现失效状态）
 */
export function exportConfigToJson(cfg: MuseConfig): string {
  const clean: Partial<MuseConfig> = { ...cfg };
  delete clean.bgHasLocal;
  delete clean.bgLocalMeta;
  if (clean.bgMode === 'image' && !clean.bgImageUrl) {
    clean.bgMode = 'off';
  }
  const bundle: ExportedConfigBundle = {
    schema: 'muse-chat-beautify-config',
    version: 1,
    exportedAt: new Date().toISOString(),
    config: clean,
  };
  return JSON.stringify(bundle, null, 2);
}

/**
 * 解析并校验导入的配置 JSON（支持完整 bundle 或裸配置对象），返回可安全合并的增量补丁
 */
export function parseImportedConfig(rawText: string): { ok: true; patch: Partial<MuseConfig> } | { ok: false; error: string } {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return { ok: false, error: '请先粘贴导出的配置 JSON' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: 'JSON 格式无效，请检查是否完整粘贴' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '配置根节点必须是 JSON 对象' };
  }

  const obj = parsed as Record<string, unknown>;
  const source =
    obj.schema === 'muse-chat-beautify-config' && obj.config && typeof obj.config === 'object' && !Array.isArray(obj.config)
      ? (obj.config as Record<string, unknown>)
      : obj;

  const knownKeys = new Set<string>(Object.keys(DEFAULTS));
  const patch: Record<string, unknown> = {};
  let matched = 0;

  for (const [key, value] of Object.entries(source)) {
    if (!knownKeys.has(key) || key === 'bgHasLocal' || key === 'bgLocalMeta') continue;
    const defVal = DEFAULTS[key as keyof MuseConfig];

    if (typeof defVal === 'boolean') {
      if (typeof value === 'boolean') {
        patch[key] = value;
        matched++;
      }
      continue;
    }

    if (typeof defVal === 'number') {
      const n = Number(value);
      if (!Number.isFinite(n)) continue;
      if (key === 'width') patch[key] = clamp(Math.round(n), MIN_WIDTH, MAX_WIDTH);
      else if (key === 'codeFoldAfter') patch[key] = normalizeCodeFoldAfter(n);
      else if (key === 'timelineWidth' || key === 'timelineOffset') patch[key] = normalizeTimelineSize(key, n);
      else if (key === 'bgOverlay' || key === 'bgToneOverlay') patch[key] = clamp(Math.round(n), 0, 90);
      else if (key === 'bgBlur') patch[key] = clamp(Math.round(n), 0, 24);
      else if (key === 'msgAiOpacity') patch[key] = clamp(Math.round(n), 0, 100);
      else if (key === 'msgUserOpacity') patch[key] = clamp(Math.round(n), 10, 100);
      else if (key === 'msgBlur') patch[key] = clamp(Math.round(n), 0, 32);
      else if (key === 'msgSaturate') patch[key] = clamp(Math.round(n), 100, 200);
      else if (key === 'msgRadius') patch[key] = clamp(Math.round(n), 6, 26);
      else if (key === 'fontSize') patch[key] = n < 13 ? 0 : clamp(n, 13, 20);
      else if (key === 'lineHeight') patch[key] = n < 1.4 ? 0 : clamp(Number(n.toFixed(2)), 1.4, 2.1);
      else if (key === 'letterSpacing') patch[key] = clamp(Number(n.toFixed(2)), 0, 0.08);
      else patch[key] = n;
      matched++;
      continue;
    }

    if (typeof defVal === 'string' && typeof value === 'string') {
      if (key === 'entryMode') {
        if (!VALID_ENTRY_MODES.has(value)) continue;
        patch.entryMode = normalizeEntryMode(value);
        matched++;
        continue;
      }
      if (key === 'timelinePosition' && value !== 'left' && value !== 'right') continue;
      if (key === 'timelineTrigger' && value !== 'hover' && value !== 'click') continue;
      if (key === 'bgMode' && !VALID_BG_MODES.has(value)) continue;
      if ((key === 'fontScope' || key === 'bgScope') && !VALID_SCOPES.has(value)) continue;
      if (key === 'phycatTheme' && !VALID_PHYCAT_THEMES.has(value)) continue;
      if (key === 'themeMode' && value !== 'auto' && value !== 'light' && value !== 'dark') continue;
      if (key === 'activeThemeId' && value.length > 64) continue;
      if (['bgColor', 'msgAiColor', 'msgAiColor2', 'msgUserColor', 'msgUserColor2'].includes(key)) {
        patch[key] = normalizeHex(value, defVal);
      } else {
        patch[key] = value;
      }
      matched++;
    }
  }

  if (matched === 0) {
    return { ok: false, error: '未识别到有效的 Muse 美化配置字段' };
  }

  return { ok: true, patch: patch as Partial<MuseConfig> };
}
