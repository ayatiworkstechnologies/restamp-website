import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, 'src', rel), 'utf8');

function loadTs(rel, mocks = {}) {
  const code = ts.transpileModule(read(rel), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: rel,
  }).outputText;
  const mod = { exports: {} };
  const req = (spec) => {
    if (Object.prototype.hasOwnProperty.call(mocks, spec)) return mocks[spec];
    throw new Error(`Unexpected import in ${rel}: ${spec}`);
  };
  new Function('require', 'module', 'exports', code)(req, mod, mod.exports);
  return mod.exports;
}

const leasePricing = loadTs('lib/leasePricing.ts');
const core = loadTs('lib/ownerAddPropertyCore.ts', { '@/lib/leasePricing': leasePricing });
const compression = loadTs('lib/photoCompression.ts');
const ownerApiStub = {
  completeOwnerListingPhotos: async () => ({ verification_status: 'VERIFIED' }),
  createOwnerListing: async () => ({ listing_id: 9001 }),
  deleteOwnerListingPhoto: async () => undefined,
  submitOwnerListing: async () => ({ verification_status: 'PENDING' }),
  updateOwnerListing: async () => ({ listing_id: 4318 }),
  uploadOwnerListingPhoto: async () => ({ id: 1, url: 'http://127.0.0.1:8000/media/4318/a.jpg', category: 'Living Room', order_index: 0, is_cover: true }),
};
const publish = loadTs('lib/ownerPublish.ts', {
  '@/lib/api/owner': ownerApiStub,
  '@/lib/ownerAddPropertyCore': core,
});

function makeBaseForm(photos) {
  const form = core.createEmptyAddPropertyForm();
  form.postedAs = 'OWNER';
  form.lookingTo = 'Rent';
  form.category = 'Residential';
  form.propertyType = 'Apartment';
  form.bhk = '2 BHK';
  form.contactPhone = '+919840100001';
  form.location = {
    state: 'Tamil Nadu',
    stateCode: 'TN',
    district: 'Chennai',
    city: 'Chennai',
    locality: 'Anna Nagar',
    pincode: '600040',
    subLocality: '',
    societyName: '',
    houseNo: '',
    landmark: '',
    latitude: 13.085,
    longitude: 80.210,
    googlePlaceId: 'pid-1',
    formattedAddress: 'Anna Nagar, Chennai',
  };
  form.bedrooms = '2';
  form.bathrooms = '2';
  form.carpetArea = '1200';
  form.rent = '25000';
  form.description = 'Spacious apartment near metro station.';
  form.photos = photos;
  return form;
}

const remote = (id, url = `http://127.0.0.1:8000/media/4318/r${id}.jpg`, category = 'Living Room', isCover = false) => ({
  id: `remote-${id}`,
  uploadedPhotoId: id,
  category,
  previewUrl: url,
  originalUrl: url,
  isCover,
});

const local = (id, category = 'Bedroom', isCover = false) => ({
  id,
  clientUploadId: id,
  category,
  previewUrl: `blob:http://localhost:3000/${id}`,
  isCover,
  filename: `${id}.jpg`,
  mimeType: 'image/jpeg',
});

const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);
const fakeFile = (name, type, bytes = jpegBytes) => new File([bytes], name, { type });

function createRecorder() {
  const events = [];
  let seq = 1000;
  return {
    events,
    deps: {
      updateOwnerListing: async (id, body) => {
        events.push({ op: 'PATCH', id, body });
        return { listing_id: id };
      },
      uploadOwnerListingPhoto: async (id, _file, name, category, clientUploadId) => {
        events.push({ op: 'UPLOAD', id, name, category, clientUploadId });
        const mid = ++seq;
        return {
          id: mid,
          url: `http://127.0.0.1:8000/media/${id}/${clientUploadId}.jpg`,
          category,
          order_index: 1,
          is_cover: false,
          moderation_status: 'PENDING',
        };
      },
      deleteOwnerListingPhoto: async (id, mediaId) => {
        events.push({ op: 'DELETE', id, mediaId });
      },
      completeOwnerListingPhotos: async (id) => {
        events.push({ op: 'COMPLETE', id });
        return { listing_id: id, verification_status: 'VERIFIED' };
      },
      submitOwnerListing: async (id) => {
        events.push({ op: 'SUBMIT', id });
        return { listing_id: id, verification_status: 'PENDING' };
      },
    },
  };
}

