/**
 * Shared homepage location-based recommendation state and progressive radius
 * expansion helpers.
 *
 * Privacy & search isolation guarantees:
 * - Browser geolocation coordinates stay strictly in memory / sessionStorage
 *   for the current browser session — never permanently persisted to the DB.
 * - Coordinates are used ONLY for homepage property recommendations and are
 *   never injected into the main pan-India search bar or `/buy` filters.
 */

export const RECOMMENDATION_RADII_KM = [5, 10, 25, 50, 100, 250] as const;

export const SESSION_GEO_EVENT = 'restamp-session-geo-change';
const SESSION_GEO_KEY = 'restamp_session_geo';

export type SessionGeoStatus = 'idle' | 'granted' | 'denied' | 'unavailable';

export type SessionGeoState = {
  status: SessionGeoStatus;
  lat: number | null;
  lng: number | null;
};

const IDLE_STATE: SessionGeoState = { status: 'idle', lat: null, lng: null };

let memoryGeoState: SessionGeoState = IDLE_STATE;

function isValidCoord(val: unknown, min: number, max: number): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max;
}

export function getSessionGeoState(): SessionGeoState {
  if (memoryGeoState.status !== 'idle') return memoryGeoState;
  if (typeof window === 'undefined') return IDLE_STATE;
  try {
    const raw = window.sessionStorage.getItem(SESSION_GEO_KEY);
    if (!raw) return IDLE_STATE;
    const parsed = JSON.parse(raw) as Partial<SessionGeoState>;
    if (
      parsed.status === 'granted' &&
      isValidCoord(parsed.lat, -90, 90) &&
      isValidCoord(parsed.lng, -180, 180)
    ) {
      memoryGeoState = { status: 'granted', lat: parsed.lat, lng: parsed.lng };
      return memoryGeoState;
    }
    if (parsed.status === 'denied' || parsed.status === 'unavailable') {
      memoryGeoState = { status: parsed.status, lat: null, lng: null };
      return memoryGeoState;
    }
  } catch {
    /* ignore storage errors */
  }
  return IDLE_STATE;
}

export function setSessionGeoState(next: SessionGeoState): void {
  const sanitized: SessionGeoState =
    next.status === 'granted' &&
    isValidCoord(next.lat, -90, 90) &&
    isValidCoord(next.lng, -180, 180)
      ? { status: 'granted', lat: next.lat, lng: next.lng }
      : { status: next.status === 'granted' ? 'unavailable' : next.status, lat: null, lng: null };

  memoryGeoState = sanitized;
  if (typeof window !== 'undefined') {
    try {
      if (sanitized.status === 'idle') {
        window.sessionStorage.removeItem(SESSION_GEO_KEY);
      } else {
        window.sessionStorage.setItem(SESSION_GEO_KEY, JSON.stringify(sanitized));
      }
    } catch {
      /* ignore storage errors */
    }
    window.dispatchEvent(new Event(SESSION_GEO_EVENT));
  }
}

export function resetSessionGeoStateForTest(): void {
  memoryGeoState = IDLE_STATE;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(SESSION_GEO_KEY);
    } catch {
      /* ignore */
    }
  }
}

/**
 * Deduplicate listing items across progressive radius fetches while preserving
 * closest-first order.
 */
export function dedupeByListingId<T extends { listing_id: number }>(batches: readonly (readonly T[])[]): T[] {
  const seen = new Set<number>();
  const out: T[] = [];
  for (const batch of batches) {
    for (const item of batch) {
      if (seen.has(item.listing_id)) continue;
      seen.add(item.listing_id);
      out.push(item);
    }
  }
  return out;
}

/**
 * Fetch recommendations using progressive radius expansion (5 -> 10 -> 25 -> 50 -> 100 -> 250 km)
 * when valid coordinates are provided, falling back to general India listings
 * if nearby results are insufficient, unavailable, or location is denied.
 */
export async function fetchRecommendedListingsWithFallback<T extends { listing_id: number }>(options: {
  coords: { lat: number; lng: number } | null;
  targetCount?: number;
  fetchPage: (params: { near_lat?: number; near_lng?: number; radius_km?: number; expand_radius?: boolean }) => Promise<T[]>;
}): Promise<{ items: T[]; mode: 'nearby' | 'general' }> {
  const { coords, targetCount = 12, fetchPage } = options;
  if (
    !coords ||
    !isValidCoord(coords.lat, -90, 90) ||
    !isValidCoord(coords.lng, -180, 180)
  ) {
    const general = await fetchPage({});
    return { items: dedupeByListingId([general]).slice(0, targetCount), mode: 'general' };
  }

  try {
    const nearby = await fetchPage({
      near_lat: coords.lat,
      near_lng: coords.lng,
      expand_radius: true,
    });
    const deduped = dedupeByListingId([nearby]);
    if (deduped.length >= targetCount) {
      return { items: deduped.slice(0, targetCount), mode: 'nearby' };
    }
    const general = await fetchPage({});
    const merged = dedupeByListingId([deduped, general]).slice(0, targetCount);
    const hasNearby = deduped.length > 0;
    return { items: merged, mode: hasNearby ? 'nearby' : 'general' };
  } catch {
    const general = await fetchPage({});
    return { items: dedupeByListingId([general]).slice(0, targetCount), mode: 'general' };
  }
}
