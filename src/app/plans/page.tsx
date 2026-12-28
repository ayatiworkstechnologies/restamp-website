'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '@/lib/notify';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, Crown, RefreshCw } from 'lucide-react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import {
  PlanConfirmationModal,
  type ConfirmablePlan,
} from '@/components/subscriptions/PlanConfirmationModal';
import { PaymentHistorySection } from '@/components/subscriptions/PaymentHistorySection';
import { BILLING_LABEL } from '@/types/subscription';
import { getProfile, type Profile } from '@/lib/profile';
import { type BuyerPlanCard, type BuyerPlanStatus } from '@/lib/api/buyer';
import {
  activateFreePlan,
  getMySubscriptions,
  getPaymentConfig,
  listPublicPlans,
  startCCAvenueCheckout,
  type MySubscription,
  type PaymentConfigOut,
} from '@/lib/api/subscriptions';
import { errorMessage } from '@/lib/api/client';

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const limitText = (limit: number | null) =>
  limit === null ? 'Unlimited owner contacts' : `Contact up to ${limit} property owners`;
const asUtc = (v: string | null | undefined) => (v ? (/[zZ]|[+-]\d{2}:\d{2}$/.test(v) ? v : `${v}Z`) : null);
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

type BuyerPlanView = BuyerPlanCard & {
  recommended?: boolean;
  features?: string[];
  mrp_paise?: number | null;
  badge?: string | null;
  billing_cycle?: string | null;
};

/**
 * Buyer Plans & Pricing page backed strictly by GET /subscriptions/plans?role=BUYER,
 * GET /subscriptions/me, and GET /payments/history?role=BUYER.
 * Visually aligned with the Owner Plans & Pricing experience while keeping Buyer
 * subscriptions, credits, payment history, and invoices strictly isolated.
 */
export default function BuyerPlansPage() {
  return (
    <Suspense fallback={null}>
      <BuyerPlansContent />
    </Suspense>
  );
}

