import type { SubmissionFormInput } from '@/src/lib/firestoreService';
import type { EventStatus } from '@/src/types';

export type OfflineSyncStatus = 'queued' | 'syncing' | 'error';

export interface CachedEventSnapshot {
  slug: string;
  title: string;
  description: string;
  merchName: string;
  merchStock: number;
  shirtStock?: number;
  bagStock?: number;
  speedWinnersCount?: number;
  raffleEnabled?: boolean;
  requireScreenshot?: boolean;
  requireGithub?: boolean;
  requireDeploy?: boolean;
  eventDate: string;
  location: string;
  feedbackPrompt: string;
  status: EventStatus;
  createdBy: string;
  cachedAt: number;
}

export interface OfflineSubmissionRecord {
  id: string;
  eventSlug: string;
  eventTitle: string;
  merchName: string;
  userId: string | null;
  mode: 'create' | 'resubmit';
  existingSubmissionId: string | null;
  payload: SubmissionFormInput;
  savedAt: number;
  syncStatus: OfflineSyncStatus;
  lastError: string | null;
}

const DB_NAME = 'pow-pass-offline';
const DB_VERSION = 1;
const STORE_PENDING = 'pending_submissions';
const STORE_EVENTS = 'events_cache';

function isIndexedDbAvailable(): boolean {
  return typeof window !== 'undefined' && 'indexedDB' in window && window.indexedDB !== null;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openOfflineDb(): Promise<IDBDatabase> {
  if (!isIndexedDbAvailable()) {
    return Promise.reject(new Error('IndexedDB no está disponible en este navegador.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PENDING)) {
        const store = db.createObjectStore(STORE_PENDING, { keyPath: 'id' });
        store.createIndex('by_event', 'eventSlug', { unique: false });
        store.createIndex('by_savedAt', 'savedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_EVENTS)) {
        db.createObjectStore(STORE_EVENTS, { keyPath: 'slug' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('No se pudo abrir el almacenamiento local IndexedDB.'));
    };
  });

  return dbPromise;
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openOfflineDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = executor(store);

        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('Error en operación local IndexedDB.'));
        tx.onabort = () => reject(tx.error ?? new Error('Transacción local cancelada.'));
      })
  );
}

// =============================================================================
// Pending Offline Submissions Store
// =============================================================================

export function buildOfflineRecordId(eventSlug: string, userId: string | null): string {
  return `${eventSlug.trim().toLowerCase()}__${userId ?? 'guest'}`;
}

export async function getAllOfflineSubmissions(): Promise<OfflineSubmissionRecord[]> {
  if (!isIndexedDbAvailable()) return [];
  try {
    const items = await runTx<OfflineSubmissionRecord[]>(STORE_PENDING, 'readonly', (store) =>
      store.getAll()
    );
    return [...items].sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

export async function putOfflineSubmission(
  record: OfflineSubmissionRecord
): Promise<OfflineSubmissionRecord> {
  await runTx<IDBValidKey>(STORE_PENDING, 'readwrite', (store) => store.put(record));
  return record;
}

export async function deleteOfflineSubmission(id: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  await runTx<undefined>(STORE_PENDING, 'readwrite', (store) => store.delete(id));
}

// =============================================================================
// Cached Event Metadata Store (Supports Offline Event Viewing & Submission)
// =============================================================================

export async function cacheEventSnapshot(snapshot: CachedEventSnapshot): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  try {
    await runTx<IDBValidKey>(STORE_EVENTS, 'readwrite', (store) => store.put(snapshot));
  } catch {
    // Non-fatal cache write failure
  }
}

export async function getCachedEventSnapshot(
  slug: string
): Promise<CachedEventSnapshot | null> {
  if (!isIndexedDbAvailable()) return null;
  try {
    const item = await runTx<CachedEventSnapshot | undefined>(STORE_EVENTS, 'readonly', (store) =>
      store.get(slug.trim().toLowerCase())
    );
    return item ?? null;
  } catch {
    return null;
  }
}

export async function getAllCachedEventSnapshots(): Promise<CachedEventSnapshot[]> {
  if (!isIndexedDbAvailable()) return [];
  try {
    const items = await runTx<CachedEventSnapshot[]>(STORE_EVENTS, 'readonly', (store) =>
      store.getAll()
    );
    return [...items].sort((a, b) => b.cachedAt - a.cachedAt);
  } catch {
    return [];
  }
}
