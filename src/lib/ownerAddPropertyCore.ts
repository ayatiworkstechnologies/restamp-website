/**
 * Exact business logic, constants, validation, location cascade, and payload builders
 * replicated from Restamp-latest mobile app:
 * - src/features/owner/screens/OwnerAddPropertyScreen.js
 * - src/features/owner/api/owner.js
 * - src/features/owner/utils/locationCascade.js
 * - src/shared/utils/propertyLocationCore.js
 * - src/shared/utils/reraCore.js
 */
import type { OwnerListingOut } from '@/lib/api/owner';
import { pricePeriodFor } from '@/lib/leasePricing';
import type { IndianStateOption, PlaceLocationResult } from '@/lib/api/places';

export type OwnerListingWritePayload = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Step metadata & exact option lists
// ---------------------------------------------------------------------------

export type PostedAsOption = 'OWNER' | 'MEDIATOR';
export type LookingToOption = 'New' | 'Rent' | 'Resale' | 'Lease';
export type PropertyCategoryOption = 'Residential' | 'Commercial';
export type PhotoCategoryOption =
  | 'Living Room'
  | 'Bedroom'
  | 'Kitchen'
  | 'Bathroom'
  | 'Balcony'
  | 'Exterior'
  | 'Floor Plan';

export interface AddPropertyStepMeta {
  step: number;
  label: string;
  fullLabel: string;
}

export const ADD_PROPERTY_STEPS: readonly AddPropertyStepMeta[] = [
  { step: 1, label: 'Basic', fullLabel: 'Add Property' },
  { step: 2, label: 'Location', fullLabel: 'Property Location' },
  { step: 3, label: 'Details', fullLabel: 'Property Details' },
  { step: 4, label: 'Pricing', fullLabel: 'Rent & Deposit' },
  { step: 5, label: 'Photos', fullLabel: 'Photos & Details' },
  { step: 6, label: 'Amenities', fullLabel: 'Amenities' },
  { step: 7, label: 'Review', fullLabel: 'Review Property' },
] as const;

export function getStepFullLabel(step: number, lookingTo: LookingToOption | string): string {
  if (step === 4) {
    if (lookingTo === 'Lease') return 'Lease & Deposit';
    return lookingTo === 'Resale' || lookingTo === 'New' ? 'Price & Terms' : 'Rent & Deposit';
  }
  return ADD_PROPERTY_STEPS.find((s) => s.step === step)?.fullLabel || 'Add Property';
}

export const LOOKING_TO_OPTIONS: readonly LookingToOption[] = ['New', 'Rent', 'Resale', 'Lease'] as const;
export const CATEGORIES: readonly PropertyCategoryOption[] = ['Residential', 'Commercial'] as const;

export const RESIDENTIAL_TYPES = [
  'Apartment',
  'Home / Villa',
  'Builder Floor',
  'Plot',
  'Land',
  'Studio Apartment',
] as const;

export const COMMERCIAL_TYPES = [
  'Office',
  'Shop',
  'Showroom',
  'Commercial Building',
  'Warehouse / Godown',
  'Commercial Land',
  'Co-working Space',
] as const;

export const BHK_OPTIONS = ['1 RK', '1 BHK', '2 BHK', '3 BHK', '4 BHK', '4+ BHK'] as const;
export const BEDROOMS_OPTIONS = ['1', '2', '3', '4', '5', '5+'] as const;
export const BATHROOMS_OPTIONS = ['1', '2', '3', '4', '4+'] as const;
export const BALCONIES_OPTIONS = ['0', '1', '2', '3', '3+'] as const;

export const AVAILABILITY_STATUS_OPTIONS = ['Ready to Move', 'Under Construction', 'New Launch'] as const;
export const PROPERTY_AGE_OPTIONS = ['0–1 Year', '1–5 Years', '5–10 Years', '10+ Years'] as const;
export const FURNISHING_OPTIONS = ['Unfurnished', 'Semi-Furnished', 'Furnished'] as const;
export const PROPERTY_FACING_OPTIONS = [
  'North',
  'South',
  'East',
  'West',
  'North-East',
  'North-West',
  'South-East',
  'South-West',
] as const;

export const MAINTENANCE_FREQUENCY_OPTIONS = ['Monthly', 'Quarterly', 'Yearly'] as const;
export const AVAILABLE_FROM_QUICK_CHIPS = ['Immediately', 'Within 15 Days', 'Within 1 Month'] as const;
export const AVAILABLE_FROM_MODAL_OPTIONS = [
  'Immediately',
  'Within 15 Days',
  'Within 1 Month',
  'Within 2 Months',
  'Within 3 Months',
] as const;

export const TENANT_PREFERENCES = ['Family', 'Bachelor', 'Company', 'Any'] as const;
export const LOCK_IN_OPTIONS = ['None', '6 Months', '1 Year', '2 Years'] as const;
export const AGREEMENT_DURATIONS = ['11 Months', '1 Year', '2 Years', '3 Years', '5 Years'] as const;
/** Lease duration chips; saved in rent_terms.agreement_months (years are stored as months). */
export const LEASE_DURATIONS = ['11 Months', '1 Year', '2 Years', '3 Years', '5 Years', '10 Years'] as const;

export const PHOTO_CATEGORIES: readonly PhotoCategoryOption[] = [
  'Living Room',
  'Bedroom',
  'Kitchen',
  'Bathroom',
  'Balcony',
  'Exterior',
  'Floor Plan',
] as const;

export const MAX_PHOTOS = 20;
export const MAX_PHOTO_BYTES = 1024 * 1024; // 1 MB
export const MAX_PRICE_RUPEES = 999999999999;
export const MAX_PARKING_SLOTS = 99;
export const MAX_LOCALITY_LENGTH = 255;
export const MAX_CITY_LENGTH = 255;
export const MAX_DISTRICT_LENGTH = 255;
export const MAX_STATE_LENGTH = 100;
export const MAX_HOUSE_NO_LENGTH = 100;
export const MAX_ADDRESS_LINE_LENGTH = 500;

export const OTHER_ROOMS_OPTIONS = [
  'Pooja Room',
  'Study Room',
  'Servant Room',
  'Store Room',
  'Others',
] as const;

export const OWNERSHIP_OPTIONS = [
  'Freehold',
  'Leasehold',
  'Co-operative Society',
  'Power of Attorney',
] as const;

export const INITIAL_PROPERTY_FEATURES = [
  'Recently Renovated',
  'Vastu Compliant',
  'High Ceiling',
  'False Ceiling Lighting',
  'Corner Property',
  'Pet Friendly',
  'RERA Approved',
  'Brand New Construction',
] as const;

export const EXTRA_PROPERTY_FEATURES = [
  'Gated Community',
  'Modular Kitchen',
  'Solar Water Heater',
  'EV Charging Station',
  'Wheelchair Accessible',
  'Servant Quarters',
  'Natural Daylight',
  'Private Terrace',
] as const;

export const ALL_PROPERTY_FEATURES = [...INITIAL_PROPERTY_FEATURES, ...EXTRA_PROPERTY_FEATURES] as const;

export const INITIAL_AMENITIES = [
  'Lift',
  'Security Guard',
  'CCTV',
  'Club House',
  'Gym',
  'Power Backup',
  'Park',
  'Swimming Pool',
  'Visitor Parking',
  'Intercom',
] as const;

export const EXTRA_AMENITIES = [
  "Children's Play Area",
  'Fire Fighting System',
  'Rainwater Harvesting',
  'Piped Gas',
  'Community Hall',
  'Waste Disposal',
] as const;

