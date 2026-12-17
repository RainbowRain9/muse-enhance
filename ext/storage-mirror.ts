import { ALL_CONFIG_KEYS, sanitizeConfigPatch, STORE_KEY } from '../src/config/defaults';
import type { MuseConfig } from '../src/types/config';

// EXT5: localStorage stays the synchronous first-frame truth; chrome.storage is an async
// mirror. sync carries only the core appearance subset (quota: 100KB total / 8KB per item),
// local carries the full config. Newer updatedAt wins; own writes never echo back.
export const SYNC_KEYS = [
  'themeMode',
  'activeThemeId',
  'themeOriginId',
  'bgMode',
  'bgPreset',
  'bgColor',
  'bgScope',
  'bgOverlay',
  'bgOverlayTone',
  'bgBlur',
  'bgGlass',
  'bubbles',
  'polish',
  'width',
  'msgPreset',
  'msgAiMode',
  'msgAiColor',
  'msgAiColor2',
  'msgAiOpacity',
  'msgUserMode',
  'msgUserColor',
  'msgUserColor2',
  'msgUserOpacity',
  'msgBlur',
  'msgSaturate',
  'msgRadius',
  'msgBorder',
  'msgShadow',
  'msgSyncComposer',
  'fontPreset',
  'customFont',
  'monoPreset',
  'customMono',
  'fontScope',
  'fontSize',
  'fontWeight',
  'lineHeight',
  'letterSpacing',
  'loadWebFont',
  'phycat',
  'phycatTheme',
  'timeline',
  'timelinePosition',
  'timelineStyle',
  'timelineFollow',
  'timelineMode',
  'timelineColor',
  'timelineColor2',
  'timelineOpacity',
  'timelineBlur',
  'timelineSaturate',
  'timelineRadius',
  'timelineBorder',
  'timelineShadow',
  'panelEnabled',
  'panelFollow',
  'panelMode',
  'panelColor',
  'panelColor2',
  'panelOpacity',
  'panelBlur',
  'panelSaturate',
  'panelRadius',
  'panelBorder',
  'panelShadow',
  'rowActive',
  'rowActiveStyle',
  'rowActiveOpacity',
  'codeBlocks',
  'codeTheme',
  'entryMode',
] as const satisfies readonly (keyof MuseConfig)[];
export const SYNC_KEY = 'muse-enhance:sync:v1';
export const LOCAL_KEY = 'muse-enhance:local:v1';
const TS_KEY = 'muse-enhance:updated-at';
export interface MirrorRecord {
  updatedAt: number;
  cfg: Partial<MuseConfig>;
}
export const pickSync = (cfg: MuseConfig): Partial<MuseConfig> =>
  Object.fromEntries(SYNC_KEYS.map((k) => [k, cfg[k]])) as Partial<MuseConfig>;
export const syncBytes = (rec: MirrorRecord): number => new TextEncoder().encode(JSON.stringify(rec)).length;
export const newer = (a?: MirrorRecord | null, b?: MirrorRecord | null): MirrorRecord | null =>
  !a ? (b ?? null) : !b ? a : a.updatedAt >= b.updatedAt ? a : b;

/** 按字段归属合并（astra P1-2）：sync 只拥有 SYNC_KEYS，local 拥有完整配置。
 *  sync 较新时只覆盖它的外观子集，local 独有字段保留；local 较新时整条胜出。 */
export function mergeMirrorRecords(sync?: MirrorRecord | null, local?: MirrorRecord | null): MirrorRecord | null {
  if (!local) return sync ?? null;
  if (!sync || sync.updatedAt <= local.updatedAt) return local;
  const subset = Object.fromEntries(
    SYNC_KEYS.filter((k) => k in (sync.cfg ?? {})).map((k) => [k, sync.cfg[k]]),
  ) as Partial<MuseConfig>;
  return { updatedAt: sync.updatedAt, cfg: { ...local.cfg, ...subset } };
}

let ownUpdatedAt = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const localTs = (): number => {
  try {
    return Number(localStorage.getItem(TS_KEY)) || 0;
  } catch {
    return 0;
  }
};

function applyMirror(rec: MirrorRecord, keys: readonly (keyof MuseConfig)[] = ALL_CONFIG_KEYS): void {
  if (!rec || rec.updatedAt <= Math.max(localTs(), ownUpdatedAt)) return;
  // 远端更新胜出：取消本地待写任务，防旧快照 800ms 后回写覆盖（astra P1-2）
  clearTimeout(timer);
  timer = undefined;
  let current: Record<string, unknown> = {};
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    current = raw?.cfg ?? raw ?? {};
  } catch {
    current = {};
  }
  const merged = { ...current, ...sanitizeConfigPatch(rec.cfg, keys).patch };
  const raw = JSON.stringify({ v: 2, cfg: merged });
  try {
    localStorage.setItem(STORE_KEY, raw);
    localStorage.setItem(TS_KEY, String(rec.updatedAt));
  } catch {
    return;
  }
  ownUpdatedAt = rec.updatedAt;
  window.dispatchEvent(new StorageEvent('storage', { key: STORE_KEY, newValue: raw, storageArea: localStorage }));
}

export function initStorageMirror(): void {
  if (typeof chrome === 'undefined' || !chrome.storage) return;
  void (async () => {
    try {
      const [sync, local] = await Promise.all([
        chrome.storage.sync.get(SYNC_KEY).catch(() => ({})),
        chrome.storage.local.get(LOCAL_KEY).catch(() => ({})),
      ]);
      const rec = mergeMirrorRecords(sync?.[SYNC_KEY], local?.[LOCAL_KEY]);
      if (rec) applyMirror(rec);
    } catch {
      /* sync unavailable (no browser account): silent local-only */
    }
  })();
  chrome.storage.onChanged.addListener((changes, area) => {
    // 读入与写出同一白名单：sync 记录只允许带回 SYNC_KEYS（astra P1-2）
    if (area === 'sync') {
      const rec = changes[SYNC_KEY]?.newValue;
      if (rec && rec.updatedAt !== ownUpdatedAt) applyMirror(rec, SYNC_KEYS);
    } else if (area === 'local') {
      const rec = changes[LOCAL_KEY]?.newValue;
      if (rec && rec.updatedAt !== ownUpdatedAt) applyMirror(rec);
    }
  });
  window.addEventListener('mcb:config-saved', (e) => {
    const cfg = (e as CustomEvent<MuseConfig>).detail;
    const updatedAt = Date.now();
    ownUpdatedAt = updatedAt;
    try {
      localStorage.setItem(TS_KEY, String(updatedAt));
    } catch {}
    clearTimeout(timer);
    timer = setTimeout(() => {
      const syncRec: MirrorRecord = { updatedAt, cfg: pickSync(cfg) };
      if (syncBytes(syncRec) < 7500) void chrome.storage.sync.set({ [SYNC_KEY]: syncRec }).catch(() => {});
      const { bgHasLocal: _a, bgLocalMeta: _b, ...full } = cfg;
      void chrome.storage.local.set({ [LOCAL_KEY]: { updatedAt, cfg: full } }).catch(() => {});
    }, 800);
  });
}
