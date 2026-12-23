import {
  completeOwnerListingPhotos,
  createOwnerListing,
  deleteOwnerListingPhoto,
  submitOwnerListing,
  updateOwnerListing,
  uploadOwnerListingPhoto,
  type PhotoUploadOut,
} from '@/lib/api/owner';
import {
  MAX_PHOTOS,
  MAX_PHOTO_BYTES,
  buildAddPropertyPayload,
  buildUpdatePropertyPayload,
  createClientUploadId,
  orderPhotosWithCoverFirst,
  uploadKeyFor,
  type MobileAddPropertyForm,
} from '@/lib/ownerAddPropertyCore';

/**
 * Publish, update, photo-upload, gallery reconciliation, completion, and resubmit flow
 * matching Restamp-latest mobile app (`OwnerAddPropertyScreen.js` + `owner.js`).
 */

export type PersistedUploadedPhoto = {
  id: number;
  url: string;
};

export type PublishProgress = {
  listingId: number | null;
  uploadedKeys: string[];
  uploadedPhotoIds: string[];
  uploadedMediaByKey?: Record<string, PersistedUploadedPhoto>;
  replacedRemoteIds?: number[];
};

export type PublishResult =
  | { ok: true; listingId: number; verificationStatus?: string }
  | {
      ok: false;
      stage: 'create' | 'update' | 'photos' | 'complete' | 'submit';
      listingId: number | null;
      failed: number;
      error: unknown;
    };

export interface OwnerPublishDeps {
  createOwnerListing: typeof createOwnerListing;
  updateOwnerListing: typeof updateOwnerListing;
  uploadOwnerListingPhoto: typeof uploadOwnerListingPhoto;
  deleteOwnerListingPhoto: typeof deleteOwnerListingPhoto;
  completeOwnerListingPhotos: typeof completeOwnerListingPhotos;
  submitOwnerListing: typeof submitOwnerListing;
}

const DEFAULT_DEPS: OwnerPublishDeps = {
  createOwnerListing,
  updateOwnerListing,
  uploadOwnerListingPhoto,
  deleteOwnerListingPhoto,
  completeOwnerListingPhotos,
  submitOwnerListing,
};

export async function photoUrlToBlob(previewUrl: string): Promise<Blob> {
  if (previewUrl.startsWith('data:')) {
    const [head, body] = previewUrl.split(',');
    const mime = head.match(/data:([^;]+)/)?.[1] || 'image/jpeg';
    const bytes = atob(body || '');
    const arr = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i += 1) arr[i] = bytes.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }
  const res = await fetch(previewUrl);
  if (!res.ok) {
    throw new Error('Could not read selected image file');
  }
  return res.blob();
}

export interface SubmitWizardOptions {
  editListingId?: number | null;
  isResubmit?: boolean;
  wasPhotoUploadPending?: boolean;
  removedRemotePhotoIds?: number[];
  fileByPhotoId: Map<string, File>;
  onPhotoProgress?: (uploadedCount: number, totalCount: number) => void;
  onPhotoUploaded?: (localPhotoId: string, uploaded: PhotoUploadOut) => void;
  /** Optional dependency overrides for focused unit/regression tests. */
  deps?: Partial<OwnerPublishDeps>;
}

function getUploadedMediaMap(progress: PublishProgress): Record<string, PersistedUploadedPhoto> {
  if (!progress.uploadedMediaByKey) {
    progress.uploadedMediaByKey = {};
  }
  return progress.uploadedMediaByKey;
}

