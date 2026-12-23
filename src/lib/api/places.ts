/**
 * Backend proxy calls for /locations/* and /owner/places/* (matching mobile
 * src/shared/api/googlePlaces.js and src/shared/api/locations.js).
 */
import { apiGet, isApiError } from './client';
import { withRole } from './auth';

export type IndianStateOption = {
  id: number;
  name: string;
  code: string;
};

export type IndiaDistrictOption = {
  id: number;
  name: string;
  city_id?: number | null;
  city?: string | null;
  state_id: number;
  state?: string | null;
};

export type PlaceSuggestion = {
  place_id: string;
  primary_text: string;
  secondary_text?: string | null;
  description: string;
};

export type PlaceStateSuggestion = {
  place_id: string;
  state: string;
  state_code: string;
  state_id: number | null;
  description: string;
};

export type PlaceDistrictSuggestion = {
  place_id: string;
  district: string;
  state: string;
  state_code?: string | null;
  city?: string | null;
  description: string;
};

export type PlaceLocationResult = {
  latitude: number;
  longitude: number;
  google_place_id: string | null;
  formatted_address: string | null;
  establishment_name?: string | null;
  street_address?: string | null;
  locality: string | null;
  sub_locality: string | null;
  city: string | null;
  district: string | null;
  state: string | null;
  state_code: string | null;
  postal_code: string | null;
};

const TEST_NOISE_RE = /(?:^|\b)(?:e2e|seed|test|dummy)\b/i;

export function createSessionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

let cachedStates: IndianStateOption[] | null = null;
const cachedDistrictsByState = new Map<string, IndiaDistrictOption[]>();

export async function fetchIndianStates(): Promise<IndianStateOption[]> {
  if (cachedStates) return cachedStates;
  const res = await apiGet<{ items: IndianStateOption[] }>('/locations/states', undefined, false);
  const items = Array.isArray(res?.items) ? res.items : [];
  if (items.length > 0) cachedStates = items;
  return items;
}

export async function fetchIndiaDistricts(params: {
  stateId?: number;
  state?: string;
  q?: string;
  limit?: number;
}): Promise<IndiaDistrictOption[]> {
  const stKey = params.stateId
    ? `id:${params.stateId}`
    : params.state?.trim()
      ? `name:${params.state.trim().toLowerCase()}`
      : '';
  if (!stKey) return [];
  const qNorm = (params.q || '').trim().toLowerCase();
  const limit = params.limit ?? 100;
  if (!qNorm && cachedDistrictsByState.has(stKey)) {
    return cachedDistrictsByState.get(stKey)!.slice(0, limit);
  }
  const query: Record<string, string | number> = { limit: qNorm ? limit : 200 };
  if (params.stateId) query.state_id = params.stateId;
  else if (params.state) query.state = params.state.trim();
  if (qNorm) query.q = params.q!.trim();
  const res = await apiGet<{ items: IndiaDistrictOption[] }>('/locations/districts', query, false);
  const items = Array.isArray(res?.items) ? res.items : [];
  if (!qNorm && items.length > 0) {
    cachedDistrictsByState.set(stKey, items);
  }
  return items.slice(0, limit);
}

export async function autocompleteIndianStates(q: string, sessionToken: string): Promise<PlaceStateSuggestion[]> {
  const query = q.trim();
  if (!query) return [];
  const res = await withRole('OWNER', () =>
    apiGet<{ items: PlaceStateSuggestion[] }>('/owner/places/states', { q: query, session_token: sessionToken }),
  );
  return (res?.items || []).filter((item) => !TEST_NOISE_RE.test(`${item.state} ${item.description}`));
}

export async function autocompleteIndianDistricts(
  state: string,
  q: string,
  sessionToken: string,
): Promise<PlaceDistrictSuggestion[]> {
  const st = state.trim();
  const query = q.trim();
  if (!st || !query) return [];
  const res = await withRole('OWNER', () =>
    apiGet<{ items: RawDistrictOption[] }>('/owner/places/districts', {
      state: st,
      q: query,
      session_token: sessionToken,
    }),
  );
  return normalizeDistrictSuggestions(res?.items, st);
}

/**
 * Raw item of GET /owner/places/districts (backend `PlaceDistrictOptionOut`):
 * the district is `name`, the context lines are `secondary_text` / `full_text`.
 */
export type RawDistrictOption = {
  place_id?: string | null;
  name?: string | null;
  district?: string | null;
  label?: string | null;
  primary_text?: string | null;
  state?: string | null;
  secondary_text?: string | null;
  full_text?: string | null;
  description?: string | null;
  types?: unknown;
};

/**
 * Backend district options → the suggestion shape the form renders. Mirrors the
 * mobile mapping (googlePlaces.js): items without a usable label are dropped
 * (never rendered as blank rows), items from another state or test records are
 * dropped, and duplicate names are collapsed.
 */
