'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, LocateFixed, MapPin, RefreshCw, Search, X } from 'lucide-react';
import {
  autocompletePlaces,
  createSessionToken,
  fetchPlaceLocation,
  reverseGeocodeLocation,
  toPlacesError,
  type PlaceSuggestion,
} from '@/lib/api/places';
import {
  applyPlaceResultToLocation,
  isValidCoordinatePair,
  type PropertyLocationData,
} from '@/lib/ownerAddPropertyCore';
import { PropertyLocationMap } from './PropertyLocationMap';

interface LocationPickerModalProps {
  open: boolean;
  initialLocation: PropertyLocationData;
  onClose: () => void;
  onConfirm: (nextLocation: PropertyLocationData) => void;
}

export function LocationPickerModal({
  open,
  initialLocation,
  onClose,
  onConfirm,
}: LocationPickerModalProps) {
  const [pinLocation, setPinLocation] = useState<PropertyLocationData>(initialLocation);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reverseFailed, setReverseFailed] = useState(false);

  const sessionTokenRef = useRef<string>(createSessionToken());

  useEffect(() => {
    if (!open) return;
    setPinLocation(initialLocation);
    const seedQuery =
      !isValidCoordinatePair(initialLocation.latitude, initialLocation.longitude)
        ? [
            initialLocation.houseNo,
            initialLocation.societyName,
            initialLocation.subLocality,
            initialLocation.locality,
            initialLocation.district || initialLocation.city,
          ]
            .filter(Boolean)
            .join(', ')
        : '';
    setSearchQuery(seedQuery);
    setSuggestions([]);
    setErrorMsg(null);
    setReverseFailed(false);
    sessionTokenRef.current = createSessionToken();
  }, [open, initialLocation]);

  useEffect(() => {
    if (!open) return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const items = await autocompletePlaces(q, sessionTokenRef.current);
        if (!cancelled) {
          setSuggestions(items);
          setErrorMsg(null);
        }
      } catch (err) {
        if (!cancelled) {
          setSuggestions([]);
          setErrorMsg(toPlacesError(err));
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, open]);

  if (!open) return null;

  const hasValidPin = isValidCoordinatePair(pinLocation.latitude, pinLocation.longitude);

  const resolvePinAddress = async (lat: number, lng: number) => {
    // Immediately clear stale googlePlaceId and formattedAddress when coordinates move
    setPinLocation((prev) => ({
      ...prev,
      latitude: lat,
      longitude: lng,
      googlePlaceId: null,
      formattedAddress: null,
    }));
    setResolving(true);
    setErrorMsg(null);
    setReverseFailed(false);
    try {
      const resolved = await reverseGeocodeLocation(lat, lng);
      setPinLocation((prev) => ({
        ...applyPlaceResultToLocation(prev, resolved),
        latitude: lat,
        longitude: lng,
      }));
    } catch {
      setReverseFailed(true);
    } finally {
      setResolving(false);
    }
  };

  const handleSelectSuggestion = async (item: PlaceSuggestion) => {
    setResolving(true);
    setErrorMsg(null);
    setReverseFailed(false);
    setSuggestions([]);
    setSearchQuery(item.description || item.primary_text);
    try {
      const place = await fetchPlaceLocation(item.place_id, sessionTokenRef.current);
      sessionTokenRef.current = createSessionToken();
      setPinLocation((prev) => applyPlaceResultToLocation(prev, place));
    } catch (err) {
      setErrorMsg(toPlacesError(err));
    } finally {
      setResolving(false);
    }
  };

  const handleMapPinChange = (coords: { latitude: number; longitude: number }) => {
    void resolvePinAddress(coords.latitude, coords.longitude);
  };

  const handleCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMsg('Browser location access is unavailable on this device.');
      return;
    }
    setLocating(true);
    setErrorMsg(null);
    setReverseFailed(false);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await resolvePinAddress(pos.coords.latitude, pos.coords.longitude);
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setErrorMsg('Could not access your current location. Check browser permission settings or search an address above.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-picker-modal-title"
      data-testid="location-picker-modal"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-sky-50 text-[#087ed9] flex items-center justify-center">
              <MapPin size={18} />
            </span>
            <div>
              <h2 id="location-picker-modal-title" className="text-base font-bold text-slate-900">
                Pin Property Location
              </h2>
              <p className="text-xs text-slate-500">
                Search your address, use GPS, or click / drag the pin on the map.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50"
            aria-label="Close location picker"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search address, building or locality"
                data-testid="location-picker-search-input"
                className="w-full h-11 rounded-xl border border-slate-300 bg-white pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#087ed9] focus:outline-none focus:ring-2 focus:ring-sky-100"
              />
              {searching && (
                <Loader2 size={15} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />
              )}

              {suggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-12 z-20 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
                  {suggestions.map((s) => (
                    <button
                      key={s.place_id}
                      type="button"
                      onClick={() => handleSelectSuggestion(s)}
                      data-testid={`place-suggestion-${s.place_id}`}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-sky-50/70 transition"
                    >
                      <p className="text-sm font-semibold text-slate-900">{s.primary_text}</p>
                      {s.secondary_text && <p className="text-xs text-slate-500">{s.secondary_text}</p>}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleCurrentLocation}
              disabled={locating || resolving}
              data-testid="use-current-location-btn"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 h-11 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition whitespace-nowrap"
            >
              {locating ? <Loader2 size={15} className="animate-spin" /> : <LocateFixed size={15} />}
              Use My Current Location
            </button>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {errorMsg}
            </div>
          )}

          <PropertyLocationMap
            latitude={pinLocation.latitude}
            longitude={pinLocation.longitude}
            formattedAddress={pinLocation.formattedAddress}
            editable
            height={280}
            onChange={handleMapPinChange}
          />

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            {resolving ? (
              <span className="inline-flex items-center gap-2 font-medium text-slate-700">
                <Loader2 size={14} className="animate-spin text-[#087ed9]" />
                Resolving address for pinned location…
              </span>
            ) : hasValidPin ? (
              <div className="space-y-1">
                <p className="font-semibold text-slate-900">
                  {pinLocation.formattedAddress ||
                    [pinLocation.locality, pinLocation.district, pinLocation.state, pinLocation.pincode]
                      .filter(Boolean)
                      .join(', ') ||
                    'Pinned location selected'}
                </p>
                <p className="text-slate-500 font-mono">
                  Lat {pinLocation.latitude?.toFixed(5)}, Lng {pinLocation.longitude?.toFixed(5)}
                </p>
                {reverseFailed && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-amber-700">
                    <span>Could not look up street address for this pin.</span>
                    <button
                      type="button"
                      onClick={() =>
                        void resolvePinAddress(pinLocation.latitude as number, pinLocation.longitude as number)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-50"
                    >
                      <RefreshCw size={11} /> Retry
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <span>No coordinates pinned yet. Search a place or tap Use My Current Location.</span>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-5 py-3.5 bg-slate-50/70">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 h-10 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!hasValidPin || resolving}
            onClick={() => onConfirm(pinLocation)}
            data-testid="confirm-location-btn"
            className="rounded-xl bg-[#087ed9] px-5 h-10 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-50 transition"
          >
            {reverseFailed ? 'Confirm Pin (no address)' : 'Confirm Location'}
          </button>
        </div>
      </div>
    </div>
  );
}
