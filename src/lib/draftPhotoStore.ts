/**
 * IndexedDB persistence for Owner Add Property draft photo blobs.
 *
 * Stores compressed image Blobs keyed by [draftId, photoId] so drafts
 * survive navigation and browser refreshes, remain isolated per draft,
 * and never bloat localStorage.
 */

const DB_NAME = 'restamp_owner_draft_photos_db';
const DB_VERSION = 1;
const STORE_NAME = 'draft_photos';
const DRAFT_ID_INDEX = 'by_draft_id';

export interface DraftPhotoRecord {
  draftId: string;
  photoId: string;
  blob: Blob;
  filename: string;
  mimeType: string;
  category: string;
  orderIndex: number;
  isCover: boolean;
  createdAt: number;
}

export type DraftPhotoStorageErrorCode =
  | 'STORAGE_UNAVAILABLE'
  | 'QUOTA_EXCEEDED'
  | 'TRANSACTION_FAILED';

export class DraftPhotoStorageError extends Error {
  readonly code: DraftPhotoStorageErrorCode;

  constructor(code: DraftPhotoStorageErrorCode, message: string) {
    super(message);
    this.name = 'DraftPhotoStorageError';
    this.code = code;
  }
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name || '';
  const message = (err as { message?: string }).message || '';
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    /quota/i.test(message)
  );
}

function toStorageError(err: unknown, fallbackMessage: string): DraftPhotoStorageError {
  if (err instanceof DraftPhotoStorageError) return err;
  if (isQuotaError(err)) {
    return new DraftPhotoStorageError(
      'QUOTA_EXCEEDED',
      'Browser storage is full. Please remove some photos or clear old drafts and try again.',
    );
  }
  const msg = err instanceof Error && err.message ? err.message : fallbackMessage;
  return new DraftPhotoStorageError('TRANSACTION_FAILED', msg);
}

function openDraftPhotoDb(idbFactory?: IDBFactory): Promise<IDBDatabase> {
  const factory = idbFactory ?? (typeof indexedDB !== 'undefined' ? indexedDB : undefined);
  if (!factory) {
    return Promise.reject(
      new DraftPhotoStorageError(
        'STORAGE_UNAVAILABLE',
        'Browser IndexedDB storage is unavailable in this environment.',
      ),
    );
  }

  return new Promise((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      req = factory.open(DB_NAME, DB_VERSION);
    } catch (err) {
      reject(toStorageError(err, 'Could not open draft photo storage.'));
      return;
    }

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, {
          keyPath: ['draftId', 'photoId'],
        });
        store.createIndex(DRAFT_ID_INDEX, 'draftId', { unique: false });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(toStorageError(req.error, 'Could not open draft photo storage.'));
    req.onblocked = () =>
      reject(
        new DraftPhotoStorageError(
          'TRANSACTION_FAILED',
          'Draft photo storage is blocked by another tab.',
        ),
      );
  });
}

function closeQuietly(db: IDBDatabase | null): void {
  try {
    db?.close();
  } catch {}
}

/**
 * Replace the stored local photo blobs for `draftId` atomically inside one
 * readwrite transaction: removes deleted photos and upserts current photos.
 */
export async function saveDraftPhotos(
  draftId: number | string,
  records: Omit<DraftPhotoRecord, 'draftId'>[],
  options?: { idb?: IDBFactory },
): Promise<void> {
  const key = String(draftId);
  const db = await openDraftPhotoDb(options?.idb);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const idx = store.index(DRAFT_ID_INDEX);
      const wantedIds = new Set(records.map((r) => r.photoId));

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(toStorageError(tx.error, 'Failed to save draft photos.'));
      tx.onabort = () => reject(toStorageError(tx.error, 'Draft photo save was aborted.'));

      const keysReq = idx.getAllKeys(IDBKeyRange.only(key));
      keysReq.onerror = () => reject(toStorageError(keysReq.error, 'Failed to read existing draft photos.'));
      keysReq.onsuccess = () => {
        const existingKeys = keysReq.result as [string, string][];
        for (const existingKey of existingKeys) {
          const existingPhotoId = Array.isArray(existingKey) ? existingKey[1] : undefined;
          if (existingPhotoId && !wantedIds.has(existingPhotoId)) {
            store.delete(existingKey);
          }
        }
        for (const rec of records) {
          store.put({
            draftId: key,
            photoId: rec.photoId,
            blob: rec.blob,
            filename: rec.filename,
            mimeType: rec.mimeType,
            category: rec.category,
            orderIndex: rec.orderIndex,
            isCover: rec.isCover,
            createdAt: rec.createdAt,
          } satisfies DraftPhotoRecord);
        }
      };
    });
  } finally {
    closeQuietly(db);
  }
}

/**
 * Load all stored photo blobs for `draftId`, ordered by `orderIndex` ascending.
 */
export async function loadDraftPhotos(
  draftId: number | string,
  options?: { idb?: IDBFactory },
): Promise<DraftPhotoRecord[]> {
  const key = String(draftId);
  const db = await openDraftPhotoDb(options?.idb);
  try {
    return await new Promise<DraftPhotoRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const idx = store.index(DRAFT_ID_INDEX);
      const req = idx.getAll(IDBKeyRange.only(key));
      req.onerror = () => reject(toStorageError(req.error, 'Failed to load draft photos.'));
      req.onsuccess = () => {
        const rows = (req.result || []) as DraftPhotoRecord[];
        rows.sort((a, b) => a.orderIndex - b.orderIndex || a.createdAt - b.createdAt);
        resolve(rows);
      };
    });
  } finally {
    closeQuietly(db);
  }
}

/**
 * Delete all stored photo blobs for `draftId` (used when discarding or
 * publishing a draft).
 */
export async function deleteDraftPhotos(
  draftId: number | string,
  options?: { idb?: IDBFactory },
): Promise<void> {
  const key = String(draftId);
  const db = await openDraftPhotoDb(options?.idb);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const idx = store.index(DRAFT_ID_INDEX);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(toStorageError(tx.error, 'Failed to delete draft photos.'));
      tx.onabort = () => reject(toStorageError(tx.error, 'Draft photo deletion was aborted.'));

      const keysReq = idx.getAllKeys(IDBKeyRange.only(key));
      keysReq.onerror = () => reject(toStorageError(keysReq.error, 'Failed to enumerate draft photos.'));
      keysReq.onsuccess = () => {
        const existingKeys = keysReq.result as IDBValidKey[];
        for (const k of existingKeys) {
          store.delete(k);
        }
      };
    });
  } finally {
    closeQuietly(db);
  }
}
