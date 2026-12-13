import { DEFAULTS, normalizeCodeFoldAfter, normalizeEntryMode, normalizeTimelineSize, STORE_KEY } from '../config/defaults';
import type { LocalBgRecord, MuseConfig } from '../types/config';

const BG_DB_NAME = 'muse-chat-beautify-db';
const BG_DB_STORE = 'assets';
const BG_DB_KEY = 'local-bg';

export function loadConfig(): MuseConfig {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return { ...DEFAULTS };
    const cfg = { ...DEFAULTS, ...(JSON.parse(raw) as Partial<MuseConfig>) };
    cfg.entryMode = normalizeEntryMode(cfg.entryMode);
    cfg.codeFoldAfter = normalizeCodeFoldAfter(cfg.codeFoldAfter);
    if (typeof cfg.timeline !== 'boolean') cfg.timeline = DEFAULTS.timeline;
    if (typeof cfg.timelineCompact !== 'boolean') cfg.timelineCompact = DEFAULTS.timelineCompact;
    if (cfg.timelinePosition !== 'left') cfg.timelinePosition = 'right';
    if (cfg.timelineTrigger !== 'click') cfg.timelineTrigger = 'hover';
    cfg.timelineWidth = normalizeTimelineSize('timelineWidth', cfg.timelineWidth);
    cfg.timelineOffset = normalizeTimelineSize('timelineOffset', cfg.timelineOffset);
    return cfg;
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveConfig(cfg: MuseConfig): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

function openBgDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(BG_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BG_DB_STORE)) {
        db.createObjectStore(BG_DB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('openBgDB failed'));
  });
}

export async function saveLocalBgRecord(record: LocalBgRecord): Promise<void> {
  const db = await openBgDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BG_DB_STORE, 'readwrite');
      tx.objectStore(BG_DB_STORE).put(record, BG_DB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function loadLocalBgRecord(): Promise<LocalBgRecord | null> {
  const db = await openBgDB();
  try {
    return await new Promise<LocalBgRecord | null>((resolve, reject) => {
      const tx = db.transaction(BG_DB_STORE, 'readonly');
      const req = tx.objectStore(BG_DB_STORE).get(BG_DB_KEY);
      req.onsuccess = () => resolve((req.result as LocalBgRecord | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function deleteLocalBgRecord(): Promise<void> {
  try {
    const db = await openBgDB();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(BG_DB_STORE, 'readwrite');
        tx.objectStore(BG_DB_STORE).delete(BG_DB_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  } catch {
    // Ignore cleanup errors
  }
}