export function normalizeDistrictSuggestions(items: unknown, state: string): PlaceDistrictSuggestion[] {
  const st = state.trim();
  const stKey = st.toLowerCase();
  const out: PlaceDistrictSuggestion[] = [];
  const seen = new Set<string>();
  for (const raw of Array.isArray(items) ? (items as RawDistrictOption[]) : []) {
    if (!raw) continue;
    const rawLabel =
      typeof raw.name === 'string'
        ? raw.name
        : typeof raw.district === 'string'
          ? raw.district
          : typeof raw.label === 'string'
            ? raw.label
            : typeof raw.primary_text === 'string'
              ? raw.primary_text
              : '';
    const district = rawLabel.trim();
    if (!district) continue;
    const itemState = typeof raw.state === 'string' ? raw.state.trim() : '';
    if (itemState && itemState.toLowerCase() !== stKey) continue;
    const description = String(raw.secondary_text || raw.full_text || raw.description || '').trim();
    if (TEST_NOISE_RE.test(`${district} ${description}`)) continue;
    const key = district.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      place_id: typeof raw.place_id === 'string' ? raw.place_id : '',
      district,
      state: itemState || st,
      city: null,
      description,
    });
  }
  return out;
}

export async function autocompletePlaces(q: string, sessionToken: string): Promise<PlaceSuggestion[]> {
  const query = q.trim().slice(0, 200);
  if (query.length < 2) return [];
  const res = await withRole('OWNER', () =>
    apiGet<{ items: PlaceSuggestion[] }>('/owner/places/autocomplete', { q: query, session_token: sessionToken }),
  );
  return res?.items || [];
}

export async function fetchPlaceLocation(placeId: string, sessionToken: string): Promise<PlaceLocationResult> {
  return withRole('OWNER', () =>
    apiGet<PlaceLocationResult>(`/owner/places/${encodeURIComponent(placeId)}`, { session_token: sessionToken }),
  );
}

/** Shared Places autocomplete for Dealers & Admins (uses caller's current authenticated role). */
export async function autocompletePlacesShared(q: string, sessionToken: string): Promise<PlaceSuggestion[]> {
  const query = q.trim().slice(0, 200);
  if (query.length < 2) return [];
  const res = await apiGet<{ items: PlaceSuggestion[] }>('/locations/places/autocomplete', {
    q: query,
    session_token: sessionToken,
  });
  return res?.items || [];
}

/** Shared Place details for Dealers & Admins (uses caller's current authenticated role). */
export async function fetchPlaceLocationShared(placeId: string, sessionToken: string): Promise<PlaceLocationResult> {
  return apiGet<PlaceLocationResult>(`/locations/places/${encodeURIComponent(placeId)}`, {
    session_token: sessionToken,
  });
}

export async function resolveGoogleDistrictChoice(
  suggestion: PlaceDistrictSuggestion,
  sessionToken: string,
  expectedState?: string,
): Promise<{
  district: string;
  city: string;
  state: string;
  stateCode: string;
  latitude: number | null;
  longitude: number | null;
  googlePlaceId: string | null;
  formattedAddress: string | null;
}> {
  if (!suggestion.place_id) {
    return {
      district: suggestion.district,
      city: suggestion.city || suggestion.district,
      state: suggestion.state,
      stateCode: suggestion.state_code || '',
      latitude: null,
      longitude: null,
      googlePlaceId: null,
      formattedAddress: null,
    };
  }
  const detail = await fetchPlaceLocation(suggestion.place_id, sessionToken);
  if (
    expectedState &&
    detail.state &&
    detail.state.trim().toLowerCase() !== expectedState.trim().toLowerCase()
  ) {
    throw new Error(`Please select a district inside ${expectedState}.`);
  }
  const district = detail.district || suggestion.district || detail.city || '';
  return {
    district,
    city: detail.city || district,
    state: detail.state || suggestion.state,
    stateCode: detail.state_code || suggestion.state_code || '',
    latitude: detail.latitude ?? null,
    longitude: detail.longitude ?? null,
    googlePlaceId: detail.google_place_id || suggestion.place_id,
    formattedAddress: detail.formatted_address || suggestion.description || null,
  };
}

export async function reverseGeocodeLocation(latitude: number, longitude: number): Promise<PlaceLocationResult> {
  const res = await withRole('OWNER', () =>
    apiGet<PlaceLocationResult>('/owner/places/reverse-geocode', { latitude, longitude }),
  );
  return { ...res, latitude, longitude };
}

/** Shared reverse geocoding for any authenticated user (Buyer, Owner, or Dealer). */
export async function reverseGeocodeLocationShared(
  latitude: number,
  longitude: number,
): Promise<PlaceLocationResult> {
  const res = await apiGet<PlaceLocationResult>('/locations/places/reverse-geocode', {
    latitude,
    longitude,
  });
  return { ...res, latitude, longitude };
}

export function toPlacesError(err: unknown): string {
  if (isApiError(err)) {
    if (err.kind === 'login') return 'Your session has expired. Please log in again.';
    if (err.kind === 'denied') return 'Location search is available to property owners only.';
    if (err.kind === 'missing') return 'Google Maps did not return a location for this place.';
    if (err.kind === 'validation') return "That search can't be used. Please try different words.";
    if (err.kind === 'rate_limit') return 'Too many location requests. Please wait a moment and try again.';
    if (err.kind === 'retry' || err.status === 503) return 'Location search is not available right now.';
    return 'Could not reach RESTAMP. Check your connection and try again.';
  }
  return 'Could not reach RESTAMP. Check your connection and try again.';
}
