import type { StoredPresentation } from '../types/presentation';

const DB_NAME = 'presentation_remote_pro_db';
const DB_VERSION = 1;
const STORE_NAME = 'presentations';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Error abriendo IndexedDB'));
  });
}

export async function savePresentationLocal(pres: StoredPresentation): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(pres);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Error guardando presentación'));
  });
  db.close();
}

export async function getAllPresentationsLocal(): Promise<StoredPresentation[]> {
  const db = await openDb();
  const list = await new Promise<StoredPresentation[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as StoredPresentation[]) || []);
    req.onerror = () => reject(req.error || new Error('Error leyendo presentaciones'));
  });
  db.close();
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getPresentationLocal(id: string): Promise<StoredPresentation | null> {
  const db = await openDb();
  const item = await new Promise<StoredPresentation | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve((req.result as StoredPresentation) || null);
    req.onerror = () => reject(req.error || new Error('Error leyendo presentación'));
  });
  db.close();
  return item;
}

export async function deletePresentationLocal(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Error eliminando presentación'));
  });
  db.close();
}