function BuyerPlansContent() {
  const router = useRouter();
  const search = useSearchParams();
  const [ready, setReady] = useState(false);
  const [buyerPlans, setBuyerPlans] = useState<BuyerPlanView[]>([]);
  const [loadError, setLoadError] = useState('');
  const [current, setCurrent] = useState<BuyerPlanStatus | null>(null);
  const [currentSub, setCurrentSub] = useState<MySubscription | null>(null);
  const [currentState, setCurrentState] = useState<string | null>(null);
  const [me, setMe] = useState<Profile | null>(null);
  const [selected, setSelected] = useState<BuyerPlanView | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfigOut | null>(null);
  const [busy, setBusy] = useState(false);
  const confirmInFlightRef = useRef(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadAccountData = useCallback((profile: Profile | null) => {
    if (!profile) return;
    setRefreshKey((k) => k + 1);
    getMySubscriptions()
      .then((res) => {
        const bEntry = res.subscriptions?.BUYER;
        const bSub = bEntry?.subscription ?? null;
        const bUsage = bEntry?.usage as Record<string, unknown> | undefined;
        setCurrentSub(bSub);
        setCurrentState(typeof bEntry?.subscription_state === 'string' ? bEntry.subscription_state : null);
        const planCode =
          bSub?.plan?.code || (typeof bUsage?.plan_code === 'string' ? bUsage.plan_code : null);
        const planName =
          bSub?.plan?.name || (typeof bUsage?.plan_name === 'string' ? bUsage.plan_name : null);
        const isFreeSub = Boolean(
          bSub ? bSub.plan.is_free : bEntry?.subscription_state === 'ACTIVE_FREE' || bUsage?.is_free === true,
        );
        if (planCode && planName) {
          setCurrent({
            plan_code: planCode,
            plan_name: planName,
            is_free: isFreeSub,
            lead_limit: typeof bUsage?.lead_limit === 'number' ? bUsage.lead_limit : null,
            leads_used: typeof bUsage?.leads_used === 'number' ? bUsage.leads_used : 0,
            leads_remaining: typeof bUsage?.leads_remaining === 'number' ? bUsage.leads_remaining : null,
            valid_until: isFreeSub ? null : (bSub?.end_date ?? null),
          });
        } else {
          setCurrent(null);
        }
      })
      .catch(() => {
        setCurrent(null);
        setCurrentSub(null);
        setCurrentState(null);
      });
    getPaymentConfig().then(setPaymentConfig).catch(() => setPaymentConfig(null));
  }, []);

  useEffect(() => {
    const profile = getProfile();
    setMe(profile);
    listPublicPlans('BUYER')
      .then((items) =>
        setBuyerPlans(
          items.map((p) => ({
            code: p.code,
            name: p.name,
            price_paise: p.price_paise,
            mrp_paise: p.mrp_paise ?? null,
            badge: p.badge ?? null,
            billing_cycle: p.billing_cycle ?? null,
            duration_days: p.is_free ? 0 : (p.duration_days ?? 0),
            lead_limit: p.lead_limit === null || p.lead_limit < 0 ? null : p.lead_limit,
            leads_label: p.description || '',
            is_free: p.is_free,
            recommended: p.recommended,
            features: p.features || [],
          })),
        ),
      )
      .catch((e) => setLoadError(errorMessage(e, 'Could not load buyer plans.')))
      .finally(() => setReady(true));
    loadAccountData(profile);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        const latest = getProfile();
        setMe(latest);
        loadAccountData(latest);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [loadAccountData]);

  const handleRefresh = () => {
    const latest = getProfile();
    setMe(latest);
    loadAccountData(latest);
  };

  const choose = (p: BuyerPlanView) => {
    if (current?.plan_code === p.code) return;
    setError('');
    if (!me) {
      router.push('/login?role=buyer&next=/plans');
      return;
    }
    setSelected(p);
  };

  const closeModal = () => {
    if (busy || confirmInFlightRef.current) return;
    setSelected(null);
    setError('');
  };

  const confirm = async () => {
    if (!selected || busy || confirmInFlightRef.current) return;
    confirmInFlightRef.current = true;
    setBusy(true);
    setError('');
    if (selected.is_free) {
      try {
        await activateFreePlan('BUYER', selected.code);
        setDone(selected.name);
        setSelected(null);
        loadAccountData(me);
        toast.success(`${selected.name} is active`);
        router.push('/');
      } catch (e) {
        const msg = errorMessage(e, 'Could not activate the free plan. Please try again.');
        setError(msg);
        toast.error('Free plan unavailable', { description: msg });
      } finally {
        confirmInFlightRef.current = false;
        setBusy(false);
      }
      return;
    }
    let redirecting = false;
    try {
      await startCCAvenueCheckout({
        role: 'BUYER',
        kind: 'buyer',
        planCode: selected.code,
        returnTo: '/plans?activated=1',
      });
      redirecting = true;
      return;
    } catch (e) {
      const msg = errorMessage(e, 'Could not start payment. Please try again.');
      setError(msg);
      toast.error('Could not start payment', { description: msg });
    } finally {
      if (!redirecting) {
        confirmInFlightRef.current = false;
        setBusy(false);
      }
    }
  };

  const price = (p: BuyerPlanCard) => Math.round(p.price_paise / 100);
  const justActivated = search.get('activated') === '1';

  const modalPlan: ConfirmablePlan | null = selected
    ? {
        code: selected.code,
        name: selected.name,
        role: 'BUYER',
        description: selected.leads_label || null,
        badge: selected.badge || null,
        priceRupees: price(selected),
        mrpRupees: selected.mrp_paise != null ? Math.round(selected.mrp_paise / 100) : null,
        isFree: selected.is_free,
        billingCycleLabel:
          BILLING_LABEL[(selected.billing_cycle as keyof typeof BILLING_LABEL)] ?? null,
        durationLabel: selected.is_free || !selected.duration_days
          ? 'Lifetime (no expiry)'
          : `Valid for ${selected.duration_days} days`,
        limitLabel: limitText(selected.lead_limit),
        features: selected.features || [],
        recommended: Boolean(selected.recommended),
      }
    : null;

  return (
    <>
      <Header />
      <main className="min-h-screen bg-slate-50/80 py-10 sm:py-14">
        <div className="container-site mx-auto max-w-5xl space-y-6 px-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                Plans &amp; Pricing
              </h1>
              <p className="mt-2 max-w-2xl text-slate-600">
                Manage your Buyer subscription, contact credits, and payment history.
              </p>
            </div>
            {me && (
              <button
                type="button"
                onClick={handleRefresh}
                data-testid="buyer-plans-refresh"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                <RefreshCw size={14} /> Refresh
              </button>
            )}
          </div>

          {justActivated && current && (
            <p
              data-testid="buyer-plan-activated-banner"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
            >
              Payment verified. Your {current.plan_name} is active.
            </p>
          )}

          {current && (
            <section
              className="rounded-[20px] border border-slate-200 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
              data-testid="buyer-plans-status-banner"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#087ed9]">
                    <Crown size={16} /> Active Buyer Plan
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-bold text-slate-900" data-testid="buyer-plan-name">
                      {current.plan_name}
                    </h2>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        (currentSub?.status === 'ACTIVE' || (!currentSub && (currentState === 'ACTIVE_FREE' || currentState === 'ACTIVE_PAID' || currentState === 'ACTIVE_UNPAID')))
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {currentSub?.status
                        ? currentSub.status === 'ACTIVE'
                          ? 'Active'
                          : currentSub.status === 'EXPIRED'
                          ? 'Expired'
                          : currentSub.status === 'CANCELLED'
                          ? 'Cancelled'
                          : currentSub.status === 'SUSPENDED'
                          ? 'Suspended'
                          : currentSub.status
                        : currentState === 'EXPIRED'
                        ? 'Expired'
                        : currentState === 'CANCELLED'
                        ? 'Cancelled'
                        : currentState === 'SUSPENDED'
                        ? 'Suspended'
                        : currentState === 'NEVER_ACTIVATED'
                        ? 'Not Activated'
                        : 'Active'}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {currentSub?.start_date ? `Started ${shortDate(asUtc(currentSub.start_date)!)} · ` : ''}
                    {current.is_free || !current.valid_until
                      ? 'Lifetime validity · No expiry'
                      : `Expires ${shortDate(asUtc(current.valid_until)!)}`}
                  </p>
                  {currentSub?.transaction_id && (
                    <p className="mt-1 font-mono text-[11px] text-slate-400">
                      Transaction {currentSub.transaction_id}
                    </p>
                  )}

                  <div className="mt-4 max-w-md" data-testid="buyer-plan-usage">
                    <div className="flex justify-between text-xs font-semibold text-slate-600">
                      <span>Owner contacts used</span>
                      <span>
                        {current.leads_used} / {current.lead_limit ?? 'Unlimited'}
                      </span>
                    </div>
                    {current.lead_limit !== null && current.lead_limit > 0 && (
                      <div className="mt-1.5 h-2 rounded-full bg-slate-100">
                        <div
                          className="h-2 rounded-full bg-[#087ed9]"
                          style={{
                            width: `${Math.min(100, (current.leads_used / current.lead_limit) * 100)}%`,
                          }}
                        />
                      </div>
                    )}
                    <p className="mt-1.5 text-xs text-slate-500" data-testid="buyer-plan-remaining">
                      {current.leads_remaining === null
                        ? 'Unlimited owner contacts remaining'
                        : `${current.leads_remaining} contact credit${current.leads_remaining === 1 ? '' : 's'} remaining`}
                    </p>
                  </div>

                  {currentSub?.plan?.features && currentSub.plan.features.length > 0 && (
                    <ul className="mt-4 space-y-1.5">
                      {currentSub.plan.features.map((f) => (
                        <li key={f} className="flex items-center gap-2 text-sm text-slate-700">
                          <Check size={15} className="text-green-600" /> {f}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <p
                  className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-slate-700"
                  data-testid="buyer-plans-status-badge"
                >
                  Buyer Plan: {current.plan_name} –{' '}
                  {currentSub?.status
                    ? currentSub.status === 'ACTIVE'
                      ? 'Active'
                      : currentSub.status === 'EXPIRED'
                      ? 'Expired'
                      : currentSub.status === 'CANCELLED'
                      ? 'Cancelled'
                      : currentSub.status === 'SUSPENDED'
                      ? 'Suspended'
                      : currentSub.status
                    : currentState === 'EXPIRED'
                    ? 'Expired'
                    : currentState === 'CANCELLED'
                    ? 'Cancelled'
                    : currentState === 'SUSPENDED'
                    ? 'Suspended'
                    : currentState === 'NEVER_ACTIVATED'
                    ? 'Not Activated'
                    : 'Active'}
                </p>
              </div>
              {current.lead_limit !== null && current.leads_remaining === 0 && (
                <p
                  data-testid="buyer-credits-exhausted-banner"
                  className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
                >
                  You have used all {current.lead_limit} contact credits. Upgrade to a paid Buyer plan below to unlock more owner contact numbers.
                </p>
              )}
            </section>
          )}

          {done && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {done} is now active.{' '}
              <Link href="/buy" className="font-semibold underline">
                Browse properties
              </Link>
            </p>
          )}

          <section aria-labelledby="buyer-plans-heading">
            <h2 id="buyer-plans-heading" className="text-lg font-bold text-slate-900">
              Available Buyer Plans
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Choose an upgrade plan to unlock more verified owner contacts.
            </p>

            <div className="mt-5 grid gap-6 md:grid-cols-3">
              {!ready &&
                [0, 1, 2].map((i) => (
                  <div key={i} className="h-72 animate-pulse rounded-3xl border border-slate-200 bg-white" />
                ))}
              {ready && buyerPlans.length === 0 && (
                <p className="col-span-full rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">
                  {loadError || 'No buyer plans are available right now.'}
                </p>
              )}
              {buyerPlans.map((p) => {
                const isCurrent = current?.plan_code === p.code;
                const recommended = Boolean(p.recommended);
                const billingLabel =
                  BILLING_LABEL[(p.billing_cycle as keyof typeof BILLING_LABEL)] ?? null;
                return (
                  <div
                    key={p.code}
                    className={`relative flex flex-col rounded-3xl border bg-white p-6 shadow-sm ${
                      recommended ? 'border-[#087ed9] ring-1 ring-[#087ed9]' : 'border-slate-200'
                    }`}
                  >
                    {(recommended || p.badge) && (
                      <span className="absolute -top-3 left-6 rounded-full bg-[#087ed9] px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-white">
                        {p.badge || 'Recommended'}
                      </span>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-bold text-slate-900">{p.name}</h3>
                      {isCurrent && (
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="mt-1 min-h-10 text-sm text-slate-500">{p.leads_label || ''}</p>
                    <div className="mt-4 flex flex-wrap items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-slate-900">
                        {p.is_free ? 'Free' : inr(price(p))}
                      </span>
                      {!p.is_free && p.mrp_paise != null && p.mrp_paise > p.price_paise && (
                        <span className="text-sm text-slate-400 line-through">
                          {inr(Math.round(p.mrp_paise / 100))}
                        </span>
                      )}
                      {!p.is_free && billingLabel && (
                        <span className="text-xs font-medium text-slate-500">/ {billingLabel}</span>
                      )}
                    </div>
                    <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-700">
                      <li className="flex gap-2">
                        <Check size={16} className="mt-0.5 shrink-0 text-[#087ed9]" />
                        {limitText(p.lead_limit)}
                      </li>
                      <li className="flex gap-2">
                        <Check size={16} className="mt-0.5 shrink-0 text-[#087ed9]" />
                        {p.is_free || !p.duration_days ? 'Lifetime · No expiry' : `Valid for ${p.duration_days} days`}
                      </li>
                      {(p.features || []).map((feat) => (
                        <li key={feat} className="flex gap-2">
                          <Check size={16} className="mt-0.5 shrink-0 text-[#087ed9]" />
                          {feat}
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={() => choose(p)}
                      className="mt-6 rounded-xl bg-[#087ed9] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#066db9] disabled:cursor-default disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer"
                    >
                      {isCurrent ? 'Active' : p.is_free ? 'Activate Free Plan' : 'Choose Plan'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {me && <PaymentHistorySection role="BUYER" refreshKey={refreshKey} />}

          <div className="flex justify-center pt-2">
            <button
              type="button"
              data-testid="buyer-skip-payment-btn"
              onClick={() => router.push('/')}
              className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer"
            >
              Skip for Now
            </button>
          </div>
        </div>
      </main>

      <PlanConfirmationModal
        open={Boolean(selected)}
        plan={modalPlan}
        busy={busy}
        error={error}
        gatewayUnavailableNotice={Boolean(
          selected && !selected.is_free && paymentConfig && paymentConfig.provider === 'none',
        )}
        onConfirm={confirm}
        onClose={closeModal}
      />

      <Footer />
    </>
  );
}
