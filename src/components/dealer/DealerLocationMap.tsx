'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Compass, Loader2, MapPin, Search } from 'lucide-react';
import {
  formatAreaPinLabel,
  isDealerPinGroupActive,
  isDealerPinGroupSelectable,
  type AgentLocationGroup,
} from '@/lib/agentLocations';
import {
  autocompletePlacesShared,
  createSessionToken,
  fetchPlaceLocationShared,
  type PlaceSuggestion,
} from '@/lib/api/places';

type GoogleMapsWindow = Window & {
  google?: {
    maps?: {
      Map: new (el: HTMLElement, opts: Record<string, unknown>) => {
        setCenter: (pos: { lat: number; lng: number }) => void;
        setZoom: (z: number) => void;
      };
      Marker: new (opts: Record<string, unknown>) => {
        setMap: (map: unknown) => void;
        addListener: (event: string, cb: () => void) => void;
      };
    };
  };
  gm_authFailure?: () => void;
};

let dealerMapsPromise: Promise<boolean> | null = null;
let dealerMapsAuthFailed = false;

function hasUsableMapsKey(): boolean {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
  return Boolean(key.trim() && !key.startsWith('YOUR_') && key !== 'undefined');
}

function loadMapsJs(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (dealerMapsAuthFailed || !hasUsableMapsKey()) return Promise.resolve(false);
  const w = window as GoogleMapsWindow;
  if (w.google?.maps) return Promise.resolve(true);
  if (dealerMapsPromise) return dealerMapsPromise;

  const key = encodeURIComponent(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '');
  dealerMapsPromise = new Promise<boolean>((resolve) => {
    const prevAuthFail = w.gm_authFailure;
    w.gm_authFailure = () => {
      dealerMapsAuthFailed = true;
      prevAuthFail?.();
      resolve(false);
    };

    const existing = document.querySelector<HTMLScriptElement>('script[data-restamp-gmaps="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(w.google?.maps) && !dealerMapsAuthFailed), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${key}`;
    script.async = true;
    script.defer = true;
    script.dataset.restampGmaps = '1';
    script.onload = () => resolve(Boolean(w.google?.maps) && !dealerMapsAuthFailed);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });

  return dealerMapsPromise;
}

function coordLabel(source?: string): { text: string; tone: string } {
  if (source === 'VERIFIED_ADMIN') {
    return { text: 'Verified Coordinates', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  return { text: 'Approximate Centroid', tone: 'bg-amber-50 text-amber-800 border-amber-200' };
}

type DealerLocationMapProps = {
  groups: AgentLocationGroup[];
  selectedIds: number[];
  onToggle: (groupId: number) => void;
  onPlaceFilter?: (text: string) => void;
  /** Button text for a PIN marker (area mode: show that PIN's areas). */
  actionLabel?: string;
};

export default function DealerLocationMap({
  groups,
  selectedIds,
  onToggle,
  onPlaceFilter,
  actionLabel,
}: DealerLocationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<{ setCenter: (pos: { lat: number; lng: number }) => void; setZoom: (z: number) => void } | null>(null);
  const markersRef = useRef<Array<{ setMap: (m: unknown) => void }>>([]);
  const sessionTokenRef = useRef(createSessionToken());

  const [mapReady, setMapReady] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [focusedGroupId, setFocusedGroupId] = useState<number | null>(null);
  const [placeQuery, setPlaceQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);

  const mappableGroups = useMemo(
    () =>
      groups.filter(
        (g): g is AgentLocationGroup & { id: number; latitude: number; longitude: number } =>
          g.id != null &&
          typeof g.latitude === 'number' &&
          Number.isFinite(g.latitude) &&
          typeof g.longitude === 'number' &&
          Number.isFinite(g.longitude),
      ),
    [groups],
  );

  const focusedGroup = useMemo(
    () => mappableGroups.find((g) => g.id === focusedGroupId) || mappableGroups[0] || null,
    [mappableGroups, focusedGroupId],
  );

  // Debounced Google Places search via backend proxy (never exposes server key)
  useEffect(() => {
    const q = placeQuery.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    let active = true;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await autocompletePlacesShared(q, sessionTokenRef.current);
        if (active) setSuggestions(res);
      } catch {
        if (active) setSuggestions([]);
      } finally {
        if (active) setSearching(false);
      }
    }, 300);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [placeQuery]);

  // Initialize Google Map & markers (markers only, no polygons)
  useEffect(() => {
    let active = true;
    loadMapsJs().then((ok) => {
      if (!active) return;
      if (!ok || !containerRef.current) {
        setMapReady('fallback');
        return;
      }
      const w = window as GoogleMapsWindow;
      const maps = w.google?.maps;
      if (!maps) {
        setMapReady('fallback');
        return;
      }
      const center = focusedGroup
        ? { lat: focusedGroup.latitude, lng: focusedGroup.longitude }
        : { lat: 13.0827, lng: 80.2707 }; // Chennai / Tamil Nadu default center

      if (!mapRef.current) {
        mapRef.current = new maps.Map(containerRef.current, {
          center,
          zoom: mappableGroups.length > 0 ? 11 : 7,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        });
      }

      // Clear prior markers
      for (const m of markersRef.current) m.setMap(null);
      markersRef.current = [];

      for (const g of mappableGroups) {
        const marker = new maps.Marker({
          position: { lat: g.latitude, lng: g.longitude },
          map: mapRef.current,
          title: formatAreaPinLabel(g),
        });
        marker.addListener('click', () => {
          setFocusedGroupId(g.id);
        });
        markersRef.current.push(marker);
      }
      setMapReady('ready');
    });

    return () => {
      active = false;
    };
  }, [mappableGroups, focusedGroup]);

  const handlePickPlace = async (s: PlaceSuggestion) => {
    setPlaceQuery(s.primary_text);
    setSuggestions([]);
    onPlaceFilter?.(s.primary_text);
    try {
      const detail = await fetchPlaceLocationShared(s.place_id, sessionTokenRef.current);
      sessionTokenRef.current = createSessionToken();
      if (mapRef.current && Number.isFinite(detail.latitude) && Number.isFinite(detail.longitude)) {
        mapRef.current.setCenter({ lat: detail.latitude, lng: detail.longitude });
        mapRef.current.setZoom(12);
      }
    } catch {
      /* keep local filter */
    }
  };

  return (
    <div className="space-y-3" data-testid="dealer-location-map">
      {/* Places Jump-to-Location Search */}
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={placeQuery}
          onChange={(e) => setPlaceQuery(e.target.value)}
          placeholder="Jump map to a Tamil Nadu district, city or area..."
          data-testid="dealer-map-place-search"
          className="w-full h-10 rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#087ed9] focus:outline-none"
        />
        {searching && <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />}

        {suggestions.length > 0 && (
          <div className="absolute left-0 right-0 top-11 z-20 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
            {suggestions.map((s) => (
              <button
                key={s.place_id}
                type="button"
                onClick={() => void handlePickPlace(s)}
                className="w-full px-3 py-2 text-left text-xs hover:bg-sky-50 cursor-pointer"
              >
                <p className="font-bold text-slate-900">{s.primary_text}</p>
                {s.secondary_text && <p className="text-[11px] text-slate-500">{s.secondary_text}</p>}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Map Canvas or Clean Fallback */}
      {mapReady === 'fallback' ? (
        <div
          data-testid="dealer-location-map-fallback"
          className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
              <Compass size={15} className="text-[#087ed9]" />
              Approved Location Markers ({mappableGroups.length})
            </span>
            <span className="text-[11px] text-slate-500">
              Google Maps canvas unavailable without browser key; markers listed below.
            </span>
          </div>
          {mappableGroups.length === 0 ? (
            <p className="text-slate-500">No verified coordinates added to these PIN groups yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {mappableGroups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setFocusedGroupId(g.id)}
                  data-testid={`dealer-map-marker-${g.pincode}`}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                    focusedGroup?.id === g.id
                      ? 'border-[#087ed9] bg-sky-50 text-[#087ed9]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <MapPin size={11} /> {formatAreaPinLabel(g)}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div
          ref={containerRef}
          style={{ height: 280 }}
          className="w-full rounded-2xl border border-slate-200 bg-slate-100 overflow-hidden"
        />
      )}

      {/* Selected Marker Inspection Card */}
      {focusedGroup && (
        <div
          data-testid="dealer-map-inspector"
          className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs flex flex-wrap items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-slate-900">{formatAreaPinLabel(focusedGroup)}</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                <CheckCircle2 size={10} /> {focusedGroup.verification_status || 'VERIFIED'}
              </span>
              <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${coordLabel(focusedGroup.coordinate_source).tone}`}>
                {coordLabel(focusedGroup.coordinate_source).text}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              {[focusedGroup.district || 'Chennai', focusedGroup.city, focusedGroup.state || 'Tamil Nadu']
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>

          {isDealerPinGroupSelectable(focusedGroup) ? (
            <button
              type="button"
              onClick={() => onToggle(focusedGroup.id)}
              data-testid="dealer-map-select-btn"
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                selectedIds.includes(focusedGroup.id)
                  ? 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                  : 'bg-[#087ed9] text-white hover:bg-sky-600'
              }`}
            >
              {actionLabel ?? (selectedIds.includes(focusedGroup.id) ? 'Remove' : 'Select Location')}
            </button>
          ) : isDealerPinGroupActive(focusedGroup) ? (
            <span className="text-[11px] font-bold text-emerald-700">Already Active</span>
          ) : null}
        </div>
      )}
    </div>
  );
}
