import type { DispatchSimulationResult } from './builderDispatch';
import type { BuilderEdgeRecord, BuilderNodeRecord } from './storage';

const DB_NAME = 'urja-lab-cache-v1';
const STORE_NAME = 'dispatch-profiles';
const MAX_MEM_ENTRIES = 48;

interface CachedEntry<T> {
  key: string;
  updatedAt: number;
  data: T;
}

const memCache = new Map<string, CachedEntry<DispatchSimulationResult>>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

/** Deterministic FNV-1a hash of topology parameters + weather profile id. */
export function computeDispatchCacheKey(
  nodes: BuilderNodeRecord[],
  edges: BuilderEdgeRecord[],
  profileSignature: string,
): string {
  const nPart = nodes
    .map((n) => {
      const keys = Object.keys(n.params).sort();
      const pv = keys.map((k) => `${k}:${Math.round((n.params[k] ?? 0) * 100)}`).join(',');
      return `${n.id}|${n.systemId}|${n.faultMode ?? 'nominal'}|${pv}`;
    })
    .sort()
    .join(';');
  const ePart = edges
    .map((e) => `${e.fromNodeId}:${e.fromPortId}->${e.toNodeId}:${e.toPortId}:${e.portType}`)
    .sort()
    .join(';');
  const raw = `${profileSignature}#${nPart}#${ePart}`;

  let h1 = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    h1 ^= raw.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `d-${(h1 >>> 0).toString(36)}-${nodes.length}-${edges.length}`;
}

export function getCachedDispatchSync(key: string): DispatchSimulationResult | null {
  const hit = memCache.get(key);
  if (!hit) return null;
  // Touch LRU position
  memCache.delete(key);
  memCache.set(key, hit);
  return hit.data;
}

export async function getCachedDispatch(key: string): Promise<DispatchSimulationResult | null> {
  const mem = getCachedDispatchSync(key);
  if (mem) return mem;
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const entry = req.result as CachedEntry<DispatchSimulationResult> | undefined;
        if (entry?.data) {
          setMemCache(key, entry.data);
          resolve(entry.data);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function setMemCache(key: string, data: DispatchSimulationResult) {
  if (memCache.has(key)) memCache.delete(key);
  memCache.set(key, { key, updatedAt: Date.now(), data });
  while (memCache.size > MAX_MEM_ENTRIES) {
    const oldest = memCache.keys().next().value;
    if (!oldest) break;
    memCache.delete(oldest);
  }
}

export function setCachedDispatch(key: string, data: DispatchSimulationResult): void {
  setMemCache(key, data);
  void openDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const entry: CachedEntry<DispatchSimulationResult> = {
        key,
        updatedAt: Date.now(),
        data,
      };
      store.put(entry);
    } catch {
      // Ignore quota / private-mode storage errors silently.
    }
  });
}
