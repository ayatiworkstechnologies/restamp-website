import { createOwnerDraft, deleteOwnerDraft, getOwnerDraft, listOwnerDrafts, updateOwnerDraft, type DraftOut } from '@/lib/api/owner';
import { clearDraft, emptyListing, saveDraft, type ListingPhoto, type OwnerListing } from '@/lib/ownerListings';
import {
  collectFormSnapshot,
  createEmptyAddPropertyForm,
  formatPropertyTitle,
  normalizeDraftSnapshot,
  type MobileAddPropertyForm,
} from '@/lib/ownerAddPropertyCore';
import {
  deleteDraftPhotos,
  DraftPhotoStorageError,
  loadDraftPhotos,
  saveDraftPhotos,
  type DraftPhotoRecord,
} from '@/lib/draftPhotoStore';

/**
 * Add Property drafts on the backend (/owner/drafts), owner-scoped by the token.
 *
 * - Complete wizard state is sent on every save (`PUT` replaces `form_data`).
 * - Wizard uses 1-based steps 1..7 (`ADD_PROPERTY_STEPS`).
 * - Remote HTTP photo URLs + photo metadata (category, order, cover flag) are
 *   stored in the backend draft `form_data`.
 * - Local compressed photo Blobs are persisted in browser IndexedDB keyed by
 *   [draftId, photoId] so drafts survive navigation and browser refreshes
 *   without touching localStorage.
 */

const TX: Record<string, string> = {
  New: 'BUY',
  Sell: 'BUY',
  Resale: 'RESALE',
  Rent: 'RENT',
  Lease: 'LEASE',
};

const REVERSE_TX_TO_PURPOSE: Record<string, OwnerListing['purpose']> = {
  New: 'Sell',
  Sell: 'Sell',
  Resale: 'Resale',
  Rent: 'Rent',
  Lease: 'Lease',
};

type StoredPhotoMeta = {
  id: string;
  category: string;
  isCover?: boolean;
  uploadedPhotoId?: number | null;
  clientUploadId?: string;
  originalUrl?: string;
  previewUrl?: string;
  filename?: string;
  mimeType?: string;
  createdAt?: number;
};

export type ResumableMobileDraft = {
  draftId: number;
  form: MobileAddPropertyForm;
  step: number; // 1..7
  missingPhotos: number;
  restoredFiles: Map<string, File>;
  title: string | null;
  updatedAt: string | null;
};

export type ResumableDraft = {
  draftId: number;
  listing: OwnerListing;
  step: number;
  missingPhotos: number;
};

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const [head, body] = dataUrl.split(',');
    if (!body) return null;
    const mime = head.match(/data:([^;]+)/)?.[1] || 'image/jpeg';
    const bytes = atob(body);
    const arr = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i += 1) arr[i] = bytes.charCodeAt(i);
    return new Blob([arr], { type: mime });
  } catch {
    return null;
  }
}

function toSummaryListing(form: MobileAddPropertyForm, updatedAt?: string | null): OwnerListing {
  return {
    ...emptyListing(),
    status: 'Draft',
    updatedAt: updatedAt || new Date().toISOString(),
    postedAs: form.postedAs === 'MEDIATOR' ? 'MEDIATOR' : form.postedAs === 'OWNER' ? 'OWNER' : undefined,
    purpose: REVERSE_TX_TO_PURPOSE[form.lookingTo] || 'Rent',
    category: form.category,
    propertyType: form.propertyType,
    bhk: form.bhk,
    phone: form.contactPhone,
    email: form.contactEmail,
    city: form.location.city || form.location.district,
    district: form.location.district,
    locality: form.location.locality,
    pincode: form.location.pincode,
    subLocality: form.location.subLocality,
    society: form.location.societyName,
    houseNo: form.location.houseNo,
    landmark: form.location.landmark,
    propertyName: form.propertyName || undefined,
    bedrooms: form.bedrooms,
    bathrooms: form.bathrooms,
    balconies: form.balconies,
    carpetArea: form.carpetArea,
    builtUpArea: form.builtUpArea,
    superBuiltUpArea: form.superBuiltUpArea,
    totalFloors: form.totalFloors,
    floor: form.floorOn,
    duplex: form.duplex === 'Yes',
    availability: form.availabilityStatus,
    propertyAge: form.propertyAge,
    furnishing: form.furnishing,
    price: form.rent,
    securityDeposit: form.securityDeposit,
    maintenance: form.maintenance,
    maintenanceFrequency: form.maintenanceFreq,
    negotiable: form.negotiable === 'Yes',
    availableFrom: form.availableFrom,
    tenantPreference: form.tenantPref ? [form.tenantPref] : [],
    lockInPeriod: form.lockInPeriod,
    agreementDuration: form.agreementDuration,
    photos: form.photos.map(
      (p): ListingPhoto => ({
        id: p.id,
        src: p.previewUrl || p.originalUrl || '',
        category: (p.category as ListingPhoto['category']) || 'Living Room',
      }),
    ),
    coveredParking: form.coveredParking,
    openParking: form.openParking,
    description: form.description,
    ownership: form.ownershipType,
    features: form.propertyFeatures,
    amenities: form.amenities,
    facing: form.facing,
    overlooking: form.overlooking ? [form.overlooking] : [],
    openSides: form.openSides,
  };
}

