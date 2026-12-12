// 存档：IndexedDB 为主，打不开（隐私模式等）就退回 localStorage。
import { deserialize, serialize } from '../core';
import type { GameState } from '../core';

const DB_NAME = 'xiuxian-sim';
const STORE = 'saves';
const KEY = 'auto';
const LEGACY_KEY = 'xiuxian-sim/save';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no indexedDB'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let dbPromise: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbPromise ??= openDb();
  return dbPromise;
}

async function idbGet(): Promise<string | undefined> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = d.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
    req.onsuccess = () => resolve(req.result as string | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(value: string): Promise<void> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export interface LoadResult {
  state: GameState | null;
  /** 存档读不出来时的原因（不是「没有存档」） */
  error?: string;
}

export async function loadSave(): Promise<LoadResult> {
  let raw: string | undefined | null;
  try {
    raw = await idbGet();
  } catch {
    raw = undefined;
  }
  // 旧版本存在 localStorage，读到就搬过去
  if (!raw) raw = safeLocalGet();
  if (!raw) return { state: null };
  try {
    return { state: deserialize(raw) };
  } catch (e) {
    return { state: null, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function writeSave(s: GameState): Promise<void> {
  const raw = serialize(s);
  try {
    await idbPut(raw);
    safeLocalRemove();
  } catch {
    try {
      localStorage.setItem(LEGACY_KEY, raw);
    } catch {
      // 都写不进去就算了，界面上有存档码可以手动备份
    }
  }
}

function safeLocalGet(): string | null {
  try {
    return localStorage.getItem(LEGACY_KEY);
  } catch {
    return null;
  }
}
function safeLocalRemove(): void {
  try {
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    // ignore
  }
}
