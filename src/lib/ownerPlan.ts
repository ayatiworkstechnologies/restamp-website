import { useEffect, useMemo, useState } from 'react';
import { errorMessage, isApiError } from '@/lib/api/client';
import { completePlanActivation, getMySubscriptions, listPublicPlans, type PublicPlan } from '@/lib/api/subscriptions';
import { getSession } from '@/lib/api/session';
import type { SubscriptionPlan } from '@/types/subscription';
import { BILLING_LABEL } from '@/types/subscription';
import { getPlan as getStorePlan } from '@/lib/subscription-store';
import { getProfile } from '@/lib/profile';

export type OwnerPlan = {
  id: string;
  name: string;
  description?: string;
  highlight?: string;
  price: number;
  /** Original price, shown struck through. */
  mrp?: number;
  billingCycle?: string;
  priceSub1: string;
  priceSub2: string;
  validityDays: number | null; // null = until deal closed
  listingLimit: number;
  popular?: boolean;
  features: string[];
};

// Owner plans are managed in Admin → Subscription Plans and read from the
// subscription store. Prices are never hard-coded here.

/** Legacy screens treat 999 as "unlimited". */
const legacyLimit = (n: number | undefined) => (n === undefined || n < 0 ? 999 : n);

export function toOwnerPlan(p: SubscriptionPlan): OwnerPlan {
  const limit = legacyLimit(p.limits.listingLimit);
  return {
    id: p.id,
    name: p.name,
    highlight: p.badge,
    price: p.price,
    mrp: p.mrp,
    priceSub1:
      p.price === 0
        ? 'No payment required · Lifetime (no expiry)'
        : `${BILLING_LABEL[p.billingCycle]} payment · ${p.validityDays ? `${p.validityDays} Days` : 'Until deal closed'}`,
    priceSub2: limit >= 999 ? 'Unlimited property posts' : `${limit} property post${limit === 1 ? '' : 's'}`,
    validityDays: p.price === 0 ? null : p.validityDays,
    listingLimit: limit,
    popular: p.recommended,
    features: p.features,
  };
}

const EMPTY_CATALOG: Record<'Residential' | 'Commercial', OwnerPlan[]> = { Residential: [], Commercial: [] };

/** Backend owner plan -> the OwnerPlan shape the existing screens render. */
function fromBackend(p: PublicPlan): OwnerPlan {
  const limit = p.listing_limit === null || p.listing_limit < 0 ? 999 : p.listing_limit;
  const priceRupees = Math.round(p.price_paise / 100);
  const mrpRupees = p.mrp_paise != null ? Math.round(p.mrp_paise / 100) : undefined;
  return {
    id: p.code,
    name: p.name,
    description: p.description || undefined,
    highlight: p.badge || undefined,
    price: priceRupees,
    mrp: mrpRupees && mrpRupees > priceRupees ? mrpRupees : undefined,
    billingCycle: BILLING_LABEL[(p.billing_cycle as keyof typeof BILLING_LABEL)] ?? 'One-time',
    priceSub1:
      priceRupees === 0
        ? 'No payment required · Lifetime (no expiry)'
        : `${BILLING_LABEL[(p.billing_cycle as keyof typeof BILLING_LABEL)] ?? 'One-time'} payment · ${p.duration_days ? `${p.duration_days} Days` : 'Until deal closed'}`,
    priceSub2: limit >= 999 ? 'Unlimited property posts' : `${limit} property post${limit === 1 ? '' : 's'}`,
    validityDays: priceRupees === 0 ? null : p.duration_days,
    listingLimit: limit,
    popular: p.recommended,
    features: p.features || [],
  };
}

let ownerPlanCache: OwnerPlan[] = [];

/**
 * Owner plans strictly from the backend (`GET /subscriptions/plans?role=OWNER`).
 * Admin DB is the single source of truth — never falls back to local storage or
 * hardcoded plan definitions so edits and hides propagate immediately everywhere.
 */
