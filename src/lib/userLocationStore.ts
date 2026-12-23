'use client';

import { useEffect, useState } from 'react';
import { getSession } from '@/lib/api/session';
import {
  deleteMyLocation,
  getMyLocation,
  saveMyLocation,
  type UserLocationPayload,
  type UserLocationRecord,
} from '@/lib/api/userLocation';

const STORAGE_KEY = 'restamp_user_location';
const GUEST_STORAGE_KEY = 'restamp_guest_location';
const SKIP_KEY = 'restamp_user_location_skipped';
const GEO_PROMPT_STATE_KEY = 'restamp_geo_prompt_state';
const GUEST_SYNC_DISMISSED_KEY = 'restamp_guest_location_sync_dismissed';

export const USER_LOCATION_CHANGE_EVENT = 'restamp-user-location-change';

function emitLocationChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(USER_LOCATION_CHANGE_EVENT));
  }
}

export function getCachedUserLocation(): UserLocationRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const session = getSession();
    if (!session) return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserLocationRecord | null;
    if (!parsed) return null;
    if (parsed.user_id && parsed.user_id !== session.userId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getGuestUserLocation(): UserLocationRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as UserLocationRecord | null;
  } catch {
    return null;
  }
}

export function setGuestUserLocation(location: UserLocationRecord | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!location) {
      localStorage.removeItem(GUEST_STORAGE_KEY);
    } else {
      localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(location));
      // New guest choice re-enables post-login consent banner if they sign in later.
      localStorage.removeItem(GUEST_SYNC_DISMISSED_KEY);
    }
    emitLocationChanged();
  } catch {
    /* ignore storage errors */
  }
}

export function clearGuestUserLocation(): void {
  setGuestUserLocation(null);
}

export function getActiveUserLocation(): UserLocationRecord | null {
  const session = typeof window !== 'undefined' ? getSession() : null;
  if (session) {
    return getCachedUserLocation();
  }
  return getGuestUserLocation();
}

export function setCachedUserLocation(location: UserLocationRecord | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!location) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(location));
    }
    emitLocationChanged();
  } catch {
    /* ignore storage errors */
  }
}

export function clearCachedUserLocation(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(SKIP_KEY);
    sessionStorage.removeItem(SKIP_KEY);
    emitLocationChanged();
  } catch {
    /* ignore */
  }
}

/** Remember browser geolocation prompt outcome so we never nag on every render/navigation. */
export function getGeoPromptState(): 'prompted' | 'granted' | 'denied' | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = localStorage.getItem(GEO_PROMPT_STATE_KEY);
    if (val === 'prompted' || val === 'granted' || val === 'denied') return val;
    return null;
  } catch {
    return null;
  }
}

export function setGeoPromptState(state: 'prompted' | 'granted' | 'denied'): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(GEO_PROMPT_STATE_KEY, state);
  } catch {
    /* ignore */
  }
}

export function isGuestSyncDismissed(userId?: number | null): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const val = localStorage.getItem(GUEST_SYNC_DISMISSED_KEY);
    if (!val) return false;
    return userId ? val === String(userId) : true;
  } catch {
    return false;
  }
}

export function dismissGuestSync(userId?: number | null): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(GUEST_SYNC_DISMISSED_KEY, userId ? String(userId) : '1');
  } catch {
    /* ignore */
  }
}

export function isLocationOnboardingSkipped(userId?: number | null): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const val = sessionStorage.getItem(SKIP_KEY);
    if (!val) return false;
    return userId ? val === String(userId) : true;
  } catch {
    return false;
  }
}

export function markLocationOnboardingSkipped(userId?: number | null): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(SKIP_KEY, userId ? String(userId) : '1');
  } catch {
    /* ignore */
  }
}

export async function refreshSavedUserLocation(): Promise<UserLocationRecord | null> {
  if (!getSession()) {
    return getGuestUserLocation();
  }
  const loc = await getMyLocation();
  setCachedUserLocation(loc);
  return loc;
}

export async function persistSavedUserLocation(
  payload: UserLocationPayload,
): Promise<UserLocationRecord> {
  const session = getSession();
  if (!session) {
    const guestRecord: UserLocationRecord = {
      latitude: payload.latitude ?? null,
      longitude: payload.longitude ?? null,
      formatted_address: payload.formatted_address ?? null,
      house_or_building: payload.house_or_building ?? null,
      street: payload.street ?? null,
      locality: payload.locality ?? null,
      sub_locality: payload.sub_locality ?? null,
      city: payload.city ?? null,
      district: payload.district ?? null,
      state: payload.state ?? null,
      postal_code: payload.postal_code ?? null,
      country: payload.country || 'India',
      location_source: payload.location_source,
      permission_status: payload.permission_status,
      is_verified: Boolean(payload.is_verified),
      updated_at: new Date().toISOString(),
    };
    setGuestUserLocation(guestRecord);
    return guestRecord;
  }
  const saved = await saveMyLocation(payload);
  setCachedUserLocation(saved);
  clearGuestUserLocation();
  return saved;
}

export async function removeSavedUserLocation(): Promise<void> {
  if (!getSession()) {
    clearGuestUserLocation();
    return;
  }
  await deleteMyLocation();
  setCachedUserLocation(null);
}

export function formatShortUserLocation(loc: UserLocationRecord | null | undefined): string {
  if (!loc) return '';
  const parts = [loc.locality, loc.city || loc.district, loc.state].filter(
    (v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx,
  );
  if (parts.length > 0) return parts.slice(0, 2).join(', ');
  if (loc.formatted_address) return loc.formatted_address;
  if (loc.postal_code) return loc.postal_code;
  if (loc.latitude != null && loc.longitude != null) return 'Current location';
  return '';
}

export function useSavedUserLocation(): UserLocationRecord | null {
  const [location, setLocation] = useState<UserLocationRecord | null>(null);

  useEffect(() => {
    const sync = () => setLocation(getActiveUserLocation());
    sync();
    window.addEventListener(USER_LOCATION_CHANGE_EVENT, sync);
    window.addEventListener('restamp-session-change', sync);
    return () => {
      window.removeEventListener(USER_LOCATION_CHANGE_EVENT, sync);
      window.removeEventListener('restamp-session-change', sync);
    };
  }, []);

  return location;
}
