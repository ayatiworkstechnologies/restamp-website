/**
 * Buyer endpoints (/buyer/*), shapes verified against Restamp-backend
 * app/schemas.py (ListingCard, ListingDetail, ListingContactRevealOut,
 * EnquiryCreate/EnquiryOut) and app/routers/buyer.py.
 *
 * Browsing (search, detail, similar) is public and never sends the token.
 * Everything else needs a signed-in user whose current backend role is BUYER
 * (or BROKER), so it runs through withRole / inRole.
 */
import { apiDelete, apiGet, apiPatch, apiPost, apiRequest, isApiError, ApiError, Page } from './client';
import { inRole, withRole } from './auth';
import { getSession } from './session';

export const CREDITS_CHANGE_EVENT = 'restamp-credits-change';

export function emitCreditsChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CREDITS_CHANGE_EVENT));
}

/**
 * Endpoints marked require_buyer_or_agent on Restamp-backend accept both BUYER and BROKER.
 * Avoids flipping a BROKER (Dealer) account to BUYER unnecessarily, matching mobile buyerMode.
 */
/**
 * An Owner stays an Owner until they use Switch Role: Buyer-only actions never
 * flip the backend role silently. They fail with a 'denied' ApiError instead.
 */
function refuseOwnerAsBuyer(): void {
  if (getSession()?.role === 'OWNER') {
    throw new ApiError(
      'denied',
      403,
      'To contact the property owner, view their number, request a site visit or send an enquiry, please switch to Buyer mode.',
      'BUYER role required',
      'BUYER_MODE_REQUIRED',
    );
  }
}

async function withBuyerCapableRole<T>(request: () => Promise<T>): Promise<T> {
  refuseOwnerAsBuyer();
  try {
    return await request();
  } catch (e) {
    if (!isApiError(e, 'denied')) throw e;
    if (e.code === 'BUYER_MODE_REQUIRED') throw e;
  }
  return withRole('BUYER', request);
}

export type ListingCard = {
  listing_id: number;
  posted_as?: 'OWNER' | 'MEDIATOR' | string | null;
  title: string;
  price_paise: number;
  price_period: string;
  price_display: string;
  transaction_type: string;
  property_type: string;
  property_subtype?: string | null;
  property_type_label?: string | null;
  construction_status: string | null;
  description: string | null;
  area_value: number | null;
  area_unit: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  address_line: string | null;
  locality: string;
  sub_locality?: string | null;
  city: string;
  district?: string | null;
  state?: string | null;
  state_code?: string | null;
  pincode: string;
  location_label: string;
  cover_image_url: string | null;
  photo_count?: number;
  distance_km?: number | null;
  contact_accessible?: boolean | null;
  contact_access_reason?: string | null;
  own_listing?: boolean;
};

export type ListingDetail = ListingCard & {
  gallery: string[];
  verification_status: string;
  listing_status: string;
  owner_name?: string | null;
  furnishing?: string | null;
  facing?: string | null;
  floor_on?: string | null;
  total_floors?: number | null;
};

export type ListingSearch = {
  deal?: 'BUY' | 'RESALE' | 'RENT' | 'LEASE';
  property_type?:
    | 'APARTMENT'
    | 'VILLA'
    | 'HOUSE'
    | 'HOME_VILLA'
    | 'BUILDER_FLOOR'
    | 'STUDIO_APARTMENT'
    | 'COMMERCIAL'
    | 'PLOT'
    | 'LAND'
    | 'AGRICULTURAL_LAND';
  state?: string;
  district?: string;
  locality?: string;
  city?: string;
  pincode?: string;
  state_id?: number;
  district_id?: number;
  city_id?: number;
  locality_id?: number;
  bedrooms?: number;
  bedrooms_min?: number;
  min_price_paise?: number;
  max_price_paise?: number;
  construction_status?: 'READY_TO_MOVE' | 'UNDER_CONSTRUCTION' | 'NEW_LAUNCH';
  furnishing?: 'FURNISHED' | 'SEMI_FURNISHED' | 'UNFURNISHED';
  q?: string;
  sort?: 'relevance' | 'price_asc' | 'price_desc' | 'area_asc' | 'area_desc';
  near_lat?: number;
  near_lng?: number;
  radius_km?: number;
  expand_radius?: boolean;
};

