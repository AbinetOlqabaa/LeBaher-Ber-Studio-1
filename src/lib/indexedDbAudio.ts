const DB_NAME = 'lebaher_ber_audio_cache';
const STORE_NAME = 'audio_blobs';
const DB_VERSION = 1;

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function cacheAudioBlob(key: string, blob: Blob): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({ key, blob, cachedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getCachedAudioBlob(key: string): Promise<Blob | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve((req.result as { blob?: Blob } | undefined)?.blob ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function getCachedAudioStats(): Promise<{ count: number; totalBytes: number }> {
  if (typeof indexedDB === 'undefined') return { count: 0, totalBytes: 0 };
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const items = (req.result as Array<{ blob?: Blob }>) || [];
      const totalBytes = items.reduce((sum, item) => sum + (item.blob?.size || 0), 0);
      resolve({ count: items.length, totalBytes });
    };
    req.onerror = () => reject(req.error);
  });
}
