/**
 * Owner endpoints (/owner/*), shapes verified against Restamp-backend
 * app/schemas.py (OwnerListingOut, OwnerLeadOut, OwnerLeadUpdate, VisitOut,
 * VisitUpdate, OwnerVisitCreate) and app/routers/owner.py.
 *
 * - Every call runs through withRole('OWNER'): the backend's current role
 *   becomes OWNER via POST /users/me/role (the backend allows any account to
 *   enter owner mode, like the mobile app), and the backend still checks the
 *   role and listing ownership on every request. Ownership is never sent
 *   from the browser: the backend takes the owner from the token and filters
 *   on property_listings.user_id AND physical_properties.user_id.
 * - Deliberately NOT exposed: POST /owner/listings/{id}/verify and /reject.
 *   An owner must never approve (or reject) their own listing from this site.
 */
import { apiDelete, apiGet, apiPatch, apiPost, apiRequest, Page } from './client';
import { withRole } from './auth';

export type OwnerPhotoOut = {
  id: number;
  url: string;
  category: string | null;
  order_index: number;
  is_cover: boolean;
  moderation_status?: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  moderation_reason?: string | null;
};

export type OwnerRentTermsOut = {
  security_deposit_paise: number | null;
  maintenance_paise: number | null;
  maintenance_period: string | null;
  is_negotiable: boolean | null;
  available_from: string | null;
  tenant_preference: string | null;
  lock_in_months: number | null;
  agreement_months: number | null;
};

export type OwnerListingOut = {
  listing_id: number;
  posted_as?: 'OWNER' | 'MEDIATOR' | string | null;
  title: string;
  transaction_type: string;
  property_type: string;
  property_subtype?: string | null;
  price_paise: number;
  price_period: string;
  price_display: string;
  construction_status: string | null;
  verification_status: string; // PENDING | VERIFIED | REJECTED
  listing_status: string; // AVAILABLE | CLOSED | SOLD | RENTED | LEASED | EXPIRED
  rejection_reason?: string | null;
  removed?: boolean;
  description: string | null;
  locality: string;
  city: string;
  district?: string | null;
  state?: string | null;
  state_code?: string | null;
  pincode: string;
  address_line: string | null;
  sub_locality?: string | null;
  society_name?: string | null;
  house_no?: string | null;
  landmark?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  google_place_id?: string | null;
  formatted_address?: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  balconies?: number | null;
  built_up_area?: number | null;
  super_built_up_area?: number | null;
  area_value: number | null;
  area_unit: string | null;
  total_floors?: number | null;
  floor_on?: string | null;
  is_duplex?: boolean | null;
  property_age_band?: string | null;
  furnishing?: string | null;
  covered_parking?: number | null;
  open_parking?: number | null;
  open_sides?: string | null;
  overlooking?: string | null;
  power_backup?: string | null;
  facing?: string | null;
  ownership_type?: string | null;
  contact_phone?: string | null;
  contact_email?: string | null;
  has_rera?: boolean | null;
  rera_number?: string | null;
  photo_upload_pending?: boolean;
  photos_expected?: number | null;
  rent_terms?: OwnerRentTermsOut | null;
  amenities?: string[];
  property_features?: string[];
  other_rooms?: string[];
  submitted_at?: string | null;
  cover_image_url: string | null;
  gallery?: string[];
  photos?: OwnerPhotoOut[];
  enquiry_count?: number;
  visit_count?: number;
  call_count?: number;
};

export type PhotoUploadOut = {
  id: number;
  url: string;
  category: string | null;
  mime_type?: string | null;
  byte_size?: number | null;
  order_index: number;
  is_cover: boolean;
  client_upload_id?: string | null;
  replayed?: boolean;
};

export type OwnerLeadOut = {
  id: number;
  property_listing_id: number;
  buyer_user_id: number;
  buyer_display_name: string | null;
  source_role: 'BUYER' | 'BROKER';
  listing_removed: boolean;
  message: string | null;
  status: 'NEW' | 'CONTACTED' | 'CLOSED' | string;
  closing_reason: string | null;
  created_at: string | null;
  message_count: number;
  last_message: string | null;
  last_message_at: string | null;
  listing: {
    title: string;
    price_paise?: number;
    price_period?: string;
    property_type?: string | null;
    locality?: string | null;
    city?: string | null;
  };
};

export type OwnerVisitOut = {
  id: number;
  property_listing_id: number;
  buyer_user_id: number;
  owner_user_id: number;
  buyer_display_name: string | null;
  scheduled_at: string;
  status: 'REQUESTED' | 'PROPOSED' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED' | 'COMPLETED' | string;
  initiator: string;
  note: string | null;
  listing: { title: string; locality?: string | null; city?: string | null };
  created_at: string | null;
  updated_at?: string | null;
  rescheduled_at?: string | null;
  requester_role?: string | null;
  /** The viewer's allowed moves (VisitActionsOut): the ONLY source for visit buttons. */
  actions?: { can_confirm: boolean; can_reject: boolean; can_decline: boolean; can_cancel: boolean; can_complete: boolean };
};

