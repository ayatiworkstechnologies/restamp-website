/**
 * Shared public Pan-India location autocomplete & resolution API client.
 *
 * Calls Restamp-Backend's centralized endpoints so BOTH guests and signed-in
 * users get dynamic Google Places API (New) + DB master results while keeping
 * the Google Maps server API key strictly server-side.
 */
import { apiRequest } from './client';

export type LocationLevel =
  | 'STATE'
  | 'DISTRICT'
  | 'CITY'
  | 'LOCALITY'
  | 'PINCODE'
  | 'PROJECT'
  | 'LOCATION'
  | 'UNRESOLVED';

export type LocationAutocompleteItem = {
  source: 'GOOGLE_PLACES' | 'DATABASE';
  place_id: string | null;
  primary_text: string;
  secondary_text: string;
  full_text: string;
  location_level: LocationLevel;
  state: string | null;
  district: string | null;
  city: string | null;
  locality: string | null;
  pincode: string | null;
  types: string[];
};

export type LocationAutocompleteResponse = {
  items: LocationAutocompleteItem[];
  google_status: 'OK' | 'UNAVAILABLE' | 'ERROR';
};

export type LocationResolvePayload = {
  place_id?: string | null;
  session_token?: string | null;
  query?: string | null;
  state?: string | null;
  district?: string | null;
  city?: string | null;
  locality?: string | null;
  sub_locality?: string | null;
  pincode?: string | null;
  label?: string | null;
  formatted_address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  use_google_for_query?: boolean;
};

export type ResolvedLocation = {
  place_id: string | null;
  label: string;
  formatted_address: string | null;
  location_level: LocationLevel;
  state_id: number | null;
  state: string | null;
  state_code: string | null;
  district_id: number | null;
  district: string | null;
  district_source: 'MASTER' | 'POSTCODE' | 'DISTRICT_MASTER' | 'GOOGLE' | 'UNRESOLVED';
  city_id: number | null;
  city: string | null;
  locality_id: number | null;
  locality: string | null;
  sub_locality: string | null;
  pincode: string | null;
  latitude: number | null;
  longitude: number | null;
  source: 'DATABASE' | 'GOOGLE_PLACES' | 'HYBRID' | 'UNRESOLVED';
};

export function createLocationSessionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 32);
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`.slice(0, 32);
}

export function extractIndianPincode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match = trimmed.match(/^\s*(\d{6})\s*$/) || trimmed.match(/(?<!\d)(\d{6})(?!\d)/);
  return match ? match[1] : null;
}

export function formatLocationLevelLabel(level?: LocationLevel | string | null): string {
  switch (String(level || '').toUpperCase()) {
    case 'STATE':
      return 'State / UT';
    case 'DISTRICT':
      return 'District';
    case 'CITY':
      return 'City / Town';
    case 'LOCALITY':
      return 'Locality';
    case 'PINCODE':
      return 'PIN Code';
    case 'PROJECT':
      return 'Project / Area';
    default:
      return 'Location';
  }
}

export function autocompleteLocations(
  params: {
    q: string;
    sessionToken?: string;
    state?: string;
    district?: string;
    limit?: number;
  },
  signal?: AbortSignal,
): Promise<LocationAutocompleteResponse> {
  return apiRequest<LocationAutocompleteResponse>('/locations/search/autocomplete', {
    query: {
      q: params.q,
      session_token: params.sessionToken,
      state: params.state,
      district: params.district,
      limit: params.limit ?? 8,
    },
    auth: false,
    signal,
  });
}

export function resolveLocation(
  payload: LocationResolvePayload,
  signal?: AbortSignal,
): Promise<ResolvedLocation> {
  return apiRequest<ResolvedLocation>('/locations/resolve', {
    method: 'POST',
    body: payload,
    auth: false,
    signal,
  });
}

export type HierarchyLocality = {
  locality_id: number | null;
  locality: string;
  city_id: number | null;
  city: string;
  district_id: number | null;
  district: string | null;
  state_id: number | null;
  state: string;
  pincode: string | null;
  listing_count: number;
};

export type HierarchyProject = {
  listing_id: number;
  title: string;
  listing_title: string;
  property_type: string;
  transaction_type: string;
  locality: string | null;
  city: string;
  district: string | null;
  state: string;
  pincode: string | null;
};

export type HierarchyCity = {
  city_id: number | null;
  city: string;
  district_id: number | null;
  district: string | null;
  state_id: number | null;
  state: string;
  localities: HierarchyLocality[];
  projects: HierarchyProject[];
  project_count: number;
};

export type HierarchyState = {
  state_id: number | null;
  state: string;
  state_code: string | null;
  cities: HierarchyCity[];
};

export function fetchLocationHierarchy(signal?: AbortSignal): Promise<{ states: HierarchyState[] }> {
  return apiRequest<{ states: HierarchyState[] }>('/locations/hierarchy', {
    auth: false,
    signal,
  });
}