// 1. Edit property without changing photos
{
  const rec = createRecorder();
  const res = await publish.submitMobileWizardListing(
    makeBaseForm([remote(1, undefined, 'Living Room', true)]),
    { listingId: null, uploadedKeys: [], uploadedPhotoIds: [], uploadedMediaByKey: {} },
    { editListingId: 4318, fileByPhotoId: new Map(), deps: rec.deps },
  );
  assert.equal(res.ok, true);
  assert.deepEqual(rec.events.map((e) => e.op), ['PATCH']);
  assert.equal(rec.events[0].body.photos.length, 1);
  assert.equal(rec.events[0].body.photos_expected, 1);
}

// 2. Add one new photo (keeps existing photo intact during upload)
{
  const rec = createRecorder();
  const files = new Map([['loc-1', fakeFile('loc-1.jpg', 'image/jpeg')]]);
  const res = await publish.submitMobileWizardListing(
    makeBaseForm([remote(1, undefined, 'Living Room', true), local('loc-1', 'Bedroom', false)]),
    { listingId: null, uploadedKeys: [], uploadedPhotoIds: [], uploadedMediaByKey: {} },
    { editListingId: 4318, fileByPhotoId: files, deps: rec.deps },
  );
  assert.equal(res.ok, true);
  assert.deepEqual(rec.events.map((e) => e.op), ['PATCH', 'UPLOAD', 'PATCH', 'COMPLETE']);
  assert.equal(rec.events[0].body.photos, undefined, 'Initial PATCH must not touch media end-state while uploads are pending');
  assert.equal(rec.events[2].body.photos.length, 2, 'Final PATCH reconciles existing + new');
  assert.equal(rec.events[2].body.photos_expected, 2);
}

// 3. Remove one existing photo (no new upload -> atomic PATCH)
{
  const rec = createRecorder();
  const res = await publish.submitMobileWizardListing(
    makeBaseForm([remote(2, undefined, 'Bedroom', true)]),
    { listingId: null, uploadedKeys: [], uploadedPhotoIds: [], uploadedMediaByKey: {} },
    { editListingId: 4318, removedRemotePhotoIds: [1], fileByPhotoId: new Map(), deps: rec.deps },
  );
  assert.equal(res.ok, true);
  assert.equal(rec.events.filter((e) => e.op === 'DELETE').length, 0, 'No pre-upload DELETE call needed');
  assert.equal(rec.events[0].body.photos.length, 1);
  assert.equal(rec.events[0].body.photos[0].url, 'http://127.0.0.1:8000/media/4318/r2.jpg');
}

// 4. Remove existing photo AND add replacement -> UPLOAD succeeds BEFORE old photo is removed
{
  const rec = createRecorder();
  const files = new Map([['rep-1', fakeFile('rep-1.jpg', 'image/jpeg')]]);
  const res = await publish.submitMobileWizardListing(
    makeBaseForm([local('rep-1', 'Exterior', true)]),
    { listingId: null, uploadedKeys: [], uploadedPhotoIds: [], uploadedMediaByKey: {} },
    { editListingId: 4318, removedRemotePhotoIds: [1], fileByPhotoId: files, deps: rec.deps },
  );
  assert.equal(res.ok, true);
  assert.deepEqual(rec.events.map((e) => e.op), ['PATCH', 'UPLOAD', 'PATCH', 'COMPLETE']);
  assert.equal(rec.events[0].body.photos, undefined, 'Existing photo must NOT be removed before replacement uploads');
  assert.equal(rec.events.filter((e) => e.op === 'DELETE').length, 0, 'Must never DELETE before upload finishes');
  assert.deepEqual(rec.events[2].body.photos, [
    { url: 'http://127.0.0.1:8000/media/4318/rep-1.jpg', category: 'Exterior' },
  ]);
}

