import { parseBuyerListingPurpose, type BuyerListingPurpose } from './buyerListingPurpose';
import { BACKEND_TYPE_BY_UI, normalizePropertyTypeUi } from './propertyTypes';
import type { ListingSearch } from './api/buyer';

export type SearchSortValue = 'recommended' | 'price-asc' | 'price-desc' | 'newest';

export const SEARCH_PAGE_SIZE = 20;

export function normalizeStatusParam(raw: string | null): string[] {
  const v = (raw || '').trim().toLowerCase();
  if (!v) return [];
  if (v === 'ready' || v === 'ready_to_move' || v === 'ready to move') return ['Ready to Move'];
  if (v === 'ongoing' || v === 'under_construction' || v === 'under construction') return ['Under Construction'];
  if (v === 'new' || v === 'new_launch' || v === 'new launch') return ['New Launch'];
  return [];
}

export function normalizeFurnishingParam(raw: string | null): string[] {
  const v = (raw || '').trim().toLowerCase();
  if (!v) return [];
  if (v === 'furnished' || v === 'full' || v === 'fully furnished') return ['Fully Furnished'];
  if (v === 'semi_furnished' || v === 'semi-furnished' || v === 'semi') return ['Semi-Furnished'];
  if (v === 'unfurnished') return ['Unfurnished'];
  return [];
}

export function normalizeSortParam(raw: string | null): SearchSortValue {
  const v = (raw || '').trim().toLowerCase();
  if (v === 'price-asc' || v === 'price_asc') return 'price-asc';
  if (v === 'price-desc' || v === 'price_desc') return 'price-desc';
  if (v === 'newest') return 'newest';
  return 'recommended';
}

export function matchBudgetPreset(purpose: BuyerListingPurpose, minPrice?: number, maxPrice?: number): string {
  if (minPrice === undefined && maxPrice === undefined) return 'any';
  if (purpose === 'Lease') {
    // Lease amounts are one-time totals, not monthly rent.
    if (minPrice === undefined && maxPrice === 500000) return 'lease-under-5l';
    if (minPrice === 500000 && maxPrice === 1000000) return 'lease-5l-10l';
    if (minPrice === 1000000 && maxPrice === 2500000) return 'lease-10l-25l';
    if (minPrice === 2500000 && maxPrice === undefined) return 'lease-above-25l';
  } else if (purpose === 'Rent') {
    if (minPrice === undefined && maxPrice === 25000) return 'under-25k';
    if (minPrice === 25000 && maxPrice === 50000) return '25k-50k';
    if (minPrice === 50000 && maxPrice === 100000) return '50k-1l';
    if (minPrice === 100000 && maxPrice === undefined) return 'above-1l';
    if (minPrice === undefined && maxPrice === 30000) return 'under-30k';
    if (minPrice === 30000 && maxPrice === 60000) return '30k-60k';
    if (minPrice === 60000 && maxPrice === 150000) return '60k-1.5l';
    if (minPrice === 150000 && maxPrice === undefined) return 'above-1.5l';
  } else {
    if (minPrice === undefined && maxPrice === 3000000) return 'under-30l';
    if (minPrice === 3000000 && maxPrice === 5000000) return '30l-50l';
    if (minPrice === 5000000 && maxPrice === 15000000) return '50l-1.5cr';
    if (minPrice === 15000000 && maxPrice === undefined) return 'above-1.5cr';
    if (minPrice === undefined && maxPrice === 5000000) return 'under-50l';
    if (minPrice === 5000000 && maxPrice === 10000000) return '50l-1cr';
    if (minPrice === 10000000 && maxPrice === 20000000) return '1cr-2cr';
    if (minPrice === 20000000 && maxPrice === undefined) return 'above-2cr';
    if (minPrice === undefined && maxPrice === 7500000) return 'under-75l';
    if (minPrice === 7500000 && maxPrice === 12500000) return '75l-1.25cr';
    if (minPrice === 12500000 && maxPrice === 20000000) return '1.25cr-2cr';
    if (minPrice === 20000000 && maxPrice === 50000000) return '2cr-5cr';
    if (minPrice === 50000000 && maxPrice === undefined) return 'above-5cr';
  }
  return 'any';
}

export function budgetBoundsRupees(
  budget: string,
  customMin?: number,
  customMax?: number,
): { min?: number; max?: number } {
  if (customMin !== undefined || customMax !== undefined) {
    return { min: customMin, max: customMax };
  }
  const map: Record<string, { min?: number; max?: number }> = {
    'under-30l': { max: 3000000 },
    '30l-50l': { min: 3000000, max: 5000000 },
    '50l-1.5cr': { min: 5000000, max: 15000000 },
    'above-1.5cr': { min: 15000000 },
    'under-50l': { max: 5000000 },
    '50l-1cr': { min: 5000000, max: 10000000 },
    '1cr-2cr': { min: 10000000, max: 20000000 },
    'above-2cr': { min: 20000000 },
    'under-75l': { max: 7500000 },
    '75l-1.25cr': { min: 7500000, max: 12500000 },
    '1.25cr-2cr': { min: 12500000, max: 20000000 },
    '2cr-5cr': { min: 20000000, max: 50000000 },
    'above-5cr': { min: 50000000 },
    'under-25k': { max: 25000 },
    '25k-50k': { min: 25000, max: 50000 },
    '50k-1l': { min: 50000, max: 100000 },
    'above-1l': { min: 100000 },
    'under-30k': { max: 30000 },
    '30k-60k': { min: 30000, max: 60000 },
    '60k-1.5l': { min: 60000, max: 150000 },
    'above-1.5l': { min: 150000 },
    'lease-under-5l': { max: 500000 },
    'lease-5l-10l': { min: 500000, max: 1000000 },
    'lease-10l-25l': { min: 1000000, max: 2500000 },
    'lease-above-25l': { min: 2500000 },
  };
  return map[budget] || {};
}