export function useOwnerPlans(): Record<'Residential' | 'Commercial', OwnerPlan[]> {
  const [backendPlans, setBackendPlans] = useState<OwnerPlan[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    listPublicPlans('OWNER')
      .then((items) => {
        if (cancelled) return;
        ownerPlanCache = items.map(fromBackend);
        setBackendPlans(ownerPlanCache);
      })
      .catch(() => !cancelled && setBackendPlans([]));
    return () => {
      cancelled = true;
    };
  }, []);
  return useMemo(() => {
    if (!Array.isArray(backendPlans) || backendPlans.length === 0) return EMPTY_CATALOG;
    return { Residential: backendPlans, Commercial: backendPlans };
  }, [backendPlans]);
}

/**
 * Owner plans for PURCHASE: GET /subscriptions/plans?role=OWNER only. Unlike
 * useOwnerPlans there is no fallback to locally stored plans: a plan the
 * backend did not list cannot be bought, so a failure is reported (with a
 * reload counter for Retry) instead of substituted.
 */
export function useBackendOwnerPlans(): { plans: OwnerPlan[] | null; failed: boolean; reload: () => void } {
  const [plans, setPlans] = useState<OwnerPlan[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setPlans(null);
    setFailed(false);
    listPublicPlans('OWNER')
      .then((items) => {
        if (cancelled) return;
        ownerPlanCache = items.map(fromBackend);
        setPlans(ownerPlanCache);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [attempt]);
  return { plans, failed, reload: () => setAttempt((n) => n + 1) };
}

/**
 * Re-read the owner's current plan from the backend (GET /subscriptions/me) and keep
 * the existing local copy in step with it (the backend is the source of truth; the
 * copy only lets existing synchronous screens read it). Resolves to the plan or null.
 */
export const OWNER_PLAN_CHANGE_EVENT = 'restamp-owner-plan-change';

export function notifyOwnerPlanChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(OWNER_PLAN_CHANGE_EVENT));
  }
}

export function formatOwnerPostsRemaining(remaining: number | null | undefined): string {
  if (remaining === null || remaining === undefined) return 'Unlimited Property Posts Remaining';
  const safe = Math.max(0, Math.floor(remaining));
  return `${safe} Property Post${safe === 1 ? '' : 's'} Remaining`;
}

export async function syncOwnerSubscription(): Promise<OwnerSubscription | null> {
  if (!getSession()) return null;
  const sub = applyOwnerSubscription(await getMySubscriptions());
  notifyOwnerPlanChange();
  return sub;
}

/** Map a /subscriptions/me answer to the Owner plan and keep the local display copy in step. */
function applyOwnerSubscription(me: Awaited<ReturnType<typeof getMySubscriptions>>): OwnerSubscription | null {
  const entry = me.subscriptions.OWNER;
  const s = entry?.subscription;
  try {
    if (!s) {
      localStorage.removeItem(SUB_KEY);
      return null;
    }
    const limit = s.plan.listing_limit === null || s.plan.listing_limit < 0 ? 999 : s.plan.listing_limit;
    const isFree = Boolean(s.plan.is_free || s.plan.code === 'RESTAMP_OWNER_FREE');
    const sub: OwnerSubscription = {
      planId: s.plan.code,
      planName: s.plan.name,
      isFree,
      listingLimit: limit,
      startedAt: s.start_date ? `${s.start_date}Z`.replace(/ZZ$/, 'Z') : new Date().toISOString(),
      expiresAt: isFree ? null : (s.end_date ? `${s.end_date}Z`.replace(/ZZ$/, 'Z') : null),
      paymentId: String(s.id),
    };
    localStorage.setItem(SUB_KEY, JSON.stringify(sub));
    return sub;
  } catch (e) {
    if (isApiError(e, 'login')) {
      localStorage.removeItem(SUB_KEY);
      throw e;
    }
    return null;
  }
}