export type SearchSuggestionItem = {
  kind: 'PROPERTY_TYPE' | 'BHK' | 'AMENITY' | 'LOCATION' | 'LISTING';
  label: string;
  subtitle?: string | null;
  query: string;
  property_type?: string | null;
  bedrooms?: number | null;
  state?: string | null;
  district?: string | null;
  city?: string | null;
  locality?: string | null;
  pincode?: string | null;
  listing_id?: number | null;
  price_display?: string | null;
  cover_image_url?: string | null;
};

export type BuyerEnquiry = {
  id: number;
  property_listing_id: number;
  message: string | null;
  status: string;
  created_at?: string | null;
};

// --- public browsing --------------------------------------------------------

function hasClientSession(): boolean {
  return typeof window !== 'undefined' && Boolean(getSession());
}

export function searchListings(filters: ListingSearch, page = 1, pageSize = 20, signal?: AbortSignal) {
  return apiRequest<Page<ListingCard>>('/buyer/listings', {
    query: { ...filters, page, page_size: pageSize },
    auth: hasClientSession(),
    signal,
  });
}

export function getSearchSuggestions(
  params: {
    q: string;
    deal?: ListingSearch['deal'];
    state?: string;
    district?: string;
    limit?: number;
  },
  signal?: AbortSignal,
) {
  return apiRequest<{ suggestions: SearchSuggestionItem[] }>('/buyer/search/suggestions', {
    query: params,
    auth: false,
    signal,
  });
}

export const getListing = (id: number) =>
  apiGet<ListingDetail>(`/buyer/listings/${id}`, undefined, hasClientSession());

export const getSimilarListings = (id: number, limit = 3) =>
  apiGet<ListingCard[]>(`/buyer/listings/${id}/similar`, { limit }, hasClientSession());

// --- signed-in buyer actions ------------------------------------------------

export type RevealedContact = {
  phone: string;
  ownerName: string | null;
  ownListing: boolean;
  postedAs?: 'OWNER' | 'MEDIATOR';
  freeUnlocksRemaining?: number | null;
  creditBalance?: number | null;
};

/** POST /buyer/listings/{id}/contact (audited; may 402 when the buyer plan quota is used up). */
export async function revealContact(listingId: number): Promise<RevealedContact> {
  const res = await withBuyerCapableRole(() =>
    apiPost<{
      phone: string;
      owner_name?: string | null;
      own_listing?: boolean;
      posted_as?: string | null;
      free_unlocks_remaining?: number | null;
      credit_balance?: number | null;
    }>(`/buyer/listings/${listingId}/contact`),
  );
  const ownerName = typeof res.owner_name === 'string' && res.owner_name.trim() ? res.owner_name.trim() : null;
  emitCreditsChanged();
  const postedAsUpper = String(res.posted_as || '').trim().toUpperCase();
  return {
    phone: res.phone,
    ownerName,
    ownListing: !!res.own_listing,
    postedAs: postedAsUpper === 'MEDIATOR' ? 'MEDIATOR' : 'OWNER',
    freeUnlocksRemaining: res.free_unlocks_remaining ?? null,
    creditBalance: res.credit_balance ?? null,
  };
}

/** POST /buyer/enquiries {property_listing_id, message|null}: 201 new lead, 200 appended to the open one. */
export function sendEnquiry(listingId: number, message: string): Promise<BuyerEnquiry> {
  return withBuyerCapableRole(() =>
    apiPost<BuyerEnquiry>('/buyer/enquiries', { property_listing_id: listingId, message: message.trim() || null }),
  );
}