export const ALL_AMENITIES = [...INITIAL_AMENITIES, ...EXTRA_AMENITIES] as const;

export const OPEN_SIDES_OPTIONS = ['1', '2', '3', '3+'] as const;
export const OVERLOOKING_OPTIONS = ['Pool', 'Park', 'Club', 'Main Road', 'Sea Facing', 'Others'] as const;
export const POWER_BACKUP_OPTIONS = ['None', 'Partial', 'Full'] as const;

// ---------------------------------------------------------------------------
// Types & Initial State
// ---------------------------------------------------------------------------

export interface PropertyLocationData {
  state: string;
  stateCode: string;
  district: string;
  city: string;
  locality: string;
  pincode: string;
  subLocality: string;
  societyName: string;
  houseNo: string;
  landmark: string;
  latitude: number | null;
  longitude: number | null;
  googlePlaceId: string | null;
  formattedAddress: string | null;
}

export const EMPTY_LOCATION: PropertyLocationData = {
  state: '',
  stateCode: '',
  district: '',
  city: '',
  locality: '',
  pincode: '',
  subLocality: '',
  societyName: '',
  houseNo: '',
  landmark: '',
  latitude: null,
  longitude: null,
  googlePlaceId: null,
  formattedAddress: null,
};

export interface AddPropertyPhotoItem {
  id: string;
  category: PhotoCategoryOption;
  previewUrl: string;
  isCover: boolean;
  uploadedPhotoId?: number | null;
  clientUploadId?: string;
  originalUrl?: string;
  filename?: string;
  mimeType?: string;
  fileSize?: number;
  createdAt?: number;
  moderationStatus?: string;
  moderationReason?: string | null;
}

export interface MobileAddPropertyForm {
  // Step 1: Basic
  postedAs: PostedAsOption | '';
  lookingTo: LookingToOption;
  category: PropertyCategoryOption;
  propertyType: string;
  bhk: string;
  contactPhone: string;
  contactEmail: string;

  // Step 2: Location
  location: PropertyLocationData;

  // Step 3: Details
  propertyName: string;
  bedrooms: string;
  bathrooms: string;
  balconies: string;
  carpetArea: string;
  builtUpArea: string;
  superBuiltUpArea: string;
  totalFloors: string;
  floorOn: string;
  duplex: 'Yes' | 'No' | '';
  availabilityStatus: string;
  propertyAge: string;
  furnishing: string;
  facing: string;
  hasRera: 'Yes' | 'No' | '';
  reraNumber: string;

  // Step 4: Pricing & Terms
  rent: string;
  securityDeposit: string;
  maintenance: string;
  maintenanceFreq: string;
  negotiable: 'Yes' | 'No' | '';
  availableFrom: string;
  tenantPref: string;
  lockInPeriod: string;
  agreementDuration: string;

  // Step 5: Photos & Details
  photos: AddPropertyPhotoItem[];
  otherRooms: string[];
  coveredParking: number;
  openParking: number;
  description: string;

  // Step 6: Amenities & More
  ownershipType: string;
  propertyFeatures: string[];
  amenities: string[];
  openSides: string;
  overlooking: string;
  powerBackup: string;
}

export function createEmptyAddPropertyForm(): MobileAddPropertyForm {
  return {
    postedAs: '',
    lookingTo: 'Rent',
    category: 'Residential',
    propertyType: '',
    bhk: '',
    contactPhone: '',
    contactEmail: '',
    location: { ...EMPTY_LOCATION },
    propertyName: '',
    bedrooms: '',
    bathrooms: '',
    balconies: '',
    carpetArea: '',
    builtUpArea: '',
    superBuiltUpArea: '',
    totalFloors: '',
    floorOn: '',
    duplex: '',
    availabilityStatus: '',
    propertyAge: '',
    furnishing: '',
    facing: '',
    hasRera: '',
    reraNumber: '',
    rent: '',
    securityDeposit: '',
    maintenance: '',
    maintenanceFreq: '', // Mobile defaults maintenanceFrequency to ""
    negotiable: '',
    availableFrom: '',
    tenantPref: '',
    lockInPeriod: '',
    agreementDuration: '',
    photos: [],
    otherRooms: [],
    coveredParking: 0,
    openParking: 0,
    description: '',
    ownershipType: '',
    propertyFeatures: [],
    amenities: [],
    openSides: '',
    overlooking: '',
    powerBackup: '',
  };
}

// ---------------------------------------------------------------------------
// Helper Functions
// ---------------------------------------------------------------------------

export function isLandType(propertyType: string): boolean {
  return (
    propertyType === 'Plot' ||
    propertyType === 'Land' ||
    propertyType === 'Plot / Land' ||
    propertyType === 'Commercial Land'
  );
}

export function isRentalLookingTo(lookingTo: LookingToOption | string): boolean {
  return lookingTo !== 'Resale' && lookingTo !== 'New';
}

export function isValidOwnerPhone(raw: string): boolean {
  const cleaned = String(raw || '').replace(/[\s\-()]/g, '').trim();
  if (!cleaned) return false;
  if (/^[6-9]\d{9}$/.test(cleaned)) return true;
  if (/^(?:\+?91)[6-9]\d{9}$/.test(cleaned)) return true;
  if (/^\+?91\d{10}$/.test(cleaned)) return false;
  if (/^\+\d{6,15}$/.test(cleaned)) return true;
  return false;
}

export function isValidEmail(raw: string): boolean {
  const v = String(raw || '').trim();
  if (!v) return true;
  return /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(v);
}

export function isValidIndianPincode(raw: string): boolean {
  return /^[1-9]\d{5}$/.test(String(raw || '').trim());
}

const RERA_PATTERN = /^[A-Z0-9](?:[A-Z0-9]|[/\-._() ](?![/\-._ ])){4,48}[A-Z0-9)]$/;

export function normalizeReraInput(raw: string): string {
  return String(raw || '').trim().replace(/\s+/g, ' ').toUpperCase();
}

export function isValidReraNumber(raw: string): boolean {
  const normalized = normalizeReraInput(raw);
  if (!normalized || !/\d/.test(normalized)) return false;
  return RERA_PATTERN.test(normalized);
}

export function formatBhkChip(bhk: string): string {
  return bhk.trim();
}

export function buildAddressLine(loc: Pick<
  PropertyLocationData,
  'houseNo' | 'societyName' | 'subLocality' | 'locality' | 'district' | 'city' | 'state'
>): string {
  return [
    loc.houseNo.trim(),
    loc.societyName.trim(),
    loc.subLocality.trim(),
    loc.locality.trim(),
    loc.district.trim() || loc.city.trim(),
    loc.state.trim(),
  ]
    .filter(Boolean)
    .join(', ');
}

export function formatPropertyTitle(
  form: Pick<MobileAddPropertyForm, 'propertyName' | 'category' | 'propertyType' | 'bhk' | 'location'>,
): string {
  const custom = form.propertyName.trim();
  if (custom) return custom.slice(0, 255);
  const bhkPart = form.category === 'Residential' && !isLandType(form.propertyType) ? form.bhk.trim() : '';
  const typePart = form.propertyType.trim() || 'Property';
  const locPart = form.location.locality.trim() || form.location.district.trim() || form.location.city.trim();
  return [bhkPart, typePart, locPart ? `in ${locPart}` : ''].filter(Boolean).join(' ').slice(0, 255) || 'Property';
}