/** GET /owner/leads/{id}: the lead plus the full buyer/owner message thread. */
export type LeadMessageOut = { id: number | null; body: string; sender: 'BUYER' | 'OWNER'; created_at: string | null };
export type OwnerLeadDetailOut = OwnerLeadOut & { messages: LeadMessageOut[] };
export type LeadNoteOut = { id: number; body: string; created_at: string | null };

const ALL = 100; // backend page_size cap

export const listOwnerListings = (page = 1, pageSize = ALL) =>
  withRole('OWNER', () => apiGet<Page<OwnerListingOut>>('/owner/listings', { page, page_size: pageSize }));

/**
 * Every listing the caller owns: follows the backend pages (page_size max 100)
 * until `total` is reached, so nothing is silently dropped after 100.
 */
export async function listAllOwnerListings(maxPages = 50): Promise<OwnerListingOut[]> {
  const out: OwnerListingOut[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const res = await listOwnerListings(page, ALL);
    out.push(...res.items);
    if (res.items.length === 0 || out.length >= res.total) break;
  }
  return out;
}

/**
 * Owner listing lifecycle (app/routers/owner.py). verify/reject are admin-only
 * (always 403 for owners) and are deliberately not exposed here.
 *   archive: AVAILABLE -> CLOSED (reversible)            no plan needed
 *   publish: CLOSED -> AVAILABLE (VERIFIED only)        402 POSTER_PLAN_REQUIRED without a paid plan
 *   status:  CLOSED (archive) | SOLD | RENTED | LEASED  sold/rented/leased are terminal
 */
export const archiveOwnerListing = (listingId: number) =>
  withRole('OWNER', () => apiPost<OwnerListingOut>(`/owner/listings/${listingId}/archive`, {}));

export const publishOwnerListing = (listingId: number) =>
  withRole('OWNER', () => apiPost<OwnerListingOut>(`/owner/listings/${listingId}/publish`, {}));

export const setOwnerListingStatus = (
  listingId: number,
  status: 'CLOSED' | 'SOLD' | 'RENTED' | 'LEASED',
  closedReason: string,
) =>
  withRole('OWNER', () =>
    apiPost<OwnerListingOut>(`/owner/listings/${listingId}/status`, { status, closed_reason: closedReason }),
  );

export const getOwnerListing = (listingId: number) =>
  withRole('OWNER', () => apiGet<OwnerListingOut>(`/owner/listings/${listingId}`));

export const createOwnerListing = (body: Record<string, unknown>) =>
  withRole('OWNER', () => apiPost<OwnerListingOut>('/owner/listings', body));

export const updateOwnerListing = (listingId: number, body: Record<string, unknown>) =>
  withRole('OWNER', () => apiPatch<OwnerListingOut>(`/owner/listings/${listingId}`, body));

export const submitOwnerListing = (listingId: number) =>
  withRole('OWNER', () => apiPost<OwnerListingOut>(`/owner/listings/${listingId}/submit`, {}));

export const completeOwnerListingPhotos = (listingId: number) =>
  withRole('OWNER', () => apiPost<OwnerListingOut>(`/owner/listings/${listingId}/photos/complete`, {}));

export const uploadOwnerListingPhoto = (
  listingId: number,
  file: File | Blob,
  filename: string,
  category?: string | null,
  clientUploadId?: string | null,
  replaceMediaId?: number | null,
) =>
  withRole('OWNER', () => {
    const fd = new FormData();
    fd.append('file', file, filename);
    if (category) fd.append('category', category);
    if (clientUploadId) fd.append('client_upload_id', clientUploadId);
    if (replaceMediaId && Number.isInteger(replaceMediaId) && replaceMediaId > 0) {
      fd.append('replace_media_id', String(replaceMediaId));
    }
    return apiPost<PhotoUploadOut>(`/owner/listings/${listingId}/photos`, fd);
  });

export const deleteOwnerListingPhoto = (listingId: number, mediaId: number) =>
  withRole('OWNER', () => apiDelete(`/owner/listings/${listingId}/photos/${mediaId}`));

/** Soft delete (sets deleted_at; the backend never hard-deletes listings). */
export const deleteOwnerListing = (listingId: number) =>
  withRole('OWNER', () => apiDelete(`/owner/listings/${listingId}`));

export const listOwnerLeads = (page = 1, pageSize = ALL, propertyListingId?: number | null) =>
  withRole('OWNER', () =>
    apiGet<Page<OwnerLeadOut>>(
      '/owner/leads',
      propertyListingId ? { page, page_size: pageSize, property_listing_id: propertyListingId } : { page, page_size: pageSize },
    ),
  );

/** Every lead (all backend pages, newest first), optionally for one owned listing. */
export async function listAllOwnerLeads(propertyListingId?: number | null, maxPages = 50): Promise<OwnerLeadOut[]> {
  const out: OwnerLeadOut[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const res = await listOwnerLeads(page, ALL, propertyListingId);
    out.push(...res.items);
    if (res.items.length === 0 || out.length >= res.total) break;
  }
  return out;
}

