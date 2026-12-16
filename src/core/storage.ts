import { ALL_CONFIG_KEYS, DEFAULTS, sanitizeConfigPatch, STORE_KEY } from '../config/defaults';
import type { LocalBgRecord, MuseConfig } from '../types/config';

const BG_DB = 'muse-chat-beautify-db', BG_STORE = 'assets', BG_KEY = 'local-bg', HINTS_KEY = 'muse-chat-beautify:hints:v1';
const KNOWN = new Set<string>(ALL_CONFIG_KEYS);

export interface RuntimeHints { dark?: boolean; ambientRgb?: [number, number, number]; ambientLo?: [number, number, number]; ambientHi?: [number, number, number]; bgLeft?: number; bgWidth?: number }

export const readJson = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
export const writeJson = (key: string, value: unknown): boolean => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
// Parse+sanitize caches keyed by the raw stored string: scrub paths re-read custom
// palettes/themes several times per frame, and re-sanitizing 20 records each time was
// ~100us a call. Raw-string identity invalidates on any write (own tab or another tab).
const jsonCache = new Map<string, { raw: string | null; value: unknown }>();
export function readJsonCached<T>(key: string, parse: (raw: unknown) => T): T {
  let raw: string | null = null;
  try { raw = localStorage.getItem(key); } catch { /* private mode: parse null each time */ }
  const hit = jsonCache.get(key);
  if (hit && hit.raw === raw) return hit.value as T;
  let parsed: unknown = null;
  try { parsed = JSON.parse(raw || 'null'); } catch { parsed = null; }
  const value = parse(parsed);
  jsonCache.set(key, { raw, value });
  return value;
}

// Save failures (quota / private mode) must surface in the settings panel instead of vanishing:
// storage stays UI-free and notifies whoever registered (label = what failed, null = recovered).
type SaveListener = (label: string | null) => void;
const saveListeners = new Set<SaveListener>();
export const onSaveError = (cb: SaveListener): (() => void) => { saveListeners.add(cb); return () => { saveListeners.delete(cb); }; };
export const notifySave = (label: string, ok: boolean): boolean => { for (const cb of saveListeners) cb(ok ? null : label); return ok; };

// Stored form is a {v:2,cfg} envelope; legacy bare objects still read. Keys this build does not
// know (written by a newer version) are kept aside and written back verbatim, so downgrading and
// re-upgrading never erases them. Corrupt payloads are quarantined before defaults take over.
let extraKeys: Record<string, unknown> = {}, quarantinedRaw: string | null = null;
function quarantine(raw: string): void {
  if (raw === quarantinedRaw) return;
  quarantinedRaw = raw;
  for (let n = 0; ; n++) {
    const key = `${STORE_KEY}:corrupt:${Date.now()}${n ? `-${n}` : ''}`;
    try {
      if (localStorage.getItem(key) === raw) return;
      if (localStorage.getItem(key) == null) { localStorage.setItem(key, raw); return; }
    } catch { return; }
  }
}
/** Parse a stored payload (envelope or legacy bare object). Null = absent or corrupt (quarantined). */
export function parseStoredConfig(raw: string | null): MuseConfig | null {
  if (!raw) { extraKeys = {}; return null; } // absent/corrupt: stale unknown keys must not resurrect on save
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { extraKeys = {}; quarantine(raw); return null; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) { extraKeys = {}; quarantine(raw); return null; }
  const obj = parsed as Record<string, unknown>;
  const inner = typeof obj.v === 'number' && obj.cfg && typeof obj.cfg === 'object' && !Array.isArray(obj.cfg)
    ? obj.cfg as Record<string, unknown> : obj;
  extraKeys = {};
  for (const [k, v] of Object.entries(inner)) if (!KNOWN.has(k)) extraKeys[k] = v;
  return { ...DEFAULTS, ...sanitizeConfigPatch(inner, ALL_CONFIG_KEYS).patch };
}
const readStored = (): MuseConfig | null => { try { return parseStoredConfig(localStorage.getItem(STORE_KEY)); } catch { return null; } };
export const loadConfig = (): MuseConfig => readStored() ?? { ...DEFAULTS };
export function saveConfig(cfg: MuseConfig): boolean {
  readStored(); // refresh unknown keys so a newer version's fields survive this write
  const ok = notifySave('配置', writeJson(STORE_KEY, { v: 2, cfg: { ...extraKeys, ...cfg } }));
  if (__MCB_EXT__ && ok) dispatchEvent(new CustomEvent('mcb:config-saved', { detail: cfg }));
  return ok;
}

// Multi-tab hot sync: another tab's write arrives via `storage` (never fires in the writing tab).
// The shared lastRaw claim means runtime + settings listeners cannot both apply one event, and
// appliers must not save back, so tabs cannot ping-pong.
let lastSyncedRaw: string | null | undefined;
export function watchConfigSync(apply: (cfg: MuseConfig) => void, signal?: AbortSignal): void {
  window.addEventListener('storage', (e) => {
    if (e.key !== STORE_KEY && e.key !== null) return;
    if (e.storageArea && e.storageArea !== localStorage) return;
    if (e.newValue === lastSyncedRaw) return;
    lastSyncedRaw = e.newValue;
    const next = e.key === null ? { ...DEFAULTS } : parseStoredConfig(e.newValue);
    if (next) try { apply(next); } catch {}
  }, signal ? { signal } : undefined);
}

export function loadRuntimeHints(): RuntimeHints {
  const { dark, ambientRgb, ambientLo, ambientHi, bgLeft, bgWidth } = (readJson(HINTS_KEY) ?? {}) as RuntimeHints, out: RuntimeHints = {};
  if (typeof dark === 'boolean') out.dark = dark;
  for (const [k, v] of [['ambientRgb', ambientRgb], ['ambientLo', ambientLo], ['ambientHi', ambientHi]] as const)
    if (Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)) out[k] = v;
  if (bgLeft != null && Number.isFinite(bgLeft) && bgLeft >= 0) out.bgLeft = Math.round(bgLeft);
  if (bgWidth != null && Number.isFinite(bgWidth) && bgWidth >= 200) out.bgWidth = Math.round(bgWidth);
  return out;
}
export const saveRuntimeHints = (patch: RuntimeHints) => { writeJson(HINTS_KEY, { ...loadRuntimeHints(), ...patch }); };

async function withBgStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T> | undefined): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(BG_DB, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(BG_STORE)) req.result.createObjectStore(BG_STORE); };
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error || new Error('openBgDB failed'));
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(BG_STORE, mode), req = run(tx.objectStore(BG_STORE));
      if (req) { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); }
      else { tx.oncomplete = () => resolve(undefined as T); tx.onerror = () => reject(tx.error); }
    });
  } finally { db.close(); }
}

export const saveLocalBgRecord = (record: LocalBgRecord): Promise<void> => withBgStore('readwrite', (s) => { s.put(record, BG_KEY); });
export const loadLocalBgRecord = (): Promise<LocalBgRecord | null> => withBgStore<LocalBgRecord | undefined>('readonly', (s) => s.get(BG_KEY)).then((r) => r ?? null);
export async function deleteLocalBgRecord(): Promise<void> { try { await withBgStore('readwrite', (s) => { s.delete(BG_KEY); }); } catch {} }
