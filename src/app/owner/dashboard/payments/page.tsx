"use client";

/**
 * Owner Plan & Payments. Every value comes from the backend:
 *   GET /subscriptions/me        current OWNER plan (active, unexpired, unsuspended) + usage
 *                                (listings_used / listing_limit / listings_remaining)
 *   GET /payments/history        the account's own payment records
 *   GET /payments/{id}/invoice   invoice details (SUCCESS payments only)
 * Nothing is read from or written to browser storage here, and nothing is
 * recalculated locally. A failed request shows an error with Retry, never a
 * stored or invented substitute.
 */
import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Check, Crown, RefreshCw } from 'lucide-react';
import { errorMessage } from '@/lib/api/client';
import {
  getMySubscriptions,
  type MySubscription,
  type OwnerPlanUsage,
} from '@/lib/api/subscriptions';
import { PaymentHistorySection } from '@/components/subscriptions/PaymentHistorySection';
import { OWNER_PLAN_CHANGE_EVENT } from '@/lib/ownerPlan';
import { card, shortDate } from '../ui';

type Load<T> = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: T };
type PlanData = {
  subscription: MySubscription | null;
  usage: OwnerPlanUsage | null;
};

// Backend timestamps without a zone are UTC.
const asUtc = (v: string | null | undefined) => (v ? (/[zZ]|[+-]\d{2}:\d{2}$/.test(v) ? v : `${v}Z`) : null);

function usageOf(raw: Record<string, number | string | null> | undefined): OwnerPlanUsage | null {
  if (!raw || typeof raw.listings_used !== 'number') return null;
  const num = (v: unknown) => (typeof v === 'number' ? v : null);
  return { listings_used: raw.listings_used, listing_limit: num(raw.listing_limit), listings_remaining: num(raw.listings_remaining) };
}

export default function OwnerPaymentsPage() {
  return (
    <Suspense fallback={null}>
      <OwnerPaymentsView />
    </Suspense>
  );
}

function OwnerPaymentsView() {
  const search = useSearchParams();
  const [plan, setPlan] = useState<Load<PlanData>>({ state: 'loading' });
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(() => {
    setPlan({ state: 'loading' });
    setRefreshKey((k) => k + 1);
    getMySubscriptions()
      .then((me) => {
        const entry = me.subscriptions?.OWNER;
        setPlan({
          state: 'ready',
          data: {
            subscription: entry?.subscription ?? null,
            usage: usageOf(entry?.usage),
          },
        });
      })
      .catch((e) => setPlan({ state: 'error', message: errorMessage(e, 'Could not load your Owner plan.') }));
  }, []);

  useEffect(() => {
    load();
    // Listings created/closed in another tab or a plan expiring change usage:
    // re-read the backend when the owner returns to this tab.
    const onVisible = () => document.visibilityState === 'visible' && load();
    const onPlanChange = () => load();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener(OWNER_PLAN_CHANGE_EVENT, onPlanChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(OWNER_PLAN_CHANGE_EVENT, onPlanChange);
    };
  }, [load]);

  const sub = plan.state === 'ready' ? plan.data.subscription : null;
  const usage = plan.state === 'ready' ? plan.data.usage : null;
  const justActivated = search.get('activated') === '1';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Plan & Payments</h1>
          <p className="mt-1 text-sm text-slate-500">Your active plan and payment history.</p>
        </div>
        <button
          type="button"
          onClick={load}
          data-testid="payments-refresh"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* Shown only when the backend confirms the plan after a payment. */}
      {justActivated && plan.state === 'ready' && sub && (
        <p data-testid="plan-activated-banner" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          Payment verified. Your {sub.plan.name} is active.
        </p>
      )}

      <section className={`${card} p-6`} data-testid="owner-plan-card">
        {plan.state === 'loading' ? (
          <p className="text-sm text-slate-400">Loading your plan…</p>
        ) : plan.state === 'error' ? (
          <div role="alert" data-testid="owner-plan-error">
            <p className="text-sm font-medium text-rose-600">{plan.message}</p>
            <button type="button" onClick={load} className="mt-2 text-sm font-semibold text-[#087ed9] hover:underline cursor-pointer">
              Retry
            </button>
          </div>
        ) : sub ? (
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#087ed9]">
                <Crown size={16} /> Active plan
              </div>
              <h2 className="mt-1 text-xl font-bold text-slate-900" data-testid="owner-plan-name">{sub.plan.name}</h2>
              <p className="mt-1 text-sm text-slate-500" data-testid="owner-plan-dates">
                {sub.start_date ? `Started ${shortDate(asUtc(sub.start_date)!)}` : 'Start date unavailable'} ·{' '}
                {sub.end_date ? `Expires ${shortDate(asUtc(sub.end_date)!)}` : 'No expiry date'}
              </p>
              {sub.transaction_id && (
                <p className="mt-1 font-mono text-[11px] text-slate-400">Transaction {sub.transaction_id}</p>
              )}

              {usage && (
                <div className="mt-4 max-w-md" data-testid="owner-plan-usage">
                  <div className="flex justify-between text-xs font-semibold text-slate-600">
                    <span>Listings used</span>
                    <span>
                      {usage.listings_used} / {usage.listing_limit ?? 'Unlimited'}
                    </span>
                  </div>
                  {usage.listing_limit !== null && usage.listing_limit > 0 && (
                    <div className="mt-1.5 h-2 rounded-full bg-slate-100">
                      <div
                        className="h-2 rounded-full bg-[#087ed9]"
                        style={{ width: `${Math.min(100, (usage.listings_used / usage.listing_limit) * 100)}%` }}
                      />
                    </div>
                  )}
                  <p className="mt-1.5 text-xs text-slate-500" data-testid="owner-plan-remaining">
                    {usage.listings_remaining === null
                      ? 'Unlimited listings remaining'
                      : `${usage.listings_remaining} listing${usage.listings_remaining === 1 ? '' : 's'} remaining`}
                  </p>
                </div>
              )}

              {sub.plan.features?.length > 0 && (
                <ul className="mt-4 space-y-1.5" data-testid="owner-plan-features">
                  {sub.plan.features.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-slate-700">
                      <Check size={15} className="text-green-600" /> {f}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <Link href="/owner/payment" className="rounded-xl border border-[#087ed9] px-4 py-2.5 text-sm font-semibold text-[#087ed9] hover:bg-sky-50 transition">
              Change plan
            </Link>
          </div>
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-600">
                <Crown size={16} /> No active plan
              </div>
              <h2 className="mt-1 text-xl font-bold text-slate-900">Activate an Owner Plan</h2>
              <p className="mt-1 text-sm text-slate-500" data-testid="owner-plan-none">
                You have no active Owner plan. A plan you bought earlier may have expired. Choose a plan to publish properties and receive verified buyer enquiries.
              </p>
            </div>
            <Link href="/owner/payment" className="rounded-xl border border-[#087ed9] px-4 py-2.5 text-sm font-semibold text-[#087ed9] hover:bg-sky-50 transition">
              Choose plan
            </Link>
          </div>
        )}
      </section>

      <PaymentHistorySection role="OWNER" refreshKey={refreshKey} className={card} />
    </div>
  );
}