async function hydrateMobileDraft(
  d: DraftOut,
  options?: { idb?: IDBFactory; createObjectUrl?: (blob: Blob) => string },
): Promise<ResumableMobileDraft> {
  const rawData = (d.form_data || {}) as Record<string, unknown> & { photos?: StoredPhotoMeta[] };
  const rawPhotos = Array.isArray(rawData.photos) ? rawData.photos : [];
  const makeUrl =
    options?.createObjectUrl ??
    ((blob: Blob) => (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : ''));

  let storedRecords: DraftPhotoRecord[] = [];
  try {
    storedRecords = await loadDraftPhotos(d.id, { idb: options?.idb });
  } catch {
    storedRecords = [];
  }
  const recordByPhotoId = new Map<string, DraftPhotoRecord>(
    storedRecords.map((rec) => [rec.photoId, rec]),
  );

  let missingPhotos = 0;
  const restoredPhotos: Record<string, unknown>[] = [];
  const restoredFiles = new Map<string, File>();

  for (const p of rawPhotos) {
    const remoteUrl =
      (typeof p.originalUrl === 'string' && /^https?:\/\//i.test(p.originalUrl) ? p.originalUrl : '') ||
      (typeof p.previewUrl === 'string' && /^https?:\/\//i.test(p.previewUrl) ? p.previewUrl : '');

    if (remoteUrl) {
      restoredPhotos.push({ ...p, previewUrl: remoteUrl });
      continue;
    }

    const rec = recordByPhotoId.get(p.id);
    if (rec && rec.blob) {
      const objectUrl = makeUrl(rec.blob);
      const restoredFile =
        typeof File !== 'undefined'
          ? new File([rec.blob], rec.filename || `photo-${p.id}.jpg`, {
              type: rec.mimeType || rec.blob.type || 'image/jpeg',
            })
          : (rec.blob as unknown as File);
      restoredFiles.set(p.id, restoredFile);
      restoredPhotos.push({
        ...p,
        category: p.category || rec.category,
        isCover: typeof p.isCover === 'boolean' ? p.isCover : rec.isCover,
        previewUrl: objectUrl,
        filename: rec.filename,
        mimeType: rec.mimeType,
        createdAt: rec.createdAt,
      });
      continue;
    }

    missingPhotos += 1;
  }

  const normalized = normalizeDraftSnapshot({
    form: { ...rawData, photos: restoredPhotos },
    step: d.current_step || 1,
  });

  return {
    draftId: d.id,
    form: normalized ? normalized.form : createEmptyAddPropertyForm(),
    step: Math.min(7, Math.max(1, d.current_step || 1)),
    missingPhotos,
    restoredFiles,
    title: d.title,
    updatedAt: d.updated_at,
  };
}

export async function loadLatestMobileDraft(options?: {
  idb?: IDBFactory;
  createObjectUrl?: (blob: Blob) => string;
}): Promise<ResumableMobileDraft | null> {
  const res = await listOwnerDrafts();
  return res.items.length ? hydrateMobileDraft(res.items[0], options) : null;
}

/** One owned draft by id (GET /owner/drafts/{id}; 404 when missing or not the caller's). */
export async function loadMobileDraft(
  draftId: number,
  options?: { idb?: IDBFactory; createObjectUrl?: (blob: Blob) => string },
): Promise<ResumableMobileDraft> {
  return hydrateMobileDraft(await getOwnerDraft(draftId), options);
}

/** Every server draft (GET /owner/drafts, newest first), as My Properties cards. */
export async function listResumableDrafts(options?: {
  idb?: IDBFactory;
  createObjectUrl?: (blob: Blob) => string;
}): Promise<(ResumableDraft & { title: string | null; updatedAt: string | null })[]> {
  const res = await listOwnerDrafts();
  const hydrated = await Promise.all(res.items.map((d) => hydrateMobileDraft(d, options)));
  return hydrated.map((h) => ({
    draftId: h.draftId,
    listing: toSummaryListing(h.form, h.updatedAt),
    step: h.step,
    missingPhotos: h.missingPhotos,
    title: h.title,
    updatedAt: h.updatedAt,
  }));
}

export async function saveMobileWizardDraft(
  form: MobileAddPropertyForm,
  step: number,
  draftId: number | null,
  options?: {
    fileByPhotoId?: Map<string, File>;
    idb?: IDBFactory;
  },
): Promise<{ draftId: number; photosKeptLocally: boolean; photoStorageError?: string }> {
  const safeStep = Math.min(7, Math.max(1, step));
  const snapshot = collectFormSnapshot(form);
  // Strip local data/blob URLs from backend form_data; keep metadata + remote URLs.
  const backendPhotos = form.photos.map((p) => ({
    id: p.id,
    category: p.category,
    isCover: p.isCover,
    uploadedPhotoId: p.uploadedPhotoId ?? null,
    clientUploadId: p.clientUploadId ?? p.id,
    originalUrl: p.originalUrl ?? (p.previewUrl.startsWith('http') ? p.previewUrl : undefined),
    previewUrl: p.previewUrl.startsWith('http') ? p.previewUrl : '',
    filename: p.filename,
    mimeType: p.mimeType,
    createdAt: p.createdAt,
  }));

  const body = {
    transaction_type: TX[form.lookingTo] || 'RENT',
    title: formatPropertyTitle(form) || null,
    current_step: safeStep,
    form_data: { ...snapshot, photos: backendPhotos },
  };
  const out = draftId ? await updateOwnerDraft(draftId, body) : await createOwnerDraft(body);

  const localRecords: Omit<DraftPhotoRecord, 'draftId'>[] = [];
  for (let idx = 0; idx < form.photos.length; idx += 1) {
    const p = form.photos[idx];
    if (p.previewUrl.startsWith('http') || (p.originalUrl && /^https?:\/\//i.test(p.originalUrl))) {
      continue;
    }
    const file = options?.fileByPhotoId?.get(p.id);
    const blob = file || (p.previewUrl.startsWith('data:') ? dataUrlToBlob(p.previewUrl) : null);
    if (!blob) continue;
    localRecords.push({
      photoId: p.id,
      blob,
      filename: file?.name || p.filename || `photo-${p.id}.jpg`,
      mimeType: file?.type || p.mimeType || blob.type || 'image/jpeg',
      category: p.category,
      orderIndex: idx,
      isCover: p.isCover,
      createdAt: p.createdAt ?? Date.now(),
    });
  }

  if (localRecords.length === 0) {
    await deleteDraftPhotos(out.id, { idb: options?.idb }).catch(() => {});
    return { draftId: out.id, photosKeptLocally: true };
  }

  try {
    await saveDraftPhotos(out.id, localRecords, { idb: options?.idb });
    return { draftId: out.id, photosKeptLocally: true };
  } catch (err) {
    const msg =
      err instanceof DraftPhotoStorageError || err instanceof Error
        ? err.message
        : 'Could not persist local draft photos in browser storage.';
    return { draftId: out.id, photosKeptLocally: false, photoStorageError: msg };
  }
}

/** Backwards-compatible summary draft loader used by Dashboard & My Properties. */
export async function loadLatestDraft(): Promise<ResumableDraft | null> {
  const d = await loadLatestMobileDraft();
  if (!d) return null;
  return {
    draftId: d.draftId,
    listing: toSummaryListing(d.form, d.updatedAt),
    step: d.step,
    missingPhotos: d.missingPhotos,
  };
}

/** Legacy helper kept for compatibility. */
export async function saveWizardDraft(
  listing: OwnerListing,
  step: number,
  draftId: number | null,
): Promise<{ draftId: number; photosKeptLocally: boolean }> {
  const body = {
    transaction_type: TX[listing.purpose] || 'BUY',
    title: [listing.bhk, listing.propertyType, listing.locality ? `in ${listing.locality}` : ''].filter(Boolean).join(' ').slice(0, 255) || null,
    current_step: Math.min(7, Math.max(1, step + 1)),
    form_data: { ...listing, photos: listing.photos.map(({ id, category }) => ({ id, category })) },
  };
  const out = draftId ? await updateOwnerDraft(draftId, body) : await createOwnerDraft(body);
  const photosKeptLocally = saveDraft(listing, step);
  return { draftId: out.id, photosKeptLocally };
}

export async function discardWizardDraft(
  draftId: number | null,
  options?: { idb?: IDBFactory },
): Promise<void> {
  if (draftId) {
    await deleteOwnerDraft(draftId);
    await deleteDraftPhotos(draftId, { idb: options?.idb }).catch(() => {});
  }
  clearDraft();
}

export async function discardLatestDraft(options?: { idb?: IDBFactory }): Promise<void> {
  const res = await listOwnerDrafts();
  if (res.items.length) {
    const id = res.items[0].id;
    await deleteOwnerDraft(id);
    await deleteDraftPhotos(id, { idb: options?.idb }).catch(() => {});
  }
  clearDraft();
}

export { publishBlockers as unpublishableFields } from '@/lib/ownerPublish';
