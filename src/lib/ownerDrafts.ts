import { createOwnerDraft, deleteOwnerDraft, getOwnerDraft, listOwnerDrafts, updateOwnerDraft, type DraftOut } from '@/lib/api/owner';
import { clearDraft, emptyListing, getDraft, saveDraft, type ListingPhoto, type OwnerListing } from '@/lib/ownerListings';
import {
  collectFormSnapshot,
  createEmptyAddPropertyForm,
  formatPropertyTitle,
  normalizeDraftSnapshot,
  type MobileAddPropertyForm,
} from '@/lib/ownerAddPropertyCore';

/**
 * Add Property drafts on the backend (/owner/drafts), owner-scoped by the token.
 *
 * - Complete wizard state is sent on every save (`PUT` replaces `form_data`).
 * - Wizard uses 1-based steps 1..7 (`ADD_PROPERTY_STEPS`).
 * - Photos keep remote HTTP URLs in the backend draft and cache local image
 *   previews in browser localStorage under `restamp_owner_mobile_draft_photos`
 *   so resuming on the same device restores them without blowing backend payload limits.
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

const MOBILE_DRAFT_PHOTOS_KEY = 'restamp_owner_mobile_draft_photos';

type StoredPhotoMeta = {
  id: string;
  category: string;
  isCover?: boolean;
  uploadedPhotoId?: number | null;
  clientUploadId?: string;
  originalUrl?: string;
  previewUrl?: string;
};

function readLocalDraftPhotoMap(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(MOBILE_DRAFT_PHOTOS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeLocalDraftPhotoMap(form: MobileAddPropertyForm): boolean {
  if (typeof window === 'undefined') return false;
  const map: Record<string, string> = {};
  for (const p of form.photos) {
    if (p.previewUrl && !p.previewUrl.startsWith('http') && !p.previewUrl.startsWith('blob:')) {
      map[p.id] = p.previewUrl;
    }
  }
  try {
    if (Object.keys(map).length === 0) {
      localStorage.removeItem(MOBILE_DRAFT_PHOTOS_KEY);
    } else {
      localStorage.setItem(MOBILE_DRAFT_PHOTOS_KEY, JSON.stringify(map));
    }
    return true;
  } catch {
    return false;
  }
}

function clearLocalDraftPhotoMap(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(MOBILE_DRAFT_PHOTOS_KEY);
  } catch {}
}

export type ResumableMobileDraft = {
  draftId: number;
  form: MobileAddPropertyForm;
  step: number; // 1..7
  missingPhotos: number;
  title: string | null;
  updatedAt: string | null;
};

export type ResumableDraft = {
  draftId: number;
  listing: OwnerListing;
  step: number;
  missingPhotos: number;
};

function toSummaryListing(form: MobileAddPropertyForm, updatedAt?: string | null): OwnerListing {
  return {
    ...emptyListing(),
    status: 'Draft',
    updatedAt: updatedAt || new Date().toISOString(),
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

function hydrateMobileDraft(d: DraftOut): ResumableMobileDraft {
  const localMap = readLocalDraftPhotoMap();
  const legacyLocalPhotos = getDraft()?.listing.photos || [];
  const rawData = (d.form_data || {}) as Record<string, unknown> & { photos?: StoredPhotoMeta[] };
  const rawPhotos = Array.isArray(rawData.photos) ? rawData.photos : [];

  let missingPhotos = 0;
  const restoredPhotos: Record<string, unknown>[] = [];
  for (const p of rawPhotos) {
    const url =
      (typeof p.originalUrl === 'string' && /^https?:\/\//i.test(p.originalUrl) ? p.originalUrl : '') ||
      (typeof p.previewUrl === 'string' && p.previewUrl ? p.previewUrl : '') ||
      localMap[p.id] ||
      legacyLocalPhotos.find((lp) => lp.id === p.id)?.src ||
      '';
    if (url) {
      restoredPhotos.push({ ...p, previewUrl: url });
    } else {
      missingPhotos += 1;
    }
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
    title: d.title,
    updatedAt: d.updated_at,
  };
}

export async function loadLatestMobileDraft(): Promise<ResumableMobileDraft | null> {
  const res = await listOwnerDrafts();
  return res.items.length ? hydrateMobileDraft(res.items[0]) : null;
}

/** One owned draft by id (GET /owner/drafts/{id}; 404 when missing or not the caller's). */
export async function loadMobileDraft(draftId: number): Promise<ResumableMobileDraft> {
  return hydrateMobileDraft(await getOwnerDraft(draftId));
}

/** Every server draft (GET /owner/drafts, newest first), as My Properties cards. */
export async function listResumableDrafts(): Promise<(ResumableDraft & { title: string | null; updatedAt: string | null })[]> {
  const res = await listOwnerDrafts();
  return res.items.map((d) => {
    const h = hydrateMobileDraft(d);
    return {
      draftId: h.draftId,
      listing: toSummaryListing(h.form, h.updatedAt),
      step: h.step,
      missingPhotos: h.missingPhotos,
      title: h.title,
      updatedAt: h.updatedAt,
    };
  });
}

export async function saveMobileWizardDraft(
  form: MobileAddPropertyForm,
  step: number,
  draftId: number | null,
): Promise<{ draftId: number; photosKeptLocally: boolean }> {
  const safeStep = Math.min(7, Math.max(1, step));
  const snapshot = collectFormSnapshot(form);
  // Strip raw data URLs from backend form_data; keep metadata + remote URLs cleanly.
  const backendPhotos = form.photos.map((p) => ({
    id: p.id,
    category: p.category,
    isCover: p.isCover,
    uploadedPhotoId: p.uploadedPhotoId ?? null,
    clientUploadId: p.clientUploadId ?? p.id,
    originalUrl: p.originalUrl ?? (p.previewUrl.startsWith('http') ? p.previewUrl : undefined),
    previewUrl: p.previewUrl.startsWith('http') ? p.previewUrl : '',
  }));

  const body = {
    transaction_type: TX[form.lookingTo] || 'RENT',
    title: formatPropertyTitle(form) || null,
    current_step: safeStep,
    form_data: { ...snapshot, photos: backendPhotos },
  };
  const out = draftId ? await updateOwnerDraft(draftId, body) : await createOwnerDraft(body);
  const photosKeptLocally = writeLocalDraftPhotoMap(form);
  return { draftId: out.id, photosKeptLocally };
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

export async function discardWizardDraft(draftId: number | null): Promise<void> {
  if (draftId) await deleteOwnerDraft(draftId);
  clearLocalDraftPhotoMap();
  clearDraft();
}

export async function discardLatestDraft(): Promise<void> {
  const res = await listOwnerDrafts();
  if (res.items.length) await deleteOwnerDraft(res.items[0].id);
  clearLocalDraftPhotoMap();
  clearDraft();
}

export { publishBlockers as unpublishableFields } from '@/lib/ownerPublish';