export const getOwnerLead = (leadId: number) =>
  withRole('OWNER', () => apiGet<OwnerLeadDetailOut>(`/owner/leads/${leadId}`));

/** Reply on an open lead (1-2000 chars). 422 closed lead / bad length, 429 thread limit. */
export const replyToOwnerLead = (leadId: number, message: string) =>
  withRole('OWNER', () => apiPost<LeadMessageOut>(`/owner/leads/${leadId}/messages`, { message }));

/**
 * The buyer's phone for one of the caller's leads (Call / WhatsApp). Audited and
 * rate limited by the backend; no credits involved for owners. 404 "Contact not
 * available" when the buyer has no phone. Never stored: callers keep it in memory.
 */
export const revealOwnerLeadContact = (leadId: number) =>
  withRole('OWNER', () => apiPost<{ phone: string }>(`/owner/leads/${leadId}/contact`, {}));

/** Private owner notes: never part of the buyer-visible thread. Append-only; allowed on closed leads. */
export const listOwnerLeadNotes = (leadId: number) =>
  withRole('OWNER', () => apiGet<{ items: LeadNoteOut[]; total: number }>(`/owner/leads/${leadId}/notes`));
export const addOwnerLeadNote = (leadId: number, body: string) =>
  withRole('OWNER', () => apiPost<LeadNoteOut>(`/owner/leads/${leadId}/notes`, { body }));

/** Only NEW / CONTACTED / CLOSED exist; CLOSED needs one of the backend's closing reasons. */
export const updateOwnerLead = (
  leadId: number,
  status: 'NEW' | 'CONTACTED' | 'CLOSED',
  closingReason?: 'Rented' | 'Sold' | 'Leased' | 'Not Converted',
) =>
  withRole('OWNER', () =>
    apiPatch<OwnerLeadOut>(`/owner/leads/${leadId}`, closingReason ? { status, closing_reason: closingReason } : { status }),
  );

export const listOwnerVisits = (page = 1, pageSize = ALL, propertyListingId?: number | null) =>
  withRole('OWNER', () =>
    apiGet<Page<OwnerVisitOut>>(
      '/owner/visits',
      propertyListingId ? { page, page_size: pageSize, property_listing_id: propertyListingId } : { page, page_size: pageSize },
    ),
  );

/** Every visit (all backend pages), optionally for one owned listing. */
export async function listAllOwnerVisits(propertyListingId?: number | null, maxPages = 50): Promise<OwnerVisitOut[]> {
  const out: OwnerVisitOut[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const res = await listOwnerVisits(page, ALL, propertyListingId);
    out.push(...res.items);
    if (res.items.length === 0 || out.length >= res.total) break;
  }
  return out;
}

/** Owner proposes a time to a buyer who enquired on one of the owner's listings. */
export const proposeOwnerVisit = (listingId: number, buyerUserId: number, scheduledAt: string, note?: string) =>
  withRole('OWNER', () =>
    apiPost<OwnerVisitOut>('/owner/visits', {
      property_listing_id: listingId,
      buyer_user_id: buyerUserId,
      scheduled_at: scheduledAt,
      note: note?.trim() || null,
    }),
  );

export const updateOwnerVisit = (visitId: number, status: 'CONFIRMED' | 'REJECTED' | 'DECLINED' | 'CANCELLED' | 'COMPLETED') =>
  withRole('OWNER', () => apiPatch<OwnerVisitOut>(`/owner/visits/${visitId}`, { status }));

/* No reschedule call: PATCH /owner/visits/{id} refuses any time or note edit (422). */

// --- listing drafts ---------------------------------------------------------
// POST /owner/drafts, GET /owner/drafts, GET/PUT/DELETE /owner/drafts/{id}
// (committed DraftCreate / DraftUpdate / DraftOut). form_data is stored as a
// JSON snapshot and PUT REPLACES it entirely (no merge). Owner-scoped by the
// token: another owner's draft id answers 404.

export type DraftOut = {
  id: number;
  transaction_type: string;
  title: string | null;
  current_step: number;
  form_data: Record<string, unknown> | null;
  created_at: string | null;
  updated_at: string | null;
};

export type DraftIn = { transaction_type: string; title: string | null; current_step: number; form_data: Record<string, unknown> };

export const listOwnerDrafts = () => withRole('OWNER', () => apiGet<{ items: DraftOut[]; total: number }>('/owner/drafts'));
export const createOwnerDraft = (body: DraftIn) => withRole('OWNER', () => apiPost<DraftOut>('/owner/drafts', body));
export const updateOwnerDraft = (id: number, body: DraftIn) =>
  withRole('OWNER', () => apiRequest<DraftOut>(`/owner/drafts/${id}`, { method: 'PUT', body }));
export const getOwnerDraft = (id: number) => withRole('OWNER', () => apiGet<DraftOut>(`/owner/drafts/${id}`));
export const deleteOwnerDraft = (id: number) => withRole('OWNER', () => apiDelete(`/owner/drafts/${id}`));
