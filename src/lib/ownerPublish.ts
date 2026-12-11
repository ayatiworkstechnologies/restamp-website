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

export type PublishProgress = {
  listingId: number | null;
  uploadedKeys: string[];
  uploadedPhotoIds: string[];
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
}

export async function submitMobileWizardListing(
  form: MobileAddPropertyForm,
  progress: PublishProgress,
  options: SubmitWizardOptions,
): Promise<PublishResult> {
  const orderedPhotos = orderPhotosWithCoverFirst(form.photos);
  const editId = options.editListingId ?? null;
  const resolvedUrlsById = new Map<string, string>();
  for (const p of orderedPhotos) {
    if (p.uploadedPhotoId && (p.originalUrl || /^https?:\/\//i.test(p.previewUrl))) {
      resolvedUrlsById.set(p.id, p.originalUrl || p.previewUrl);
    }
  }

  let targetId = editId ?? progress.listingId;

  // Step 1: Create new listing or update existing listing
  if (editId !== null) {
    try {
      const updatePayload = buildUpdatePropertyPayload(form);
      // If all photos are already on the server, send end-state photos/images in this PATCH
      // so reordering, cover changes, deletions, and category edits apply atomically.
      const hasPendingNewPhotos = orderedPhotos.some((p) => !p.uploadedPhotoId);
      if (!hasPendingNewPhotos && orderedPhotos.length > 0) {
        const endState = orderedPhotos
          .filter((p) => resolvedUrlsById.has(p.id))
          .map((p) => ({ url: resolvedUrlsById.get(p.id) as string, category: p.category }));
        if (endState.length > 0) {
          updatePayload.photos = endState;
          updatePayload.images = endState.map((item) => item.url);
          updatePayload.photos_expected = endState.length;
        }
      }

      await updateOwnerListing(editId, updatePayload);
      targetId = editId;
      progress.listingId = editId;

      if (hasPendingNewPhotos) {
        for (const photoId of options.removedRemotePhotoIds || []) {
          await deleteOwnerListingPhoto(editId, photoId);
        }
      }
    } catch (error) {
      return { ok: false, stage: 'update', listingId: editId, failed: 0, error };
    }
  } else if (targetId === null) {
    try {
      const payload = buildAddPropertyPayload(form);
      if (orderedPhotos.length > 0) {
        payload.photos_expected = orderedPhotos.length;
      }
      const created = await createOwnerListing(payload);
      targetId = created.listing_id;
      progress.listingId = created.listing_id;
    } catch (error) {
      return { ok: false, stage: 'create', listingId: null, failed: 0, error };
    }
  } else if (progress.listingId !== null && orderedPhotos.length > 0) {
    // Retry pass after partial photo failure (in case failed photos were removed before retrying)
    try {
      await updateOwnerListing(targetId, { photos_expected: orderedPhotos.length });
    } catch {
      // Non-fatal if listing already exists with matching photos_expected
    }
  }

  // Step 2: Sequentially upload pending local photos in cover-first order
  const pendingLocal = orderedPhotos.filter((p) => !p.uploadedPhotoId);
  let uploadedCount = 0;
  let failed = 0;
  let lastError: unknown = null;
  let uploadedAnyThisPass = false;

  for (const photo of pendingLocal) {
    const key = uploadKeyFor(photo);
    if (progress.uploadedKeys.includes(key) || progress.uploadedPhotoIds.includes(photo.id)) {
      uploadedCount += 1;
      options.onPhotoProgress?.(uploadedCount, pendingLocal.length);
      continue;
    }

    try {
      const file = options.fileByPhotoId.get(photo.id);
      const blobOrFile: File | Blob = file || (await photoUrlToBlob(photo.previewUrl));
      const filename = file?.name || `property-${photo.id}.jpg`;
      const clientUploadId = photo.clientUploadId || createClientUploadId();
      const uploaded = await uploadOwnerListingPhoto(
        targetId,
        blobOrFile,
        filename,
        photo.category,
        clientUploadId,
      );

      progress.uploadedKeys.push(key);
      progress.uploadedPhotoIds.push(photo.id);
      if (uploaded.url) {
        resolvedUrlsById.set(photo.id, uploaded.url);
      }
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

  // Step 2b: In Edit mode when new local photos were uploaded, reconcile cover-first
  // gallery ordering and categories so newly uploaded cover photos become order_index 0.
  if (editId !== null && uploadedAnyThisPass && orderedPhotos.length > 0) {
    const endState = orderedPhotos
      .filter((p) => resolvedUrlsById.has(p.id))
      .map((p) => ({ url: resolvedUrlsById.get(p.id) as string, category: p.category }));
    if (endState.length > 0) {
      try {
        await updateOwnerListing(targetId, {
          photos: endState,
          images: endState.map((item) => item.url),
          photos_expected: endState.length,
        });
      } catch (error) {
        return { ok: false, stage: 'update', listingId: targetId, failed: 0, error };
      }
    }
  }

  // Step 3: Confirm photo upload completeness when creating new or resolving pending photos
  let finalVerificationStatus: string | undefined;
  if (editId === null || uploadedAnyThisPass || options.wasPhotoUploadPending) {
    try {
      const completed = await completeOwnerListingPhotos(targetId);
      finalVerificationStatus = completed.verification_status;
    } catch (error) {
      return { ok: false, stage: 'complete', listingId: targetId, failed: 0, error };
    }
  }

  // Step 4: Resubmit REJECTED listing -> PENDING if editing a rejected listing
  if (options.isResubmit && targetId !== null) {
    try {
      const resubmitted = await submitOwnerListing(targetId);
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