/** `passive`: background load that never switches away from OWNER. */
export function listSaved(page = 1, pageSize = 100, { passive = false } = {}) {
  const request = () => apiGet<Page<ListingCard>>('/buyer/saved', { page, page_size: pageSize });
  if (!passive) return withBuyerCapableRole(request);
  const role = getSession()?.role === 'BROKER' ? 'BROKER' : 'BUYER';
  return inRole(role, request);
}

export async function saveListing(listingId: number): Promise<void> {
  await withBuyerCapableRole(() => apiPost(`/buyer/saved/${listingId}`));
}

export async function unsaveListing(listingId: number): Promise<void> {
  await withBuyerCapableRole(() => apiDelete(`/buyer/saved/${listingId}`));
}

/** 402 from contact reveal when a Dealer has not purchased the property's PIN group. */
export function isDealerAreaNotPurchased(e: unknown): e is ApiError {
  if (!isApiError(e) || e.status !== 402) return false;
  return e.code === 'AREA_NOT_PURCHASED' || e.code === 'AGENT_AREA_NOT_IN_PLAN';
}

/** 402 from the contact reveal: the buyer's free lead quota is used up (never Dealer area refusals). */
export function isBuyerPlanRequired(e: unknown): e is ApiError {
  return isApiError(e) && e.status === 402 && !isDealerAreaNotPurchased(e);
}

// --- buyer activity (Activity page, Reva) ---------------------------------
// Shapes from the committed backend schemas: ViewedPropertyOut, CallEventItem,
// EnquiryOut (BuyerEnquiryListingSnapshot), VisitOut (VisitListingSnapshot).

export type ViewedProperty = { id: number; property_listing_id: number; viewed_at: string; listing: ListingCard };
/** One "call button tapped" event (never a completed call); listing is null once it is no longer public. */
export type CallEvent = { id: number; property_listing_id: number; created_at: string; listing: ListingCard | null };
export type BuyerEnquiryItem = BuyerEnquiry & {
  closing_reason: string | null;
  message_count?: number;
  last_message?: string | null;
  last_message_at?: string | null;
  listing: {
    title: string;
    price_paise: number;
    price_period: string;
    price_display?: string | null;
    property_type?: string | null;
    locality?: string | null;
    city?: string | null;
    cover_image_url?: string | null;
    posted_as?: 'OWNER' | 'MEDIATOR' | string | null;
  };
};
export type VisitActions = {
  can_confirm?: boolean;
  can_reject?: boolean;
  can_decline?: boolean;
  can_cancel?: boolean;
  can_complete?: boolean;
};

export type BuyerVisit = {
  id: number;
  property_listing_id: number;
  buyer_user_id?: number;
  owner_user_id?: number;
  buyer_display_name?: string | null;
  owner_display_name?: string | null;
  scheduled_at: string;
  status: string;
  initiator: string;
  requester_role?: string | null;
  note: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  rescheduled_at?: string | null;
  actions?: VisitActions | null;
  listing: {
    title: string;
    price_paise: number;
    price_period: string;
    property_type?: string | null;
    locality?: string | null;
    city?: string | null;
    cover_image_url?: string | null;
    posted_as?: 'OWNER' | 'MEDIATOR' | string | null;
  };
};

export type EnquiryThreadMessage = {
  id: number | null;
  sender: string;
  body: string;
  created_at: string | null;
};

export type BuyerEnquiryDetail = BuyerEnquiryItem & {
  messages?: EnquiryThreadMessage[];
};

export type ContactEntitlement = {
  free_unlocks_total: number;
  free_unlocks_used: number;
  free_unlocks_remaining: number;
  credit_balance: number;
  purchased_credits_total?: number;
  purchased_credits_used?: number;
  total_credits_remaining?: number | null;
  total_credits_granted?: number | null;
  total_credits_used?: number | null;
  legacy_plan?: { plan_name: string; lead_limit: number | null; leads_used?: number | null } | null;
  unlocked_listing_ids?: number[];
};

