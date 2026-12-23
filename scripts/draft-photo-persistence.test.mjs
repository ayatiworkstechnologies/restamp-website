// Focused regression tests for 1 MB photo compression (src/lib/photoCompression.ts)
// and IndexedDB draft photo persistence (src/lib/draftPhotoStore.ts).
// Plain Node: run with
//   node scripts/draft-photo-persistence.test.mjs
import assert from 'node:assert/strict';
import { loadTsModule } from './_tsLoader.mjs';

const {
  MAX_COMPRESSED_PHOTO_BYTES,
  compressPhotoForUpload,
} = loadTsModule('src/lib/photoCompression.ts');
const {
  DraftPhotoStorageError,
  deleteDraftPhotos,
  loadDraftPhotos,
  saveDraftPhotos,
} = loadTsModule('src/lib/draftPhotoStore.ts');
const { MAX_PHOTO_BYTES, validatePhotoFile } = loadTsModule('src/lib/ownerAddPropertyCore.ts');

let passed = 0;
async function check(name, fn) {
  await fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

// ---------------------------------------------------------------------------
// Minimal in-memory IDBFactory mock (supports compound keyPath + index)
// ---------------------------------------------------------------------------

function createMockIdb({ failWithQuotaOnPut = false } = {}) {
  const tables = new Map(); // storeName -> Map<string, record>

  if (!globalThis.IDBKeyRange) {
    globalThis.IDBKeyRange = {
      only(value) {
        return { _only: value };
      },
    };
  }

  function makeReq() {
    return {
      result: undefined,
      error: null,
      onsuccess: null,
      onerror: null,
      onupgradeneeded: null,
      onblocked: null,
    };
  }

  function encodeKey(key) {
    return JSON.stringify(key);
  }

  function open() {
    const req = makeReq();
    queueMicrotask(() => {
      const db = {
        objectStoreNames: {
          contains: (name) => tables.has(name),
        },
        createObjectStore(name) {
          if (!tables.has(name)) tables.set(name, new Map());
          return {
            createIndex() {},
          };
        },
        transaction(name) {
          const storeMap = tables.get(name) || new Map();
          const tx = {
            error: null,
            oncomplete: null,
            onerror: null,
            onabort: null,
            objectStore() {
              return {
                index() {
                  return {
                    getAllKeys(range) {
                      const r = makeReq();
                      queueMicrotask(() => {
                        const target = range?._only;
                        const keys = [];
                        for (const rec of storeMap.values()) {
                          if (rec.draftId === target) {
                            keys.push([rec.draftId, rec.photoId]);
                          }
                        }
                        r.result = keys;
                        r.onsuccess?.();
                      });
                      return r;
                    },
                    getAll(range) {
                      const r = makeReq();
                      queueMicrotask(() => {
                        const target = range?._only;
                        const rows = [];
                        for (const rec of storeMap.values()) {
                          if (rec.draftId === target) {
                            rows.push(rec);
                          }
                        }
                        r.result = rows;
                        r.onsuccess?.();
                        queueMicrotask(() => tx.oncomplete?.());
                      });
                      return r;
                    },
                  };
                },
                delete(key) {
                  storeMap.delete(encodeKey(key));
                },
                put(rec) {
                  if (failWithQuotaOnPut) {
                    const err = new Error('Storage quota exceeded');
                    err.name = 'QuotaExceededError';
                    tx.error = err;
                    queueMicrotask(() => tx.onerror?.());
                    return;
                  }
                  storeMap.set(encodeKey([rec.draftId, rec.photoId]), rec);
                },
              };
            },
          };
          // Complete write transactions after microtasks flush
          if (!failWithQuotaOnPut) {
            queueMicrotask(() => queueMicrotask(() => tx.oncomplete?.()));
          }
          return tx;
        },
        close() {},
      };

      req.result = db;
      req.onupgradeneeded?.();
      req.onsuccess?.();
    });
    return req;
  }

  return { open };
}

function makeFile(sizeBytes, name, type) {
  const bytes = new Uint8Array(sizeBytes);
  return new File([bytes], name, { type });
}

// ---------------------------------------------------------------------------
// Phase 2: Compression & 1 MB boundary tests
// ---------------------------------------------------------------------------

await check('MAX_PHOTO_BYTES and MAX_COMPRESSED_PHOTO_BYTES are both 1 MB', () => {
  assert.equal(MAX_PHOTO_BYTES, 1024 * 1024);
  assert.equal(MAX_COMPRESSED_PHOTO_BYTES, 1024 * 1024);
});

await check('images below 1 MB are returned untouched without quality degradation', async () => {
  const file = makeFile(400 * 1024, 'living.jpg', 'image/jpeg');
  let adapterCalled = false;
  const res = await compressPhotoForUpload(file, {
    adapter: {
      async loadImage() {
        adapterCalled = true;
        throw new Error('should not compress');
      },
    },
  });
  assert.equal(adapterCalled, false);
  assert.equal(res.compressed, false);
  assert.equal(res.file, file);
  assert.equal(res.finalBytes, 400 * 1024);
  assert.equal(validatePhotoFile(res.file), null);
});

await check('image exactly at 1 MB boundary is accepted untouched; 1 MB + 1 byte triggers compression', async () => {
  const exact = makeFile(MAX_COMPRESSED_PHOTO_BYTES, 'exact.png', 'image/png');
  const resExact = await compressPhotoForUpload(exact);
  assert.equal(resExact.compressed, false);
  assert.equal(validatePhotoFile(resExact.file), null);

  const over = makeFile(MAX_COMPRESSED_PHOTO_BYTES + 1, 'over.jpg', 'image/jpeg');
  assert.match(validatePhotoFile(over), /1 MB/);

  const calls = [];
  const resOver = await compressPhotoForUpload(over, {
    adapter: {
      async loadImage() {
        return {
          width: 4000,
          height: 2000,
          hasAlpha: () => false,
          async drawToBlob(w, h, mimeType, quality) {
            calls.push({ w, h, mimeType, quality });
            // Preserve aspect ratio 2:1; hit <= 1 MB on 2nd quality step
            const size = calls.length >= 2 ? 720 * 1024 : 1_300_000;
            return new Blob([new Uint8Array(size)], { type: mimeType });
          },
        };
      },
    },
  });
  assert.equal(resOver.compressed, true);
  assert.ok(resOver.finalBytes <= MAX_COMPRESSED_PHOTO_BYTES);
  assert.equal(calls[0].w, 2048);
  assert.equal(calls[0].h, 1024); // aspect ratio 2:1 preserved
  assert.equal(validatePhotoFile(resOver.file), null);
});

await check('transparent PNG preserves transparency via WEBP compression', async () => {
  const file = makeFile(2 * 1024 * 1024, 'logo.png', 'image/png');
  const seenMimes = [];
  const res = await compressPhotoForUpload(file, {
    adapter: {
      async loadImage() {
        return {
          width: 1600,
          height: 1200,
          hasAlpha: () => true,
          async drawToBlob(_w, _h, mimeType) {
            seenMimes.push(mimeType);
            return new Blob([new Uint8Array(600 * 1024)], { type: mimeType });
          },
        };
      },
    },
  });
  assert.equal(seenMimes[0], 'image/webp');
  assert.equal(res.mimeType, 'image/webp');
  assert.equal(res.filename, 'logo.webp');
  assert.ok(res.finalBytes <= MAX_COMPRESSED_PHOTO_BYTES);
});

await check('image that cannot be compressed below 1 MB is rejected with clear error', async () => {
  const file = makeFile(5 * 1024 * 1024, 'huge.jpg', 'image/jpeg');
  await assert.rejects(
    () =>
      compressPhotoForUpload(file, {
        adapter: {
          async loadImage() {
            return {
              width: 3000,
              height: 3000,
              hasAlpha: () => false,
              async drawToBlob(_w, _h, mimeType) {
                return new Blob([new Uint8Array(MAX_COMPRESSED_PHOTO_BYTES + 100)], { type: mimeType });
              },
            };
          },
        },
      }),
    /Could not compress image below 1 MB/,
  );
});

await check('unsupported image formats are rejected', async () => {
  const heic = makeFile(200 * 1024, 'photo.heic', 'image/heic');
  await assert.rejects(() => compressPhotoForUpload(heic), /Only JPG, PNG, or WEBP/);
  assert.match(validatePhotoFile(heic), /Only JPG, PNG, or WEBP/);
});

// ---------------------------------------------------------------------------
// Phase 3 & 4: IndexedDB persistence & draft lifecycle tests
// ---------------------------------------------------------------------------

await check('IndexedDB save and restore preserves blobs, categories, order, and cover', async () => {
  const idb = createMockIdb();
  const b1 = new Blob([new Uint8Array(1234)], { type: 'image/jpeg' });
  const b2 = new Blob([new Uint8Array(2345)], { type: 'image/webp' });

  await saveDraftPhotos(
    101,
    [
      {
        photoId: 'p1',
        blob: b1,
        filename: 'hall.jpg',
        mimeType: 'image/jpeg',
        category: 'Living Room',
        orderIndex: 0,
        isCover: true,
        createdAt: 1000,
      },
      {
        photoId: 'p2',
        blob: b2,
        filename: 'kitchen.webp',
        mimeType: 'image/webp',
        category: 'Kitchen',
        orderIndex: 1,
        isCover: false,
        createdAt: 1001,
      },
    ],
    { idb },
  );

  // Simulate refresh/resume by reading from IndexedDB into fresh File objects
  const restored = await loadDraftPhotos(101, { idb });
  assert.equal(restored.length, 2);
  assert.equal(restored[0].photoId, 'p1');
  assert.equal(restored[0].category, 'Living Room');
  assert.equal(restored[0].isCover, true);
  assert.equal(restored[0].blob.size, 1234);
  assert.equal(restored[1].photoId, 'p2');
  assert.equal(restored[1].category, 'Kitchen');
  assert.equal(restored[1].isCover, false);
  assert.equal(restored[1].blob.size, 2345);

  // Reconstructed File is upload-compatible
  const uploadFile = new File([restored[0].blob], restored[0].filename, { type: restored[0].mimeType });
  assert.equal(uploadFile.size, 1234);
  assert.equal(uploadFile.name, 'hall.jpg');
  assert.equal(uploadFile.type, 'image/jpeg');
});

await check('changing category, cover, and deleting photos updates IndexedDB cleanly', async () => {
  const idb = createMockIdb();
  const b1 = new Blob([new Uint8Array(500)], { type: 'image/jpeg' });
  const b2 = new Blob([new Uint8Array(600)], { type: 'image/jpeg' });

  await saveDraftPhotos(
    101,
    [
      { photoId: 'p1', blob: b1, filename: 'a.jpg', mimeType: 'image/jpeg', category: 'Living Room', orderIndex: 0, isCover: true, createdAt: 1 },
      { photoId: 'p2', blob: b2, filename: 'b.jpg', mimeType: 'image/jpeg', category: 'Bedroom', orderIndex: 1, isCover: false, createdAt: 2 },
    ],
    { idb },
  );

  // Delete p1, change p2 category to Exterior and make p2 cover
  await saveDraftPhotos(
    101,
    [
      { photoId: 'p2', blob: b2, filename: 'b.jpg', mimeType: 'image/jpeg', category: 'Exterior', orderIndex: 0, isCover: true, createdAt: 2 },
    ],
    { idb },
  );

  const restored = await loadDraftPhotos(101, { idb });
  assert.equal(restored.length, 1);
  assert.equal(restored[0].photoId, 'p2');
  assert.equal(restored[0].category, 'Exterior');
  assert.equal(restored[0].isCover, true);
});

await check('multiple drafts stay isolated and discard deletes only target draft photos', async () => {
  const idb = createMockIdb();
  const b1 = new Blob([new Uint8Array(111)], { type: 'image/jpeg' });
  const b2 = new Blob([new Uint8Array(222)], { type: 'image/png' });

  await saveDraftPhotos(
    201,
    [{ photoId: 'a', blob: b1, filename: 'd1.jpg', mimeType: 'image/jpeg', category: 'Living Room', orderIndex: 0, isCover: true, createdAt: 1 }],
    { idb },
  );
  await saveDraftPhotos(
    202,
    [{ photoId: 'b', blob: b2, filename: 'd2.png', mimeType: 'image/png', category: 'Balcony', orderIndex: 0, isCover: true, createdAt: 2 }],
    { idb },
  );

  await deleteDraftPhotos(201, { idb });
  assert.equal((await loadDraftPhotos(201, { idb })).length, 0);
  const d2 = await loadDraftPhotos(202, { idb });
  assert.equal(d2.length, 1);
  assert.equal(d2[0].filename, 'd2.png');
});

await check('QuotaExceededError surfaces DraftPhotoStorageError with QUOTA_EXCEEDED', async () => {
  const idb = createMockIdb({ failWithQuotaOnPut: true });
  const b1 = new Blob([new Uint8Array(500)], { type: 'image/jpeg' });
  await assert.rejects(
    () =>
      saveDraftPhotos(
        301,
        [{ photoId: 'p1', blob: b1, filename: 'a.jpg', mimeType: 'image/jpeg', category: 'Living Room', orderIndex: 0, isCover: true, createdAt: 1 }],
        { idb },
      ),
    (err) => err instanceof DraftPhotoStorageError && err.code === 'QUOTA_EXCEEDED',
  );
});

console.log(`draft-photo-persistence.test.mjs: ${passed} checks passed`);
