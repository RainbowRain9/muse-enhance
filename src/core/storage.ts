import { ALL_CONFIG_KEYS, DEFAULTS, normalizeEntryMode, sanitizeConfigPatch, STORE_KEY } from '../config/defaults';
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

export function loadConfig(): MuseConfig {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const { patch } = sanitizeConfigPatch(parsed, ALL_CONFIG_KEYS);
    const cfg: MuseConfig = { ...DEFAULTS, ...patch };
    cfg.entryMode = normalizeEntryMode(parsed?.entryMode);
    return cfg;
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveConfig(cfg: MuseConfig): void {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(cfg)); } catch {}
}

export function loadRuntimeHints(): RuntimeHints {
  try {
    const raw = localStorage.getItem(HINTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: RuntimeHints = {};
    if (typeof parsed.dark === 'boolean') out.dark = parsed.dark;
    if (Array.isArray(parsed.ambientRgb) && parsed.ambientRgb.length === 3 &&
        parsed.ambientRgb.every((n) => typeof n === 'number' && Number.isFinite(n))) {
      out.ambientRgb = [parsed.ambientRgb[0], parsed.ambientRgb[1], parsed.ambientRgb[2]];
    }
    if (typeof parsed.bgLeft === 'number' && Number.isFinite(parsed.bgLeft) && parsed.bgLeft >= 0) out.bgLeft = Math.round(parsed.bgLeft);
    if (typeof parsed.bgWidth === 'number' && Number.isFinite(parsed.bgWidth) && parsed.bgWidth >= 200) out.bgWidth = Math.round(parsed.bgWidth);
    return out;
  } catch {
    return {};
  }
}

export function saveRuntimeHints(patch: RuntimeHints): void {
  try {
    localStorage.setItem(HINTS_KEY, JSON.stringify({ ...loadRuntimeHints(), ...patch }));
  } catch {}
}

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