export const listCallEvents = (page = 1, pageSize = 100) =>
  withBuyerCapableRole(() => apiGet<Page<CallEvent>>('/buyer/call-events', { page, page_size: pageSize }));

/**
 * `hasMessages`: only threads the buyer actually wrote in (backend filter
 * `has_messages=true`). A contact reveal creates an empty lead for the owner;
 * the backend excludes it here, so `total` is the real message count.
 */
export const listEnquiries = (page = 1, pageSize = 100, { hasMessages = false } = {}) =>
  withBuyerCapableRole(() =>
    apiGet<Page<BuyerEnquiryItem>>('/buyer/enquiries', {
      page,
      page_size: pageSize,
      has_messages: hasMessages ? 'true' : undefined,
    }),
  );

export const getEnquiryDetail = (enquiryId: number) =>
  withBuyerCapableRole(() => apiGet<BuyerEnquiryDetail>(`/buyer/enquiries/${enquiryId}`));

export const listViewed = (page = 1, pageSize = 100) =>
  withBuyerCapableRole(() => apiGet<Page<ViewedProperty>>('/buyer/viewed', { page, page_size: pageSize }));

/** `passive`: background read for a session already in buyer mode (never switches the role). */
export const listVisits = (page = 1, pageSize = 100, { passive = false } = {}) => {
  const request = () => apiGet<Page<BuyerVisit>>('/buyer/visits', { page, page_size: pageSize });
  return passive ? inRole('BUYER', request) : withBuyerCapableRole(request);
};

export const scheduleVisit = (listingId: number, scheduledAtIso: string, note?: string | null) =>
  withBuyerCapableRole(() =>
    apiPost<BuyerVisit>('/buyer/visits', {
      property_listing_id: listingId,
      scheduled_at: scheduledAtIso,
      note: note?.trim() || null,
    }),
  );

export const updateVisitStatus = (
  visitId: number,
  status: 'CONFIRMED' | 'REJECTED' | 'DECLINED' | 'CANCELLED' | 'COMPLETED',
) => withBuyerCapableRole(() => apiPatch<BuyerVisit>(`/buyer/visits/${visitId}`, { status }));

/** Record that the signed-in buyer or dealer opened a listing (background; never switches OWNER). */
export const recordView = (listingId: number) => {
  const role = getSession()?.role;
  if (role !== 'BUYER' && role !== 'BROKER') return Promise.resolve();
  return apiPost(`/buyer/viewed/${listingId}`);
};

/** Record a "call button tapped" event for the listing. */
export const recordCall = (listingId: number) => withBuyerCapableRole(() => apiPost(`/buyer/listings/${listingId}/call-events`));

export const getContactCredits = () => apiGet<ContactEntitlement>('/buyer/contact-credits');

// --- buyer plans (lead quota) -----------------------------------------------
// GET /buyer/plans (public) and GET /buyer/plan (require_buyer). The committed
// POST /buyer/plans/{code}/subscribe only SIMULATES payment and is deliberately
// not exposed here.

export type BuyerPlanCard = {
  code: string;
  name: string;
  price_paise: number;
  duration_days: number;
  lead_limit: number | null;
  leads_label: string;
  is_free: boolean;
};

export type BuyerPlanStatus = {
  plan_code: string;
  plan_name: string;
  is_free: boolean;
  lead_limit: number | null;
  leads_used: number;
  leads_remaining: number | null;
  valid_until: string | null;
};

export async function listBuyerPlans(): Promise<BuyerPlanCard[]> {
  const res = await apiGet<{ items: BuyerPlanCard[] }>('/buyer/plans', undefined, false);
  return res.items;
}

export const getBuyerPlanStatus = () => {
  refuseOwnerAsBuyer();
  return withRole('BUYER', () => apiGet<BuyerPlanStatus>('/buyer/plan'));
};