// 5. Add multiple new photos
{
  const rec = createRecorder();
  const files = new Map([
    ['m1', fakeFile('m1.jpg', 'image/jpeg')],
    ['m2', fakeFile('m2.png', 'image/png', pngBytes)],
  ]);
  const res = await publish.submitMobileWizardListing(
    makeBaseForm([remote(1, undefined, 'Living Room', true), local('m1', 'Bedroom'), local('m2', 'Kitchen')]),
    { listingId: null, uploadedKeys: [], uploadedPhotoIds: [], uploadedMediaByKey: {} },
    { editListingId: 4318, fileByPhotoId: files, deps: rec.deps },
  );
  assert.equal(res.ok, true);
  assert.equal(rec.events.filter((e) => e.op === 'UPLOAD').length, 2);
  assert.equal(rec.events[3].body.photos.length, 3);
}

// 6, 7 & 8. First photo succeeds, second fails -> NO old photo deleted, error preserved, retry uploads ONLY second & preserves first!
{
  const rec = createRecorder();
  let failSecond = true;
  const baseUpload = rec.deps.uploadOwnerListingPhoto;
  rec.deps.uploadOwnerListingPhoto = async (id, file, name, category, clientUploadId) => {
    if (clientUploadId === 'p2' && failSecond) {
      rec.events.push({ op: 'UPLOAD_FAIL', clientUploadId });
      throw new Error('File extension does not match image type');
    }
    return baseUpload(id, file, name, category, clientUploadId);
  };

  const progress = { listingId: null, uploadedKeys: [], uploadedPhotoIds: [], uploadedMediaByKey: {} };
  const files = new Map([
    ['p1', fakeFile('p1.jpg', 'image/jpeg')],
    ['p2', fakeFile('p2.jpg', 'image/jpeg')],
  ]);
  // Intentionally pass stale form (p1 has NO uploadedPhotoId/originalUrl on retry) to prove uploadedMediaByKey protects p1!
  const staleForm = makeBaseForm([remote(1, undefined, 'Living Room', true), local('p1', 'Bedroom'), local('p2', 'Kitchen')]);

  const attempt1 = await publish.submitMobileWizardListing(staleForm, progress, {
    editListingId: 4318,
    removedRemotePhotoIds: [9],
    fileByPhotoId: files,
    deps: rec.deps,
  });
  assert.equal(attempt1.ok, false);
  assert.equal(attempt1.stage, 'photos');
  assert.equal(attempt1.failed, 1);
  assert.equal(attempt1.error.message, 'File extension does not match image type');
  assert.equal(rec.events.filter((e) => e.op === 'DELETE').length, 0, 'Failed upload must NEVER delete existing photo');
  assert.equal(rec.events.filter((e) => e.op === 'PATCH' && e.body.photos).length, 0, 'Failed upload must NEVER send destructive reconciliation PATCH');
  assert.ok(progress.uploadedMediaByKey.p1?.url, 'Successful p1 upload must be cached in progress');

  // Retry pass: p2 now succeeds; p1 must NOT be re-uploaded AND must stay in final endState!
  failSecond = false;
  rec.events.length = 0;
  const attempt2 = await publish.submitMobileWizardListing(staleForm, progress, {
    editListingId: 4318,
    removedRemotePhotoIds: [9],
    fileByPhotoId: files,
    deps: rec.deps,
  });
  assert.equal(attempt2.ok, true);
  const uploadsOnRetry = rec.events.filter((e) => e.op === 'UPLOAD');
  assert.equal(uploadsOnRetry.length, 1, 'Retry must upload ONLY failed p2, never duplicate p1');
  assert.equal(uploadsOnRetry[0].clientUploadId, 'p2');
  const finalPatch = rec.events.find((e) => e.op === 'PATCH' && Array.isArray(e.body.photos));
  assert.ok(finalPatch, 'Final reconciliation PATCH must run after retry succeeds');
  assert.equal(finalPatch.body.photos.length, 3, 'Final PATCH must preserve remote(1) + p1 + p2');
  assert.deepEqual(
    finalPatch.body.photos.map((p) => p.url),
    [
      'http://127.0.0.1:8000/media/4318/r1.jpg',
      'http://127.0.0.1:8000/media/4318/p1.jpg',
      'http://127.0.0.1:8000/media/4318/p2.jpg',
    ],
  );
}

