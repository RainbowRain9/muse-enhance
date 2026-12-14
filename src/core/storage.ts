import { ALL_CONFIG_KEYS, DEFAULTS, sanitizeConfigPatch, STORE_KEY } from '../config/defaults';
import type { LocalBgRecord, MuseConfig } from '../types/config';

const BG_DB_NAME = 'muse-chat-beautify-db';
const BG_DB_STORE = 'assets';
const BG_DB_KEY = 'local-bg';
const HINTS_KEY = 'muse-chat-beautify:hints:v1';

export interface RuntimeHints {
  dark?: boolean;
  ambientRgb?: [number, number, number];
  bgLeft?: number;
  bgWidth?: number;
}

export function readJson(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}
export function writeJson(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}
export function loadConfig(): MuseConfig {
  return { ...DEFAULTS, ...sanitizeConfigPatch(readJson(STORE_KEY), ALL_CONFIG_KEYS).patch };
}
export const saveConfig = (cfg: MuseConfig) => writeJson(STORE_KEY, cfg);

export function loadRuntimeHints(): RuntimeHints {
  const { dark, ambientRgb, bgLeft, bgWidth } = (readJson(HINTS_KEY) ?? {}) as RuntimeHints;
  const out: RuntimeHints = {};
  if (typeof dark === 'boolean') out.dark = dark;
  if (Array.isArray(ambientRgb) && ambientRgb.length === 3 && ambientRgb.every(Number.isFinite)) out.ambientRgb = ambientRgb;
  if (bgLeft != null && Number.isFinite(bgLeft) && bgLeft >= 0) out.bgLeft = Math.round(bgLeft);
  if (bgWidth != null && Number.isFinite(bgWidth) && bgWidth >= 200) out.bgWidth = Math.round(bgWidth);
  return out;
}
export const saveRuntimeHints = (patch: RuntimeHints) => writeJson(HINTS_KEY, { ...loadRuntimeHints(), ...patch });

function openBgDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(BG_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(BG_DB_STORE)) req.result.createObjectStore(BG_DB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('openBgDB failed'));
  });
}

async function withBgStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const db = await openBgDB();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(BG_DB_STORE, mode);
      const req = run(tx.objectStore(BG_DB_STORE));
      if (req) {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } else {
        tx.oncomplete = () => resolve(undefined as T);
        tx.onerror = () => reject(tx.error);
      }
    });
  } finally {
    db.close();
  }
}

export const saveLocalBgRecord = (record: LocalBgRecord): Promise<void> =>
  withBgStore('readwrite', (store) => { store.put(record, BG_DB_KEY); });

export const loadLocalBgRecord = (): Promise<LocalBgRecord | null> =>
  withBgStore<LocalBgRecord | undefined>('readonly', (store) => store.get(BG_DB_KEY))
    .then((rec) => rec ?? null);

export async function deleteLocalBgRecord(): Promise<void> {
  try { await withBgStore('readwrite', (store) => { store.delete(BG_DB_KEY); }); } catch {}
}