export function isValidCoordinatePair(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function isCompleteLocation(loc: PropertyLocationData): boolean {
  return (
    isValidCoordinatePair(loc.latitude, loc.longitude) &&
    !(loc.latitude === 0 && loc.longitude === 0 && !loc.googlePlaceId && !loc.formattedAddress)
  );
}

// ---------------------------------------------------------------------------
// Location Cascade & Autocomplete Helpers (matching locationCascade.js)
// ---------------------------------------------------------------------------

function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function matchState(states: IndianStateOption[], query: string): IndianStateOption | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  return (
    states.find((s) => s.name.toLowerCase() === q) ||
    states.find((s) => s.code.toLowerCase() === q)
  );
}

export function selectStateCascade(
  prev: PropertyLocationData,
  rawState: string,
  stateCode = '',
  indianStates: IndianStateOption[] = [],
): PropertyLocationData {
  // Never trim on keystroke so multi-word state names (e.g. "Tamil Nadu") can be typed.
  const matched = matchState(indianStates, rawState);
  const resolvedCode = stateCode.trim() || matched?.code || '';
  if (sameName(prev.state, rawState)) {
    return {
      ...prev,
      state: rawState,
      stateCode: resolvedCode || prev.stateCode,
    };
  }
  return {
    ...prev,
    state: rawState,
    stateCode: resolvedCode,
    district: '',
    city: '',
    locality: '',
    pincode: '',
    subLocality: '',
  };
}

export function selectDistrictCascade(
  prev: PropertyLocationData,
  rawDistrict: string,
  cityName = '',
): PropertyLocationData {
  // Never trim on keystroke so multi-word district names (e.g. "Mumbai Suburban") work.
  if (sameName(prev.district, rawDistrict)) {
    return {
      ...prev,
      district: rawDistrict,
      city: cityName ? cityName.trim() : prev.city || rawDistrict,
    };
  }
  return {
    ...prev,
    district: rawDistrict,
    city: cityName ? cityName.trim() : rawDistrict.trim(),
    locality: '',
    pincode: '',
    subLocality: '',
  };
}

export function filterStates(states: IndianStateOption[], query: string): IndianStateOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return states;
  const prefix = states.filter((s) => s.name.toLowerCase().startsWith(q));
  const rest = states.filter(
    (s) =>
      !s.name.toLowerCase().startsWith(q) &&
      (s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)),
  );
  return [...prefix, ...rest];
}

export function visibleSuggestions<T>(
  items: T[],
  query = '',
  getLabel?: (item: T) => string,
  limit = 12,
): T[] {
  const q = query.trim().toLowerCase();
  if (q && getLabel && items.length === 1 && getLabel(items[0]).trim().toLowerCase() === q) {
    return [];
  }
  return items.slice(0, limit);
}

/**
 * Sync confirmed map place onto form location (matching mobile applyPickedPlaceToFormState):
 * - Never overwrites `societyName` with `establishment_name`.
 * - Never falls back `locality` to `sub_locality`.
 * - Validates `postal_code` with `isValidIndianPincode` (rejects `0xxxxx`).
 * - Clears stale `locality`, `pincode`, and `subLocality` when moving to a place in a different district/city or when omitted.
 */
export function applyPlaceResultToLocation(
  prev: PropertyLocationData,
  place: PlaceLocationResult,
): PropertyLocationData {
  const nextState = (place.state || prev.state || '').trim();
  const nextStateCode = (place.state_code || (place.state ? '' : prev.stateCode) || '').trim();
  const nextDistrict = (place.district || place.city || prev.district || '').trim();
  const nextCity = (place.city || place.district || prev.city || nextDistrict).trim();

  const movedCity =
    Boolean(prev.district.trim() && nextDistrict && !sameName(prev.district, nextDistrict)) ||
    Boolean(prev.city.trim() && nextCity && !sameName(prev.city, nextCity));

  const nextLocality = place.locality
    ? place.locality.trim()
    : movedCity
      ? ''
      : prev.locality.trim();
  const nextPincode =
    place.postal_code && isValidIndianPincode(place.postal_code)
      ? place.postal_code.trim()
      : movedCity
        ? ''
        : prev.pincode.trim();
  const nextSubLocality = place.sub_locality ? place.sub_locality.trim() : '';

  return {
    ...prev,
    state: nextState,
    stateCode: nextStateCode,
    district: nextDistrict,
    city: nextCity,
    locality: nextLocality,
    pincode: nextPincode,
    subLocality: nextSubLocality,
    societyName: prev.societyName,
    latitude: isValidCoordinatePair(place.latitude, place.longitude) ? place.latitude : prev.latitude,
    longitude: isValidCoordinatePair(place.latitude, place.longitude) ? place.longitude : prev.longitude,
    googlePlaceId: place.google_place_id ?? prev.googlePlaceId,
    formattedAddress: place.formatted_address ?? prev.formattedAddress,
  };
}

// ---------------------------------------------------------------------------
// Photo & File Validation Helpers
// ---------------------------------------------------------------------------