// 9. Image validation alignment (MIME, extension, .jfif/.heic, image/jpg normalization, magic bytes)
{
  assert.equal(core.validatePhotoFile(fakeFile('ok.jpg', 'image/jpeg')), null);
  assert.equal(core.validatePhotoFile(fakeFile('ok.jpg', 'image/jpg')), null, 'image/jpg normalizes safely');
  assert.equal(core.validatePhotoFile(fakeFile('ok.png', 'image/png', pngBytes)), null);
  assert.ok(/\.jfif/i.test(core.validatePhotoFile(fakeFile('bad.jfif', 'image/jpeg')) || ''), '.jfif must be rejected clearly');
  assert.ok(/\.heic/i.test(core.validatePhotoFile(fakeFile('bad.heic', 'image/heic')) || ''), '.heic must be rejected clearly');
  assert.ok(/does not match/i.test(core.validatePhotoFile(fakeFile('mismatch.png', 'image/jpeg')) || ''), 'MIME/ext mismatch must be rejected');
  assert.equal(compression.normalizePhotoMime({ name: 'ok.jpg', type: 'image/jpg' }), 'image/jpeg');
  assert.equal(compression.normalizePhotoMime({ name: 'bad.jfif', type: 'image/jpeg' }), null);
  assert.equal(compression.normalizePhotoMime({ name: 'bad.heic', type: 'image/heic' }), null);
  assert.equal(compression.normalizePhotoMime({ name: 'mismatch.png', type: 'image/jpeg' }), null);

  assert.equal(await core.validatePhotoFileSignature(fakeFile('real.jpg', 'image/jpeg', jpegBytes)), null);
  assert.equal(await core.validatePhotoFileSignature(fakeFile('real.png', 'image/png', pngBytes)), null);
  assert.ok(
    /not a valid/i.test((await core.validatePhotoFileSignature(fakeFile('fake.jpg', 'image/jpeg', new Uint8Array([1, 2, 3, 4])))) || ''),
    'Fake signature must be rejected',
  );
  assert.ok(
    /does not match/i.test((await core.validatePhotoFileSignature(fakeFile('wrong.png', 'image/png', jpegBytes))) || ''),
    'JPEG bytes disguised as PNG must be rejected',
  );
}

