import { apiDelete, apiGet, apiPut } from './client';

export type LocationSource = 'GPS' | 'MANUAL';
export type LocationPermissionStatus = 'GRANTED' | 'DENIED' | 'UNAVAILABLE' | 'SKIPPED' | 'UNKNOWN';

export type UserLocationRecord = {
  user_id?: number;
  latitude: number | null;
  longitude: number | null;
  formatted_address: string | null;
  house_or_building: string | null;
  street: string | null;
  locality: string | null;
  sub_locality: string | null;
  city: string | null;
  district: string | null;
  state: string | null;
  postal_code: string | null;
  country: string;
  location_source: LocationSource;
  permission_status: LocationPermissionStatus;
  is_verified: boolean;
  created_at?: string | null;
  updated_at?: string | null;
};

export type UserLocationPayload = {
  latitude?: number | null;
  longitude?: number | null;
  formatted_address?: string | null;
  house_or_building?: string | null;
  street?: string | null;
  locality?: string | null;
  sub_locality?: string | null;
  city?: string | null;
  district?: string | null;
  state?: string | null;
  postal_code?: string | null;
  country?: string;
  location_source: LocationSource;
  permission_status: LocationPermissionStatus;
  is_verified?: boolean;
};

export function getMyLocation(): Promise<UserLocationRecord | null> {
  return apiGet<UserLocationRecord | null>('/users/me/location');
}

export function saveMyLocation(payload: UserLocationPayload): Promise<UserLocationRecord> {
  return apiPut<UserLocationRecord>('/users/me/location', {
    country: 'India',
    ...payload,
  });
}

export function deleteMyLocation(): Promise<void> {
  return apiDelete('/users/me/location');
}
