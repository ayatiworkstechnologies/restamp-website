'use client';

import { useEffect, useRef } from 'react';
import { getGeoPromptState, setGeoPromptState } from '@/lib/userLocationStore';
import { getSessionGeoState, setSessionGeoState } from '@/lib/homeRecommendations';

/**
 * Automatic, non-blocking native browser geolocation handler for the homepage.
 *
 * - Uses ONLY the browser's native Geolocation API (`navigator.geolocation`)
 *   and Permissions API (`navigator.permissions`). Never renders a custom popup
 *   imitating browser permission dialogs and never blocks homepage access.
 * - Checks existing permission state:
 *     - `granted`  -> retrieves current position silently for nearby recommendations
 *     - `prompt`   -> requests native permission once (never nags on re-render)
 *     - `denied`   -> records denied state, never re-prompts, falls back to all-India
 * - Stores coordinates strictly in session state (`sessionStorage` + memory) for
 *   homepage recommendations only — never permanently writes to the database
 *   and never injects location into the main property search.
 */
export default function NativeLocationPrompt() {
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;
    if (typeof window === 'undefined') return;

    let cancelled = false;

    const requestNativePosition = () => {
      if (!navigator.geolocation) {
        setSessionGeoState({ status: 'unavailable', lat: null, lng: null });
        return;
      }
      try {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (cancelled) return;
            setGeoPromptState('granted');
            setSessionGeoState({
              status: 'granted',
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            });
          },
          (geoErr) => {
            if (cancelled) return;
            // Code 1 = PERMISSION_DENIED; codes 2/3 = POSITION_UNAVAILABLE / TIMEOUT.
            if (geoErr?.code === 1) {
              setGeoPromptState('denied');
              setSessionGeoState({ status: 'denied', lat: null, lng: null });
            } else {
              setSessionGeoState({ status: 'unavailable', lat: null, lng: null });
            }
          },
          { enableHighAccuracy: false, timeout: 10000, maximumAge: 300_000 },
        );
      } catch {
        setSessionGeoState({ status: 'unavailable', lat: null, lng: null });
      }
    };

    const init = async () => {
      // Reuse already-resolved session coordinates without re-querying.
      const existingSessionGeo = getSessionGeoState();
      if (existingSessionGeo.status === 'granted') {
        return;
      }

      if (!navigator.geolocation) {
        setSessionGeoState({ status: 'unavailable', lat: null, lng: null });
        return;
      }

      const remembered = getGeoPromptState();
      if (remembered === 'denied') {
        setSessionGeoState({ status: 'denied', lat: null, lng: null });
        return;
      }

      let permState: PermissionState | 'unknown' = 'unknown';
      if (typeof navigator.permissions?.query === 'function') {
        try {
          const status = await navigator.permissions.query({
            name: 'geolocation' as PermissionName,
          });
          permState = status.state;
        } catch {
          permState = 'unknown';
        }
      }

      if (cancelled) return;

      if (permState === 'denied') {
        setGeoPromptState('denied');
        setSessionGeoState({ status: 'denied', lat: null, lng: null });
        return;
      }

      if (permState === 'granted') {
        setGeoPromptState('granted');
        requestNativePosition();
        return;
      }

      // Permission is undecided ('prompt') or Permissions API unavailable:
      // trigger the native browser prompt once.
      if (remembered === 'prompted') {
        setSessionGeoState({ status: 'unavailable', lat: null, lng: null });
        return;
      }
      setGeoPromptState('prompted');
      requestNativePosition();
    };

    void init();

    return () => {
      cancelled = true;
      // Allow React Strict Mode's immediate remount in development to run cleanly.
      ranRef.current = false;
    };
  }, []);

  return null;
}