const ALLOWED_PHOTO_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_PHOTO_EXT = /\.(jpe?g|png|webp)$/i;
const EXT_TO_CANONICAL_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function photoExt(name: string): string {
  const m = /\.[a-z0-9]+$/i.exec((name || '').split(/[?#]/)[0].trim());
  return m ? m[0].toLowerCase() : '';
}

function normalizeDeclaredPhotoMime(type: string | undefined): string {
  const raw = (type || '').toLowerCase().split(';')[0].trim();
  if (raw === 'image/jpg' || raw === 'image/pjpeg') return 'image/jpeg';
  return raw;
}

export function sniffImageMimeFromBytes(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function validatePhotoFile(file: File): string | null {
  const ext = photoExt(file.name || '');
  const mime = normalizeDeclaredPhotoMime(file.type);
  if (ext === '.jfif' || ext === '.heic' || ext === '.heif' || mime === 'image/heic' || mime === 'image/heif') {
    return `${file.name}: Unsupported image format (${ext || mime}). Only JPG, PNG, or WEBP images are supported — please convert and upload one.`;
  }
  const extMime = EXT_TO_CANONICAL_MIME[ext];
  if (!extMime && !ALLOWED_PHOTO_MIME.has(mime)) {
    return `${file.name}: Only JPG, PNG, or WEBP images are supported.`;
  }
  if (ext && !extMime) {
    return `${file.name}: Unsupported file extension (${ext}). Please choose a JPG, PNG, or WEBP image.`;
  }
  if (mime && !ALLOWED_PHOTO_MIME.has(mime)) {
    return `${file.name}: Unsupported image type (${mime}). Only JPG, PNG, or WEBP images are supported.`;
  }
  if (extMime && mime && extMime !== mime) {
    return `${file.name}: File extension (${ext}) does not match image type (${mime}).`;
  }
  if (file.size <= 0) {
    return `${file.name}: Image file is empty.`;
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return `${file.name}: Each photo must be 1 MB or smaller.`;
  }
  return null;
}

export async function validatePhotoFileSignature(file: File): Promise<string | null> {
  const basic = validatePhotoFile(file);
  if (basic) return basic;
  if (typeof file.slice !== 'function') return null;
  const buf = await file.slice(0, 16).arrayBuffer();
  const detected = sniffImageMimeFromBytes(new Uint8Array(buf));
  if (!detected) {
    return `${file.name}: File content is not a valid JPG, PNG, or WEBP image.`;
  }
  const ext = photoExt(file.name || '');
  const extMime = EXT_TO_CANONICAL_MIME[ext];
  const declared = normalizeDeclaredPhotoMime(file.type);
  if (extMime && extMime !== detected) {
    return `${file.name}: File content does not match the ${ext} extension.`;
  }
  if (declared && declared !== detected) {
    return `${file.name}: File content does not match image type (${declared}).`;
  }
  return null;
}

export function orderPhotosWithCoverFirst(photos: AddPropertyPhotoItem[]): AddPropertyPhotoItem[] {
  if (!photos.length) return [];
  const coverIdx = photos.findIndex((p) => p.isCover);
  const normalized = photos.map((p, idx) => ({
    ...p,
    isCover: coverIdx >= 0 ? idx === coverIdx : idx === 0,
  }));
  if (coverIdx > 0) {
    const [cover] = normalized.splice(coverIdx, 1);
    normalized.unshift(cover);
  }
  return normalized;
}

export function createClientUploadId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `photo-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function uploadKeyFor(photo: AddPropertyPhotoItem): string {
  return photo.clientUploadId || photo.id;
}

// ---------------------------------------------------------------------------
// Validation (matching mobile validateStep(step))
// ---------------------------------------------------------------------------

export type AddPropertyErrors = Record<string, string>;

export function validateAddPropertyStep(
  step: number,
  form: MobileAddPropertyForm,
  options?: { isEditing?: boolean; indianStates?: IndianStateOption[] },
): AddPropertyErrors {
  const errors: AddPropertyErrors = {};
  const isEditing = Boolean(options?.isEditing);
  const indianStates = options?.indianStates || [];

  if (step === 1) {
    if (!isEditing && form.postedAs !== 'OWNER' && form.postedAs !== 'MEDIATOR') {
      errors.postedAs = 'Please select whether you are posting as Owner or Mediator';
    }
    if (!form.propertyType) {
      errors.propertyType = 'Please select a property type';
    }
    if (
      form.category === 'Residential' &&
      !isLandType(form.propertyType) &&
      !form.bhk &&
      !(isEditing && form.bedrooms === '0')
    ) {
      errors.bhk = 'Please select a BHK configuration';
    }
    if (!isValidOwnerPhone(form.contactPhone)) {
      errors.contactPhone = 'Please enter a valid 10-digit Indian mobile number (or +country code)';
    }
    if (form.contactEmail.trim() && !isValidEmail(form.contactEmail)) {
      errors.contactEmail = 'Please enter a valid email address';
    }
  }

  if (step === 2) {
    const stateTrim = form.location.state.trim();
    if (!stateTrim) {
      errors.state = 'State is required';
    } else if (stateTrim.length > MAX_STATE_LENGTH) {
      errors.state = `State must be ${MAX_STATE_LENGTH} characters or fewer`;
    } else if (indianStates.length > 0 && !matchState(indianStates, stateTrim)) {
      errors.state = 'Select a state or union territory from the list';
    }
    const districtTrim = form.location.district.trim();
    if (!districtTrim) {
      errors.district = 'District is required';
    } else if (districtTrim.length > MAX_DISTRICT_LENGTH) {
      errors.district = `District must be ${MAX_DISTRICT_LENGTH} characters or fewer`;
    }
    const cityTrim = form.location.city.trim();
    if (cityTrim.length > MAX_CITY_LENGTH) {
      errors.district = `City must be ${MAX_CITY_LENGTH} characters or fewer`;
    }
    const localityTrim = form.location.locality.trim();
    if (!localityTrim) {
      errors.locality = 'Locality is required';
    } else if (localityTrim.length > MAX_LOCALITY_LENGTH) {
      errors.locality = `Locality must be ${MAX_LOCALITY_LENGTH} characters or fewer`;
    }
    if (form.location.subLocality.trim().length > MAX_LOCALITY_LENGTH) {
      errors.subLocality = `Sub-locality must be ${MAX_LOCALITY_LENGTH} characters or fewer`;
    }
    if (form.location.societyName.trim().length > MAX_LOCALITY_LENGTH) {
      errors.societyName = `Society name must be ${MAX_LOCALITY_LENGTH} characters or fewer`;
    }
    if (form.location.houseNo.trim().length > MAX_HOUSE_NO_LENGTH) {
      errors.houseNo = `House no. must be ${MAX_HOUSE_NO_LENGTH} characters or fewer`;
    }
    if (form.location.landmark.trim().length > MAX_LOCALITY_LENGTH) {
      errors.landmark = `Landmark must be ${MAX_LOCALITY_LENGTH} characters or fewer`;
    }
    if (buildAddressLine(form.location).length > MAX_ADDRESS_LINE_LENGTH) {
      errors.addressLine = `Combined address details must be ${MAX_ADDRESS_LINE_LENGTH} characters or fewer`;
    }
    const pinTrim = form.location.pincode.trim();
    if (!pinTrim) {
      errors.pincode = 'Pincode is required';
    } else if (!isValidIndianPincode(pinTrim)) {
      errors.pincode = 'Please enter a valid 6-digit Indian pincode.';
    }
    if (!isEditing && !isCompleteLocation(form.location)) {
      errors.mapLocation = "Please set the property's exact location on the map before publishing.";
    }
  }

  if (step === 3) {
    // Areas are stored as whole sq.ft (backend integer fields): a decimal is
    // reported to the owner instead of being rounded behind their back.
    const carpetError = areaFieldError(form.carpetArea, 'carpet area', true);
    if (carpetError) errors.carpetArea = carpetError;
    const builtUpError = areaFieldError(form.builtUpArea, 'built-up area', false);
    if (builtUpError) errors.builtUpArea = builtUpError;
    const sbuError = areaFieldError(form.superBuiltUpArea, 'super built-up area', false);
    if (sbuError) errors.superBuiltUpArea = sbuError;

    if (!isLandType(form.propertyType)) {
      const totalFloorsNum = Number(form.totalFloors);
      if (!form.totalFloors.trim() || !Number.isInteger(totalFloorsNum) || totalFloorsNum < 1 || totalFloorsNum > 65535) {
        errors.totalFloors = 'Enter valid total floors (1 or more)';
      }
      const floorTrim = form.floorOn.trim();
      if (!floorTrim) {
        errors.floorOn = 'Property on floor is required';
      } else if (/^-?\d+$/.test(floorTrim)) {
        const floorNum = Number(floorTrim);
        if (floorNum < 0) {
          errors.floorOn = 'Enter a valid floor number';
        } else if (Number.isInteger(totalFloorsNum) && totalFloorsNum >= 1 && floorNum > totalFloorsNum) {
          errors.floorOn = 'Property floor cannot exceed total floors';
        }
      }
    }

    if (form.hasRera === 'Yes') {
      if (!form.reraNumber.trim()) {
        errors.reraNumber = 'Enter the RERA registration number.';
      } else if (!isValidReraNumber(form.reraNumber)) {
        errors.reraNumber = 'Enter a valid RERA registration number (6-50 letters, digits and / - . _ ( ) only).';
      }
    }
  }

  if (step === 4) {
    const priceNum = Number(form.rent);
    if (!form.rent.trim() || !Number.isFinite(priceNum) || priceNum < 1 || priceNum > MAX_PRICE_RUPEES) {
      if (form.lookingTo === 'Resale') {
        errors.rent = 'Enter a valid resale price (₹1 or more)';
      } else if (form.lookingTo === 'New') {
        errors.rent = 'Enter a valid expected price (₹1 or more)';
      } else if (form.lookingTo === 'Lease') {
        errors.rent = 'Enter a valid lease amount (₹1 or more)';
      } else {
        errors.rent = 'Enter a valid monthly rent amount (₹1 or more)';
      }
    }

    if (isRentalLookingTo(form.lookingTo)) {
      const depNum = Number(form.securityDeposit);
      if (!form.securityDeposit.trim() || !Number.isFinite(depNum) || depNum < 1 || depNum > MAX_PRICE_RUPEES) {
        errors.securityDeposit = 'Security deposit amount is required';
      }
      if (!form.availableFrom.trim()) {
        errors.availableFrom = 'Available from date is required';
      }
    } else if (form.securityDeposit.trim()) {
      const tokenNum = Number(form.securityDeposit);
      if (!Number.isFinite(tokenNum) || tokenNum < 0 || tokenNum > MAX_PRICE_RUPEES) {
        errors.securityDeposit = 'Enter a valid booking / token amount';
      }
    }

    if (form.maintenance.trim()) {
      const mNum = Number(form.maintenance);
      if (!Number.isFinite(mNum) || mNum < 0 || mNum > MAX_PRICE_RUPEES) {
        errors.maintenance = 'Enter valid maintenance charges';
      }
    }
  }

  if (step === 5) {
    if (form.photos.length === 0) {
      errors.photos = 'Please add at least one property photo';
    }
    if (!Number.isInteger(form.coveredParking) || form.coveredParking < 0 || form.coveredParking > MAX_PARKING_SLOTS) {
      errors.coveredParking = `Covered parking must be between 0 and ${MAX_PARKING_SLOTS}`;
    }
    if (!Number.isInteger(form.openParking) || form.openParking < 0 || form.openParking > MAX_PARKING_SLOTS) {
      errors.openParking = `Open parking must be between 0 and ${MAX_PARKING_SLOTS}`;
    }
    if (form.description.trim().length < 10) {
      errors.description = 'Please add a description (at least 10 characters)';
    }
  }

  return errors;
}

export function validateAllAddPropertySteps(
  form: MobileAddPropertyForm,
  options?: { isEditing?: boolean; indianStates?: IndianStateOption[] },
): { firstInvalidStep: number | null; errors: AddPropertyErrors } {
  for (const step of [1, 2, 3, 4, 5]) {
    const errs = validateAddPropertyStep(step, form, options);
    if (Object.keys(errs).length > 0) {
      return { firstInvalidStep: step, errors: errs };
    }
  }
  return { firstInvalidStep: null, errors: {} };
}

// ---------------------------------------------------------------------------
// Enum / Duration / Payload Mappers (matching mobile owner.js)
// ---------------------------------------------------------------------------

const TRANSACTION_TYPE_MAP: Record<LookingToOption, string> = {
  New: 'BUY',
  Rent: 'RENT',
  Resale: 'RESALE',
  Lease: 'LEASE',
};

const REVERSE_TRANSACTION_MAP: Record<string, LookingToOption> = {
  BUY: 'New',
  RENT: 'Rent',
  RESALE: 'Resale',
  LEASE: 'Lease',
};

const PROPERTY_TYPE_ENUM_MAP: Record<string, string> = {
  Apartment: 'APARTMENT',
  'Studio Apartment': 'APARTMENT',
  'Builder Floor': 'APARTMENT',
  'Home / Villa': 'VILLA',
  Villa: 'VILLA',
  House: 'HOUSE',
  Plot: 'PLOT',
  Land: 'AGRICULTURAL_LAND',
  'Agricultural Land': 'AGRICULTURAL_LAND',
};

const REVERSE_PROPERTY_TYPE_MAP: Record<string, { category: PropertyCategoryOption; propertyType: string }> = {
  APARTMENT: { category: 'Residential', propertyType: 'Apartment' },
  VILLA: { category: 'Residential', propertyType: 'Home / Villa' },
  HOUSE: { category: 'Residential', propertyType: 'Home / Villa' },
  PLOT: { category: 'Residential', propertyType: 'Plot' },
  AGRICULTURAL_LAND: { category: 'Residential', propertyType: 'Land' },
  COMMERCIAL: { category: 'Commercial', propertyType: 'Office' },
};

const CONSTRUCTION_STATUS_MAP: Record<string, string> = {
  'Ready to Move': 'READY_TO_MOVE',
  'Under Construction': 'UNDER_CONSTRUCTION',
  'New Launch': 'NEW_LAUNCH',
};

const REVERSE_CONSTRUCTION_MAP: Record<string, string> = {
  READY_TO_MOVE: 'Ready to Move',
  UNDER_CONSTRUCTION: 'Under Construction',
  NEW_LAUNCH: 'New Launch',
};

// The backend stores and accepts property_age_band as these exact labels
// (schemas.py _AGE_BANDS, en dash). Every known spelling maps to one of them:
// the canonical labels, hyphen variants, and the legacy codes an earlier
// website build sent (which the backend rejected with a 422).
const PROPERTY_AGE_ALIASES: Record<string, (typeof PROPERTY_AGE_OPTIONS)[number]> = {
  '0–1 Year': '0–1 Year',
  '0-1 Year': '0–1 Year',
  '0_1': '0–1 Year',
  '1–5 Years': '1–5 Years',
  '1-5 Years': '1–5 Years',
  '1_5': '1–5 Years',
  '5–10 Years': '5–10 Years',
  '5-10 Years': '5–10 Years',
  '5_10': '5–10 Years',
  '10+ Years': '10+ Years',
  '10_PLUS': '10+ Years',
};

/**
 * Canonical property-age label for a form or API value.
 * Returns '' for empty input. An unrecognised non-empty value is returned
 * unchanged (never dropped), so saving a listing can never silently clear its
 * stored age; the backend validates it.
 */
export function normalizePropertyAgeLabel(value: string | null | undefined): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  return PROPERTY_AGE_ALIASES[raw] ?? raw;
}

const REVERSE_FURNISHING_MAP: Record<string, string> = {
  UNFURNISHED: 'Unfurnished',
  SEMI_FURNISHED: 'Semi-Furnished',
  FURNISHED: 'Furnished',
  Unfurnished: 'Unfurnished',
  'Semi-Furnished': 'Semi-Furnished',
  Furnished: 'Furnished',
};

const REVERSE_POWER_BACKUP_MAP: Record<string, string> = {
  NONE: 'None',
  PARTIAL: 'Partial',
  FULL: 'Full',
  None: 'None',
  Partial: 'Partial',
  Full: 'Full',
};

const REVERSE_OWNERSHIP_MAP: Record<string, string> = {
  FREEHOLD: 'Freehold',
  LEASEHOLD: 'Leasehold',
  COOPERATIVE_SOCIETY: 'Co-operative Society',
  'CO-OPERATIVE_SOCIETY': 'Co-operative Society',
  POWER_OF_ATTORNEY: 'Power of Attorney',
  Freehold: 'Freehold',
  Leasehold: 'Leasehold',
  'Co-operative Society': 'Co-operative Society',
  'Power of Attorney': 'Power of Attorney',
};

const REVERSE_MAINT_FREQ_MAP: Record<string, string> = {
  MONTHLY: 'Monthly',
  QUARTERLY: 'Quarterly',
  YEARLY: 'Yearly',
  Monthly: 'Monthly',
  Quarterly: 'Quarterly',
  Yearly: 'Yearly',
};

const REVERSE_TENANT_PREF_MAP: Record<string, string> = {
  FAMILY: 'Family',
  BACHELOR: 'Bachelor',
  COMPANY: 'Company',
  ANY: 'Any',
  Family: 'Family',
  Bachelor: 'Bachelor',
  Company: 'Company',
  Any: 'Any',
};

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function formatAvailableDateFromBackend(val: string | null | undefined): string {
  const s = String(val || '').trim();
  if (!s) return '';
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const mon = MONTHS_SHORT[parseInt(m[2], 10) - 1];
    if (mon) return `${m[3]} ${mon} ${m[1]}`;
  }
  return s;
}

export function toPropertyTypeEnum(category: PropertyCategoryOption, propertyType: string): string {
  if (category === 'Commercial') return 'COMMERCIAL';
  return PROPERTY_TYPE_ENUM_MAP[propertyType] || 'APARTMENT';
}

export function toPropertySubtype(category: PropertyCategoryOption, propertyType: string): string | null {
  if (category === 'Commercial') return propertyType || null;
  if (propertyType === 'Builder Floor' || propertyType === 'Studio Apartment') return propertyType;
  return null;
}

export function parseChipInt(val: string): number | null {
  const s = String(val || '').trim();
  if (!s) return null;
  const m = s.match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
}

const MAX_AREA_SQFT = 4294967295;

/** Validation message for an area input, or null when valid. */
export function areaFieldError(val: string, label: string, required: boolean): string | null {
  const s = String(val || '').trim();
  if (!s) return required ? `Enter a valid ${label} in sq.ft` : null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 1 || n > MAX_AREA_SQFT) return `Enter a valid ${label} in sq.ft`;
  if (!Number.isInteger(n)) return `Enter the ${label} in whole sq.ft (no decimals)`;
  return null;
}

/**
 * Whole-number area for the API, or null. A decimal yields null rather than a
 * rounded value; validateAddPropertyStep blocks submission before that.
 */
export function parseWholeArea(val: string): number | null {
  const s = String(val || '').trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isInteger(n) && n >= 1 && n <= MAX_AREA_SQFT ? n : null;
}

export function parsePositiveFloat(val: string): number | null {
  const s = String(val || '').trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function parsePositiveInt(val: string): number | null {
  const s = String(val || '').trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n) : null;
}

export function durationToMonths(val: string): number | null {
  const s = String(val || '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'none') return 0;
  const m = s.match(/^(\d+)\s*(months?|mos?|years?|yrs?)?$/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return m[2] && m[2].startsWith('y') ? n * 12 : n;
}

export function monthsToDuration(months: number | null | undefined): string {
  if (months === null || months === undefined) return '';
  if (months === 0) return 'None';
  if (months === 11) return '11 Months';
  if (months === 6) return '6 Months';
  if (months === 12) return '1 Year';
  if (months % 12 === 0) return `${months / 12} Years`;
  return `${months} Months`;
}

export function buildAddPropertyPayload(
  form: MobileAddPropertyForm,
): OwnerListingWritePayload {
  const transactionType = TRANSACTION_TYPE_MAP[form.lookingTo] || 'RENT';
  const rental = transactionType === 'RENT' || transactionType === 'LEASE';
  const land = isLandType(form.propertyType);
  const propertyType = toPropertyTypeEnum(form.category, form.propertyType);

  const bedroomsVal = !land
    ? parseChipInt(form.bedrooms) ?? (form.category === 'Residential' ? parseChipInt(form.bhk) : null)
    : null;
  const bathroomsVal = !land ? parseChipInt(form.bathrooms) : null;
  const balconiesVal = !land ? parseChipInt(form.balconies) : null;
  const areaVal = parseWholeArea(form.carpetArea);
  const totalFloorsVal = !land ? parsePositiveInt(form.totalFloors) : null;

  const hasCoords = isCompleteLocation(form.location);
  const hasReraBool = form.hasRera === 'Yes' ? true : form.hasRera === 'No' ? false : null;
  const reraNum = hasReraBool === true && form.reraNumber.trim() ? normalizeReraInput(form.reraNumber) : null;

  const addressLine = buildAddressLine(form.location);

  const payload: OwnerListingWritePayload = {
    posted_as: form.postedAs === 'MEDIATOR' ? 'MEDIATOR' : 'OWNER',
    title: formatPropertyTitle(form),
    transaction_type: transactionType,
    property_type: propertyType,
    property_subtype: toPropertySubtype(form.category, form.propertyType),
    price_rupees: Math.round(Number(form.rent || 0)),
    // Rent is monthly; Sale, Resale and Lease are one-time totals (a lease is never monthly rent).
    price_period: pricePeriodFor(transactionType),
    description: form.description.trim() || null,
    construction_status: CONSTRUCTION_STATUS_MAP[form.availabilityStatus] || null,
    locality: form.location.locality.trim(),
    city: (form.location.city || form.location.district).trim(),
    district: form.location.district.trim() || null,
    state: form.location.state.trim() || null,
    state_code: form.location.stateCode.trim() || null,
    pincode: form.location.pincode.trim(),
    address_line: addressLine || null,
    sub_locality: form.location.subLocality.trim() || null,
    society_name: form.location.societyName.trim() || null,
    house_no: form.location.houseNo.trim() || null,
    landmark: form.location.landmark.trim() || null,
    area_value: areaVal,
    area_unit: areaVal ? 'sqft' : null,
    bedrooms: bedroomsVal,
    bathrooms: bathroomsVal,
    balconies: balconiesVal,
    built_up_area: parseWholeArea(form.builtUpArea),
    super_built_up_area: parseWholeArea(form.superBuiltUpArea),
    total_floors: totalFloorsVal,
    floor_on: !land && form.floorOn.trim() ? form.floorOn.trim().slice(0, 10) : null,
    is_duplex: !land && form.duplex ? form.duplex === 'Yes' : null,
    property_age_band: normalizePropertyAgeLabel(form.propertyAge) || null,
    furnishing: !land && form.furnishing ? form.furnishing : null,
    facing: form.facing || null,
    covered_parking: form.coveredParking,
    open_parking: form.openParking,
    open_sides: form.openSides || null,
    overlooking: form.overlooking || null,
    power_backup: form.powerBackup || null,
    ownership_type: form.ownershipType || null,
    contact_phone: form.contactPhone.trim() || null,
    contact_email: form.contactEmail.trim() || null,
    has_rera: hasReraBool,
    rera_number: reraNum,
    other_rooms: !land ? [...form.otherRooms] : [],
    amenities: [...form.amenities],
    property_features: [...form.propertyFeatures],
    rent_terms: rental
      ? {
          security_deposit_rupees: parsePositiveInt(form.securityDeposit),
          maintenance_rupees: parsePositiveInt(form.maintenance),
          maintenance_period: form.maintenance.trim() ? form.maintenanceFreq || null : null,
          is_negotiable: form.negotiable ? form.negotiable === 'Yes' : null,
          available_from: form.availableFrom || null,
          tenant_preference: form.tenantPref || null,
          lock_in_months: durationToMonths(form.lockInPeriod),
          agreement_months: durationToMonths(form.agreementDuration),
        }
      : null,
  };

  // CRITICAL: Only attach location coordinate fields when a real pin exists.
  // Backend PATCH rejects `latitude: null` / `longitude: null` with 422.
  if (hasCoords) {
    payload.latitude = form.location.latitude;
    payload.longitude = form.location.longitude;
    payload.google_place_id = form.location.googlePlaceId || null;
    payload.formatted_address = form.location.formattedAddress || null;
  }

  return payload;
}

export function buildUpdatePropertyPayload(
  form: MobileAddPropertyForm,
): OwnerListingWritePayload {
  const payload = buildAddPropertyPayload(form);
  // posted_as is immutable after listing creation and must never be sent on PATCH
  delete payload.posted_as;
  return payload;
}

// ---------------------------------------------------------------------------
// Edit Mode Hydration (matching mobile toEditForm)
// ---------------------------------------------------------------------------

function chipFromInt(n: number | null | undefined, options: readonly string[]): string {
  if (n === null || n === undefined) return '';
  const exact = String(n);
  if (options.includes(exact)) return exact;
  const plus = options.find((o) => o.endsWith('+'));
  if (plus) {
    const cap = parseInt(plus, 10);
    if (n >= cap) return plus;
  }
  return exact;
}

function bhkFromBedrooms(bedrooms: number | null | undefined, subtype?: string | null): string {
  if (!bedrooms) return '';
  if (subtype === 'Studio Apartment' && bedrooms === 1) return '1 BHK';
  if (bedrooms >= 5) return '4+ BHK';
  return `${bedrooms} BHK`;
}

export function toEditForm(detail: OwnerListingOut): MobileAddPropertyForm {
  const form = createEmptyAddPropertyForm();

  form.postedAs = String(detail.posted_as || '').trim().toUpperCase() === 'MEDIATOR' ? 'MEDIATOR' : 'OWNER';
  form.lookingTo = REVERSE_TRANSACTION_MAP[detail.transaction_type] || 'Rent';

  const subtype = (detail.property_subtype || '').trim();
  if (subtype && (COMMERCIAL_TYPES as readonly string[]).includes(subtype)) {
    form.category = 'Commercial';
    form.propertyType = subtype;
  } else if (subtype && (RESIDENTIAL_TYPES as readonly string[]).includes(subtype)) {
    form.category = 'Residential';
    form.propertyType = subtype;
  } else {
    const mapped = REVERSE_PROPERTY_TYPE_MAP[detail.property_type] || {
      category: 'Residential' as PropertyCategoryOption,
      propertyType: 'Apartment',
    };
    form.category = mapped.category;
    form.propertyType = mapped.propertyType;
  }

  if (form.category === 'Residential' && !isLandType(form.propertyType)) {
    form.bhk = bhkFromBedrooms(detail.bedrooms, subtype);
  }
  form.contactPhone = detail.contact_phone || '';
  form.contactEmail = detail.contact_email || '';

  form.location = {
    state: detail.state || '',
    stateCode: detail.state_code || '',
    district: detail.district || detail.city || '',
    city: detail.city || detail.district || '',
    locality: detail.locality || '',
    pincode: detail.pincode || '',
    subLocality: detail.sub_locality || '',
    societyName: detail.society_name || '',
    houseNo: detail.house_no || '',
    landmark: detail.landmark || '',
    latitude: detail.latitude ?? null,
    longitude: detail.longitude ?? null,
    googlePlaceId: detail.google_place_id ?? null,
    formattedAddress: detail.formatted_address ?? null,
  };

  form.propertyName = detail.title || '';
  form.bedrooms = chipFromInt(detail.bedrooms, BEDROOMS_OPTIONS);
  form.bathrooms = chipFromInt(detail.bathrooms, BATHROOMS_OPTIONS);
  form.balconies = chipFromInt(detail.balconies, BALCONIES_OPTIONS);
  form.carpetArea = detail.area_value != null ? String(detail.area_value) : '';
  form.builtUpArea = detail.built_up_area != null ? String(detail.built_up_area) : '';
  form.superBuiltUpArea = detail.super_built_up_area != null ? String(detail.super_built_up_area) : '';
  form.totalFloors = detail.total_floors != null ? String(detail.total_floors) : '';
  form.floorOn = detail.floor_on || '';
  form.duplex = detail.is_duplex === true ? 'Yes' : detail.is_duplex === false ? 'No' : '';
  form.availabilityStatus = detail.construction_status ? REVERSE_CONSTRUCTION_MAP[detail.construction_status] || '' : '';
  form.propertyAge = normalizePropertyAgeLabel(detail.property_age_band);
  form.furnishing = detail.furnishing ? REVERSE_FURNISHING_MAP[detail.furnishing] || detail.furnishing : '';
  form.facing = detail.facing || '';
  form.hasRera = detail.has_rera === true ? 'Yes' : detail.has_rera === false ? 'No' : '';
  form.reraNumber = detail.rera_number || '';

  form.rent = detail.price_paise ? String(Math.round(detail.price_paise / 100)) : '';
  if (detail.rent_terms) {
    form.securityDeposit =
      detail.rent_terms.security_deposit_paise != null
        ? String(Math.round(detail.rent_terms.security_deposit_paise / 100))
        : '';
    form.maintenance =
      detail.rent_terms.maintenance_paise != null
        ? String(Math.round(detail.rent_terms.maintenance_paise / 100))
        : '';
    const mp = detail.rent_terms.maintenance_period;
    form.maintenanceFreq = mp ? REVERSE_MAINT_FREQ_MAP[mp.toUpperCase()] || REVERSE_MAINT_FREQ_MAP[mp] || mp : '';
    form.negotiable =
      detail.rent_terms.is_negotiable === true ? 'Yes' : detail.rent_terms.is_negotiable === false ? 'No' : '';
    form.availableFrom = formatAvailableDateFromBackend(detail.rent_terms.available_from);
    const tp = detail.rent_terms.tenant_preference;
    form.tenantPref = tp ? REVERSE_TENANT_PREF_MAP[tp.toUpperCase()] || REVERSE_TENANT_PREF_MAP[tp] || tp : '';
    form.lockInPeriod = monthsToDuration(detail.rent_terms.lock_in_months);
    form.agreementDuration = monthsToDuration(detail.rent_terms.agreement_months);
  }

  form.otherRooms = Array.isArray(detail.other_rooms) ? [...detail.other_rooms] : [];
  form.coveredParking = detail.covered_parking ?? 0;
  form.openParking = detail.open_parking ?? 0;
  form.description = detail.description || '';

  const own = detail.ownership_type;
  form.ownershipType = own ? REVERSE_OWNERSHIP_MAP[own.toUpperCase()] || REVERSE_OWNERSHIP_MAP[own] || own : '';
  form.propertyFeatures = Array.isArray(detail.property_features) ? [...detail.property_features] : [];
  form.amenities = Array.isArray(detail.amenities) ? [...detail.amenities] : [];
  form.openSides = detail.open_sides || '';
  form.overlooking = detail.overlooking || '';
  const pb = detail.power_backup;
  form.powerBackup = pb ? REVERSE_POWER_BACKUP_MAP[pb.toUpperCase()] || REVERSE_POWER_BACKUP_MAP[pb] || pb : '';

  const photos = Array.isArray(detail.photos) ? detail.photos : [];
  form.photos = orderPhotosWithCoverFirst(
    photos.map((p, idx) => {
      const legacy = p as { photo_id?: number; image_url?: string };
      const pid = p.id ?? legacy.photo_id ?? idx + 1;
      const url = p.url || legacy.image_url || '';
      return {
        id: `remote-${pid}`,
        category: ((PHOTO_CATEGORIES as readonly string[]).includes(p.category || '')
          ? p.category
          : 'Living Room') as PhotoCategoryOption,
        previewUrl: url,
        originalUrl: url,
        isCover: p.is_cover ?? idx === 0,
        uploadedPhotoId: pid,
        moderationStatus: p.moderation_status,
        moderationReason: p.moderation_reason ?? null,
      };
    }),
  );

  return form;
}

// ---------------------------------------------------------------------------
// Draft Serialization Helpers (supports both website & mobile draft schemas)
// ---------------------------------------------------------------------------

export function collectFormSnapshot(form: MobileAddPropertyForm): Record<string, unknown> {
  return {
    ...form,
    photos: form.photos.map((p) => ({
      id: p.id,
      category: p.category,
      isCover: p.isCover,
      uploadedPhotoId: p.uploadedPhotoId ?? null,
      clientUploadId: p.clientUploadId ?? p.id,
      originalUrl: p.originalUrl ?? (p.previewUrl.startsWith('http') ? p.previewUrl : undefined),
      previewUrl: p.previewUrl.startsWith('blob:') ? '' : p.previewUrl,
    })),
  };
}

export function normalizeDraftSnapshot(raw: unknown): { form: MobileAddPropertyForm; step: number } | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const empty = createEmptyAddPropertyForm();

  const source = (obj.form && typeof obj.form === 'object' ? obj.form : obj) as Record<string, unknown>;
  const stepNum =
    typeof obj.step === 'number' && obj.step >= 1 && obj.step <= 7
      ? obj.step
      : typeof source.currentStep === 'number' && source.currentStep >= 1 && source.currentStep <= 7
        ? source.currentStep
        : 1;

  // Support website nested `location`, mobile `propertyLocation`, or flat mobile keys
  const nestedLoc = (source.location && typeof source.location === 'object'
    ? source.location
    : source.propertyLocation && typeof source.propertyLocation === 'object'
      ? source.propertyLocation
      : {}) as Record<string, unknown>;

  const rawPhotosList = Array.isArray(source.photos)
    ? source.photos
    : Array.isArray(source.photosList)
      ? source.photosList
      : [];

  const rawPostedAs = String(source.postedAs ?? source.posted_as ?? '').trim().toUpperCase();

  const form: MobileAddPropertyForm = {
    ...empty,
    postedAs: (rawPostedAs === 'OWNER' || rawPostedAs === 'MEDIATOR' ? rawPostedAs : '') as PostedAsOption | '',
    lookingTo: (['New', 'Rent', 'Resale', 'Lease'].includes(String(source.lookingTo || ''))
      ? String(source.lookingTo)
      : source.purpose === 'Sell'
        ? 'New'
        : source.purpose === 'Resale' || source.purpose === 'Lease' || source.purpose === 'Rent'
          ? String(source.purpose)
          : 'Rent') as LookingToOption,
    category: (source.category === 'Commercial' ? 'Commercial' : 'Residential') as PropertyCategoryOption,
    propertyType: String(source.propertyType || ''),
    bhk: String(source.bhk || ''),
    contactPhone: String(source.contactPhone ?? source.phoneNumber ?? source.phone ?? ''),
    contactEmail: String(source.contactEmail ?? source.email ?? ''),
    location: {
      state: String(nestedLoc.state ?? source.state ?? ''),
      stateCode: String(nestedLoc.stateCode ?? source.stateCode ?? ''),
      district: String(nestedLoc.district ?? source.district ?? ''),
      city: String(nestedLoc.city ?? source.city ?? ''),
      locality: String(nestedLoc.locality ?? source.locality ?? ''),
      pincode: String(nestedLoc.pincode ?? source.pincode ?? ''),
      subLocality: String(nestedLoc.subLocality ?? source.subLocality ?? ''),
      societyName: String(nestedLoc.societyName ?? source.apartmentSociety ?? source.society ?? ''),
      houseNo: String(nestedLoc.houseNo ?? source.houseNo ?? ''),
      landmark: String(nestedLoc.landmark ?? source.landmark ?? ''),
      latitude: typeof nestedLoc.latitude === 'number' ? nestedLoc.latitude : null,
      longitude: typeof nestedLoc.longitude === 'number' ? nestedLoc.longitude : null,
      googlePlaceId: typeof nestedLoc.googlePlaceId === 'string' ? nestedLoc.googlePlaceId : null,
      formattedAddress: typeof nestedLoc.formattedAddress === 'string' ? nestedLoc.formattedAddress : null,
    },
    propertyName: String(source.propertyName ?? ''),
    bedrooms: String(source.bedrooms ?? ''),
    bathrooms: String(source.bathrooms ?? ''),
    balconies: String(source.balconies ?? ''),
    carpetArea: String(source.carpetArea ?? ''),
    builtUpArea: String(source.builtUpArea ?? ''),
    superBuiltUpArea: String(source.superBuiltUpArea ?? ''),
    totalFloors: String(source.totalFloors ?? ''),
    floorOn: String(source.floorOn ?? source.floor ?? ''),
    duplex:
      source.duplex === 'Yes' || source.duplex === true
        ? 'Yes'
        : source.duplex === 'No'
          ? 'No'
          : '',
    availabilityStatus: String(source.availabilityStatus ?? source.availability ?? ''),
    propertyAge: String(source.propertyAge ?? ''),
    furnishing: String(source.furnishing ?? ''),
    facing: String(source.propertyFacing ?? source.facing ?? ''),
    hasRera:
      source.hasRera === 'Yes' || source.hasRera === 'No' ? (source.hasRera as 'Yes' | 'No') : '',
    reraNumber: String(source.reraNumber ?? ''),
    rent: String(source.rent ?? source.monthlyRent ?? source.price ?? ''),
    securityDeposit: String(source.securityDeposit ?? source.bookingAmount ?? ''),
    maintenance: String(source.maintenance ?? source.maintenanceCharges ?? ''),
    maintenanceFreq: String(source.maintenanceFreq ?? source.maintenanceFrequency ?? ''),
    negotiable:
      source.negotiable === 'Yes' ||
      source.rentNegotiable === 'Yes' ||
      source.negotiable === true
        ? 'Yes'
        : source.negotiable === 'No' || source.rentNegotiable === 'No'
          ? 'No'
          : '',
    availableFrom: String(source.availableFrom ?? ''),
    tenantPref: Array.isArray(source.tenantPreference)
      ? String(source.tenantPreference[0] || '')
      : String(source.tenantPref ?? source.tenantPreference ?? ''),
    lockInPeriod: String(source.lockInPeriod ?? ''),
    agreementDuration: String(source.agreementDuration ?? source.preferredAgreementDuration ?? ''),
    photos: (rawPhotosList as Record<string, unknown>[])
      .filter((p) => p && (typeof p.previewUrl === 'string' && p.previewUrl || typeof p.uri === 'string' && p.uri || typeof p.src === 'string' && p.src))
      .map((p, idx) => {
        const cat = String(p.category || 'Living Room');
        const url = String(p.previewUrl || p.uri || p.src || '');
        return {
          id: String(p.id || `photo-${idx}`),
          category: ((PHOTO_CATEGORIES as readonly string[]).includes(cat)
            ? cat
            : 'Living Room') as PhotoCategoryOption,
          previewUrl: url,
          originalUrl: typeof p.originalUrl === 'string' ? p.originalUrl : url.startsWith('http') ? url : undefined,
          isCover: Boolean(p.isCover ?? idx === 0),
          uploadedPhotoId: typeof p.uploadedPhotoId === 'number' ? p.uploadedPhotoId : null,
          clientUploadId: typeof p.clientUploadId === 'string' ? p.clientUploadId : undefined,
        };
      }),
    otherRooms: Array.isArray(source.otherRooms) ? source.otherRooms.map(String) : [],
    coveredParking: typeof source.coveredParking === 'number' ? source.coveredParking : 0,
    openParking: typeof source.openParking === 'number' ? source.openParking : 0,
    description: String(source.description ?? ''),
    ownershipType: String(source.ownershipType ?? source.ownership ?? ''),
    propertyFeatures: Array.isArray(source.propertyFeatures)
      ? source.propertyFeatures.map(String)
      : Array.isArray(source.features)
        ? source.features.map(String)
        : [],
    amenities: Array.isArray(source.selectedAmenities)
      ? source.selectedAmenities.map(String)
      : Array.isArray(source.amenities)
        ? source.amenities.map(String)
        : [],
    openSides: String(source.openSides ?? ''),
    overlooking: Array.isArray(source.overlooking)
      ? String(source.overlooking[0] || '')
      : String(source.overlooking ?? ''),
    powerBackup: String(source.powerBackup ?? ''),
  };

  return { form, step: stepNum };
}
