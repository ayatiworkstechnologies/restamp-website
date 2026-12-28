'use client';

import { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { isValidCoordinatePair } from '@/lib/ownerAddPropertyCore';

interface PropertyLocationMapProps {
  latitude: number | null;
  longitude: number | null;
  formattedAddress?: string | null;
  editable?: boolean;
  height?: number;
  onChange?: (coords: { latitude: number; longitude: number }) => void;
}

type GoogleMapsWindow = Window & {
  google?: {
    maps?: {
      Map: new (el: HTMLElement, opts: Record<string, unknown>) => {
        setCenter: (pos: { lat: number; lng: number }) => void;
        setZoom: (z: number) => void;
        addListener: (event: string, cb: (ev: { latLng?: { lat: () => number; lng: () => number } }) => void) => void;
      };
      Marker: new (opts: Record<string, unknown>) => {
        setPosition: (pos: { lat: number; lng: number }) => void;
        setMap: (map: unknown) => void;
        addListener: (event: string, cb: (ev: { latLng?: { lat: () => number; lng: () => number } }) => void) => void;
      };
    };
  };
  gm_authFailure?: () => void;
};

let mapsLoaderPromise: Promise<boolean> | null = null;
let mapsAuthFailed = false;

function hasUsableMapsKey(): boolean {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
  return Boolean(key.trim() && !key.startsWith('YOUR_') && key !== 'undefined');
}

function loadMapsJs(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (mapsAuthFailed || !hasUsableMapsKey()) return Promise.resolve(false);
  const w = window as GoogleMapsWindow;
  if (w.google?.maps) return Promise.resolve(true);
  if (mapsLoaderPromise) return mapsLoaderPromise;

  const key = encodeURIComponent(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '');
  mapsLoaderPromise = new Promise<boolean>((resolve) => {
    const prevAuthFail = w.gm_authFailure;
    w.gm_authFailure = () => {
      mapsAuthFailed = true;
      prevAuthFail?.();
      resolve(false);
    };

    const existing = document.querySelector<HTMLScriptElement>('script[data-restamp-gmaps="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(w.google?.maps) && !mapsAuthFailed), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${key}`;
    script.async = true;
    script.defer = true;
    script.dataset.restampGmaps = '1';
    script.onload = () => resolve(Boolean(w.google?.maps) && !mapsAuthFailed);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });

  return mapsLoaderPromise;
}

export function PropertyLocationMap({
  latitude,
  longitude,
  formattedAddress,
  editable = false,
  height = 240,
  onChange,
}: PropertyLocationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<{ setCenter: (p: { lat: number; lng: number }) => void; setZoom: (z: number) => void } | null>(null);
  const markerRef = useRef<{ setPosition: (p: { lat: number; lng: number }) => void; setMap: (m: unknown) => void } | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [mapReady, setMapReady] = useState(false);
  const missingKey = !hasUsableMapsKey();
  const [fallbackMode, setFallbackMode] = useState(() => missingKey || mapsAuthFailed);
  const hasCoords = isValidCoordinatePair(latitude, longitude);

  useEffect(() => {
    let active = true;
    if (!hasUsableMapsKey() || mapsAuthFailed) {
      setFallbackMode(true);
      return;
    }

    loadMapsJs().then((ok) => {
      if (!active) return;
      if (!ok || !containerRef.current) {
        setFallbackMode(true);
        return;
      }

      const w = window as GoogleMapsWindow;
      const gmaps = w.google?.maps;
      if (!gmaps) {
        setFallbackMode(true);
        return;
      }

      const center = hasCoords
        ? { lat: latitude as number, lng: longitude as number }
        : { lat: 20.5937, lng: 78.9629 };

      const map = new gmaps.Map(containerRef.current, {
        center,
        zoom: hasCoords ? 16 : 5,
        streetViewControl: false,
        mapTypeControl: false,
        fullscreenControl: false,
      });
      mapRef.current = map;

      const marker = new gmaps.Marker({
        position: center,
        map: hasCoords ? map : null,
        draggable: editable,
      });
      markerRef.current = marker;

      if (editable) {
        map.addListener('click', (ev) => {
          if (!ev.latLng) return;
          const lat = ev.latLng.lat();
          const lng = ev.latLng.lng();
          marker.setPosition({ lat, lng });
          marker.setMap(map);
          onChangeRef.current?.({ latitude: lat, longitude: lng });
        });
        marker.addListener('dragend', (ev) => {
          if (!ev.latLng) return;
          onChangeRef.current?.({ latitude: ev.latLng.lat(), longitude: ev.latLng.lng() });
        });
      }

      setFallbackMode(false);
      setMapReady(true);
    });

    return () => {
      active = false;
    };
  }, [editable]);

  useEffect(() => {
    if (!mapReady || !mapRef.current || !markerRef.current) return;
    if (isValidCoordinatePair(latitude, longitude)) {
      const pos = { lat: latitude as number, lng: longitude as number };
      mapRef.current.setCenter(pos);
      mapRef.current.setZoom(16);
      markerRef.current.setPosition(pos);
      markerRef.current.setMap(mapRef.current);
    } else {
      markerRef.current.setMap(null);
    }
  }, [latitude, longitude, mapReady]);

  if (fallbackMode) {
    return (
      <div
        className="w-full rounded-xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center px-5 py-6 text-center"
        style={{ minHeight: height }}
        data-testid="property-location-map-fallback"
      >
        <div className="h-11 w-11 rounded-full bg-sky-50 border border-sky-200 flex items-center justify-center text-[#087ed9] mb-3">
          <MapPin size={20} />
        </div>
        {hasCoords ? (
          <>
            <p className="text-sm font-semibold text-slate-900">Pin location set</p>
            {formattedAddress && (
              <p className="mt-1 text-xs text-slate-600 max-w-md">{formattedAddress}</p>
            )}
            <p className="mt-1.5 text-xs font-mono text-slate-500">
              {(latitude as number).toFixed(5)}, {(longitude as number).toFixed(5)}
            </p>
          </>
        ) : (
          <>
            <p className="text-sm font-semibold text-slate-900">Pin your property location</p>
            <p className="mt-1 text-xs text-slate-500 max-w-md">
              Search an address above or tap &ldquo;Use My Current Location&rdquo; to set exact coordinates.
            </p>
          </>
        )}
        <p className="mt-2.5 text-[11px] text-amber-700 max-w-md">
          {missingKey
            ? 'Google Maps is not configured (missing NEXT_PUBLIC_GOOGLE_MAPS_API_KEY).'
            : 'Google Maps could not be loaded. Check browser API key restrictions and connection.'}
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div ref={containerRef} style={{ height }} className="w-full" />
      {!mapReady && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-50/80 text-xs text-slate-500">
          Loading map…
        </div>
      )}
    </div>
  );
}