// 10. 1 MB boundary + 20-photo replacement scenarios
{
  const exactly1MB = new Uint8Array(1024 * 1024);
  exactly1MB.set(jpegBytes, 0);
  const over1MB = new Uint8Array(1024 * 1024 + 1);
  over1MB.set(jpegBytes, 0);

  assert.equal(core.validatePhotoFile(fakeFile('exact.jpg', 'image/jpeg', exactly1MB)), null, 'Exactly 1 MB must be accepted');
  assert.ok(/1 MB or smaller/i.test(core.validatePhotoFile(fakeFile('big.jpg', 'image/jpeg', over1MB)) || ''), '1 MB + 1 byte must be rejected');

  // 20 existing photos + remove 1 + add 1 replacement -> passes replaceMediaId, succeeds at exactly 20 photos
  const nineteen = Array.from({ length: 19 }, (_, idx) => remote(idx + 1, undefined, 'Living Room', idx === 0));
  const rec = createRecorder();
  let capturedReplaceId = null;
  const origUp = rec.deps.uploadOwnerListingPhoto;
  rec.deps.uploadOwnerListingPhoto = async (id, file, name, category, clientUploadId, replaceMediaId) => {
    capturedReplaceId = replaceMediaId ?? null;
    return origUp(id, file, name, category, clientUploadId, replaceMediaId);
  };
  const files = new Map([['rep20', fakeFile('rep20.jpg', 'image/jpeg', exactly1MB)]]);
  const res20 = await publish.submitMobileWizardListing(
    makeBaseForm([...nineteen, local('rep20', 'Exterior', false)]),
    { listingId: null, uploadedKeys: [], uploadedPhotoIds: [], uploadedMediaByKey: {}, replacedRemoteIds: [] },
    { editListingId: 4318, removedRemotePhotoIds: [20], fileByPhotoId: files, deps: rec.deps },
  );
  assert.equal(res20.ok, true);
  assert.equal(capturedReplaceId, 20, 'At 20/20 cap, replacement upload must pass replace_media_id=20');
  const finalPatch20 = rec.events.find((e) => e.op === 'PATCH' && Array.isArray(e.body.photos));
  assert.equal(finalPatch20.body.photos.length, 20, 'Final gallery after replacement must be exactly 20');

  // Failed replacement upload leaves original 20 intact and allows clean retry without duplicate
  let failRep = true;
  const recFail = createRecorder();
  const seenReplaceIds = [];
  const baseFailUp = recFail.deps.uploadOwnerListingPhoto;
  recFail.deps.uploadOwnerListingPhoto = async (id, file, name, category, clientUploadId, replaceMediaId) => {
    seenReplaceIds.push(replaceMediaId ?? null);
    if (failRep) throw new Error('Network error');
    return baseFailUp(id, file, name, category, clientUploadId, replaceMediaId);
  };
  const repProgress = { listingId: null, uploadedKeys: [], uploadedPhotoIds: [], uploadedMediaByKey: {}, replacedRemoteIds: [] };
  const repForm = makeBaseForm([...nineteen, local('rep20b', 'Kitchen', false)]);
  const failAttempt = await publish.submitMobileWizardListing(repForm, repProgress, {
    editListingId: 4318,
    removedRemotePhotoIds: [20],
    fileByPhotoId: new Map([['rep20b', fakeFile('rep20b.jpg', 'image/jpeg', jpegBytes)]]),
    deps: recFail.deps,
  });
  assert.equal(failAttempt.ok, false);
  assert.equal(recFail.events.filter((e) => e.op === 'DELETE').length, 0);
  assert.deepEqual(repProgress.replacedRemoteIds, [], 'Failed replacement must not mark media 20 as replaced');

  failRep = false;
  const retryAttempt = await publish.submitMobileWizardListing(repForm, repProgress, {
    editListingId: 4318,
    removedRemotePhotoIds: [20],
    fileByPhotoId: new Map([['rep20b', fakeFile('rep20b.jpg', 'image/jpeg', jpegBytes)]]),
    deps: recFail.deps,
  });
  assert.equal(retryAttempt.ok, true);
  assert.deepEqual(seenReplaceIds, [20, 20], 'Retry sends same replace_media_id=20');
  assert.deepEqual(repProgress.replacedRemoteIds, [20]);

  // Oversized file passed directly to submitMobileWizardListing (e.g. retry) must be rejected before upload
  const recBig = createRecorder();
  const bigRes = await publish.submitMobileWizardListing(
    makeBaseForm([remote(1, undefined, 'Living Room', true), local('too-big', 'Bedroom')]),
    { listingId: null, uploadedKeys: [], uploadedPhotoIds: [], uploadedMediaByKey: {}, replacedRemoteIds: [] },
    { editListingId: 4318, fileByPhotoId: new Map([['too-big', fakeFile('too-big.jpg', 'image/jpeg', over1MB)]]), deps: recBig.deps },
  );
  assert.equal(bigRes.ok, false);
  assert.equal(bigRes.stage, 'photos');
  assert.equal(recBig.events.filter((e) => e.op === 'UPLOAD').length, 0, 'Oversized photo must never hit upload API');
  assert.match(bigRes.error.message, /1 MB or smaller/i);
}

// 11. PostPropertyWizard surfaces real safe backend error & clears removedRemotePhotoIds
{
  const wiz = read('components/owner/PostPropertyWizard.tsx');
  assert.ok(wiz.includes('validatePhotoFileSignature(compressed.file)'));
  assert.ok(wiz.includes('const detail = errorMessage(result.error, \'\')'));
  assert.ok(wiz.includes('setRemovedRemotePhotoIds([])'));
  assert.ok(wiz.includes('uploadedMediaByKey: {}'));
  assert.ok(wiz.includes('replacedRemoteIds: []'));
}

console.log('owner-edit-photos.test.mjs: all assertions passed');