export type ParsedUrlSearchState = {
  purpose: BuyerListingPurpose;
  state: string;
  district: string;
  city: string;
  locality: string;
  pincode: string;
  stateId?: number;
  districtId?: number;
  cityId?: number;
  localityId?: number;
  propertyType: string;
  budget: string;
  customMinPrice?: number;
  customMaxPrice?: number;
  furnishing: string[];
  badges: string[];
  sort: SearchSortValue;
  page: number;
};

function parsePositiveInt(raw: string | null): number | undefined {
  if (!raw || !/^\d+$/.test(raw.trim())) return undefined;
  const n = Number(raw.trim());
  return Number.isSafeInteger(n) && n >= 1 ? n : undefined;
}

export function parseUrlSearchState(sp: { get: (key: string) => string | null }): ParsedUrlSearchState {
  const purpose = parseBuyerListingPurpose(sp.get('purpose'));
  const state = (sp.get('state') || '').trim();
  const district = (sp.get('district') || '').trim();
  const city = (sp.get('city') || '').trim();
  const rawPin = (sp.get('pincode') || '').trim();
  const pincode = /^\d{6}$/.test(rawPin) ? rawPin : '';
  const rawLoc = (sp.get('locality') || '').trim();
  const locality =
    rawLoc && rawLoc !== 'All Chennai' && rawLoc !== 'All localities' && rawLoc !== 'All cities'
      ? rawLoc
      : '';
  const rawMin = sp.get('minPrice');
  const rawMax = sp.get('maxPrice');
  const minPrice = rawMin && Number.isFinite(Number(rawMin)) ? Number(rawMin) : undefined;
  const maxPrice = rawMax && Number.isFinite(Number(rawMax)) ? Number(rawMax) : undefined;
  const preset = matchBudgetPreset(purpose, minPrice, maxPrice);
  const rawPage = Number(sp.get('page') || '1');
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  return {
    purpose,
    state,
    district,
    city,
    locality,
    pincode,
    stateId: parsePositiveInt(sp.get('state_id')),
    districtId: parsePositiveInt(sp.get('district_id')),
    cityId: parsePositiveInt(sp.get('city_id')),
    localityId: parsePositiveInt(sp.get('locality_id')),
    propertyType: normalizePropertyTypeUi(sp.get('type')),
    budget: preset,
    customMinPrice: preset === 'any' ? minPrice : undefined,
    customMaxPrice: preset === 'any' ? maxPrice : undefined,
    furnishing: normalizeFurnishingParam(sp.get('furnished')),
    badges: normalizeStatusParam(sp.get('status')),
    sort: normalizeSortParam(sp.get('sort')),
    page,
  };
}

export function buildListingSearchFromUi(params: {
  purpose: BuyerListingPurpose;
  propertyType: string;
  state: string;
  district: string;
  city?: string;
  locality: string;
  pincode?: string;
  stateId?: number;
  districtId?: number;
  cityId?: number;
  localityId?: number;
  query: string;
  bedrooms?: number;
  bedroomsMin?: number;
  budget: string;
  customMinPrice?: number;
  customMaxPrice?: number;
  badges: string[];
  furnishing: string[];
  sort: SearchSortValue;
}): ListingSearch {
  const dealMap: Record<BuyerListingPurpose, ListingSearch['deal']> = {
    Buy: 'BUY',
    Resale: 'RESALE',
    Rent: 'RENT',
    Lease: 'LEASE',
  };
  const statusMap: Record<string, ListingSearch['construction_status']> = {
    'Ready to Move': 'READY_TO_MOVE',
    'Under Construction': 'UNDER_CONSTRUCTION',
    'New Launch': 'NEW_LAUNCH',
  };
  const furnMap: Record<string, ListingSearch['furnishing']> = {
    'Fully Furnished': 'FURNISHED',
    'Semi-Furnished': 'SEMI_FURNISHED',
    Unfurnished: 'UNFURNISHED',
  };
  const bounds = budgetBoundsRupees(params.budget, params.customMinPrice, params.customMaxPrice);
  const cleanLoc =
    params.locality && params.locality !== 'All Chennai' && params.locality !== 'All localities'
      ? params.locality.trim()
      : '';
  const cleanPin = params.pincode && /^\d{6}$/.test(params.pincode.trim()) ? params.pincode.trim() : undefined;
  return {
    deal: dealMap[params.purpose],
    property_type: BACKEND_TYPE_BY_UI[normalizePropertyTypeUi(params.propertyType)],
    state: params.state.trim() || undefined,
    district: params.district.trim() || undefined,
    city: params.city?.trim() || undefined,
    locality: cleanLoc || undefined,
    pincode: cleanPin,
    state_id: params.stateId,
    district_id: params.districtId,
    city_id: params.cityId,
    locality_id: params.localityId,
    q: params.query.trim() || undefined,
    bedrooms: params.bedrooms,
    bedrooms_min: params.bedroomsMin,
    min_price_paise: bounds.min !== undefined ? Math.round(bounds.min * 100) : undefined,
    max_price_paise: bounds.max !== undefined ? Math.round(bounds.max * 100) : undefined,
    construction_status: params.badges.length === 1 ? statusMap[params.badges[0]] : undefined,
    furnishing: params.furnishing.length === 1 ? furnMap[params.furnishing[0]] : undefined,
    sort:
      params.sort === 'price-asc'
        ? 'price_asc'
        : params.sort === 'price-desc'
          ? 'price_desc'
          : 'relevance',
  };
}
