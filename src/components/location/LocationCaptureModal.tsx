'use client';

import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  LocateFixed,
  MapPin,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  autocompletePlacesShared,
  createSessionToken,
  fetchIndiaDistricts,
  fetchIndianStates,
  fetchPlaceLocationShared,
  reverseGeocodeLocationShared,
  toPlacesError,
  type IndiaDistrictOption,
  type IndianStateOption,
  type PlaceSuggestion,
} from '@/lib/api/places';
import type {
  LocationPermissionStatus,
  LocationSource,
  UserLocationPayload,
  UserLocationRecord,
} from '@/lib/api/userLocation';
import { isApiError } from '@/lib/api/client';
import { getSession } from '@/lib/api/session';
import {
  persistSavedUserLocation,
  removeSavedUserLocation,
  setGeoPromptState,
} from '@/lib/userLocationStore';
import { toast } from '@/lib/notify';

interface LocationCaptureContentProps {
  initialLocation?: UserLocationRecord | null;
  isOnboarding?: boolean;
  onSaved?: (location: UserLocationRecord) => void;
  onRemoved?: () => void;
  onSkip?: () => void;
  onClose?: () => void;
}

type CaptureMode = 'choose' | 'confirm-gps' | 'manual';

export function LocationCaptureContent({
  initialLocation,
  isOnboarding = false,
  onSaved,
  onRemoved,
  onSkip,
  onClose,
}: LocationCaptureContentProps) {
  const [mode, setMode] = useState<CaptureMode>(
    initialLocation ? 'manual' : 'choose',
  );
  const [busy, setBusy] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [permissionStatus, setPermissionStatus] =
    useState<LocationPermissionStatus>(
      initialLocation?.permission_status || 'UNKNOWN',
    );
  const [source, setSource] = useState<LocationSource>(
    initialLocation?.location_source || 'MANUAL',
  );

  // Editable address fields
  const [latitude, setLatitude] = useState<number | null>(
    initialLocation?.latitude ?? null,
  );
  const [longitude, setLongitude] = useState<number | null>(
    initialLocation?.longitude ?? null,
  );
  const [formattedAddress, setFormattedAddress] = useState(
    initialLocation?.formatted_address || '',
  );
  const [houseOrBuilding, setHouseOrBuilding] = useState(
    initialLocation?.house_or_building || '',
  );
  const [street, setStreet] = useState(initialLocation?.street || '');
  const [locality, setLocality] = useState(initialLocation?.locality || '');
  const [subLocality, setSubLocality] = useState(
    initialLocation?.sub_locality || '',
  );
  const [city, setCity] = useState(initialLocation?.city || '');
  const [district, setDistrict] = useState(initialLocation?.district || '');
  const [stateName, setStateName] = useState(initialLocation?.state || '');
  const [postalCode, setPostalCode] = useState(
    initialLocation?.postal_code || '',
  );
  const [isVerified, setIsVerified] = useState(
    Boolean(initialLocation?.is_verified),
  );

  // Manual autocomplete
  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const sessionTokenRef = useRef(createSessionToken());

  const [indiaStates, setIndiaStates] = useState<IndianStateOption[]>([]);
  const [indiaDistricts, setIndiaDistricts] = useState<IndiaDistrictOption[]>([]);

  useEffect(() => {
    fetchIndianStates()
      .then(setIndiaStates)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!stateName.trim()) {
      setIndiaDistricts([]);
      return;
    }
    const matched = indiaStates.find(
      (s) => s.name.toLowerCase() === stateName.trim().toLowerCase(),
    );
    fetchIndiaDistricts({
      stateId: matched?.id,
      state: matched ? undefined : stateName,
      limit: 200,
    })
      .then(setIndiaDistricts)
      .catch(() => {});
  }, [stateName, indiaStates]);

  useEffect(() => {
    if (mode !== 'manual') return;
    if (!getSession()) {
      setSuggestions([]);
      setSearchingPlaces(false);
      return;
    }
    const q = searchText.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setSearchingPlaces(false);
      return;
    }
    let cancelled = false;
    setSearchingPlaces(true);
    const timer = window.setTimeout(async () => {
      try {
        const items = await autocompletePlacesShared(q, sessionTokenRef.current);
        if (!cancelled) setSuggestions(items);
      } catch {
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setSearchingPlaces(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchText, mode]);

  const handleUseCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setPermissionStatus('UNAVAILABLE');
      setErrorMsg(
        'Location services are not available in this browser. Please enter your location manually.',
      );
      setMode('manual');
      return;
    }
    setGpsLoading(true);
    setErrorMsg('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setLatitude(lat);
        setLongitude(lng);
        setSource('GPS');
        setPermissionStatus('GRANTED');
        setGeoPromptState('granted');
        if (getSession()) {
          try {
            const resolved = await reverseGeocodeLocationShared(lat, lng);
            setFormattedAddress(resolved.formatted_address || '');
            setStreet(resolved.street_address || '');
            setLocality(resolved.locality || resolved.city || '');
            setSubLocality(resolved.sub_locality || '');
            setCity(resolved.city || resolved.district || '');
            setDistrict(resolved.district || '');
            setStateName(resolved.state || '');
            setPostalCode(resolved.postal_code || '');
            setIsVerified(Boolean(resolved.formatted_address || resolved.city));
          } catch (err) {
            if (process.env.NODE_ENV === 'development') {
              console.warn('[LocationCaptureModal] reverse-geocode failed', err);
            }
            // Graceful fallback: keep coordinates and allow user to fill/edit address
            setIsVerified(false);
            setErrorMsg(
              isApiError(err, 'missing')
                ? 'GPS coordinates captured, but address lookup is temporarily unavailable. Confirm or fill your city/locality below.'
                : 'GPS coordinates captured, but address lookup is unavailable. Confirm or fill your city/locality below.',
            );
          } finally {
            setGpsLoading(false);
            setMode('confirm-gps');
          }
        } else {
          setGpsLoading(false);
          setMode('confirm-gps');
        }
      },
      (geoErr) => {
        setGpsLoading(false);
        if (geoErr.code === 1) {
          setPermissionStatus('DENIED');
          setGeoPromptState('denied');
          setErrorMsg(
            'Location permission was denied. You can select or enter your location manually below.',
          );
        } else if (geoErr.code === 2) {
          setPermissionStatus('UNAVAILABLE');
          setErrorMsg(
            'Your current location could not be detected. Enter your location manually or skip for now.',
          );
        } else {
          setPermissionStatus('UNAVAILABLE');
          setErrorMsg(
            'Location request timed out. Try again or enter your location manually.',
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleSelectPlace = async (item: PlaceSuggestion) => {
    setSearchingPlaces(false);
    setSuggestions([]);
    setSearchText(item.description || item.primary_text);
    setErrorMsg('');
    try {
      const details = await fetchPlaceLocationShared(
        item.place_id,
        sessionTokenRef.current,
      );
      sessionTokenRef.current = createSessionToken();
      setLatitude(details.latitude);
      setLongitude(details.longitude);
      setFormattedAddress(details.formatted_address || item.description || '');
      setStreet(details.street_address || '');
      setLocality(details.locality || details.city || '');
      setSubLocality(details.sub_locality || '');
      setCity(details.city || details.district || '');
      setDistrict(details.district || '');
      setStateName(details.state || '');
      setPostalCode(details.postal_code || '');
      setSource('MANUAL');
      setIsVerified(true);
    } catch (err) {
      setErrorMsg(toPlacesError(err));
    }
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanCity = city.trim();
    const cleanDistrict = district.trim();
    const cleanState = stateName.trim();
    const cleanLocality = locality.trim();
    const cleanPin = postalCode.trim();
    const cleanFormatted =
      formattedAddress.trim() ||
      [houseOrBuilding, street, cleanLocality, cleanCity, cleanDistrict, cleanState, cleanPin]
        .map((p) => p.trim())
        .filter(Boolean)
        .join(', ');

    if (
      !cleanFormatted &&
      !cleanCity &&
      !cleanDistrict &&
      !cleanState &&
      !cleanLocality &&
      !cleanPin &&
      (latitude == null || longitude == null)
    ) {
      setErrorMsg('Please select or enter at least your city, locality, or state.');
      return;
    }

    if (cleanPin && !/^[1-9]\d{5}$/.test(cleanPin)) {
      setErrorMsg('Enter a valid 6-digit Indian PIN code.');
      return;
    }

    const payload: UserLocationPayload = {
      latitude,
      longitude,
      formatted_address: cleanFormatted || null,
      house_or_building: houseOrBuilding.trim() || null,
      street: street.trim() || null,
      locality: cleanLocality || null,
      sub_locality: subLocality.trim() || null,
      city: cleanCity || null,
      district: cleanDistrict || null,
      state: cleanState || null,
      postal_code: cleanPin || null,
      country: 'India',
      location_source: source,
      permission_status: permissionStatus,
      is_verified: isVerified,
    };

    setBusy(true);
    setErrorMsg('');
    try {
      const saved = await persistSavedUserLocation(payload);
      toast.success('Your location has been saved.');
      onSaved?.(saved);
    } catch (err) {
      if (process.env.NODE_ENV === 'development') {
        console.error('[LocationCaptureModal] PUT /users/me/location failed', err);
      }
      if (isApiError(err, 'missing')) {
        setErrorMsg(
          'Location saving is temporarily unavailable right now. Please try again later.',
        );
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Could not save your location.',
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      await removeSavedUserLocation();
      toast.success('Saved location removed.');
      onRemoved?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not remove saved location.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="h-10 w-10 rounded-xl bg-sky-50 text-[#087ed9] flex items-center justify-center shrink-0">
            <MapPin size={20} />
          </span>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 leading-snug">
              Select your location
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Used for recommendations and nearby properties only. Search remains nationwide.
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close location modal"
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800"
        >
          {errorMsg}
        </div>
      )}

      {mode === 'choose' && (
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={gpsLoading}
            onClick={handleUseCurrentLocation}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#087ed9] hover:bg-[#076ec0] text-white font-bold text-sm h-11 px-4 transition cursor-pointer disabled:opacity-60"
          >
            {gpsLoading ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <LocateFixed size={17} />
            )}
            <span>{gpsLoading ? 'Detecting location...' : 'Use my current location'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSource('MANUAL');
              setMode('manual');
            }}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm h-11 px-4 transition cursor-pointer"
          >
            <Search size={16} className="text-slate-500" />
            <span>Enter location manually</span>
          </button>

          {onSkip && (
            <button
              type="button"
              onClick={onSkip}
              className="w-full text-center text-xs font-semibold text-slate-500 hover:text-slate-800 py-2 cursor-pointer"
            >
              {isOnboarding ? 'Skip for now' : 'Cancel'}
            </button>
          )}
        </div>
      )}

      {(mode === 'confirm-gps' || mode === 'manual') && (
        <form onSubmit={handleSave} className="space-y-3">
          {mode === 'confirm-gps' && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 flex items-start gap-2.5">
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-emerald-900">
                  Detected Location
                </p>
                <p className="text-xs text-emerald-800 mt-0.5 break-words">
                  {formattedAddress ||
                    [locality, city, district, stateName, postalCode]
                      .filter(Boolean)
                      .join(', ') ||
                    `${latitude?.toFixed(5)}, ${longitude?.toFixed(5)}`}
                </p>
                <div className="mt-2 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    className="text-[11px] font-bold text-[#087ed9] hover:underline cursor-pointer"
                  >
                    Re-detect GPS
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSource('MANUAL');
                      setMode('manual');
                    }}
                    className="text-[11px] font-bold text-slate-600 hover:underline cursor-pointer"
                  >
                    Edit / choose another location
                  </button>
                </div>
              </div>
            </div>
          )}

          {mode === 'manual' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={gpsLoading}
                  onClick={handleUseCurrentLocation}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#087ed9] hover:underline cursor-pointer disabled:opacity-60"
                >
                  {gpsLoading ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <LocateFixed size={13} />
                  )}
                  <span>Use my current location</span>
                </button>
                {initialLocation && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRemove}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    <Trash2 size={13} />
                    <span>Remove saved location</span>
                  </button>
                )}
              </div>

              {/* Address / Place Search */}
              <div className="relative">
                <Search
                  size={15}
                  className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search area, street, landmark or city across India..."
                  className="w-full rounded-xl border border-slate-200 pl-9 pr-9 py-2.5 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-hidden focus:border-[#087ed9]"
                />
                {searchingPlaces && (
                  <Loader2
                    size={15}
                    className="animate-spin text-slate-400 absolute right-3 top-1/2 -translate-y-1/2"
                  />
                )}
                {suggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 rounded-xl border border-slate-200 bg-white shadow-xl z-20 max-h-52 overflow-y-auto py-1">
                    {suggestions.map((s) => (
                      <button
                        key={s.place_id}
                        type="button"
                        onClick={() => handleSelectPlace(s)}
                        className="w-full text-left px-3 py-2 hover:bg-sky-50 transition cursor-pointer"
                      >
                        <p className="text-xs font-semibold text-slate-800">
                          {s.primary_text}
                        </p>
                        {s.secondary_text && (
                          <p className="text-[11px] text-slate-500">
                            {s.secondary_text}
                          </p>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Locality / Area
              </label>
              <input
                type="text"
                value={locality}
                onChange={(e) => {
                  setLocality(e.target.value);
                  setSource('MANUAL');
                }}
                placeholder="e.g. Indiranagar, Adyar"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-hidden focus:border-[#087ed9]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                City
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  setSource('MANUAL');
                }}
                placeholder="e.g. Bengaluru, Chennai, Mumbai"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-hidden focus:border-[#087ed9]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                State
              </label>
              <select
                value={stateName}
                onChange={(e) => {
                  setStateName(e.target.value);
                  setDistrict('');
                  setSource('MANUAL');
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-800 bg-white focus:outline-hidden focus:border-[#087ed9]"
              >
                <option value="">Select State</option>
                {indiaStates.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                District
              </label>
              {indiaDistricts.length > 0 ? (
                <select
                  value={district}
                  onChange={(e) => {
                    setDistrict(e.target.value);
                    setSource('MANUAL');
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-800 bg-white focus:outline-hidden focus:border-[#087ed9]"
                >
                  <option value="">Select District</option>
                  {indiaDistricts.map((d) => (
                    <option key={`${d.id}-${d.name}`} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={district}
                  onChange={(e) => {
                    setDistrict(e.target.value);
                    setSource('MANUAL');
                  }}
                  placeholder="District"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-hidden focus:border-[#087ed9]"
                />
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Building / House (Optional)
              </label>
              <input
                type="text"
                value={houseOrBuilding}
                onChange={(e) => {
                  setHouseOrBuilding(e.target.value);
                  setSource('MANUAL');
                }}
                placeholder="Flat / House / Building"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-hidden focus:border-[#087ed9]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                PIN Code (Optional)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={postalCode}
                onChange={(e) => {
                  setPostalCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setSource('MANUAL');
                }}
                placeholder="6-digit PIN"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-hidden focus:border-[#087ed9]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            {onSkip && (
              <button
                type="button"
                onClick={onSkip}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                {isOnboarding ? 'Skip for now' : 'Cancel'}
              </button>
            )}
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-[#087ed9] hover:bg-[#076ec0] text-white font-bold text-xs sm:text-sm px-5 py-2.5 transition cursor-pointer disabled:opacity-60"
            >
              {busy && <Loader2 size={15} className="animate-spin" />}
              <span>Confirm & Save Location</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

interface LocationCaptureModalProps {
  open: boolean;
  initialLocation?: UserLocationRecord | null;
  onClose: () => void;
  onSaved?: (location: UserLocationRecord) => void;
  onRemoved?: () => void;
}

export default function LocationCaptureModal({
  open,
  initialLocation,
  onClose,
  onSaved,
  onRemoved,
}: LocationCaptureModalProps) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="User location settings"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <LocationCaptureContent
          initialLocation={initialLocation}
          onClose={onClose}
          onSkip={onClose}
          onSaved={(loc) => {
            onSaved?.(loc);
            onClose();
          }}
          onRemoved={() => {
            onRemoved?.();
            onClose();
          }}
        />
      </div>
    </div>
  );
}