export async function submitMobileWizardListing(
  form: MobileAddPropertyForm,
  progress: PublishProgress,
  options: SubmitWizardOptions,
): Promise<PublishResult> {
  const deps: OwnerPublishDeps = { ...DEFAULT_DEPS, ...(options.deps || {}) };
  const orderedPhotos = orderPhotosWithCoverFirst(form.photos);
  const editId = options.editListingId ?? null;
  const mediaByKey = getUploadedMediaMap(progress);
  const resolvedUrlsById = new Map<string, string>();
  const resolvedMediaIds = new Set<number>();

  for (const p of orderedPhotos) {
    const key = uploadKeyFor(p);
    const cached = mediaByKey[key] || mediaByKey[p.id];
    if (p.uploadedPhotoId && (p.originalUrl || /^https?:\/\//i.test(p.previewUrl))) {
      resolvedUrlsById.set(p.id, p.originalUrl || p.previewUrl);
      resolvedMediaIds.add(p.uploadedPhotoId);
    } else if (cached?.url) {
      resolvedUrlsById.set(p.id, cached.url);
      if (cached.id) resolvedMediaIds.add(cached.id);
    }
  }

  const pendingLocal = orderedPhotos.filter((p) => {
    if (p.uploadedPhotoId) return false;
    const key = uploadKeyFor(p);
    const cached = mediaByKey[key] || mediaByKey[p.id];
    return !cached?.url;
  });
  const hasNewLocalToUpload = pendingLocal.length > 0;
  const hasPreviouslyUploadedLocal = orderedPhotos.some((p) => {
    if (p.uploadedPhotoId) return true;
    const key = uploadKeyFor(p);
    return Boolean(mediaByKey[key]?.url || mediaByKey[p.id]?.url);
  });
  const hasRemovedRemotePhotos = (options.removedRemotePhotoIds || []).length > 0;

  let targetId = editId ?? progress.listingId;

  // Step 1: Create new listing or update existing listing fields.
  // CRITICAL (data-loss protection): in Edit mode when new local photos still need
  // uploading, NEVER send a shrinking `photos`/`images` end-state and NEVER call
  // DELETE /photos/{id} before the new uploads have succeeded.
  if (editId !== null) {
    try {
      const updatePayload = buildUpdatePropertyPayload(form);
      if (!hasNewLocalToUpload && orderedPhotos.length > 0) {
        const endState = orderedPhotos
          .filter((p) => resolvedUrlsById.has(p.id))
          .map((p) => ({ url: resolvedUrlsById.get(p.id) as string, category: p.category }));
        if (endState.length > 0) {
          updatePayload.photos = endState;
          updatePayload.images = endState.map((item) => item.url);
          updatePayload.photos_expected = endState.length;
        }
      }

      await deps.updateOwnerListing(editId, updatePayload);
      targetId = editId;
      progress.listingId = editId;
    } catch (error) {
      return { ok: false, stage: 'update', listingId: editId, failed: 0, error };
    }
  } else if (targetId === null) {
    try {
      const payload = buildAddPropertyPayload(form);
      if (orderedPhotos.length > 0) {
        payload.photos_expected = orderedPhotos.length;
      }
      const created = await deps.createOwnerListing(payload);
      targetId = created.listing_id;
      progress.listingId = created.listing_id;
    } catch (error) {
      return { ok: false, stage: 'create', listingId: null, failed: 0, error };
    }
  } else if (progress.listingId !== null && orderedPhotos.length > 0) {
    // Retry pass after partial photo failure (in case failed photos were removed before retrying)
    try {
      await deps.updateOwnerListing(targetId, { photos_expected: orderedPhotos.length });
    } catch {
      // Non-fatal if listing already exists with matching photos_expected
    }
  }

  // Step 2: Sequentially upload pending local photos in cover-first order.
  // Existing remote photos remain untouched until every upload succeeds.
  // When the listing is already at the 20-photo cap and the owner removed an
  // existing photo to replace it, pass `replace_media_id` so the backend swaps
  // the pair atomically inside one DB transaction ONLY after validation & storage succeed.
  if (!progress.replacedRemoteIds) progress.replacedRemoteIds = [];
  const replacedSet = new Set<number>(progress.replacedRemoteIds);
  const availableReplaceIds = (options.removedRemotePhotoIds || []).filter(
    (id) => Number.isInteger(id) && id > 0 && !replacedSet.has(id),
  );
  // Count of photos currently persisted on the server before this pass:
  // surviving remotes + already-uploaded locals + not-yet-replaced removed remotes.
  const survivingRemoteCount = orderedPhotos.filter((p) => Boolean(p.uploadedPhotoId)).length;
  const alreadyUploadedLocalCount = orderedPhotos.filter((p) => {
    if (p.uploadedPhotoId) return false;
    const key = uploadKeyFor(p);
    return Boolean(mediaByKey[key]?.url || mediaByKey[p.id]?.url);
  }).length;
  let serverPhotoCount = survivingRemoteCount + alreadyUploadedLocalCount + availableReplaceIds.length;

  let uploadedCount = 0;
  let failed = 0;
  let lastError: unknown = null;
  let uploadedAnyThisPass = false;

  for (const photo of pendingLocal) {
    const key = uploadKeyFor(photo);
    const cached = mediaByKey[key] || mediaByKey[photo.id];
    if (cached?.url) {
      resolvedUrlsById.set(photo.id, cached.url);
      if (cached.id) resolvedMediaIds.add(cached.id);
      uploadedCount += 1;
      options.onPhotoProgress?.(uploadedCount, pendingLocal.length);
      continue;
    }
    if (progress.uploadedKeys.includes(key) || progress.uploadedPhotoIds.includes(photo.id)) {
      if (resolvedUrlsById.has(photo.id)) {
        uploadedCount += 1;
        options.onPhotoProgress?.(uploadedCount, pendingLocal.length);
        continue;
      }
    }

    try {
      const file = options.fileByPhotoId.get(photo.id);
      const blobOrFile: File | Blob = file || (await photoUrlToBlob(photo.previewUrl));
      if (blobOrFile.size > MAX_PHOTO_BYTES) {
        throw new Error('Each photo must be 1 MB or smaller.');
      }
      if (blobOrFile.size <= 0) {
        throw new Error('Selected photo file is empty.');
      }
      const filename = file?.name || `property-${photo.id}.jpg`;
      const clientUploadId = photo.clientUploadId || createClientUploadId();
      const replaceMediaId =
        editId !== null && serverPhotoCount >= MAX_PHOTOS && availableReplaceIds.length > 0
          ? availableReplaceIds[0]
          : null;
      const uploaded = await deps.uploadOwnerListingPhoto(
        targetId,
        blobOrFile,
        filename,
        photo.category,
        clientUploadId,
        replaceMediaId,
      );

      if (!uploaded?.url || !uploaded?.id) {
        throw new Error('Server did not return the uploaded photo details.');
      }

      if (replaceMediaId !== null) {
        availableReplaceIds.shift();
        replacedSet.add(replaceMediaId);
        progress.replacedRemoteIds.push(replaceMediaId);
      } else {
        serverPhotoCount += 1;
      }

      const persisted: PersistedUploadedPhoto = { id: uploaded.id, url: uploaded.url };
      mediaByKey[key] = persisted;
      mediaByKey[photo.id] = persisted;
      if (!progress.uploadedKeys.includes(key)) progress.uploadedKeys.push(key);
      if (!progress.uploadedPhotoIds.includes(photo.id)) progress.uploadedPhotoIds.push(photo.id);
      resolvedUrlsById.set(photo.id, uploaded.url);
      resolvedMediaIds.add(uploaded.id);
      options.onPhotoUploaded?.(photo.id, uploaded);
      uploadedAnyThisPass = true;
      uploadedCount += 1;
      options.onPhotoProgress?.(uploadedCount, pendingLocal.length);
    } catch (error) {
      failed += 1;
      lastError = error;
    }
  }

  if (failed > 0) {
    return {
      ok: false,
      stage: 'photos',
      listingId: targetId,
      failed,
      error: lastError,
    };
  }

  // Step 2b: In Edit mode, ONLY after all uploads succeeded, reconcile the complete
  // final photo collection (surviving existing + newly uploaded + previously uploaded
  // on earlier retry passes). This atomically removes dropped photos and orders cover first.
  const needsEditReconcile =
    editId !== null &&
    (uploadedAnyThisPass || hasNewLocalToUpload || hasRemovedRemotePhotos || hasPreviouslyUploadedLocal) &&
    orderedPhotos.length > 0;

  if (needsEditReconcile && (uploadedAnyThisPass || hasNewLocalToUpload || hasRemovedRemotePhotos)) {
    const endState = orderedPhotos
      .filter((p) => resolvedUrlsById.has(p.id))
      .map((p) => ({ url: resolvedUrlsById.get(p.id) as string, category: p.category }));
    if (endState.length !== orderedPhotos.length) {
      return {
        ok: false,
        stage: 'photos',
        listingId: targetId,
        failed: orderedPhotos.length - endState.length,
        error: new Error('One or more photos could not be verified after upload. Please retry.'),
      };
    }
    if (endState.length > 0) {
      try {
        await deps.updateOwnerListing(targetId, {
          photos: endState,
          images: endState.map((item) => item.url),
          photos_expected: endState.length,
        });
      } catch (error) {
        return { ok: false, stage: 'update', listingId: targetId, failed: 0, error };
      }
    }
  }

  // Step 3: Confirm photo upload completeness when creating new, uploading/reconciling, or resolving pending photos
  let finalVerificationStatus: string | undefined;
  if (
    editId === null ||
    uploadedAnyThisPass ||
    hasNewLocalToUpload ||
    options.wasPhotoUploadPending
  ) {
    try {
      const completed = await deps.completeOwnerListingPhotos(targetId);
      finalVerificationStatus = completed.verification_status;
    } catch (error) {
      return { ok: false, stage: 'complete', listingId: targetId, failed: 0, error };
    }
  }

  // Step 4: Resubmit REJECTED listing -> PENDING if editing a rejected listing
  if (options.isResubmit && targetId !== null) {
    try {
      const resubmitted = await deps.submitOwnerListing(targetId);
      finalVerificationStatus = resubmitted.verification_status;
    } catch (error) {
      return { ok: false, stage: 'submit', listingId: targetId, failed: 0, error };
    }
  }

  return {
    ok: true,
    listingId: targetId,
    verificationStatus: finalVerificationStatus,
  };
}

/** Kept for compatibility with ownerDrafts export. */
export function publishBlockers(): string[] {
  return [];
}
