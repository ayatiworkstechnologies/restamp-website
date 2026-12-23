/**
 * Standardized property type classifications shared across Search, Filters, and Add Property.
 */

export const STANDARD_PROPERTY_TYPES = [
  'Apartment',
  'Home / Villa',
  'Builder Floor',
  'Plot',
  'Land',
  'Studio Apartment',
  'Commercial',
] as const;

export type StandardPropertyType = (typeof STANDARD_PROPERTY_TYPES)[number];

export const SEARCH_PROPERTY_TYPE_OPTIONS = [
  'All property types',
  ...STANDARD_PROPERTY_TYPES,
] as const;

export type BackendPropertyTypeParam =
  | 'APARTMENT'
  | 'HOME_VILLA'
  | 'BUILDER_FLOOR'
  | 'PLOT'
  | 'AGRICULTURAL_LAND'
  | 'STUDIO_APARTMENT'
  | 'COMMERCIAL'
  | 'VILLA'
  | 'HOUSE';

export const BACKEND_TYPE_BY_UI: Record<string, BackendPropertyTypeParam> = {
  Apartment: 'APARTMENT',
  'Home / Villa': 'HOME_VILLA',
  'Builder Floor': 'BUILDER_FLOOR',
  Plot: 'PLOT',
  Land: 'AGRICULTURAL_LAND',
  'Studio Apartment': 'STUDIO_APARTMENT',
  Commercial: 'COMMERCIAL',
};

/** Normalize URL/UI/legacy property type labels (Flat -> Apartment, Home/Villa -> Home / Villa, etc.). */
export function normalizePropertyTypeUi(raw: string | null | undefined): string {
  const v = (raw || '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (!v || v === 'all' || v === 'all types' || v === 'all property types') {
    return 'All property types';
  }
  if (v === 'apartment' || v === 'apartments' || v === 'flat' || v === 'flats') {
    return 'Apartment';
  }
  if (
    v === 'home / villa' ||
    v === 'home/villa' ||
    v === 'home villa' ||
    v === 'home' ||
    v === 'homes' ||
    v === 'house' ||
    v === 'houses' ||
    v === 'villa' ||
    v === 'villas' ||
    v === 'independent house' ||
    v === 'independent home' ||
    v === 'all residential'
  ) {
    return 'Home / Villa';
  }
  if (v === 'builder floor' || v === 'builder floors') {
    return 'Builder Floor';
  }
  if (v === 'plot' || v === 'plots' || v === 'residential plot') {
    return 'Plot';
  }
  if (v === 'land' || v === 'lands' || v === 'agricultural land' || v === 'farmland') {
    return 'Land';
  }
  if (v === 'studio apartment' || v === 'studio' || v === 'studio flat') {
    return 'Studio Apartment';
  }
  if (v === 'commercial') {
    return 'Commercial';
  }
  return 'All property types';
}

export function formatCanonicalTypeLabel(
  propertyType: string | null | undefined,
  propertySubtype?: string | null,
): string {
  const pt = (propertyType || '').trim().toUpperCase();
  const sub = (propertySubtype || '').trim().toLowerCase();
  if (pt === 'HOUSE' || pt === 'VILLA' || pt === 'HOME' || pt === 'HOME_VILLA') {
    return 'Home / Villa';
  }
  if (pt === 'APARTMENT') {
    if (sub.includes('builder floor')) return 'Builder Floor';
    if (sub.includes('studio')) return 'Studio Apartment';
    return 'Apartment';
  }
  if (pt === 'PLOT') return 'Plot';
  if (pt === 'AGRICULTURAL_LAND' || pt === 'LAND') return 'Land';
  if (pt === 'COMMERCIAL') return 'Commercial';
  return pt ? pt.charAt(0) + pt.slice(1).toLowerCase().replace(/_/g, ' ') : 'Property';
}
