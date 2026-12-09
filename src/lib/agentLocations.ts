/**
 * Agent locations — the backend Agent Location Master, one option per PIN
 * code. The mobile app uses the same endpoint, so both show the same list;
 * admin additions appear on the next load (no redeploy).
 *
 *   GET /locations/agent-groups?q=&state=&district=
 *
 * The backend returns ONLY PIN codes of districts Admin has made live
 * (state -> district coverage); unverified/unpublished PINs never appear.
 *
 */
'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet } from '@/lib/api/client';
import { getSession } from '@/lib/api/session';

export const MAX_DEALER_PINCODES = 50;
export const DEFAULT_TOP_DEALER_PINS = 10;

export type CoordinateSource = 'NONE' | 'VERIFIED_ADMIN' | 'GEOCODED_CENTROID' | 'APPROXIMATE';
export type LocationVerificationStatus = 'UNVERIFIED' | 'VERIFIED' | 'REJECTED';

export type AgentLocationGroup = {
  id: number | null;
  legacy?: boolean;
  pincode: string;
  primary_name: string;
  state?: string;
  district?: string;
  city?: string | null;
  /** Retired Chennai sub-zone; kept only because old records carry it. */
  zone?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  coordinate_source?: CoordinateSource;
  verification_status?: LocationVerificationStatus;
  localities: string[];
  locality_count: number;
  display_name: string;
  subscription_status?: string | null;
  is_active_subscription?: boolean;
  selectable?: boolean;
  purchased_at?: string | null;
  expires_at?: string | null;
  remaining_days?: number | null;
  duration_days?: number | null;
  blocked_reason?: string | null;
};

const CACHE_MS = 60_000;
let cache: { at: number; includeStatus: boolean; items: AgentLocationGroup[] | null } = {
  at: 0,
  includeStatus: false,
  items: null,
};

export const groupLabel = (g: Pick<AgentLocationGroup, 'primary_name' | 'pincode' | 'legacy'>) =>
  g.legacy ? g.primary_name : `${g.primary_name} - ${g.pincode}`;

/** Dealer-facing "Area – PIN Code" label (e.g. "Tondiarpet – 600021"). */
export function formatAreaPinLabel(
  g: Pick<AgentLocationGroup, 'primary_name' | 'pincode' | 'localities' | 'display_name' | 'legacy'>,
): string {
  if (g.legacy) return g.primary_name || g.display_name;
  const area = (g.primary_name || g.localities?.[0] || g.display_name || '').trim();
  const pin = (g.pincode || '').trim();
  if (area && pin) return `${area} – ${pin}`;
  return area || pin || g.display_name;
}

export function isDealerPinGroupActive(g: AgentLocationGroup): boolean {
  if (g.id == null) return false;
  if (g.is_active_subscription === true) return true;
  if (String(g.subscription_status || '').toUpperCase() === 'ACTIVE') return true;
  return g.selectable === false;
}

export function isDealerPinGroupExpired(g: AgentLocationGroup): boolean {
  return String(g.subscription_status || '').toUpperCase() === 'EXPIRED';
}

export function isDealerPinGroupSelectable(g: AgentLocationGroup): boolean {
  if (g.id == null) return false;
  if (isDealerPinGroupActive(g)) return false;
  return true;
}

export async function fetchAgentLocationGroups(force = false, includeStatus = false): Promise<AgentLocationGroup[]> {
  if (!force && cache.items && cache.includeStatus === includeStatus && Date.now() - cache.at < CACHE_MS) {
    return cache.items;
  }
  let items: AgentLocationGroup[];
  const hasSession = Boolean(getSession());
  const query = includeStatus ? { include_status: 'true' } : undefined;
  const data = await apiGet<{ items?: AgentLocationGroup[] }>('/locations/agent-groups', query, includeStatus && hasSession);
  items = Array.isArray(data?.items) ? data.items : [];
  cache = { at: Date.now(), includeStatus, items };
  return items;
}

/** Search across PIN code, primary name, display name, district, city, state and every associated locality. */
export function filterAgentGroups(
  items: AgentLocationGroup[],
  query: string,
  state?: string | null,
  district?: string | null,
) {
  const q = query.trim().toLowerCase();
  const key = q.replace(/[^a-z0-9]/g, '');
  const sLow = state && state !== 'All' ? state.trim().toLowerCase() : null;
  const dLow = district && district !== 'All' ? district.trim().toLowerCase() : null;
  return items.filter((g) => {
    if (sLow && (g.state || '').trim().toLowerCase() !== sLow) return false;
    if (dLow && (g.district || '').trim().toLowerCase() !== dLow) return false;
    if (!q) return true;
    if (
      g.pincode.toLowerCase().includes(q) ||
      g.primary_name.toLowerCase().includes(q) ||
      (g.display_name || '').toLowerCase().includes(q) ||
      (g.district || '').toLowerCase().includes(q) ||
      (g.city || '').toLowerCase().includes(q) ||
      (g.state || '').toLowerCase().includes(q)
    ) {
      return true;
    }
    return (g.localities || []).some((n) => {
      const low = n.toLowerCase();
      return low.includes(q) || (!!key && low.replace(/[^a-z0-9]/g, '').includes(key));
    });
  });
}

/**
 * Matches mobile dealerPlans.js:
 * - When query is empty: sorts by locality_count descending, then pincode, then primary_name,
 *   and caps to `topLimit` (default 10).
 * - When query is non-empty: searches the full catalogue with NO 10-item cap.
 */
export function rankAndFilterDealerPinGroups(
  items: AgentLocationGroup[],
  query: string,
  options?: { state?: string | null; district?: string | null; topLimit?: number },
): AgentLocationGroup[] {
  const topLimit = options?.topLimit ?? DEFAULT_TOP_DEALER_PINS;
  const filtered = filterAgentGroups(items, query, options?.state, options?.district);
  const sorted = [...filtered].sort((a, b) => {
    const countDiff = (b.locality_count ?? 0) - (a.locality_count ?? 0);
    if (countDiff !== 0) return countDiff;
    const pinDiff = (a.pincode || '').localeCompare(b.pincode || '');
    if (pinDiff !== 0) return pinDiff;
    return (a.primary_name || '').localeCompare(b.primary_name || '');
  });
  const filtered_ = query.trim() || (options?.district && options.district !== 'All') || (options?.state && options.state !== 'All');
  return filtered_ ? sorted : sorted.slice(0, topLimit);
}

/** React hook: the groups, a load state and a retry. Refetches on mount. */
export function useAgentLocationGroups(includeStatus = false) {
  const [items, setItems] = useState<AgentLocationGroup[]>([]);
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setState('loading');
    setError(null);
    fetchAgentLocationGroups(true, includeStatus)
      .then((list) => {
        setItems(list);
        setState('ok');
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : 'Could not load locations.');
        setState('error');
      });
  }, [includeStatus]);
  useEffect(() => {
    load();
  }, [load]);
  return { items, state, error, reload: load };
}
