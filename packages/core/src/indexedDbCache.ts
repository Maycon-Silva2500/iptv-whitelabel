/**
 * Cache persistente nativo em IndexedDB com suporte a Stale-While-Revalidate.
 * Zero dependências externas; degrada silenciosamente em Node/SSR ou modo privado.
 * Nunca armazena credenciais — apenas payloads públicos de catálogo por origem do servidor.
 */

export interface PersistentCacheRecord<T = unknown> {
  key: string;
  value: T;
  updatedAt: number;
  staleAt: number;
}

export interface PersistentCacheHit<T = unknown> {
  value: T;
  isStale: boolean;
  updatedAt: number;
}

const DB_NAME = 'vortex_catalog_cache_v1';
const DB_VERSION = 1;
const STORE_NAME = 'entries';

export class IndexedDbCatalogCache {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private readonly defaultStaleMs: number;

  constructor(defaultStaleMs = 5 * 60 * 1000) {
    this.defaultStaleMs = defaultStaleMs;
  }

  private isSupported(): boolean {
    return typeof indexedDB !== 'undefined';
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (!this.isSupported()) return Promise.resolve(null);
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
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

    return this.dbPromise;
  }

  async get<T>(key: string): Promise<PersistentCacheHit<T> | null> {
    const db = await this.openDb();
    if (!db) return null;

    return new Promise<PersistentCacheHit<T> | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => {
          const rec = req.result as PersistentCacheRecord<T> | undefined;
          if (!rec) {
            resolve(null);
            return;
          }
          resolve({
            value: rec.value,
            isStale: Date.now() > rec.staleAt,
            updatedAt: rec.updatedAt,
          });
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async set<T>(key: string, value: T, staleMs = this.defaultStaleMs): Promise<void> {
    const db = await this.openDb();
    if (!db) return;

    return new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const now = Date.now();
        const record: PersistentCacheRecord<T> = {
          key,
          value,
          updatedAt: now,
          staleAt: now + staleMs,
        };
        store.put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async clear(): Promise<void> {
    const db = await this.openDb();
    if (!db) return;

    return new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}