export async function activateOwnerPlan(plan: OwnerPlan): Promise<{ sub: OwnerSubscription; mode: 'bypass' | 'razorpay' }> {
  const me = getProfile();
  const res = await completePlanActivation({
    role: 'OWNER',
    kind: 'owner',
    planCode: plan.id,
    prefill: {
      name: me?.name || undefined,
      email: me?.email || undefined,
      contact: me?.mobile || undefined,
    },
  });
  const sub = await syncOwnerSubscription();
  if (!sub) {
    throw new Error(errorMessage(null, 'Plan was processed, but the server did not confirm an active subscription yet.'));
  }
  return { sub, mode: res.mode };
}

/** Plan prices include GST; nothing is added at checkout. */
export const GST_RATE = 0;
export const PROMO_CODES: Record<string, number> = { RESTAMP: 300, OWNER10: 300, PROMO: 300 };

export type Payment = {
  id: string;
  planId: string;
  planName: string;
  amount: number;
  discount: number;
  gst: number;
  total: number;
  promoCode?: string;
  method: string; // e.g. "UPI · name@okhdfc" or "Card · •••• 4242"
  paidAt: string;
};

export type OwnerSubscription = {
  planId: string;
  planName: string;
  isFree?: boolean;
  listingLimit: number;
  startedAt: string;
  expiresAt: string | null;
  paymentId?: string;
  /** Activated on this browser only (the server doesn't have the plan); tied to `mobile`. */
  localOnly?: boolean;
  mobile?: string;
};

const SUB_KEY = 'restamp_owner_subscription';
const PAYMENTS_KEY = 'restamp_owner_payments';

export const findPlan = (id: string) => ownerPlanCache.find((p) => p.id === id) ?? (() => {
  const p = getStorePlan(id);
  return p ? toOwnerPlan(p) : undefined;
})();

export function priceBreakdown(plan: OwnerPlan, discount: number) {
  const afterDiscount = Math.max(0, plan.price - discount);
  const gst = Math.round(afterDiscount * GST_RATE);
  return { amount: plan.price, discount: plan.price - afterDiscount, gst, total: afterDiscount + gst };
}

export function getSubscription(): OwnerSubscription | null {
  try {
    const raw = localStorage.getItem(SUB_KEY);
    return raw ? (JSON.parse(raw) as OwnerSubscription) : null;
  } catch {
    return null;
  }
}

export function getPayments(): Payment[] {
  try {
    const raw = localStorage.getItem(PAYMENTS_KEY);
    return raw ? (JSON.parse(raw) as Payment[]) : [];
  } catch {
    return [];
  }
}

/**
 * Owner plan for display, read from the backend only (GET /subscriptions/me
 * returns only an active, unexpired, unsuspended plan, so expiry is the
 * server's decision). While loading or after a failure there is no plan to
 * show: the browser copy is never displayed as if it were current.
 */
export type BackendOwnerPlanView =
  | { state: 'loading' }
  | { state: 'error' }
  | {
      state: 'ready';
      sub: OwnerSubscription | null;
      usage: { listings_used: number; listing_limit: number | null; listings_remaining: number | null } | null;
    };

export function useBackendOwnerSubscription(): BackendOwnerPlanView {
  const [view, setView] = useState<BackendOwnerPlanView>({ state: 'loading' });
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      getMySubscriptions()
        .then((me) => {
          if (cancelled) return;
          const sub = applyOwnerSubscription(me);
          const raw = me.subscriptions?.OWNER?.usage as Record<string, unknown> | undefined;
          const num = (v: unknown) => (typeof v === 'number' ? v : null);
          const usage =
            raw && typeof raw.listings_used === 'number'
              ? { listings_used: raw.listings_used, listing_limit: num(raw.listing_limit), listings_remaining: num(raw.listings_remaining) }
              : null;
          setView({ state: 'ready', sub, usage });
        })
        .catch(() => !cancelled && setView({ state: 'error' }));
    void load();
    const onVisible = () => document.visibilityState === 'visible' && void load();
    const onPlanChange = () => void load();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener(OWNER_PLAN_CHANGE_EVENT, onPlanChange);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(OWNER_PLAN_CHANGE_EVENT, onPlanChange);
    };
  }, []);
  return view;
}
